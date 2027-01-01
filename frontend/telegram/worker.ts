/**
 * The Telegram bot, as a Cloudflare Worker on the free plan. See TELEGRAM.md.
 * Telegram calls it at once for commands and buttons. Its clock reads the monitoring's news every minute.
 */
import { TelegramError, caller, type Call } from "./api";
import { CATEGORY_IDS, isCategory } from "./categories";
import { FOLLOWS, briefingDue, daily, deliver, edit, newsSince, patient, refused, round, roundDue, send, type Sender } from "./deliver";
import { planOf } from "./plan";
import { planPage, pressBought, pressPlan, readMark, writePlan } from "./planpage";
import { ordersPage, pressOrder, readOrders, remindOrders } from "./orderspage";
import { remind, reminderCommand, REMINDERS } from "./reminders";
import { trackingCommand } from "./tracking";
import { stockCommand, isStockCommand } from "./stock";
import { RADAR, extraOffers, radarCommand } from "./radar";
import { HELD, MOST_HELD, heldMail, isTest, mailMessage, readMail, strangerOf, type Held } from "./mail";
import { check, followUp, isTime, linkIn, plainAnswer, toPass, type Ask, type Asker, type Shops } from "./check";
import { exampleDay, exampleEvent } from "./examples";
import { hash, links, renderEvent, type Button, type Message } from "./render";
import { ALL_COMMANDS, FRIEND_COMMANDS, OWNER_ONLY, briefing, card, categoriesPage, friendsPage, invitePage, mailPage, menu, open, postAnswer, press, prices, proposal, roundup, say, settingsPage, shop, type World } from "./screens";
import { readPost } from "./post";
import { DEFAULTS, covers, decode, hourIn, type Settings } from "./settings";
import { FriendStore, Store, shared, sound, type Friend, type MarkKind, type Memory } from "./store";
import { whole } from "./trust";
import type { Cards, Event, Health, Outbox } from "./types";
import { look, noticing, tell, type Asked } from "./watch";
import { Voice, escape, type Word } from "./words";

