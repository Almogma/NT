/** Every minute: read the news, send what the owner asked for, and notice when the monitoring stops. */
import { TelegramError, body, outgoing, type Call } from "./api";
import { matchesTracking } from "./tracking";
import { EXTRA, opening } from "./radar";
import { renderBundle, renderEvent, type Message } from "./render";
import { briefing, roundup, type World } from "./screens";
import { covers, dayIn, decide, hourIn, type Settings } from "./settings";
import type { Row, Store } from "./store";
import type { Event, Health } from "./types";

const HOUR = 3_600_000;
const NEWS_FOR = 3 * 24 * HOUR; // older news is history, as in the monitoring
const TRIES = 10;
const AT_ONCE = 40;
/** More than this at one time becomes one message. Up to it each has its own, with its picture. */
const ONE_BY_ONE = 8;
const DEALS = new Set(["super_hot", "hot_deal", "good_price", "shipmycards_deal"]);

export interface Sender {
  call: Call;
  chat: number;
  store: Store;
}

export async function send({ call, chat }: Sender, message: Message, replyTo?: number): Promise<number> {
  const reply = replyTo ? { reply_parameters: { message_id: replyTo, allow_sending_without_reply: true } } : {};
  const [method, content] = outgoing(message);
  try {
    return (await call<{ message_id: number }>(method, { chat_id: chat, ...content, ...reply })).message_id;
  } catch (error) {
    // A photo that Telegram could not fetch must not hold the news back.
    if (method !== "sendPhoto" || !(error instanceof TelegramError && error.code === 400)) throw error;
    return (await call<{ message_id: number }>("sendMessage", { chat_id: chat, ...body(message), ...reply })).message_id;
  }
}
export async function edit({ call, chat }: Sender, message_id: number, message: Message): Promise<void> {
  const text = (): Promise<unknown> => call("editMessageText", { chat_id: chat, message_id, ...body(message) });
  const caption = (): Promise<unknown> => call("editMessageCaption", { chat_id: chat, message_id, caption: message.text, parse_mode: "HTML", reply_markup: { inline_keyboard: message.buttons } });
  const [first, second] = message.large ? [caption, text] : [text, caption];
  try {
    // An older message may be of the other kind.
    await first().catch((error: unknown) => {
      if (error instanceof TelegramError && /no (?:text|caption) in the message/.test(error.message)) return second();
      throw error;
    });
  } catch (error) {
    if (!(error instanceof TelegramError && /not modified/.test(error.message))) throw error;
  }
}

/** Nothing leaves the queue before Telegram confirmed it. */
export async function deliver(to: Sender, world: World, radarSince = NaN, meta: ReadonlyMap<string, string> = new Map()): Promise<void> {
  const { store } = to;
  const { settings, marks, now } = world;
  const context = { rates: world.data.rates, marks };
  const rows = await store.take(now, AT_ONCE);
  const due: { row: Row; event: Event }[] = [];
  const settled: Parameters<Store["settle"]>[0] = [];
  const quiet: { row: Row; event: Event; because: string }[] = [];
  for (const row of rows) {
    const event = JSON.parse(row.json) as Event;
    // The bot says itself that the monitoring stopped or is back, and it knows first.
    if (event.key === "health:monitoring" || event.category === "digest" || event.tags?.includes("roundup")) {
      settled.push({ id: row.id, status: "skipped", note: "said by the bot itself" });
      continue;
    }
    const kind = Number.isFinite(radarSince) && matchesTracking(event, meta) && opening(event, radarSince, now);
    const extra = event.tags?.includes(EXTRA);
    if (kind && await store.superseded(event)) {
      settled.push({ id: row.id, status: "skipped", note: "superseded" });
      continue;
    }
    if (extra && !kind) {
      settled.push({ id: row.id, status: "skipped", note: "radar off or stale" });
      continue;
    }
    const decision = kind
      ? decide({ ...event, category: kind }, settings, marks, now, true, true)
      : decide(event, settings, marks, now, row.status !== "new");
    if (kind && decision.send === "now") {
      // A bargain keeps its own heading, which says more than that the shop has it again.
      if (!DEALS.has(event.category)) event.category = kind;
      event.tags = [...(event.tags ?? []), "radar"];
    }
    // It waited, and meanwhile the offer closed.
    if (!kind && !extra && decision.send === "now" && event.card?.active && await store.superseded(event)) {
      settled.push({ id: row.id, status: "skipped", note: "superseded" });
      continue;
    }
    if (now - Date.parse(event.at) > NEWS_FOR) settled.push({ id: row.id, status: "dead", note: "too old" });
    else if (decision.send === "later") settled.push({ id: row.id, status: "later", next_at: decision.at });
    else if (extra && decision.send === "no") settled.push({ id: row.id, status: "skipped", note: decision.because });
    else if (decision.send === "no") quiet.push({ row, event, because: decision.because });
    else due.push({ row, event });
  }
  await store.settle(settled, now);

  // News the owner did not ask for still corrects a message that was sent about the same offer.
  for (const { row, event, because } of quiet) {
    const before = event.card && because !== "muted" ? await store.earlier(event.key) : null;
    if (before?.alone && event.card) {
      const first = JSON.parse(before.json) as Event;
      const ended = !event.card.active || event.card.purchase.state === "sold_out";
      try {
        await edit(to, before.message_id, renderEvent({ ...event, category: first.category }, settings, context, ended));
        await store.settle([{ id: row.id, status: "edited" }], now);
        continue;
      } catch (error) {
        if (retry(error)) {
          await store.settle([failed(row, error, now)], now);
          continue;
        }
      }
    }
    await store.settle([{ id: row.id, status: "skipped", note: because }], now);
  }

  due.sort((a, b) => a.event.priority - b.event.priority || a.event.at.localeCompare(b.event.at));
  const single = due.length > ONE_BY_ONE ? due.filter((d) => d.event.critical) : due;
  const together = due.filter((d) => !single.includes(d));
  for (const [i, one] of single.entries()) {
    const before = await store.earlier(one.event.key);
    try {
      const message = renderEvent(one.event, settings, context);
      const remind = one.event.tags?.includes("radar") && meta.has("reminders_since");
      if (remind) message.buttons.push([{ text: settings.language === "he" ? "✅ ראיתי" : "✅ Seen", callback_data: "ack" }]);
      const id = await send(to, message, before?.message_id);
      await store.settle([{ id: one.row.id, status: "sent", message_id: id, alone: true,
        note: remind ? "pending-ack" : null }], now);
    } catch (error) {
      // When Telegram asks for a pause, or does not answer, the others would fail as well.
      const rest = retry(error) ? [...single.slice(i), ...together] : [one];
      await store.settle(rest.map((r) => failed(r.row, error, now, r === one)), now);
      if (rest.length > 1 || retry(error)) return;
    }
  }
  for (let i = 0; i < together.length; i += 10) {
    const part = together.slice(i, i + 10);
    try {
      const id = await send(to, renderBundle(part.map((d) => d.event), settings, context));
      await store.settle(part.map((d) => ({ id: d.row.id, status: "sent" as const, message_id: id })), now);
    } catch (error) {
      await store.settle(together.slice(i).map((r) => failed(r.row, error, now)), now);
      return;
    }
  }
}

