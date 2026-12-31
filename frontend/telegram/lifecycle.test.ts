/** What becomes of a message when something goes wrong: a damaged row, a pause, no answer, news in the wrong order, and each game's own switch on every way. */
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TelegramError, type Call } from "./api";
import { deliver, type Sender } from "./deliver";
import { exampleCard, exampleEvent } from "./examples";
import { gameOf } from "./mail";
import { line, renderBundle, renderCard, renderEvent, renderPage } from "./render";
import { OPEN_FOR_HOURS } from "../src/stock";
import { briefing, COMMANDS, open, roundup, type World } from "./screens";
import { DEFAULTS, decide, type Marks, type Settings } from "./settings";
import { Store } from "./store";
import type { Card, Cards, Event } from "./types";
import { OPEN_FOR, usable } from "./trust";
import { Voice } from "./words";
import schema from "./schema.sql?raw";
import worker, { onEvents, onMail, sha256, tick, type Env } from "./worker";

function database(): D1Database {
  const db = new DatabaseSync(":memory:");
  db.exec(schema);
  const prepare = (sql: string, values: SQLInputValue[] = []): D1PreparedStatement => ({
    bind: (...v) => prepare(sql, v),
    async all<T>() {
      const results = db.prepare(sql).all(...values) as T[];
      return { results, meta: { changes: (db.prepare("SELECT changes() AS n").get() as { n: number }).n } };
    },
    run<T>() { return this.all<T>(); },
    async first<T>() { return ((db.prepare(sql).get(...values) as T | undefined) ?? null); },
  });
  return { prepare, batch: async <T>(all: D1PreparedStatement[]) => { const out: D1Result<T>[] = []; for (const s of all) out.push(await s.all<T>()); return out; } };
}

const NOW = Date.parse("2026-12-24T15:00:00Z"); // 17:00 in Israel
const MIN = 60_000;
const OWNER = 42;
const none: Marks = { followed: new Set(), saved: new Set(), muted: new Set() };
const settings = (more: Partial<Settings> = {}): Settings => ({ ...DEFAULTS, images: false, ...more });
const without = (...off: string[]) => DEFAULTS.categories.filter((c) => !off.includes(c));
const at = (minute: number): string => new Date(NOW + minute * MIN).toISOString();
const offer = (id: string, state = "in_stock", more: Partial<Card> = {}): Card => {
  const card = exampleCard(new Date(NOW));
  return { ...card, id, url: "https://shop.example/p", supplier: { ...card.supplier!, id: "shop", name: "Tom" }, purchase: { ...card.purchase, state }, ...more };
};
const pirate = (id: string, unit: string, state = "in_stock"): Card => offer(id, state, { game: "one-piece", product: { id: "op-15-en", name: "Booster Pack OP-15", code: "OP-15", language: "en", unit } });
const news = (id: string, category = "restock", more: Partial<Event> = {}): Event => ({ id, key: `offer:${id}`, at: at(0), category, priority: 2, tags: ["push", "trusted"], title: { en: `News ${id}`, he: `חדשות ${id}` }, card: offer(`offer:${id}`), changes: [], ...more });
const shop = { ...exampleCard().supplier!, id: "mgh-collectibles", name: "MGH Collectibles", country: "US", credibility: 84, israel: null, usa: "yes", shipmycards: "yes", url: "https://mgh.example/" };
const page = (id: string) => `https://almogma.github.io/NT/one-piece/#/opportunities?id=${encodeURIComponent(id)}`;
/** As it was published on 30 December 2026, when the bot threw it away. */
const MGH: Event = {
  id: "mgh", key: "credible:mgh-collectibles", at: at(0), category: "new_supplier", tags: ["push", "trusted", "one_piece"], priority: 2, ref: "mgh-collectibles", game: "one-piece", card: null, changes: [],
  title: { en: "A shop found credible: MGH Collectibles, 84/100", he: "חנות שנמצאה אמינה: MGH Collectibles, 84/100" }, url: "https://almogma.github.io/NT/one-piece/#/suppliers?id=mgh-collectibles", supplier: shop,
  also: ["EB-05", "OP-14", "OP-15", "OP-16", "OP-17", "OP-18"].map((code) => ({ title: { en: `${code} blister at MGH Collectibles: in stock`, he: `${code} בליסטר ב-MGH Collectibles: במלאי` }, url: page(`offer:mgh-collectibles/${code}`) })),
};
const data: Cards = { version: 1, generated_at: at(0), rates: { USD: 3 }, cards: [], suppliers: [{ ...shop, id: "shop", name: "Tom", url: "https://shop.example/" }], products: [], releases: [] };
const world = (more: Partial<World> = {}): World => ({ data, settings: settings(), marks: none, health: null, recent: [], delivery: { sent: 0, waiting: 0, failed: 0 }, now: NOW, ...more });