export interface Env {
  DB: D1Database;
  /** The owner's orders, which are only read here. See ORDERS.md. */
  ORDERS?: D1Database;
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
/** Without the offers that cannot be read, which would take every list down with them. */
async function offers(env: Env): Promise<Cards | null> {
  const data = await published<Cards>(env, "cards");
  return data && { ...data, cards: (data.cards ?? []).filter(whole) };
}

/** `needs` keeps the work small: the free plan gives 10 ms of computing for each call. */
async function worldOf(env: Env, store: Store, memory: Memory, now: number, needs: { news?: boolean; health?: boolean }): Promise<World & { found: boolean }> {
  const [data, health, recent, delivery] = await Promise.all([
    offers(env),
    needs.health ? published<Health>(env, "health") : null,
    needs.news ? store.since(new Date(now - 86_400_000).toISOString()) : [],
    needs.health ? store.delivery(now) : { sent: 0, waiting: 0, failed: 0 },
  ]);
  return { data: data ?? NO_DATA, found: data !== null, health, recent, delivery, settings: memory.settings, marks: memory.marks, now, friend: store instanceof FriendStore, plan: store instanceof FriendStore ? null : planOf(memory.meta), radar: memory.meta.has(RADAR) };
}
const NEWS = new Set(["restocks", "daily"]);
const HEALTH = new Set(["status", "daily"]);
const WITHOUT_DATA = new Set(["settings", "help", "status", "start", "menu"]);

// ---------- Friends ----------

const BOT = "https://t.me/tcg_ma_bot";
const INVITED_FOR = 24 * 3_600_000;
/** Each friend's messages cost computing, of which the free plan gives little. */
export const MOST_FRIENDS = 10;

async function invite(store: Store, settings: Settings, now: number): Promise<Message> {
  if ((await store.friends()).length >= MOST_FRIENDS) return { text: say(settings, "invite.full", { n: MOST_FRIENDS }), photo: null, buttons: [] };
  const code = hex(crypto.getRandomValues(new Uint8Array(16)).buffer);
  await store.invite(await sha256(code), now + INVITED_FOR, now);
  return invitePage(settings, `${BOT}?start=join_${code}`);
}

const nameOf = ({ from }: NonNullable<Update["message"]>): string => [from?.first_name, from?.last_name].filter(Boolean).join(" ").replace(/[\p{C}\s]+/gu, " ").trim().slice(0, 40) || "Telegram";

const MOST_KNOCKS = 5;
/** While an invite is open, somebody who came without its link is not lost: the owner is asked, once for each chat. */
async function knock(to: Omit<Sender, "chat">, owner: Memory, message: NonNullable<Update["message"]>, now: number): Promise<boolean> {
  const { settings, meta } = owner;
  if (!meta.entries().some(([key, until]) => key.startsWith("invite:") && Number(until) > now)) return false;
  const { id } = message.chat;
  if (meta.has(`asked:${id}`)) return meta.get(`asked:${id}`) !== "";
  const name = nameOf(message);
  if (!(await to.store.knock(id, name, MOST_KNOCKS))) return false;
  const who = new Voice(settings).keep(escape(name)) + (message.from?.username ? ` (@${escape(message.from.username)})` : "");
  await send({ ...to, chat: Number(meta.get("owner")) }, {
    text: say(settings, "knock.asks", { name: who }), photo: null,
    buttons: [[{ text: say(settings, "knock.yes"), callback_data: `fr:yes:${id}`, style: "primary" }, { text: say(settings, "knock.no"), callback_data: `fr:no:${id}` }]],
  });
  return true;
}

/** The first screen shows at once what can be ordered, before any news came. */
async function welcome(env: Env, to: Omit<Sender, "chat">, { chat, store, memory }: Friend, now: number): Promise<void> {
  const here: Sender = { ...to, chat, store };
  await send(here, { text: say(memory.settings, "welcome"), photo: null, buttons: [] });
  const world = await worldOf(env, store, memory, now, { news: true, health: true });
  await send(here, menu(world));
  if (!world.found) return; // the clock brings the round-up later
  await send(here, roundup(world, now - 24 * 3_600_000));
  const slot = roundDue(memory.settings, undefined, now);
  if (slot) await store.put("round", `${slot} ${now}`);
}

/** Says whether the chat was let in. The link is used up only then. */
async function join(to: Omit<Sender, "chat">, owner: Memory, message: NonNullable<Update["message"]>, code: string, now: number): Promise<boolean> {
  const { store } = to;
  if ((await store.friends()).length >= MOST_FRIENDS || !(await store.takeInvite(await sha256(code), now))) return false;
  const name = nameOf(message);
  await store.admit(message.chat.id, name, now);
  const { settings, meta } = owner;
  // The friend is in, also when the owner cannot be told.
  await send({ ...to, chat: Number(meta.get("owner")) }, { text: say(settings, "friends.joined", { name: new Voice(settings).keep(escape(name)) }), photo: null, buttons: [] }).catch(() => null);
  return true;
}

/** After the owner: every friend's news by their own settings. `clock` also brings the round-up, the briefing and the reminders: one long message in a run, so that a run stays short. */
async function serve(env: Env, call: Call, owner: Store, friends: Friend[], now: number, clock = false): Promise<void> {
  if (!friends.length) return;
  const waiting = await owner.waiting(now);
  let common: Promise<World & { found: boolean }> | undefined;
  let long = false;
  for (const { chat, store, memory, blocked } of friends) {
    if (blocked) continue;
    const { settings, marks, meta } = memory;
    const slot = long || !clock ? null : roundDue(settings, meta.get("round"), now);
    const digest = !long && !slot && clock && briefingDue(settings, meta.get("digest_day"), now);
    if (slot || digest) long = true;
    let refused = false;
    const to = patient({
      chat, store,
      call: (method, body) => call<never>(method, body).catch((error: unknown) => {
        refused ||= error instanceof TelegramError && error.code === 403;
        throw error;
      }),
    }, meta, now);
    try {
      if (waiting.has(chat) || slot || digest) {
        common ??= worldOf(env, owner, memory, now, { news: clock, health: clock });
        const base = await common;
        const world: World = { ...base, recent: base.recent.filter(shared), settings, marks, friend: true, plan: null, radar: meta.has(RADAR) };
        if (waiting.has(chat)) await deliver(to, world, Number(meta.get(RADAR)), meta);
        if (digest) await daily(to, world, meta.get("digest_day"));
        if (slot && world.data.generated_at) await round(to, world, slot, meta.get("round"));
      }
      if (clock) await remind(to, memory, now, (path) => published(env, path));
    } catch (error) {
      console.error(error instanceof Error ? error.message : "error");
    }
    if (refused) await owner.block(chat);
  }
}
/** Since when anybody wants the additional stock alerts. */
function radarFrom(people: Memory[]): number {
  const since = people.map((m) => Number(m.meta.get(RADAR))).filter(Number.isFinite);
  return since.length ? Math.min(...since) : NaN;
}

// ---------- What the owner writes and presses ----------

interface Entity {
  type: string;
  url?: string;
}
interface Update {
  message?: { message_id: number; reply_to_message?: { message_id: number }; text?: string; caption?: string; entities?: Entity[]; caption_entities?: Entity[]; chat: { id: number; type: string }; from?: { id: number; first_name?: string; last_name?: string; username?: string } };
  callback_query?: { id: string; data?: string; from: { id: number }; message?: { message_id: number; photo?: unknown[]; chat: { id: number; type: string }; reply_markup?: { inline_keyboard: Button[][] } } };
}

/** Null when they cannot be read. */
const ordersOf = async (env: Env): Promise<Awaited<ReturnType<typeof readOrders>> | null> => (env.ORDERS ? readOrders(env.ORDERS).catch((error: unknown) => (console.error(error instanceof Error ? error.message : "error"), null)) : null);

async function page(env: Env, store: Store, memory: Memory, name: string, at: number, now: number): Promise<Message | null> {
  const world = await worldOf(env, store, memory, now, { news: NEWS.has(name), health: HEALTH.has(name) });
  if (!world.found && !WITHOUT_DATA.has(name)) return { text: say(memory.settings, "nodata"), photo: null, buttons: [[{ text: new Voice(memory.settings).t("button.menu"), callback_data: "m" }]] };
  return open(world, name, at);
}

export async function onMessage(env: Env, to: Omit<Sender, "chat">, message: NonNullable<Update["message"]>, now: number): Promise<void> {
  let { store } = to;
  if (message.chat.type !== "private") return;
  const chat = message.chat.id;
  let memory = await store.memory();
  const isOwner = String(chat) === memory.meta.get("owner");
  const [, command = "", argument = ""] = /^\/([a-z]+)(?:@\w+)?(?:\s+([\w-]+))?/i.exec(message.text ?? "") ?? [];
  const reply = (m: Message): Promise<unknown> => send({ ...to, chat }, m);
  const text = (key: Parameters<typeof say>[1]): Message => ({ text: say(memory.settings, key), photo: null, buttons: [] });

  if (!isOwner) {
    // The link that makes a chat the owner's works once, and for a short time.
    const pair = JSON.parse(memory.meta.get("pair") ?? "null") as { hash: string; until: number } | null;
    if (command === "start" && argument.startsWith("pair_") && pair && now < pair.until && (await sha256(argument.slice(5))) === pair.hash) {
      await store.put("owner", String(chat));
      await store.drop("pair");
      await reply(text("paired"));
      await reply((await page(env, store, memory, "menu", 0, now))!);
      return;
    }
    let friend = await store.friend(chat);
    if (!friend && command === "start" && argument.startsWith("join_")) {
      if (!(await join(to, memory, message, argument.slice(5), now))) return void (await reply(text((await knock(to, memory, message, now)) ? "knock.sent" : "invite.bad")));
      friend = await store.friend(chat);
    }
    if (!friend) {
      const asked = await knock(to, memory, message, now);
      return void ((asked || command === "start") && (await reply(text(asked ? "knock.sent" : "private"))));
    }
    if (friend.blocked) await store.unblock(chat);
    // From here on all that is read and written is the friend's own.
    ({ store, memory } = friend);
    if (command === "start" && argument.startsWith("join_")) return void (await welcome(env, to, friend, now));
    if (OWNER_ONLY.has(command.toLowerCase())) return void (await reply(text("unknown")));
  }
  if (command === "start" && argument.startsWith("join_")) return void (await reply(text("invite.own")));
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
    return void (await reply(await radarCommand(store, memory.meta.has(RADAR), argument.toLowerCase(), now, memory.settings.language, memory.settings.categories.includes("one_piece"))));
  }
  if (name === "plan") {
    const note = await writePlan(store, memory.meta, message.text ?? "", message.message_id, now);
    return void (await reply(planPage(await worldOf(env, store, note === "plan.saved" ? await store.memory() : memory, now, {}), note)));
  }
  if (name === "orders") return void (await reply(ordersPage(memory.settings, await ordersOf(env), memory.meta, now)));
  if (name === "invite") return void (await reply(await invite(store, memory.settings, now)));
  if (name === "friends") return void (await reply(friendsPage(memory.settings, await store.friends())));
  if (name === "mail") {
    // The script in the owner's Google account made the key. Only its fingerprint comes here.
    if (/^[0-9a-f]{64}$/i.test(argument)) await store.put("mail_key", argument.toLowerCase());
    return void (await reply(mailPage(memory.settings, { ready: memory.meta.has("mail_key") || argument.length === 64, address: new URL("/mail", env.ADDRESS).href, last: await store.lastMail(), passed: memory.meta.get("mail_passed") })));
  }
  const behind = (message.entities ?? message.caption_entities ?? []).flatMap((e) => e.url ?? []);
  const wrote = message.text ?? message.caption ?? "";
  if (name === "check") {
    const asked = wrote.replace(/^\S+\s*/, "");
    if (!asked && !behind.length) return void (await reply(plainAnswer(memory.settings, "ask")));
    return void (await reply(await check(store, chat, memory.settings, await published<Shops>(env, "shops"), linkIn(asked, behind, true).found, !isOwner, now)));
  }
  if (!command) {
    const link = linkIn(wrote, behind);
    // Nothing but an address: a question about the shop, and not a post.
    // So is a page that was shared with its title, unless the title speaks of our game: then it may be a sale.
    const only = link.alone || (link.found && !readPost(wrote, { products: [], shops: [] }).about);
    if (only && link.found) return void (await reply(await check(store, chat, memory.settings, await published<Shops>(env, "shops"), link.found, !isOwner, now)));
    // A sale post the owner forwarded or pasted. It is answered and forgotten. An address behind words is only in the entities.
    const post = [wrote, ...behind].join("\n").trim();
    return void (await reply(post ? postAnswer(await worldOf(env, store, memory, now, {}), post, link.found?.host) : text("post.empty")));
  }
  await reply((await page(env, store, memory, command.toLowerCase(), 0, now)) ?? text("unknown"));
}

