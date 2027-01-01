/** Every minute: read the news, send what the owner asked for, and notice when the monitoring stops. */
import { TelegramError, body, outgoing, type Call } from "./api";
import { great, judge as measure } from "./plan";
import { matchesTracking } from "./tracking";
import { EXTRA, opening } from "./radar";
import { renderBundle, renderEvent, type Message } from "./render";
import { briefing, roundup, type World } from "./screens";
import { covers, dayIn, decide, hourIn, type Settings } from "./settings";
import { englishFirst, ONE_PIECE, OPEN, orderable, whole } from "./trust";
import type { Row, Store } from "./store";
import type { Event } from "./types";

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
  /** True while Telegram wants to be left alone. Then nothing is started. */
  resting?: () => boolean;
}

export const PAUSE = "pause";
const MINUTE = 60_000;
/** No answer, a request to wait and a fault of Telegram's own concern whatever comes next, in this run and in the later ones. So nothing more is sent
 * to this chat until the time that Telegram named, or for a time that doubles up to a quarter of an hour. */
export function patient(to: Sender, meta: ReadonlyMap<string, string>, now: number): Sender {
  let [until = 0, times = 0] = (meta.get(PAUSE) ?? "").split(" ").filter(Boolean).map(Number);
  const call: Sender["call"] = async (method, content) => {
    if (until > now) throw new TelegramError(`${method}: Telegram asked to wait`, 429, Math.ceil((until - now) / 1000));
    try {
      const answer = await to.call<never>(method, content);
      if (times) await to.store.drop(PAUSE).then(() => (times = 0), () => null);
      return answer;
    } catch (error) {
      if (error instanceof TelegramError && (error.code === 0 || error.code === 429 || error.code >= 500)) {
        until = now + (error.retryAfter ? error.retryAfter * 1000 : Math.min(2 ** times, 15) * MINUTE);
        times++;
        await to.store.put(PAUSE, `${until} ${times}`).catch(() => null);
      }
      throw error;
    }
  };
  return { ...to, call, resting: () => until > now };
}
/** Telegram said no, so the message did not arrive. Without an answer nobody knows. */
export const refused = (error: unknown): boolean => error instanceof TelegramError && error.code !== 0;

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

/** After this long nobody can say that something is still for sale, unless it was read again. */
const SURE_FOR = 12 * HOUR;
/** Why news that something can be ordered may not hold any more. The published cards are read again just before every sending. */
export function outdated({ at, card }: Pick<Event, "at" | "card">, cards: World["data"]["cards"], now: number): string | null {
  if (!card || !OPEN.has(card.purchase.state)) return null;
  const current = cards.find((c) => c.id === card.id && Date.parse(c.verification.verified_at) >= Date.parse(card.verification.verified_at));
  if (current && !OPEN.has(current.purchase.state)) return "closed since";
  const read = Date.parse((current ?? card).verification.verified_at);
  return now - Date.parse(at) > SURE_FOR && now - read > SURE_FOR ? "not confirmed since" : null;
}

/** What stands under news of a shop was true when it was found. What closed since is taken out, and so is what was not read again for long. */
function current(event: Event, cards: World["data"]["cards"], now: number): Event {
  if (event.card || !event.also?.length) return event;
  const old = now - Date.parse(event.at) > SURE_FOR;
  const also = event.also.filter(({ url }) => {
    const id = /[/]opportunities[?](?:.*&)?id=([^&]+)/.exec(url ?? "")?.[1];
    if (!id) return true;
    const card = cards.find((c) => c.id === decodeURIComponent(id));
    if (!card) return !old;
    const read = Date.parse(card.verification.verified_at);
    return read < Date.parse(event.at) ? !old : orderable(card, now) && !(old && now - read > SURE_FOR);
  });
  return also.length === event.also.length ? event : { ...event, also };
}

const WAITS = new TelegramError("Telegram asked to wait", 429);
type Due = { row: Row; event: Event };
type Settled = Parameters<Store["settle"]>[0][number];
/** The row itself is at fault, and it will be the next time. Anything else that is thrown, such as a fault of the database, passes. */
const damaged = (error: unknown): boolean => error instanceof TypeError || error instanceof SyntaxError || error instanceof RangeError;
const reason = (error: unknown): string => (error instanceof Error ? error.message.slice(0, 200) : "error");
const broken = (row: Row, error: unknown, now: number): Settled => (damaged(error) ? { id: row.id, status: "dead", note: `cannot be read: ${reason(error)}` } : failed({ row }, error, now));