let calls: { method: string; body: Record<string, any> }[];
/** Every call that reached Telegram, also those it did not answer. */
let reached: string[];
let fail: (method: string, body: Record<string, any>) => TelegramError | null;
const call: Call = async <T>(method: string, body: object) => {
  reached.push(method);
  const error = fail(method, body);
  if (error) throw error;
  calls.push({ method, body });
  return { message_id: 100 + calls.length } as T;
};
const late = () => new TelegramError("sendMessage: no answer (TimeoutError)", 0);
let files: Record<string, unknown>;
let env: Env;
let store: Store;
let to: Sender;
let tag = 0;
beforeEach(async () => {
  calls = [];
  reached = [];
  fail = () => null;
  files = { cards: data, outbox: { version: 1, events: [] }, health: { worker: { status: "ok", last_ok_at: at(0), next_at: null }, stopped_after_minutes: 1e6 } };
  env = { DB: database(), DATA: "https://data.example", ADDRESS: "https://bot.example/telegram", TELEGRAM_BOT_TOKEN: "1:secret" };
  store = new Store(env.DB);
  to = { call, chat: OWNER, store };
  await store.put("owner", String(OWNER));
  await store.put("from", "2026-01-01");
  await choose({ categories: without("roundup") });
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const file = files[/\/((?:one-piece\/)?\w+)\.json$/.exec(url)?.[1] ?? ""];
    return file ? Response.json(file, { headers: { etag: `"${tag++}"` } }) : new Response(null, { status: 404 });
  }));
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const choose = (more: Partial<Settings>) => store.put("settings", JSON.stringify(settings(more)));
const run = (minute: number) => tick(env, env.ADDRESS, NOW + minute * MIN, call);
const publish = (...events: unknown[]) => { files.outbox = { version: 1, events }; };
const pirates = (...events: unknown[]) => { files["one-piece/outbox"] = { version: 1, events }; };
const sends = () => reached.filter((m) => m.startsWith("send")).length;
const rows = async () => Object.fromEntries((await env.DB.prepare("SELECT id, status, note, attempts FROM events").all<{ id: string; status: string; note: string | null; attempts: number }>()).results.map((r) => [r.id, r]));
const status = async () => Object.fromEntries(Object.entries(await rows()).map(([id, r]) => [id, r.status]));
const plain = (text: string) => text.replace(/<[^>]*>|[\u2066-\u2069\u200F]/g, "");
const health = async (minute: number) => {
  vi.spyOn(Date, "now").mockReturnValue(NOW + minute * MIN);
  const { delivery } = (await (await worker.fetch(new Request("https://bot.example/health"), env)).json()) as { delivery: Record<string, number | null> };
  vi.mocked(Date.now).mockRestore();
  return delivery;
};

// ---------- One Piece ----------

test("a shop that is found credible is told with every blister that is open at it, unless One Piece is off", async () => {
  await deliverAll([MGH], settings({ language: "en" }));
  expect(calls).toHaveLength(1);
  const text = plain(calls[0]!.body.text);
  for (const code of ["EB-05", "OP-14", "OP-15", "OP-16", "OP-17", "OP-18"]) expect(text).toContain(`${code} blister at MGH`);
  expect(text).toContain("One Piece");
  expect(JSON.stringify(calls[0]!.body.reply_markup)).toContain("/NT/one-piece/#/suppliers?id=mgh");
  const at = (event: Event, s = settings()) => decide(event, s, none, NOW).send;
  expect(at(MGH, settings({ categories: without("one_piece") }))).toBe("no");
  // Without a name of what is open there it is no news, and neither is what the monitoring did not mark.
  expect([at({ ...MGH, also: [] }), at({ ...MGH, tags: ["trusted"] }), at({ ...MGH, category: "update" })]).toEqual(["no", "no", "no"]);
  expect(at({ ...MGH, key: "rest", category: "update", supplier: null })).toBe("now");
});
async function deliverAll(events: Event[], s = settings(), more: Partial<World> = {}, radar = NaN) {
  await store.add(events, "");
  await deliver(to, world({ settings: s, ...more }), radar);
}

test("what the monitoring marked and no switch let through is counted for whoever watches", async () => {
  await deliverAll([news("box", "restock", { game: "one-piece", card: pirate("offer:box", "booster_box") }), news("quiet", "price_rise", { tags: [] }), news("good")]);
  expect(await status()).toEqual({ box: "skipped", quiet: "skipped", good: "sent" });
  expect(await health(1)).toMatchObject({ skipped_push: 1, sent: 1, failed: 0 });
  expect((await health(3 * 1440)).skipped_push).toBe(0);
});