const MARKS: Record<string, { kind: MarkKind; on: Word; off: Word; said: [Parameters<typeof say>[1], Parameters<typeof say>[1]] }> = {
  sv: { kind: "saved", on: "button.saved", off: "button.save", said: ["toast.saved", "toast.unsaved"] },
  fo: { kind: "followed", on: "button.followed", off: "button.follow", said: ["toast.followed", "toast.unfollowed"] },
  mu: { kind: "muted", on: "button.muted", off: "button.mute", said: ["toast.muted", "toast.unmuted"] },
};

export async function onPress(env: Env, to: Omit<Sender, "chat">, query: NonNullable<Update["callback_query"]>, now: number): Promise<void> {
  let { store } = to;
  const { call } = to;
  let memory = await store.memory();
  const { message } = query;
  const answer = (text?: string): Promise<unknown> => call("answerCallbackQuery", { callback_query_id: query.id, ...(text && { text }) }).catch(() => null); // too old to answer
  const isOwner = message?.chat.type === "private" && String(message.chat.id) === memory.meta.get("owner");
  const friend = message?.chat.type === "private" && !isOwner ? await store.friend(message.chat.id) : null;
  if (!message || !(isOwner || friend)) return void (await answer(say(memory.settings, "private")));
  if (friend) ({ store, memory } = friend);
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
  if (what === "fr") {
    if (!isOwner) return void (await answer());
    if (id === "new") return void (await Promise.all([answer(), send(here, await invite(store, memory.settings, now))]));
    if (id === "yes" || id === "no") {
      const chat = Number(list);
      const { settings } = memory;
      const done = async (key: "friends.joined" | "knock.refused" | "knock.over" | "invite.full", name = ""): Promise<unknown> =>
        Promise.all([answer(), edit(here, message.message_id, { text: say(settings, key, { name: new Voice(settings).keep(escape(name)), n: MOST_FRIENDS }), photo: null, buttons: [] })]);
      if (id === "yes" && (await store.friends()).length >= MOST_FRIENDS) return void (await done("invite.full"));
      const name = await store.answerKnock(chat);
      if (name === null) return void (await done("knock.over"));
      if (id === "no") return void (await done("knock.refused", name));
      await store.admit(chat, name, now);
      await store.useInvite(now);
      await done("friends.joined", name);
      const friend = await store.friend(chat);
      return void (friend && (await welcome(env, to, friend, now)));
    }
    if (id === "del") await store.dismiss(Number(list));
    const shown = friendsPage(memory.settings, await store.friends(), id === "ask" ? Number(list) : undefined);
    return void (await (id === "del" ? Promise.all([answer(say(memory.settings, "friends.removed")), edit(here, message.message_id, shown)]) : show(shown)));
  }
  if (/^p[lbnd]$/.test(what)) {
    if (!isOwner) return void (await answer());
    if (what === "pl") {
      await pressPlan(store, memory.meta, id, list);
      return void (await show(planPage(await worldOf(env, store, await store.memory(), now, {}), null, id === "ask")));
    }
    const bought = readMark([id, list, at]);
    if (!bought) return void (await answer());
    const { rows, toast } = await pressBought(store, memory.meta, new Voice(memory.settings), what, bought, message.message_id, message.reply_markup?.inline_keyboard ?? [], now);
    return void (await Promise.all([answer(toast ?? undefined), call("editMessageReplyMarkup", { chat_id: message.chat.id, message_id: message.message_id, reply_markup: { inline_keyboard: rows } })]));
  }
  if (what === "or") {
    if (!isOwner) return void (await answer());
    const rows = await ordersOf(env);
    if (!id) return void (await show(ordersPage(memory.settings, rows, memory.meta, now)));
    const pressed = rows && (await pressOrder(store, memory.meta, new Voice(memory.settings), rows, id, list ?? ""));
    if (!pressed) return void (await answer(new Voice(memory.settings).t("orders.unread")));
    if (at === "p") return void (await Promise.all([answer(pressed.toast), edit(here, message.message_id, ordersPage(memory.settings, rows, (await store.memory()).meta, now))]));
    const keyboard = (message.reply_markup?.inline_keyboard ?? []).map((row) => row.map((b) => (b.callback_data === query.data ? pressed.button : b)));
    return void (await Promise.all([answer(pressed.toast), call("editMessageReplyMarkup", { chat_id: message.chat.id, message_id: message.message_id, reply_markup: { inline_keyboard: keyboard } })]));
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
    return { ...blank(memory, now), settings, friend: friend !== null };
  };
  switch (what) {
    case "m": return void (await show(menu(await world())));
    case "l": return void (await show(await page(env, store, memory, id, Number(list) || 0, now)));
    case "c": return void (await show(card(await world(), id, list, at)));
    case "p": return void (await show(prices(await world(), id)));
    case "s": return void (await show(shop(await world(), id, list, at)));
    case "ck": return void (await Promise.all([answer(), send(here, await check(store, here.chat, memory.settings, await published<Shops>(env, "shops"), linkIn(id, [], true).found, !isOwner, now))]));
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

const describe = (language: "en" | "he", all: readonly (typeof ALL_COMMANDS)[number][]): { command: string; description: string }[] => all.map((c) => ({ command: c, description: say({ language }, c) }));

/** Tells Telegram where the bot lives and what it can do. Once for each address, token and list of commands. */
async function register(call: Call, token: string, address: string, meta: Map<string, string>, store: Store): Promise<void> {
  const commands = describe("he", ALL_COMMANDS);
  const owner = meta.get("owner");
  const done = await sha256([address, await sha256(token), JSON.stringify(commands), owner, links.app(DEFAULTS, "cases")].join());
  if (meta.get("registered") === done) return;
  await call("setMyCommands", { commands: describe("he", FRIEND_COMMANDS) });
  await call("setMyCommands", { commands: describe("en", FRIEND_COMMANDS), language_code: "en" });
  if (owner) {
    const scope = { type: "chat", chat_id: Number(owner) };
    await call("setMyCommands", { commands, scope });
    await call("setMyCommands", { commands: describe("en", ALL_COMMANDS), language_code: "en", scope });
  }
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
  const { sent_at, ...news } = JSON.parse(text) as { sent_at: string; events: Event[]; radar: Event[] };
  // A message that was caught on its way may not be played again later.
  if (!(Math.abs(now - Date.parse(sent_at)) < CLOCKS)) return 403;
  const [events, radar] = [sound(news.events), sound(news.radar)];
  const { store } = to;
  const memory = await store.memory();
  const chat = Number(memory.meta.get("owner"));
  const from = memory.meta.get("from");
  if (!chat || !from) return 503;
  const since = from > newsSince(now) ? from : newsSince(now);
  await store.add(events, since);
  const friends = await store.friends();
  const wanted = radarFrom([memory, ...friends.map((f) => f.memory)]);
  if (Number.isFinite(wanted) && radar.length) {
    await store.cancelOldRadar(radar);
    await store.add(extraOffers(radar, wanted, now), newsSince(now));
  }
  await store.follow(radar, since);
  if (await store.due(now)) await deliver(patient(noticing({ ...to, chat }, memory.meta, now), memory.meta, now), await worldOf(env, store, memory, now, {}), Number(memory.meta.get(RADAR)), memory.meta);
  await serve(env, to.call, store, friends, now);
  return 200;
}

const RESTART = 30 * 60_000;
const QUICK = 3 * 60_000;
/** With a key for GitHub: every three minutes a short look at the awaited pages, or, when the monitoring stopped, a whole pass that starts its chain again. The Worker reads no shop itself. */
async function start(env: Env, to: Sender, settings: Settings, meta: Map<string, string>, stopped: boolean, now: number, asks: Ask[] = []): Promise<Asked> {
  // Addresses that passed the test of a host name, and nothing else that anybody wrote.
  const waiting = toPass(asks, now);
  const [workflow, mark, every, body] = stopped ? (["monitor.yml", "started_at", RESTART, { inputs: { planned: "true" } }] as const) : (["quick.yml", "quick_at", QUICK, waiting.length ? { inputs: { asked: waiting.join(" ") } } : {}] as const);
  const key = env.GITHUB_TOKEN?.trim();
  if (!key) return "no key";
  const said = `${mark}_answer`;
  const before = meta.get(said);
  if (now - Number(meta.get(mark) ?? 0) < every) return Number(before ?? 204);
  await to.store.put(mark, String(now));
  const answer = await fetch(`https://api.github.com/repos/Almogma/NT/actions/workflows/${workflow}/dispatches`, {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, accept: "application/vnd.github+json", "user-agent": "tcg-ma-bot", "content-type": "application/json" },
    body: JSON.stringify({ ref: "claude/project-thread-d43y0l", ...body }),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  const status = answer?.status ?? 0;
  if (before !== String(status)) await to.store.put(said, String(status));
  if (answer?.ok) {
    if (meta.has("key_refused")) await to.store.drop("key_refused");
    return status;
  }
  console.error(`GitHub did not start ${workflow}: ${status}`);
  // The key ends after some months, and only the owner can make a new one. Said once for each refusal in a row.
  // A stop has its own words for it.
  if (stopped || ![401, 403].includes(status) || meta.has("key_refused")) return status;
  if (to.resting?.()) return status;
  await to.store.put("key_refused", String(now));
  await to.call("sendMessage", { chat_id: to.chat, text: say(settings, "key.refused") }).catch(async (error: unknown) => {
    if (refused(error)) await to.store.drop("key_refused");
    throw error;
  });
  return status;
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
  const problems: unknown[] = [];
  // What stands in the queue already is sent also when none of this works.
  await register(call, env.TELEGRAM_BOT_TOKEN!, address, memory.meta, store).catch((error: unknown) => problems.push(error));

  // What was published before the bot was first connected is not news.
  const from = memory.meta.get("from") ?? new Date(now).toISOString();
  const since = from > newsSince(now) ? from : newsSince(now);
  try {
    const answer = await news(env, memory.meta.get("outbox_tag"));
    if (answer) {
      const { events } = (await answer.json()) as Outbox;
      await store.add(events, since);
      if (!memory.meta.has("from")) await store.put("from", from);
      await store.put("outbox_tag", answer.headers.get("etag") ?? "");
    }
  } catch (error) {
    problems.push(error);
  }
  const chat = Number(memory.meta.get("owner"));
  if (!chat) return;
  const to = patient(noticing({ call, chat, store }, memory.meta, now), memory.meta, now);
  const friends = await store.friends();
  const radarSince = Number(memory.meta.get(RADAR));
  const wanted = radarFrom([memory, ...friends.map((f) => f.memory)]);
  if (Number.isFinite(wanted) || [memory, ...friends.map((f) => f.memory)].some((m) => m.meta.has(FOLLOWS))) {
    // Only blisters normally reach the main outbox, and never that one closed. A secondary outage must not stop delivery.
    try {
      const extra = await news(env, memory.meta.get("radar_tag"), "one-piece/");
      if (extra) {
        const events = sound(((await extra.json()) as Outbox).events);
        if (Number.isFinite(wanted)) {
          await store.cancelOldRadar(events);
          await store.add(extraOffers(events, wanted, now), newsSince(now));
        }
        await store.follow(events, since);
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
  // Questions about shops may never stand in the way of the news.
  const asks = await store.asks().catch((error: unknown) => (problems.push(error), []));
  // One that fails must not hold back the others.
  for (const step of [
    async () => {
      const seen = await look(to, world.health, memory.meta, now);
      await tell(to, memory.settings, seen, await start(env, to, memory.settings, memory.meta, seen.stopped, now, asks), memory.meta);
    },
    () => deliver(to, world, radarSince, memory.meta),
    () => remind(to, memory, now, (path) => published(env, path)),
    () => tellHeld(env, to, memory, now),
    // Not beside a long message, so that a run stays short.
    async () => { if (!digest && !(slot && world.data.generated_at)) await remindOrders(to, env.ORDERS, memory, now); },
    async () => { if (digest) await daily(to, world, memory.meta.get("digest_day")); },
    // Without the data it waits for the next run.
    async () => { if (slot && world.data.generated_at) await round(to, world, slot, memory.meta.get("round")); },
  ]) await step().catch((error: unknown) => problems.push(error));
  await store.put("ticked_at", String(now));
  await serve(env, call, store, friends, now, true).catch((error: unknown) => problems.push(error));
  if (isTime(asks, Number(memory.meta.get("asks_at") ?? 0), now)) {
    const people = new Map<number, Asker>([[chat, { to, settings: memory.settings, friend: false }]]);
    // Read again, because a pause may have begun in this run.
    for (const f of await store.friends()) if (!f.blocked) people.set(f.chat, { to: patient({ call, chat: f.chat, store: f.store }, f.memory.meta, now), settings: f.memory.settings, friend: true });
    await store.put("asks_at", String(now));
    const shops = await published<Shops>(env, "shops");
    if (shops) await followUp(store, asks, shops, people, now).catch((error: unknown) => problems.push(error));
  }
  for (const p of problems) console.error(p instanceof Error ? p.message : "error");
}

// ---------- Shops' mails ----------

const MAIL_FOR = 3 * 86_400_000;
const isQuiet = ({ quiet }: Settings, now: number): boolean => quiet !== null && covers(quiet, hourIn(now));
/** Mails that came in quiet hours, or that Telegram did not answer to. Each is taken out before it is sent, and nothing of it stays. */
async function tellHeld(env: Env, to: Sender, { meta, settings, marks }: Memory, now: number): Promise<void> {
  const held = [...meta].filter(([key]) => key.startsWith(HELD)).slice(0, 5);
  if (!held.length || isQuiet(settings, now) || to.resting?.()) return;
  const data = await offers(env);
  if (!data) return;
  for (const [key, value] of held) {
    const found = heldMail(value);
    if (!(await to.store.pick(key)) || !found || now - Date.parse(found.mail.at) > MAIL_FOR) continue;
    const message = mailMessage(found.mail, data, settings, marks.muted);
    if (!message) continue;
    try {
      await send(to, message);
    } catch (error) {
      if (refused(error)) await to.store.put(key, value);
      else if (!found.tried) await to.store.put(key, JSON.stringify({ ...found, tried: true } satisfies Held));
      throw error;
    }
  }
}

/** From the script in the owner's Google account, which sends again until it hears 200. A mail is kept only while it waits, and never logged. */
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
  const key = HELD + mail.id;
  try {
    const message = mailMessage(mail, (await offers(env)) ?? NO_DATA, memory.settings, memory.marks.muted);
    if (!message) await store.put("mail_passed", strangerOf(mail));
    else if (isQuiet(memory.settings, now) && !isTest(mail)) {
      if ([...memory.meta.keys()].filter((k) => k.startsWith(HELD)).length >= MOST_HELD) throw new Error("too many mails wait");
      await store.put(key, JSON.stringify({ mail } satisfies Held));
    } else await send(patient({ ...to, chat }, memory.meta, now), message);
    return 200;
  } catch (error) {
    if (error instanceof TelegramError && !refused(error)) {
      // It may have arrived, so the script must not bring it again and again. The clock sends it once more.
      await store.put(key, JSON.stringify({ mail, tried: true } satisfies Held));
      return 200;
    }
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
      const lost = Number(meta.get("owner_failed_at") ?? 0);
      const record = { connected: Boolean(token && meta.get("owner")), last_run_at: last ? new Date(last).toISOString() : null, owner_failed_at: lost ? new Date(lost).toISOString() : null, delivery: { ...(await store.delivery(Date.now())), ...(await store.backlog(Date.now())) } };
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