/** Nothing leaves the queue before Telegram confirmed it, and no piece of news can hold back another. */
export async function deliver(to: Sender, world: World, radarSince = NaN, meta: ReadonlyMap<string, string> = new Map()): Promise<void> {
  if (to.resting?.()) return;
  const { store } = to;
  const { settings, marks, now } = world;
  const context = { rates: world.data.rates, marks, plan: world.plan, now };
  const due: Due[] = [];
  const quiet: (Due & { because: string })[] = [];
  /** Null when it goes on to one of the two lists. */
  const judge = async (row: Row): Promise<Settled | null> => {
    const skipped = (note: string): Settled => ({ id: row.id, status: "skipped", note });
    let event = JSON.parse(row.json) as Event;
    const at = Date.parse(event.at);
    if (Number.isNaN(at)) return { id: row.id, status: "dead", note: "cannot be read: no time" };
    if (now - at > NEWS_FOR) return { id: row.id, status: "dead", note: "too old" };
    if (row.attempts >= TRIES) return { id: row.id, status: "dead", note: "broke off each time" };
    // The bot says itself that the monitoring stopped or is back, and it knows first.
    if (event.key === "health:monitoring" || event.category === "digest" || event.tags?.includes("roundup")) return skipped("said by the bot itself");
    if (event.card && !whole(event.card)) return { id: row.id, status: "dead", note: "cannot be read: a part of the card is missing" };
    const kind = Number.isFinite(radarSince) && matchesTracking(event, meta) && opening(event, radarSince, now);
    const extra = event.tags?.includes(EXTRA);
    if (kind && await store.superseded(event)) return skipped("superseded");
    if (extra && !kind) {
      // It may still correct what was said of the offer before.
      quiet.push({ row, event, because: marks.muted.has(event.card?.supplier?.id ?? "") ? "muted" : "radar off or stale" });
      return null;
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
    if (!kind && !extra && decision.send === "now" && event.card?.active && await store.superseded(event)) return skipped("superseded");
    if (decision.send === "now") {
      const late = outdated(event, world.data.cards, now);
      if (late) return skipped(late);
      const before = event.also?.length;
      event = current(event, world.data.cards, now);
      // It was told for what could be ordered there.
      if (before && !event.also?.length && event.key.startsWith("credible:")) return skipped("closed since");
    }
    if (decision.send === "later") return { id: row.id, status: row.status === "unsure" ? "unsure" : "later", next_at: decision.at };
    if (extra && decision.send === "no") return skipped(decision.because);
    if (decision.send === "no") quiet.push({ row, event, because: decision.because });
    else due.push({ row, event });
    return null;
  };
  const settled: Settled[] = [];
  for (const row of await store.take(now, AT_ONCE)) {
    const done = await judge(row).catch((error: unknown) => broken(row, error, now));
    if (done) settled.push(done);
  }
  await store.settle(settled, now);

  // News the owner did not ask for still corrects a message that was sent about the same offer.
  quiet.sort((a, b) => a.event.at.localeCompare(b.event.at));
  for (const { row, event, because } of quiet) {
    let end: Settled = { id: row.id, status: "skipped", note: because };
    try {
      const before = event.card && because !== "muted" ? await store.earlier(event.key) : null;
      if (before?.alone && event.card) {
        const first = JSON.parse(before.json) as Event;
        const ended = !event.card.active || event.card.purchase.state === "sold_out";
        if (await store.overtaken(event)) end.note = "superseded";
        else if (to.resting?.()) end = failed({ row, event }, WAITS, now, false);
        else {
          await edit(to, before.message_id, renderEvent({ ...event, category: first.category }, settings, context, ended));
          end = { id: row.id, status: "edited" };
        }
      }
    } catch (error) {
      if (damaged(error)) end = broken(row, error, now);
      else if (retry(error)) end = failed({ row, event }, error, now, true, true);
    }
    await store.settle([end], now);
  }
  if (to.resting?.()) return void (await store.settle(due.map((d) => failed(d, WAITS, now, false)), now));

  due.sort((a, b) => a.event.priority - b.event.priority || englishFirst(a.event.card, b.event.card) || a.event.at.localeCompare(b.event.at));
  /** A great price by the plan is what the owner waits for, so it never hides inside a long message. */
  const fitting = ({ card, at }: Event): boolean => Boolean(card) && great(measure(card!, world.plan, world.data.rates, Date.parse(at)));
  const single = due.length > ONE_BY_ONE ? due.filter((d) => d.event.critical || fitting(d.event)) : due;
  const together = due.filter((d) => !single.includes(d));
  /** What Telegram has is written down, or it would come again. */
  const keep = (rows: Settled[]): Promise<void> => store.settle(rows, now).catch(() => store.settle(rows, now));
  for (const [i, one] of single.entries()) {
    const remind = one.event.tags?.includes("radar") && meta.has("reminders_since");
    let message: Message;
    let before: Awaited<ReturnType<Store["earlier"]>>;
    try {
      before = await store.earlier(one.event.key);
      message = renderEvent(one.event, settings, context);
      if (remind) message.buttons.push([{ text: settings.language === "he" ? "✅ ראיתי" : "✅ Seen", callback_data: "ack" }]);
    } catch (error) {
      await store.settle([broken(one.row, error, now)], now);
      continue;
    }
    let id: number;
    try {
      id = await send(to, message, before?.message_id);
    } catch (error) {
      // When Telegram asks for a pause, or does not answer, the others would fail as well.
      const rest = retry(error) ? [...single.slice(i), ...together] : [one];
      await store.settle(rest.map((r) => failed(r, error, now, r === one)), now);
      if (retry(error)) return;
      continue;
    }
    await keep([{ id: one.row.id, status: "sent", message_id: id, alone: true, note: remind ? "pending-ack" : null }]);
    // From now on that game's own file is read for what becomes of it.
    if (one.event.game === ONE_PIECE && !meta.has(FOLLOWS)) await store.put(FOLLOWS, "1");
  }
  const readable: Due[] = [];
  for (const one of together) {
    try {
      renderBundle([one.event], settings, context);
      readable.push(one);
    } catch (error) {
      await store.settle([broken(one.row, error, now)], now);
    }
  }
  for (let i = 0; i < readable.length; i += 10) {
    const part = readable.slice(i, i + 10);
    let id: number;
    try {
      id = await send(to, renderBundle(part.map((d) => d.event), settings, context));
    } catch (error) {
      await store.settle(readable.slice(i).map((r) => failed(r, error, now, part.includes(r))), now);
      return;
    }
    await keep(part.map((d) => ({ id: d.row.id, status: "sent" as const, message_id: id })));
  }
}
/** Set when a message about One Piece was sent, whose end is told in that game's own file only. */
export const FOLLOWS = "one_piece_told";

/** Telegram refusing one message says nothing of the next. No answer, a pause or a fault of its own does. */
const retry = (error: unknown): boolean => !(error instanceof TelegramError) || error.code === 0 || error.code === 429 || error.code >= 500 || error.code === 401 || error.code === 403;

/** Without an answer the message may have arrived. It is sent once more, and what is critical twice, and then left: ten copies are worse than a gap.
 * An edit that comes twice changes nothing. */
function failed({ row, event }: { row: Row; event?: Event }, error: unknown, now: number, counts = true, harmless = false): Settled {
  const note = reason(error);
  const wait = error instanceof TelegramError && error.retryAfter ? error.retryAfter * 1000 : Math.min(2 ** row.attempts * 60_000, 6 * HOUR);
  const silent = counts && !harmless && error instanceof TelegramError && error.code === 0;
  const before = row.status === "unsure" || row.status === "sending";
  const tries = row.attempts + Number(counts);
  if (silent && before && tries >= (event?.critical ? 3 : 2)) return { id: row.id, status: "perhaps", failed: true, note: `perhaps delivered: ${note}` };
  const dead = counts && tries >= TRIES;
  return { id: row.id, status: dead ? "dead" : silent || before ? "unsure" : "retry", next_at: now + wait, failed: counts, note };
}

/** What has its own hour is noted before it is sent, so that neither a second run nor a late answer brings it again. Only a refusal gives it back. */
async function once(to: Sender, key: string, before: string | undefined, after: string, message: Message): Promise<void> {
  if (to.resting?.() || !(await to.store.swap(key, before, after))) return;
  try {
    await send(to, message);
  } catch (error) {
    if (refused(error)) await (before === undefined ? to.store.drop(key) : to.store.put(key, before));
    throw error;
  }
}

/** Once a day, at the owner's hour or in the hours after it if the bot was down. */
export function briefingDue({ digest }: Settings, last: string | undefined, now: number): boolean {
  if (digest === null || last === dayIn(now)) return false;
  const hour = hourIn(now);
  return hour >= digest && hour <= digest + 5;
}
export const daily = (to: Sender, world: World, last: string | undefined): Promise<void> => once(to, "digest_day", last, dayIn(world.now), briefing(world));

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
  await once(to, "round", last, `${slot} ${world.now}`, roundup(world, Math.max(before, world.now - 24 * HOUR)));
}

export const newsSince = (now: number): string => new Date(now - NEWS_FOR).toISOString();