test("the One Piece switch holds on every way, also for the radar", async () => {
  const s = settings({ categories: without("one_piece") });
  const move = [{ field: "state", before: "sold_out", after: "in_stock" }];
  const one = (unit: string, tags: string[]) => news(unit, "restock", { game: "one-piece", tags, card: pirate(`offer:${unit}`, unit), changes: move });
  const both = [one("blister", ["push", "trusted"]), one("booster_box", ["trusted", "radar-only"]), news("naruto", "restock", { changes: move })];
  await deliverAll(both, s, {}, NOW - 1000);
  expect(await status()).toEqual({ blister: "skipped", booster_box: "skipped", naruto: "sent" });
  env.DB = database();
  store = new Store(env.DB);
  to = { ...to, store };
  await deliverAll(both, settings(), {}, NOW - 1000);
  expect(await status()).toEqual({ blister: "sent", booster_box: "sent", naruto: "sent" });
  const cards = both.map((e) => e.card!);
  const lists = (s: Settings, radar = false) => { const w = world({ settings: s, recent: [...both, MGH], data: { ...data, cards }, radar }); return plain([roundup(w, 0).text, briefing(w).text, open(w, "restocks")!.text].join()); };
  expect(lists(s, true)).not.toMatch(/OP-15|MGH/);
  expect(lists(settings())).toMatch(/MGH/);
});

test("the briefing leaves out what came for somebody else's radar", () => {
  const box = news("box", "restock", { game: "one-piece", tags: ["trusted", "radar-only"], card: pirate("offer:box", "booster_box") });
  const text = (radar: boolean) => plain(briefing(world({ recent: [box], radar })).text);
  expect(text(false)).not.toContain("OP-15");
  expect(text(true)).toContain("OP-15");
});

test("a One Piece message is corrected when its offer closes, by the radar or without it", async () => {
  const told = news("open", "new_preorder", { game: "one-piece", card: pirate("offer:open", "premium", "preorder") });
  const closed = { ...told, id: "closed", at: at(5), category: "sold_out", tags: ["trusted"], card: { ...pirate("offer:open", "premium", "sold_out"), active: false } };
  const stranger = { ...closed, id: "other", key: "offer:never-told" };
  publish(told);
  pirates({ ...told, tags: ["push"] });
  await run(1);
  expect(sends()).toBe(1);
  pirates(told, closed, stranger);
  await run(6);
  expect(await status()).toEqual({ open: "sent", closed: "edited" });
  expect(plain(calls.at(-1)!.body.text)).toContain("אי אפשר להזמין יותר");
  expect(calls.at(-1)!.method).toBe("editMessageText");
  await run(7);
  expect(calls.filter((c) => c.method.startsWith("edit"))).toHaveLength(1);
});

test("the same goes for a box that the radar told, also when the radar was turned off since", async () => {
  await store.put("radar_since", String(NOW - 1000));
  const card = pirate("offer:box", "booster_box");
  const told = news("box", "restock", { game: "one-piece", tags: ["trusted"], card, changes: [{ field: "state", before: "sold_out", after: "in_stock" }] });
  pirates(told);
  await run(0);
  expect(sends()).toBe(1);
  await store.drop("radar_since");
  pirates(told, { ...told, id: "gone", at: at(5), category: "sold_out", card: { ...card, active: false, purchase: { ...card.purchase, state: "sold_out" } }, changes: [] });
  await run(6);
  expect(await status()).toEqual({ box: "sent", gone: "edited" });
});

// ---------- The queue ----------

test.each(["purchase", "product", "price", "shipping", "verification"])("a card without its %s cannot hold back the rest", async (part) => {
  const bad = news("bad", "restock", { at: at(-1) });
  delete (bad.card as unknown as Record<string, unknown>)[part];
  publish(bad, null, { id: "nameless" }, news("good1"), news("good2"));
  await run(0);
  expect(await status()).toEqual({ bad: "dead", good1: "sent", good2: "sent" });
  expect((await rows()).bad!.note).toContain("cannot be read");
  expect(await health(1)).toMatchObject({ failed: 1, oldest_waiting_minutes: null });
  // The lists read the same news.
  await choose({ digest: 18 });
  await run(60);
  expect(calls.some((c) => c.body.text?.includes("התקציר היומי"))).toBe(true);
});

