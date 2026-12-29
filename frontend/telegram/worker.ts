/**
 * The Telegram bot, as a Cloudflare Worker on the free plan. See TELEGRAM.md.
 * Telegram calls it at once for commands and buttons. Its clock reads the monitoring's news every minute.
 */
import { TelegramError, caller, type Call } from "./api";
import { CATEGORY_IDS, isCategory } from "./categories";
import { briefingDue, daily, deliver, edit, newsSince, round, roundDue, send, watch, type Sender } from "./deliver";
import { remind, reminderCommand, REMINDERS } from "./reminders";
import { trackingCommand } from "./tracking";
import { stockCommand, isStockCommand } from "./stock";
import { RADAR, extraOffers, radarCommand } from "./radar";
import { mailMessage, readMail } from "./mail";
import { exampleDay, exampleEvent } from "./examples";
import { hash, links, renderEvent, type Button, type Message } from "./render";
import { ALL_COMMANDS, briefing, card, categoriesPage, mailPage, menu, open, postAnswer, press, prices, proposal, say, settingsPage, shop, type World } from "./screens";
import { DEFAULTS, decode, type Settings } from "./settings";
import { Store, type MarkKind } from "./store";
import type { Cards, Event, Health, Outbox } from "./types";
import { Voice, type Word } from "./words";

export interface Env {
  DB: D1Database;
  /** The live-data branch. */
  DATA: string;
  /** Where Telegram finds this Worker. */
  ADDRESS: string;
  TELEGRAM_BOT_TOKEN?: string;
  /** Optional: may start the monitoring again when it stopped. */
  GITHUB_TOKEN?: string;
}

const hex = (bytes: ArrayBuffer): string => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
const utf8 = (text: string): BufferSource => new TextEncoder().encode(text);
export const sha256 = async (text: string): Promise<string> => hex(await crypto.subtle.digest("SHA-256", utf8(text)));
/** Telegram sends this back with every call, so nobody else can speak to the bot in its name. It follows from the token. */
export async function webhookSecret(token: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", utf8(token), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, utf8("tcg-ma webhook")));
}

const NO_DATA: Cards = { version: 1, generated_at: "", rates: {}, cards: [], suppliers: [], products: [], releases: [] };
async function published<T>(env: Env, name: string): Promise<T | null> {
  const answer = await fetch(`${env.DATA}/${name}.json`, { cf: { cacheTtl: 60, cacheEverything: true } }).catch(() => null);
  return answer?.ok ? ((await answer.json().catch(() => null)) as T | null) : null;
}

type Memory = Awaited<ReturnType<Store["memory"]>>;
/** `needs` keeps the work small: the free plan gives 10 ms of computing for each call. */
async function worldOf(env: Env, store: Store, memory: Memory, now: number, needs: { news?: boolean; health?: boolean }): Promise<World & { found: boolean }> {
  const [data, health, recent, delivery] = await Promise.all([
    published<Cards>(env, "cards"),
    needs.health ? published<Health>(env, "health") : null,
    needs.news ? store.since(new Date(now - 86_400_000).toISOString()) : [],
    needs.health ? store.delivery(now) : { sent: 0, waiting: 0, failed: 0 },
  ]);
  return { data: data ?? NO_DATA, found: data !== null, health, recent, delivery, settings: memory.settings, marks: memory.marks, now };
}
const NEWS = new Set(["restocks", "daily"]);
const HEALTH = new Set(["status", "daily"]);
const WITHOUT_DATA = new Set(["settings", "help", "status", "start", "menu"]);

// ---------- What the owner writes and presses ----------

interface Entity {
  type: string;
  url?: string;
}
interface Update {
  message?: { message_id: number; reply_to_message?: { message_id: number }; text?: string; caption?: string; entities?: Entity[]; caption_entities?: Entity[]; chat: { id: number; type: string }; from?: { id: number } };
  callback_query?: { id: string; data?: string; from: { id: number }; message?: { message_id: number; photo?: unknown[]; chat: { id: number; type: string }; reply_markup?: { inline_keyboard: Button[][] } } };
}