/** Telegram refusing one message says nothing of the next. No answer, a pause or a fault of its own does. */
const retry = (error: unknown): boolean => !(error instanceof TelegramError) || error.code === 0 || error.code === 429 || error.code >= 500 || error.code === 401 || error.code === 403;

function failed(row: Row, error: unknown, now: number, counts = true): Parameters<Store["settle"]>[0][number] {
  const note = error instanceof Error ? error.message.slice(0, 200) : "error";
  const wait = error instanceof TelegramError && error.retryAfter ? error.retryAfter * 1000 : Math.min(2 ** row.attempts * 60_000, 6 * HOUR);
  const dead = counts && row.attempts + 1 >= TRIES;
  return { id: row.id, status: dead ? "dead" : "retry", next_at: now + wait, failed: counts, note };
}

/** Once a day, at the owner's hour or in the hours after it if the bot was down. */
export function briefingDue({ digest }: Settings, last: string | undefined, now: number): boolean {
  if (digest === null || last === dayIn(now)) return false;
  const hour = hourIn(now);
  return hour >= digest && hour <= digest + 5;
}
export async function daily(to: Sender, world: World): Promise<void> {
  await send(to, briefing(world));
  await to.store.put("digest_day", dayIn(world.now));
}

/** Hours in Israel. */
export const ROUNDS = [8, 11, 14, 17, 20, 23];
/** The round whose hour this is, or null. The first one after it was turned on comes at once, by day. */
export function roundDue(settings: Settings, last: string | undefined, now: number): string | null {
  const hour = hourIn(now);
  if (!settings.categories.includes("roundup") || (settings.quiet && covers(settings.quiet, hour)) || hour < ROUNDS[0]!) return null;
  const slot = `${dayIn(now)} ${ROUNDS.findLast((h) => h <= hour)}`;
  return last?.startsWith(slot + " ") ? null : slot;
}
/** `last` is the round that was sent and when. What is new is counted from there, or for a day at most. */
export async function round(to: Sender, world: World, slot: string, last: string | undefined): Promise<void> {
  const before = Number(last?.split(" ")[2] ?? 0);
  await send(to, roundup(world, Math.max(before, world.now - 24 * HOUR)));
  await to.store.put("round", `${slot} ${world.now}`);
}

/** Says once that the monitoring stopped, and once that it is back. */
export async function watch(to: Sender, settings: Settings, health: Health | null, meta: Map<string, string>, now: number): Promise<boolean> {
  const last = health?.worker.last_ok_at;
  if (!last) return false;
  const limit = (health.stopped_after_minutes ?? 90) * 60_000;
  const stopped = now - Date.parse(last) > limit;
  const known = meta.get("stopped_since");
  if (stopped === Boolean(known)) return stopped;
  const title = stopped
    ? { en: "The monitoring stopped. New offers will not arrive until it is back.", he: "הניטור נעצר. הצעות חדשות לא יגיעו עד שיחזור." }
    : { en: "The monitoring is back. What was missed is being checked now.", he: "הניטור חזר לפעול. מה שהתפספס נבדק עכשיו." };
  const at = stopped ? last : new Date(now).toISOString();
  if (settings.categories.includes("health")) await send(to, renderEvent({ id: "watch", key: "health:monitor", at, category: "health", priority: 1, title }, settings));
  await (stopped ? to.store.put("stopped_since", last) : to.store.drop("stopped_since"));
  return stopped;
}

export const newsSince = (now: number): string => new Date(now - NEWS_FOR).toISOString();