test("neither can a row that is no JSON, nor one that breaks when it is written", async () => {
  await store.add([news("bad"), news("odd", "restock", { priority: 1, changes: [null] as never }), news("good")], "");
  await env.DB.prepare("UPDATE events SET json = '{' WHERE id = 'bad'").run();
  await deliver(to, world());
  expect(await status()).toEqual({ bad: "dead", odd: "dead", good: "sent" });
  await store.cancelOldRadar([news("x", "sold_out", { card: { ...offer("x"), active: false } })]);
  expect(await store.since("")).toHaveLength(2);
});

test("a published offer that cannot be read leaves the lists as they are", async () => {
  const broken = { ...offer("offer:broken"), purchase: undefined };
  files.cards = { ...data, cards: [broken, offer("offer:fine")] };
  publish(news("fine"));
  await choose({ digest: 17 });
  await run(0);
  expect(await status()).toEqual({ fine: "sent" });
  expect(calls.some((c) => c.body.text?.includes("התקציר היומי"))).toBe(true);
});

test("news that is too old leaves the queue before anything else is asked of it", async () => {
  const bad = news("bad", "restock", { card: {} as Card });
  await store.add([bad], "");
  await deliver(to, world({ now: NOW + 4 * 1440 * MIN }));
  expect((await rows()).bad).toMatchObject({ status: "dead", note: "too old" });
});

test("a file that cannot be read does not hold back what is in the queue", async () => {
  await store.add([news("waits")], "");
  files.outbox = { version: 1 };
  await run(0);
  expect(await status()).toEqual({ waits: "sent" });
});

test("a run that breaks off each time gives way to the others, and ends", async () => {
  await store.add(Array.from({ length: 40 }, (_, i) => news(`bad${i}`, "restock", { at: at(-10) })), "");
  await store.take(NOW, 40);
  await store.add([news("good")], "");
  expect((await store.take(NOW + 11 * MIN, 1)).map((r) => r.id)).toEqual(["good"]);
  for (let i = 1; i <= 10; i++) await store.take(NOW + i * 11 * MIN, 41);
  await deliver(to, world({ now: NOW + 200 * MIN }));
  expect(Object.values(await status()).filter((s) => s === "dead").length).toBeGreaterThanOrEqual(40);
  expect(sends()).toBe(0);
});

test("the age of the oldest news that waits is shown, and news that is held on purpose is not late", async () => {
  const oldest = async (minute: number) => (await health(minute)).oldest_waiting_minutes;
  expect(await oldest(0)).toBeNull();
  await store.add([news("a"), news("b", "restock", { at: at(10) })], "");
  expect([await oldest(16), await oldest(5)]).toEqual([16, 5]);
  await store.take(NOW + 16 * MIN, 9);
  expect(await oldest(17)).toBe(17);
  env.DB = database();
  store = new Store(env.DB);
  await store.add([news("held")], "");
  await deliver({ ...to, store }, world({ settings: settings({ quiet: { from: 16, to: 8 } }) }));
  expect(await status()).toEqual({ held: "later" });
  expect(await oldest(60)).toBeNull();
  // Israel, 08:00 of the next day.
  expect(await oldest(15 * 60 + 3)).toBe(3);
});

test("a burst loses nothing, and what is critical comes in the first run", async () => {
  const many = Array.from({ length: 200 }, (_, i) => news(`n${i}`, "restock", { at: at(-1) }));
  publish(...many, news("urgent", "super_hot", { critical: true, priority: 1 }));
  await run(0);
  expect((await status()).urgent).toBe("sent");
  for (let m = 1; m < 8; m++) await run(m);
  expect(new Set(Object.values(await status()))).toEqual(new Set(["sent"]));
});

test("news that comes twice or in the wrong order is told once, and never turns a newer message back", async () => {
  const opened = news("opened", "restock", { key: "k", card: offer("offer:k") });
  const unsure = news("unsure", "update", { key: "k", tags: [], at: at(1), card: offer("offer:k", "unknown") });
  publish(unsure);
  await run(1);
  publish(unsure, opened, opened);
  await run(2);
  expect(sends()).toBe(0);
  const again = news("again", "restock", { key: "k", at: at(10), card: offer("offer:k") });
  publish(unsure, opened, again);
  await run(10);
  expect(sends()).toBe(1);
  const lateNews = news("late", "sold_out", { key: "k", tags: [], at: at(5), card: { ...offer("offer:k", "sold_out"), active: false } });
  publish(again, lateNews);
  await run(11);
  expect((await rows()).late).toMatchObject({ status: "skipped", note: "superseded" });
  expect(calls.filter((c) => c.method.startsWith("edit"))).toHaveLength(0);
});