async function page(env: Env, store: Store, memory: Memory, name: string, at: number, now: number): Promise<Message | null> {
  const world = await worldOf(env, store, memory, now, { news: NEWS.has(name), health: HEALTH.has(name) });
  if (!world.found && !WITHOUT_DATA.has(name)) return { text: say(memory.settings, "nodata"), photo: null, buttons: [[{ text: new Voice(memory.settings).t("button.menu"), callback_data: "m" }]] };
  return open(world, name, at);
}

export async function onMessage(env: Env, to: Omit<Sender, "chat">, message: NonNullable<Update["message"]>, now: number): Promise<void> {
  const { store } = to;
  if (message.chat.type !== "private") return;
  const chat = message.chat.id;
  const memory = await store.memory();
  const [, command = "", argument = ""] = /^\/([a-z]+)(?:@\w+)?(?:\s+([\w-]+))?/i.exec(message.text ?? "") ?? [];
  const reply = (m: Message): Promise<unknown> => send({ ...to, chat }, m);
  const text = (key: Parameters<typeof say>[1]): Message => ({ text: say(memory.settings, key), photo: null, buttons: [] });

  if (String(chat) !== memory.meta.get("owner")) {
    // The link that makes a chat the owner's works once, and for a short time.
    const pair = JSON.parse(memory.meta.get("pair") ?? "null") as { hash: string; until: number } | null;
    if (command === "start" && argument.startsWith("pair_") && pair && now < pair.until && (await sha256(argument.slice(5))) === pair.hash) {
      await store.put("owner", String(chat));
      await store.drop("pair");
      await reply(text("paired"));
      await reply((await page(env, store, memory, "menu", 0, now))!);
    } else if (command === "start") await reply(text("private"));
    return;
  }
  if (command === "start" && argument.startsWith("pair_")) return void (await reply(text("paired")));
  if (command === "start" && argument.startsWith("set_")) {
    const proposed = decode(argument.slice(4));
    return void (await reply(proposed ? proposal(proposed) : text("set.bad")));
  }
  if (command === "start" && argument.startsWith("test_")) {
    const what = argument.slice(5);
    const world = await worldOf(env, store, memory, now, {});
    if (what === "daily") return void (await reply(briefing({ ...world, recent: exampleDay(new Date(now)), health: null }, true)));
    const category = isCategory(what) ? what : CATEGORY_IDS[0]!;
    return void (await reply(renderEvent(exampleEvent(category, new Date(now)), memory.settings, { rates: world.data.rates, example: true })));
  }
  const name = command.toLowerCase();
  const tracking = await trackingCommand(store, memory.meta, message.text ?? "", memory.settings.language);
  if (tracking) return void (await reply(tracking));
  if (isStockCommand(name)) return void (await reply(await stockCommand(name, memory.settings, now, (path) => published(env, path))));
  if (name === "reminders") return void (await reply(await reminderCommand(store, memory, argument.toLowerCase(), now)));
  if (name === "ack") {
    const target = message.reply_to_message?.message_id;
    const ok = target && await store.acknowledge(target);
    const he = memory.settings.language === "he";
    const note = ok ? (he ? "התזכורת בוטלה" : "Reminder dismissed") :
      (he ? "השיבו להתראה עם תזכורת פעילה באמצעות /ack" : "Reply to a pending stock alert with /ack");
    return void (await reply({ text: note, photo: null, buttons: [] }));
  }
  if (name === "radar" && argument.toLowerCase() === "off") await store.drop(REMINDERS);
  if (name === "radar" || (command === "start" && argument === "radar")) {
    return void (await reply(await radarCommand(store, memory.meta.has(RADAR), argument.toLowerCase(), now, memory.settings.language)));
  }
  if (command.toLowerCase() === "mail") {
    if (argument.toLowerCase() !== "new") return void (await reply(mailPage(memory.settings, { ready: memory.meta.has("mail_key"), last: await store.lastMail() })));
    const key = hex(crypto.getRandomValues(new Uint8Array(32)).buffer);
    await store.put("mail_key", await sha256(key));
    return void (await reply(mailPage(memory.settings, { address: new URL("/mail", env.ADDRESS).href, key })));
  }
  if (!command) {
    // A sale post the owner forwarded or pasted. It is answered and forgotten. An address behind words is only in the entities.
    const post = [message.text ?? message.caption ?? "", ...(message.entities ?? message.caption_entities ?? []).flatMap((e) => e.url ?? [])].join("\n").trim();
    return void (await reply(post ? postAnswer(await worldOf(env, store, memory, now, {}), post) : text("post.empty")));
  }
  await reply((await page(env, store, memory, command.toLowerCase(), 0, now)) ?? text("unknown"));
}

const MARKS: Record<string, { kind: MarkKind; on: Word; off: Word; said: [Parameters<typeof say>[1], Parameters<typeof say>[1]] }> = {
  sv: { kind: "saved", on: "button.saved", off: "button.save", said: ["toast.saved", "toast.unsaved"] },
  fo: { kind: "followed", on: "button.followed", off: "button.follow", said: ["toast.followed", "toast.unfollowed"] },
  mu: { kind: "muted", on: "button.muted", off: "button.mute", said: ["toast.muted", "toast.unmuted"] },
};

export async function onPress(env: Env, to: Omit<Sender, "chat">, query: NonNullable<Update["callback_query"]>, now: number): Promise<void> {
  const { store, call } = to;
  const memory = await store.memory();
  const { message } = query;
  const answer = (text?: string): Promise<unknown> => call("answerCallbackQuery", { callback_query_id: query.id, ...(text && { text }) }).catch(() => null); // too old to answer
  if (!message || message.chat.type !== "private" || String(message.chat.id) !== memory.meta.get("owner")) return void (await answer(say(memory.settings, "private")));
  const here: Sender = { ...to, chat: message.chat.id };
  const [what = "", id = "", list, at] = (query.data ?? "").split(":");
  // A photo stays as it is, and the screen that was asked for comes below it.
  const show = (m: Message | null): Promise<unknown> => Promise.all([answer(), m && (message.photo ? send(here, m, message.message_id) : edit(here, message.message_id, m))]);
  const world = (): Promise<World> => worldOf(env, store, memory, now, {});

  if (what === "ack" && query.from.id === message.chat.id) {
    const ok = await store.acknowledge(message.message_id);
    const he = memory.settings.language === "he";
    return void (await answer(ok ? (he ? "התזכורת בוטלה" : "Reminder dismissed") :
      (he ? "אין תזכורת פעילה" : "No pending reminder")));
  }
  const mark = MARKS[what];
  if (mark) {
    let ref: string | undefined = id;
    if (what === "sv") ref = memory.marks.saved.values().find((s) => hash(s) === id) ?? (await world()).data.cards.find((c) => hash(c.id) === id)?.id;
    if (!ref) return void (await answer(say(memory.settings, "gone")));
    const on = await store.toggle(mark.kind, ref, now);
    const label = new Voice(memory.settings).t(on ? mark.on : mark.off);
    const keyboard = (message.reply_markup?.inline_keyboard ?? []).map((row) => row.map((b) => (b.callback_data === query.data ? { ...b, text: label } : b)));
    await Promise.all([answer(say(memory.settings, mark.said[on ? 0 : 1])), call("editMessageReplyMarkup", { chat_id: message.chat.id, message_id: message.message_id, reply_markup: { inline_keyboard: keyboard } })]);
    return;
  }
  const save = async (settings: Settings): Promise<World> => {
    await store.put("settings", JSON.stringify(settings));
    return { ...blank(memory, now), settings };
  };
  switch (what) {
    case "m": return void (await show(menu(await world())));
    case "l": return void (await show(await page(env, store, memory, id, Number(list) || 0, now)));
    case "c": return void (await show(card(await world(), id, list, at)));
    case "p": return void (await show(prices(await world(), id)));
    case "s": return void (await show(shop(await world(), id, list, at)));
    case "sc": return void (await show(categoriesPage(blank(memory, now))));
    case "st": {
      const next = press(memory.settings, id, list);
      return void (await (next ? save(next).then((w) => show(id === "category" ? categoriesPage(w) : settingsPage(w))) : answer()));
    }
    case "ap": {
      const next = decode(id);
      if (!next) return void (await answer(say(memory.settings, "set.bad")));
      const saved = await save(next);
      return void (await Promise.all([answer(say(next, "set.applied")), edit(here, message.message_id, settingsPage(saved))]));
    }
    default: return void (await answer());
  }
}
/** For pages that show no data. */
const blank = (memory: Memory, now: number): World => ({ data: NO_DATA, settings: memory.settings, marks: memory.marks, health: null, recent: [], delivery: { sent: 0, waiting: 0, failed: 0 }, now });