test("what stands under news that waited is looked at again", async () => {
  const card = (code: string, state: string, minute: number): Card => { const c = pirate(`offer:mgh-collectibles/${code}`, "blister", state); return { ...c, active: state !== "sold_out", verification: { ...c.verification, verified_at: at(minute) } }; };
  const cards = [card("EB-05", "sold_out", 30), card("OP-14", "in_stock", 30)];
  await deliverAll([MGH], settings({ language: "en" }), { now: NOW + 40 * MIN, data: { ...data, cards } });
  expect(calls[0]!.body.text).not.toContain("EB-05");
  expect(calls[0]!.body.text.match(/• /g)).toHaveLength(5);
  // Half a day later only what was read again counts.
  const day = 13 * 60;
  await deliverAll([{ ...MGH, id: "second" }], settings({ language: "en" }), { now: NOW + day * MIN, data: { ...data, cards: [cards[0]!, card("OP-14", "in_stock", day - 5)] } });
  expect(calls[1]!.body.text.match(/• /g)).toHaveLength(1);
  await deliverAll([{ ...MGH, id: "third" }], settings(), { now: NOW + day * MIN });
  expect((await rows()).third).toMatchObject({ status: "skipped", note: "closed since" });
});

// ---------- Telegram does not take it ----------

test("without an answer news is sent twice at most, critical news three times, and it is said that it may have arrived", async () => {
  fail = (method) => (method.startsWith("send") ? late() : null);
  await store.add([news("a")], "");
  for (let m = 0; m < 600; m++) if (await store.due(NOW + m * MIN)) await run(m);
  expect(sends()).toBe(2);
  expect((await rows()).a).toMatchObject({ status: "perhaps", note: expect.stringContaining("perhaps delivered") });
  expect(await health(600)).toMatchObject({ failed: 0, unconfirmed: 1, waiting: 0 });
  reached = [];
  await store.add([news("b", "super_hot", { critical: true, at: at(600) })], "");
  for (let m = 600; m < 1300; m++) if (await store.due(NOW + m * MIN)) await run(m);
  expect(sends()).toBe(3);
});

test("a definite fault is still tried ten times", async () => {
  fail = (method) => (method.startsWith("send") ? new TelegramError("sendMessage: 502", 502) : null);
  await store.add([news("a")], "");
  for (let m = 0; m < 900; m++) if (await store.due(NOW + m * MIN)) await run(m);
  expect([sends(), (await status()).a]).toEqual([10, "dead"]);
});

test("a pause that Telegram asks for is kept by everything that comes after it", async () => {
  fail = (method) => (method.startsWith("send") ? new TelegramError("sendMessage: 429", 429, 3600) : null);
  await choose({ digest: 17 }); // with the round-up
  publish(news("a"));
  await run(0);
  publish(news("a"), news("b", "restock", { at: at(1) }));
  files.health = { worker: { status: "ok", last_ok_at: at(-500), next_at: null } };
  for (let m = 1; m < 60; m++) await run(m);
  expect(sends()).toBe(1);
  expect(await bring(news("c", "restock", { at: at(30) }), 30)).toBe(200);
  expect(sends()).toBe(1);
  fail = () => null;
  await run(61);
  expect(await status()).toEqual({ a: "sent", b: "sent", c: "sent" });
  const said = calls.filter((c) => c.method === "sendMessage").map((c) => plain(c.body.text));
  for (const once of ["הניטור נעצר", "התקציר היומי", "סיכום ·"]) expect(said.filter((t) => t.includes(once)), once).toHaveLength(1);
  expect((await store.memory()).meta.has("pause")).toBe(false);
});
async function bring(event: Event, minute: number): Promise<number> {
  const body = JSON.stringify({ sent_at: at(minute), events: [event], radar: [] });
  const sign = async (key: BufferSource, text: string): Promise<ArrayBuffer> => crypto.subtle.sign("HMAC", await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]), new TextEncoder().encode(text));
  const signature = Array.from(new Uint8Array(await sign(await sign(new TextEncoder().encode("1:secret"), "tcg-ma event"), body)), (b) => b.toString(16).padStart(2, "0")).join("");
  return onEvents(env, { call, store }, "1:secret", new Request("https://bot.example/event", { method: "POST", body, headers: { "x-signature": signature } }), NOW + minute * MIN);
}

test("a round-up, a briefing and a notice that Telegram answers late do not come each minute", async () => {
  await choose({});
  fail = (method) => (method.startsWith("send") ? late() : null);
  for (let m = 0; m < 60; m++) await run(m);
  expect(sends()).toBe(1);
  await choose({ digest: 18, categories: without("roundup") });
  reached = [];
  for (let m = 60; m < 120; m++) await run(m);
  expect(sends()).toBe(1);
  await choose({ categories: without("roundup") });
  files.health = { worker: { status: "ok", last_ok_at: at(-500), next_at: null } };
  reached = [];
  for (let m = 120; m < 300; m++) await run(m);
  // It has no next one, so it is sent once more.
  expect(sends()).toBe(2);
});