// ---------- The clock ----------

const describe = (language: "en" | "he"): { command: string; description: string }[] => ALL_COMMANDS.map((c) => ({ command: c, description: say({ language }, c) }));

/** Tells Telegram where the bot lives and what it can do. Once for each address, token and list of commands. */
async function register(call: Call, token: string, address: string, meta: Map<string, string>, store: Store): Promise<void> {
  const commands = describe("he");
  const done = await sha256([address, await sha256(token), JSON.stringify(commands), links.app(DEFAULTS, "cases")].join());
  if (meta.get("registered") === done) return;
  await call("setMyCommands", { commands });
  await call("setMyCommands", { commands: describe("en"), language_code: "en" });
  await call("setWebhook", { url: address, secret_token: await webhookSecret(token), allowed_updates: ["message", "callback_query"], max_connections: 5 });
  // The button beside the text field opens the designed list.
  await call("setChatMenuButton", { menu_button: { type: "web_app", text: "TCG MA", web_app: { url: links.app(DEFAULTS, "cases") } } });
  await store.put("registered", done);
}

// ---------- News that the monitoring brings itself ----------

const MOST_NEWS = 1_000_000;
const CLOCKS = 5 * 60_000;
/** The key of the monitoring's signature. Like Telegram's secret it follows from the token, which both sides have. */
async function signed(token: string, body: string, given: string): Promise<boolean> {
  const algorithm = { name: "HMAC", hash: "SHA-256" };
  const first = await crypto.subtle.importKey("raw", utf8(token), algorithm, false, ["sign"]);
  const key = await crypto.subtle.importKey("raw", await crypto.subtle.sign("HMAC", first, utf8("tcg-ma event")), algorithm, false, ["verify"]);
  if (!/^[0-9a-f]{64}$/.test(given)) return false;
  return crypto.subtle.verify("HMAC", key, Uint8Array.from(given.match(/../g)!, (b) => parseInt(b, 16)), utf8(body));
}
/** The same events as in outbox.json, a little earlier. They have the same ids, so whichever comes second adds nothing. */
export async function onEvents(env: Env, to: Omit<Sender, "chat">, token: string, request: Request, now: number): Promise<number> {
  if (Number(request.headers.get("content-length") ?? 0) > MOST_NEWS) return 413;
  const text = await request.text();
  if (!(await signed(token, text, request.headers.get("x-signature") ?? ""))) return 403;
  const { sent_at, events, radar } = JSON.parse(text) as { sent_at: string; events: Event[]; radar: Event[] };
  // A message that was caught on its way may not be played again later.
  if (!(Math.abs(now - Date.parse(sent_at)) < CLOCKS)) return 403;
  const { store } = to;
  const memory = await store.memory();
  const chat = Number(memory.meta.get("owner"));
  const from = memory.meta.get("from");
  if (!chat || !from) return 503;
  const since = from > newsSince(now) ? from : newsSince(now);
  await store.add(events, since);
  const radarSince = Number(memory.meta.get(RADAR));
  if (Number.isFinite(radarSince) && radar.length) {
    await store.cancelOldRadar(radar);
    await store.add(extraOffers(radar, radarSince, now), newsSince(now));
  }
  if (await store.due(now)) await deliver({ ...to, chat }, await worldOf(env, store, memory, now, {}), radarSince, memory.meta);
  return 200;
}

const RESTART = 30 * 60_000;
const QUICK = 3 * 60_000;
/** With a key for GitHub: every three minutes a short look at the awaited pages, or, when the monitoring stopped, a whole pass that starts its chain again. The Worker reads no shop itself. */
async function start(env: Env, to: Sender, settings: Settings, meta: Map<string, string>, stopped: boolean, now: number): Promise<void> {
  const [workflow, mark, every, body] = stopped ? (["monitor.yml", "started_at", RESTART, { inputs: { planned: "true" } }] as const) : (["quick.yml", "quick_at", QUICK, {}] as const);
  const key = env.GITHUB_TOKEN?.trim();
  if (!key || now - Number(meta.get(mark) ?? 0) < every) return;
  await to.store.put(mark, String(now));
  const answer = await fetch(`https://api.github.com/repos/Almogma/NT/actions/workflows/${workflow}/dispatches`, {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, accept: "application/vnd.github+json", "user-agent": "tcg-ma-bot", "content-type": "application/json" },
    body: JSON.stringify({ ref: "claude/project-thread-d43y0l", ...body }),
  });
  if (answer.ok) return void (meta.has("key_refused") && (await to.store.drop("key_refused")));
  console.error(`GitHub did not start ${workflow}: ${answer.status}`);
  // The key ends after some months, and only the owner can make a new one. Said once for each refusal in a row.
  if (![401, 403].includes(answer.status) || meta.has("key_refused")) return;
  await to.call("sendMessage", { chat_id: to.chat, text: say(settings, "key.refused") });
  await to.store.put("key_refused", String(now));
}

/** The news, or null when nothing changed. GitHub's file host may keep an old copy for five minutes; with a key its API gives the newest at once. */
async function news(env: Env, tag: string | undefined, folder = ""): Promise<Response | null> {
  const same: Record<string, string> = tag ? { "if-none-match": tag } : {};
  const key = env.GITHUB_TOKEN?.trim();
  if (key) {
    const answer = await fetch(`https://api.github.com/repos/Almogma/NT/contents/${folder}outbox.json?ref=live-data`, {
      headers: { ...same, authorization: `Bearer ${key}`, accept: "application/vnd.github.raw+json", "user-agent": "tcg-ma-bot" },
      signal: AbortSignal.timeout(10_000),
    }).catch(() => null);
    if (answer?.ok || answer?.status === 304) return answer.ok ? answer : null;
  }
  const answer = await fetch(`${env.DATA}/${folder}outbox.json`, { headers: same }).catch(() => null);
  return answer?.ok ? answer : null;
}

export async function tick(env: Env, address: string, now: number, call: Call): Promise<void> {
  const store = new Store(env.DB);
  const memory = await store.memory();
  await register(call, env.TELEGRAM_BOT_TOKEN!, address, memory.meta, store);

  const answer = await news(env, memory.meta.get("outbox_tag"));
  if (answer) {
    const { events } = (await answer.json()) as Outbox;
    // What was published before the bot was first connected is not news.
    const from = memory.meta.get("from") ?? new Date(now).toISOString();
    await store.add(events, from > newsSince(now) ? from : newsSince(now));
    if (!memory.meta.has("from")) await store.put("from", from);
    await store.put("outbox_tag", answer.headers.get("etag") ?? "");
  }
  const chat = Number(memory.meta.get("owner"));
  if (!chat) return;
  const to: Sender = { call, chat, store };
  const radarSince = Number(memory.meta.get(RADAR));
  if (Number.isFinite(radarSince)) {
    // Only blisters normally reach the main outbox. A secondary outage must not stop delivery.
    try {
      const extra = await news(env, memory.meta.get("radar_tag"), "one-piece/");
      if (extra) {
        const { events } = (await extra.json()) as Outbox;
        await store.cancelOldRadar(events);
        await store.add(extraOffers(events, radarSince, now), newsSince(now));
        await store.put("radar_tag", extra.headers.get("etag") ?? "");
      }
    } catch {
      console.error("One Piece stock radar unavailable");
    }
  }
  // Most runs have nothing to say, and then the large file stays closed.
  const digest = briefingDue(memory.settings, memory.meta.get("digest_day"), now);
  const slot = roundDue(memory.settings, memory.meta.get("round"), now);
  const world = digest || slot || (await store.due(now)) ? await worldOf(env, store, memory, now, { news: digest || slot !== null, health: true }) : { ...blank(memory, now), health: await published<Health>(env, "health") };
  const problems: unknown[] = [];
  // One that fails must not hold back the others.
  for (const step of [
    async () => start(env, to, memory.settings, memory.meta, await watch(to, memory.settings, world.health, memory.meta, now), now),
    () => deliver(to, world, radarSince, memory.meta),
    () => remind(to, memory, now, (path) => published(env, path)),
    async () => { if (digest) await daily(to, world); },
    // Without the data it waits for the next run.
    async () => { if (slot && world.data.generated_at) await round(to, world, slot, memory.meta.get("round")); },
  ]) await step().catch((error: unknown) => problems.push(error));
  await store.put("ticked_at", String(now));
  for (const p of problems) console.error(p instanceof Error ? p.message : "error");
}