test("a round-up that was refused comes when Telegram takes it again, and two runs bring one", async () => {
  await choose({});
  fail = (method) => (method.startsWith("send") ? new TelegramError("sendMessage: 502", 502) : null);
  await run(0);
  fail = () => null;
  calls = [];
  await Promise.all([run(2), run(2)]);
  expect(calls.filter((c) => c.method === "sendMessage")).toHaveLength(1);
});

// ---------- What a message says ----------

test("a price above the reference is always said, and one far above it with a mark", () => {
  const said = (premium: number | null, detail: Settings["detail"] = "normal") => {
    const card = offer("offer:p", "preorder", { price: { ...exampleCard().price, premium } });
    const s = settings({ language: "en", detail });
    return [renderEvent(news("p", "new_preorder", { card }), s), renderCard(card, s), renderPage(card, s, {}, ""), renderBundle([news("p", "restock", { card })], s)].map((m) => plain(m.text));
  };
  for (const detail of ["short", "normal", "full"] as const) for (const text of said(171, detail)) expect(text).toContain("🔴 171% above our estimate");
  for (const text of said(29)) {
    expect(text).toContain("29% above our estimate");
    expect(text).not.toContain("🔴");
  }
  for (const text of said(null)) expect(text).not.toMatch(/🎯|🔴/);
});

test("payment, allocation and the time of the reading stand in one short line, and nothing is assumed", () => {
  const last = (more: Partial<Card["purchase"]>, tags = ["push"], active = true) => {
    const card = offer("offer:f", "preorder");
    return plain(renderEvent(news("f", "new_preorder", { tags, card: { ...card, purchase: { ...card.purchase, ...more } } }), settings({ language: "en" }), {}, !active).text).split("\n").at(-1);
  };
  const unknown = { level: "unknown", confidence: null };
  expect(last({ paypal: true, allocation: unknown })).toBe("💳 PayPal ✅ · 🕐 24/12, 17:00");
  expect(last({ paypal: null, allocation: null })).toBe("💳 PayPal ❔ · 🕐 24/12, 17:00");
  expect(last({ paypal: undefined as never, allocation: undefined as never })).toBe("💳 PayPal ❔ · 🕐 24/12, 17:00");
  expect(last({ paypal: false, allocation: { level: "low", confidence: 20 } })).toBe("💳 PayPal ❌ · 📊 Allocation: Low · 🕐 24/12, 17:00");
  expect(last({ paypal: true, state: "in_stock" }, ["push", "radar"])).toBe("💳 PayPal ✅ · 📡 24/12, 17:00");
  expect(last({ paypal: true }, ["push"], false)).toBe("🕐 24/12, 17:00");
});

test("a list that is too long says how much is left, and where", () => {
  const also = (n: number) => Array.from({ length: n }, (_, i) => ({ title: { en: `Offer ${i}`, he: `הצעה ${i}` }, url: `https://almogma.github.io/NT/#/opportunities?id=${"x".repeat(60)}${i}` }));
  const text = (n: number, more: Partial<Event> = {}) => renderEvent({ ...news("r", "update", { card: null, also: also(n) }), ...more }, settings({ language: "en" })).text;
  const list = text(94, { key: "rest" });
  const named = list.match(/• /g)!.length;
  expect(named).toBeGreaterThan(8);
  expect(list).toContain(`<a href="https://almogma.github.io/NT/#/changes">and ${94 - named} more</a>`);
  expect(list).not.toContain("More from this shop");
  expect(list.length).toBeLessThan(4000);
  expect(text(12, { game: "one-piece" })).toContain(`NT/one-piece/#/changes">and 4 more`);
  expect(text(8)).not.toContain("and ");
});

test("values from the monitoring's own lists cannot add markup either", () => {
  const evil = `</b><a href="https://evil.example">X</a><script>&`;
  const base = exampleCard(new Date(NOW));
  const card = offer("offer:x", evil, { tier: evil, product: { ...base.product, unit: evil, language: evil }, price: { ...base.price, currency: evil }, purchase: { ...base.purchase, state: evil, allocation: { level: evil, confidence: 1 } } });
  for (const language of ["he", "en"] as const) for (const detail of ["normal", "full"] as const) {
    const s = settings({ language, detail });
    const event = news("x", evil, { card, changes: ["price", "state", "tier", evil].map((field) => ({ field, before: evil, after: evil })) });
    for (const { text } of [renderEvent(event, s), renderEvent({ ...event, card: null }, s), renderCard(card, s), renderPage(card, s, {}, ""), renderBundle([event], s)]) expect(text).not.toMatch(/<script>|<a href="https:\/\/evil/);
  }
});

// ---------- Shops' mails ----------

const post = (id: string, subject: string, minute = 0) => onMail(env, { call, store }, new Request("https://bot.example/mail", { method: "POST", headers: { authorization: "Bearer k" }, body: JSON.stringify({ id, from: "Tom <a@shop.example>", subject, at: at(minute) }) }), NOW + minute * MIN);

test("a mail about another game, or a part of One Piece that nobody asked for, is not told", async () => {
  const games = { "One Piece OP-15 booster boxes back in stock": null, "Pokemon Prismatic Evolutions now available": null, "Naruto Kayou boxes in stock": null, "OP-15 sleeved blister available": "one-piece", "One Piece 4th Anniversary Set is back": "one-piece", "NT-01 is back in stock": "naruto", "Naruto and Pokémon restock": "naruto", "Back in stock": "unsaid" };
  for (const [subject, game] of Object.entries(games)) expect(gameOf(subject), subject).toBe(game);
  await store.put("mail_key", await sha256("k"));
  for (const [i, subject] of Object.keys(games).entries()) expect(await post(`m${i}`, subject)).toBe(200);
  expect(calls).toHaveLength(5);
});

test("a mail listens to the switches of both games", async () => {
  await store.put("mail_key", await sha256("k"));
  const told = async (categories: Settings["categories"], id: string, subject: string) => { calls = []; await choose({ categories }); await post(id, subject); return calls.length; };
  expect(await told([], "a", "NT-01 is back in stock")).toBe(0);
  expect(await told(without("one_piece"), "b", "One Piece blister back in stock")).toBe(0);
  expect(await told(["one_piece"], "c", "One Piece blister back in stock")).toBe(1);
  expect(await told(["one_piece"], "d", "NT-01 is back in stock")).toBe(0);
  expect(await told(["news"], "e", "A word about Naruto")).toBe(1);
});

test("a mail shows our own last reading, and does not say again what we read as closed after it", async () => {
  await store.put("mail_key", await sha256("k"));
  await choose({ language: "en" });
  const read = (minute: number) => { const card = offer("offer:z", "sold_out"); files.cards = { ...data, cards: [{ ...card, verification: { ...card.verification, verified_at: at(minute) } }] }; };
  read(-30);
  await post("a", "NT-01 is back in stock");
  expect(plain(calls[0]!.body.text)).toContain("Our last reading: Sold out, 24/12, 16:30");
  read(2);
  await post("b", "NT-01 is back in stock");
  expect(calls).toHaveLength(1);
});

test("a mail of the night comes in the morning, once, and nothing of it stays", async () => {
  await store.put("mail_key", await sha256("k"));
  await choose({ quiet: { from: 16, to: 8 }, categories: without("roundup") });
  expect([await post("a", "NT-01 is back in stock"), await post("a", "NT-01 is back in stock")]).toEqual([200, 200]);
  await run(60);
  expect(calls.filter((c) => c.method === "sendMessage")).toHaveLength(0);
  await run(15 * 60 + 1);
  await run(15 * 60 + 2);
  expect(calls.filter((c) => c.method === "sendMessage")).toHaveLength(1);
  expect([...(await store.memory()).meta.values()].join()).not.toContain("back in stock");
});

test("a mail that Telegram answers late is sent twice at most", async () => {
  await store.put("mail_key", await sha256("k"));
  fail = (method) => (method.startsWith("send") ? late() : null);
  for (const m of [0, 1, 2]) expect(await post("a", "NT-01 is back in stock", m)).toBe(200);
  for (let m = 3; m < 60; m++) await run(m);
  expect(sends()).toBe(2);
  expect([...(await store.memory()).meta.keys()].filter((k) => k.startsWith("mail_held"))).toEqual([]);
});

test("the new version reads a queue that the old one left", async () => {
  await store.add(["new", "later", "retry", "sending", "sent"].map((s) => news(s, "restock", { key: s, card: offer(s) })), "");
  for (const s of ["later", "retry", "sending", "sent"]) await env.DB.prepare("UPDATE events SET status = ?, note = 'new', attempts = ? WHERE id = ?").bind(s, s === "retry" ? 1 : 0, s).run();
  await deliver(to, world());
  expect(await status()).toEqual({ new: "sent", later: "sent", retry: "sent", sending: "sent", sent: "sent" });
  expect(sends()).toBe(4);
  expect(exampleEvent("restock").card).toBeTruthy();
});

// ---------- What was read long ago ----------

const readAt = (card: Card, hours: number): Card => ({ ...card, verification: { ...card.verification, verified_at: new Date(NOW - hours * 60 * MIN).toISOString() } });

test("an offer that was read more than a day ago is in no list of what can be ordered, as on the site", () => {
  expect(OPEN_FOR).toBe(OPEN_FOR_HOURS * 60 * MIN);
  const names = COMMANDS.filter((c) => c !== "help");
  const pages = (hours: number) => {
    const cards = [readAt(offer("offer:a"), hours), readAt(pirate("offer:b", "blister"), hours)];
    const w = world({ data: { ...data, cards }, recent: cards.map((card) => news(card.id, "restock", { card })), settings: settings({ language: "en" }), marks: { ...none, followed: new Set(["offer:a"]) } });
    return names.map((c) => [c, open(w, c)!.text]).concat([["roundup", roundup(w, 0).text], ["briefing", briefing(w).text]]);
  };
  expect(pages(23).filter(([, text]) => text!.includes("Tom")).map(([c]) => c)).toEqual(expect.arrayContaining(["restocks", "briefing"]));
  for (const [name, text] of pages(24 * 7)) expect(text, name).not.toMatch(/In stock|open for orders|Pre-order open/i);
  expect(pages(24 * 7).map(([, text]) => text).join()).toContain("not read for a day");
});

test("the page of an offer read a week ago says that it was open, and when that was", () => {
  for (const [language, was, is] of [["en", "Was open, last read", "In stock"], ["he", "היה פתוח, נקרא לאחרונה", "במלאי"]] as const) {
    const s = settings({ language });
    const show = (hours: number) => plain([renderPage(readAt(offer("a"), hours), s, { now: NOW }, "").text, line(new Voice(s, {}, NOW), readAt(offer("a"), hours))].join());
    expect(show(24 * 7)).toContain(was);
    expect(show(24 * 7)).not.toContain(is);
    expect(show(23)).toContain(is);
    expect(show(23)).not.toContain(was);
  }
});

test("news that waited keeps what was true when it was found", () => {
  const card = offer("a");
  expect(usable(news("a", "restock", { card }))).toBe(true);
  expect(usable(news("a", "restock", { card: readAt(card, 25) }))).toBe(false);
});

test("a deposit is called one in every line of a list", () => {
  const card = offer("a");
  const paid = (kind: string) => ({ ...card, price: { ...card.price, kind } });
  for (const [language, said] of [["en", /deposit/i], ["he", /מקדמה/]] as const) {
    const v = new Voice(settings({ language }), {}, NOW);
    expect(line(v, paid("deposit"))).toMatch(said);
    expect(line(v, paid("full"))).not.toMatch(said);
  }
});

test("our own cards pass beside another maker's, and a shop's birthday is no anniversary set", () => {
  const games = {
    "Naruto Kayou boxes and Bandai NT-01 available": "naruto", "NT-01 in stock, Kayou too": "naruto", "Naruto Kayou tier 3 in stock": null,
    "Shop anniversary: One Piece OP-15 boxes -10%": null, "Our 5th anniversary! One Piece OP-15": null, "Anniversary sale: One Piece OP-15": null, "Anniversaire du magasin : One Piece OP-15": null, "Aniversario de la tienda: One Piece OP-15": null, "Happy Anniversary! One Piece OP-15": null,
    "One Piece 4th Anniversary Set": "one-piece", "Shop the 4th Anniversary Set, One Piece": "one-piece", "One Piece 4th Anniversary back in stock": "one-piece", "ワンピース 4周年 セット": "one-piece", "Shop anniversary: One Piece blisters -10%": "one-piece",
  };
  for (const [subject, game] of Object.entries(games)) expect(gameOf(subject), subject).toBe(game);
});

test("a clock of the monitoring that is ahead is told once, and so is its return", async () => {
  const said = async (minute: number) => {
    calls = [];
    await tick(env, env.ADDRESS, NOW + minute * MIN, call);
    return calls.filter((c) => c.method === "sendMessage").map((c) => c.body.text as string).join();
  };
  const state = (whole: number, quick: number) => ({ worker: { status: "ok", last_ok_at: at(whole), next_at: null }, stopped_after_minutes: 90, quick_ok_at: at(quick) });
  files.health = state(0, 0);
  expect(await said(1)).toBe("");
  files.health = state(300, 0);
  expect(await said(2)).toContain("השעון של הניטור מקדים");
  expect(await said(3)).toBe("");
  files.health = state(5, 14);
  expect(await said(5)).toContain("שוב נכון");
  expect(await said(6)).toBe("");
  // A time that is ahead can no longer hide a stop.
  files.health = state(5, 5);
  expect(await said(96)).toContain("הניטור נעצר");
});