// ---------- Shops' mails ----------

const MAIL_FOR = 3 * 86_400_000;
/** From the script in the owner's Google account, which sends again until it hears 200. The mail itself is neither kept nor logged. */
export async function onMail(env: Env, to: Omit<Sender, "chat">, request: Request, now: number): Promise<number> {
  const { store } = to;
  const memory = await store.memory();
  const right = memory.meta.get("mail_key");
  const given = /^Bearer (\S+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!right || !given || (await sha256(given)) !== right) return 401;
  const chat = Number(memory.meta.get("owner"));
  if (!chat) return 503;
  const mail = readMail(await request.text());
  if (!mail) return 400;
  if (!(await store.takeMail(mail.id, now)) || now - Date.parse(mail.at) > MAIL_FOR) return 200;
  try {
    const message = mailMessage(mail, (await published<Cards>(env, "cards")) ?? NO_DATA, memory.settings, memory.marks.muted);
    if (message) await send({ ...to, chat }, message);
    return 200;
  } catch (error) {
    await store.returnMail(mail.id);
    console.error(error instanceof TelegramError ? error.message : "a mail was not told of");
    return 503;
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    const token = env.TELEGRAM_BOT_TOKEN?.trim();
    if (pathname === "/health" && request.method === "GET") {
      // Counts only, for the site's health page.
      const store = new Store(env.DB);
      const { meta } = await store.memory();
      const last = Number(meta.get("ticked_at") ?? 0);
      const record = { connected: Boolean(token && meta.get("owner")), last_run_at: last ? new Date(last).toISOString() : null, delivery: await store.delivery(Date.now()) };
      return Response.json(record, { headers: { "access-control-allow-origin": "https://almogma.github.io", "cache-control": "public, max-age=60" } });
    }
    if (pathname === "/mail" && request.method === "POST" && token) return new Response(null, { status: await onMail(env, { call: caller(token), store: new Store(env.DB) }, request, Date.now()) });
    if (pathname === "/event" && request.method === "POST" && token) {
      // What failed is still in the published file, which the clock reads.
      const status = await onEvents(env, { call: caller(token), store: new Store(env.DB) }, token, request, Date.now()).catch((error: unknown) => {
        console.error(error instanceof Error ? error.message : "error");
        return 500;
      });
      return new Response(null, { status });
    }
    if (pathname !== "/telegram" || request.method !== "POST" || !token) return new Response(null, { status: 404 });
    const [given, right] = await Promise.all([sha256(request.headers.get("x-telegram-bot-api-secret-token") ?? ""), webhookSecret(token).then(sha256)]);
    if (given !== right) return new Response(null, { status: 403 });
    const update = (await request.json()) as Update;
    const to = { call: caller(token), store: new Store(env.DB) };
    try {
      if (update.message) await onMessage(env, to, update.message, Date.now());
      else if (update.callback_query) await onPress(env, to, update.callback_query, Date.now());
    } catch (error) {
      console.error(error instanceof Error ? error.message : "error");
    }
    // Always "received": otherwise Telegram sends the same press again and again.
    return new Response(null, { status: 200 });
  },
  async scheduled(event: ScheduledController, env: Env): Promise<void> {
    const token = env.TELEGRAM_BOT_TOKEN?.trim();
    if (token) await tick(env, env.ADDRESS, event.scheduledTime, caller(token));
  },
};
