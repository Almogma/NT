import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TelegramError, body, caller, type Call } from "./api";
import { CATEGORY_IDS, MODES } from "./categories";
import { deliver, outdated, edit, roundDue, send, type Sender } from "./deliver";
import { exampleCard, exampleEvent } from "./examples";
import { PICTURES } from "./pictures";
import { hash, headline, line, picture, renderBundle, renderCard, renderEvent, renderPage, web } from "./render";
import { COMMANDS, briefing, offerList, open, press, prices, roundup, settingsPage, type World } from "./screens";
import { DEFAULTS, decide, decode, encode, modeOf, nextHour, type Marks, type Settings } from "./settings";
import { Store } from "./store";
import type { Card, Cards, Event } from "./types";
import schema from "./schema.sql?raw";
import { Voice } from "./words";
import { mailMessage, shopOf } from "./mail";
import worker, { onEvents, onMail, onMessage, onPress, sha256, tick, webhookSecret, type Env } from "./worker";

/** D1 is SQLite, so the real statements run here. */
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
const OWNER = 42;
const none: Marks = { followed: new Set(), saved: new Set(), muted: new Set() };
const settings = (more: Partial<Settings> = {}): Settings => ({ ...DEFAULTS, ...more });
const offer = (id: string, more: Partial<Card> = {}): Card => ({ ...exampleCard(new Date(NOW)), id, url: "https://shop.example/p", supplier: { ...exampleCard().supplier!, id: "shop", name: "Tom & <Jerry>" }, ...more });
const news = (id: string, category: string, more: Partial<Event> = {}): Event => ({ id, key: `offer:${id}`, at: new Date(NOW).toISOString(), category, priority: 2, title: { en: `News ${id}`, he: `חדשות ${id}` }, card: offer(`offer:${id}`), changes: [], ...more });
const data: Cards = {
  version: 1, generated_at: new Date(NOW).toISOString(), rates: { USD: 3, EUR: 3.5, JPY: 0.02 },
  cards: [offer("offer:a"), offer("offer:b", { tier: "interesting", product: { ...exampleCard().product, unit: "booster_case", language: "ja", id: "nt-01-ja" } })],
  suppliers: [{ ...exampleCard().supplier!, id: "shop", name: "Tom & <Jerry>", israel: "confirmed", usa: null, shipmycards: null, url: "https://shop.example/" }],
  products: [], releases: [{ title: { en: "NT-01 release", he: "השקת NT-01" }, date: "2026-12-30", url: "https://www.naruto-cardgame.com/" }],
};
const world = (more: Partial<World> = {}): World => ({ data, settings: settings(), marks: none, health: null, recent: [], delivery: { sent: 0, waiting: 0, failed: 0 }, now: NOW, ...more });

let calls: { method: string; body: Record<string, any> }[];
let fail: TelegramError | null;
const call: Call = async <T>(method: string, sent: object) => {
  if (fail) throw fail;
  calls.push({ method, body: sent });
  return { message_id: 100 + calls.length } as T;
};
let files: Record<string, unknown>;
let env: Env;
let store: Store;
let to: Sender;
beforeEach(async () => {
  calls = [];
  fail = null;
  files = { cards: data, outbox: { version: 1, events: [] } };
  env = { DB: database(), DATA: "https://data.example", ADDRESS: "https://bot.example/telegram", TELEGRAM_BOT_TOKEN: "1:secret" };
  store = new Store(env.DB);
  to = { call, chat: OWNER, store };
  await store.put("owner", String(OWNER));
  await store.put("round", `2026-12-24 17 ${NOW}`);
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const [, whole = "", name = ""] = /\/((?:one-piece\/)?(\w+))\.json$/.exec(url) ?? [];
    const file = files[whole] ?? files[name];
    return file ? Response.json(file, { headers: { etag: '"1"' } }) : new Response(null, { status: 404 });
  }));
});
afterEach(() => vi.unstubAllGlobals());

const write = (text: string, id = OWNER) => onMessage(env, { call, store }, { message_id: 1, text, chat: { id, type: "private" } }, NOW);
const tap = (button: string, id = OWNER) => onPress(env, { call, store }, { id: "q", data: button, from: { id }, message: { message_id: 7, chat: { id, type: "private" }, reply_markup: { inline_keyboard: [[{ text: "old", callback_data: button }]] } } }, NOW);
const statuses = async () => Object.fromEntries((await env.DB.prepare("SELECT id, status FROM events").all<{ id: string; status: string }>()).results.map((r) => [r.id, r.status]));

/** Telegram refuses a message with a tag it does not know, or one left open. */
function wellFormed(text: string): void {
  const open: string[] = [];
  for (const [, close, tag] of text.matchAll(/<(\/?)(\w+)[^>]*>/g)) {
    expect(["b", "i", "a", "code", "blockquote"]).toContain(tag);
    if (close) expect(open.pop()).toBe(tag);
    else open.push(tag!);
  }
  expect(open).toEqual([]);
}

test("every message in both languages is valid for Telegram", () => {
  for (const language of ["he", "en"] as const) for (const detail of ["short", "normal", "full"] as const) {
    const s = settings({ language, detail });
    const all = [...CATEGORY_IDS.map((c) => renderEvent(exampleEvent(c), s, { example: true })), renderEvent(news("x", "super_hot"), s, { marks: none }), renderCard(offer("offer:a"), s, { marks: none }), renderBundle([news("x", "restock"), news("y", "official", { card: null })], s), ...COMMANDS.map((c) => open(world({ settings: s, recent: [news("x", "price_drop")] }), c)!), briefing(world({ settings: s }), true)];
    for (const m of all) {
      wellFormed(m.text);
      expect(m.text).not.toMatch(/undefined|null|NaN|\{\w+\}/);
      expect(m.text.length).toBeLessThan(4096);
      for (const b of m.buttons.flat()) {
        expect(b.text).toBeTruthy();
        expect([b.url, b.callback_data, b.web_app].filter(Boolean)).toHaveLength(1);
        if (b.web_app) expect(b.web_app.url).toMatch(/^https:\/\/almogma\.github\.io\/NT\/tg\/\?/);
        if (b.callback_data) expect(new TextEncoder().encode(b.callback_data).length).toBeLessThanOrEqual(64);
        if (b.url) expect(web(b.url)).toBe(b.url);
      }
    }
  }
});

test("a shop's name cannot add markup, and a bad address gets no button", () => {
  const message = renderEvent(news("x", "super_hot", { card: offer("offer:x", { url: "javascript:alert(1)" }) }), settings(), { marks: none });
  expect(message.text).toContain("Tom &amp; &lt;Jerry&gt;");
  expect(JSON.stringify(message.buttons)).not.toContain("javascript");
});

test("prices are shown as asked and in the owner's currency, against a named reference", () => {
  const { text } = renderEvent(news("x", "super_hot"), settings({ language: "en" }), { rates: data.rates });
  expect(text).toContain("<b>₪327</b> · $109 USD");
  expect(text).toContain("6% below our estimate");
  expect(renderCard(offer("offer:x"), settings({ language: "en" }), { rates: data.rates }).text).toContain("Bandai has published no price yet");
  expect(renderEvent(news("x", "super_hot"), settings({ language: "en", currency: "USD" }), { rates: data.rates }).text).not.toContain("≈");
});

test("what changed is shown with both values", () => {
  const { text } = renderEvent(exampleEvent("price_drop"), settings({ language: "en" }));
  expect(text).toContain("Price: $139 USD → <b>$109 USD</b>");
});

test("a US route is never called direct shipping to Israel", () => {
  const { text } = renderEvent(exampleEvent("shipmycards_deal"), settings({ language: "en" }));
  expect(text).toContain("Israel ❌ USA ✅");
});

test("an alert has the lines that the owner asked for, in their order, under a large photo", () => {
  const m = renderEvent(news("x", "restock"), settings({ language: "en" }), { rates: data.rates, marks: none });
  expect(m.large).toBe(true);
  expect(m.text.split("\n").map((l) => l.replace(/<[^>]*>/g, ""))).toEqual([
    "🇯🇵 Tom &amp; &lt;Jerry&gt; · 🟢 Back in stock / Pre-order open", expect.stringContaining("ENTER: Naruto Uzumaki"), "💰 ₪327 · $109 USD · NT-01 English",
    "🎯 6% below our estimate", "🏠 At least ₪437 to your door directly from the store (estimate without shipping to your door)", "🛡 92/100 · 🚚 Israel ✅ USA ✅", "💳 PayPal ✅ · 📊 Allocation: High · 🕐 24/12, 17:00",
  ]);
  expect(m.text).toMatch(/<a href="https:[^"]+">/);
  expect(m.buttons.map((r) => r.length)).toEqual([2]);
  expect(renderEvent(news("x", "new_preorder"), settings({ language: "en" })).text).toContain("<b>Pre-order opened</b>");
  const changes = [{ field: "state", before: "sold_out", after: "preorder" }];
  for (const c of ["new_preorder", "sealed_case", "wholesale"]) expect(renderEvent(news("x", c, { changes }), settings({ language: "en" })).text).toContain("🟢 <b>Pre-order open again</b>");
  expect(renderEvent(news("x", "hot_deal", { changes }), settings({ language: "en" })).text).toContain("Hot deal");
  const stock = offer("offer:y");
  expect(renderEvent(news("y", "restock", { card: { ...stock, purchase: { ...stock.purchase, state: "in_stock" } } }), settings({ language: "en" })).text).toContain("<b>Back in stock</b>");
  // What does not fit under a photo comes as text, with nothing left out.
  const long = renderEvent(news("x", "restock"), settings({ language: "en", detail: "full" }), { rates: data.rates });
  expect([long.large, long.text.includes("blockquote")]).toEqual([long.text.replace(/<[^>]*>/g, "").length <= 1024, true]);
  const closed = offer("offer:x");
  expect(renderEvent(news("x", "sold_out", { card: { ...closed, purchase: { ...closed.purchase, state: "sold_out" } } }), settings({ language: "en" })).text).toContain("🔴 <b>Update / Sold out</b>");
});

test("every push says what the offer costs at the owner's door, by the cheapest known way", () => {
  const card = offer("offer:x");
  const shop = { ...card.supplier!, country: "FR" };
  const blisters: Card = {
    ...card, supplier: shop, product: { ...card.product, language: "fr", unit: "blister_case", holds: [{ kind: "blister_case", contains: "blister", quantity: 24 }] },
    price: { ...card.price, minor: 18000, currency: "EUR", ils: 630 },
    shipping: { israel: "no", usa: "no", shipmycards: "no", netherlands: true, rates: [{ to: "NL", price: { amount: 10, currency: "EUR" } }] },
  };
  const he = settings({ language: "he" });
  const push = (c: Card, ended = false) => renderEvent(news("x", "restock", { card: c }), he, { rates: data.rates }, ended).text.replace(/<[^>]*>|[\u2066-\u2069\u200F]/g, "");
  // (630 + 35 + 26.4 × 3) × 1.18 + 21
  expect(push(blisters)).toContain("🏠 ≈ ₪899 עד הבית דרך Redbox באירופה (הערכה)");
  expect(push(blisters, true)).not.toContain("🏠");
  expect(push({ ...blisters, shipping: { ...blisters.shipping, rates: [] } })).toMatch(/🏠 לפחות ₪\d+ .*לא כולל משלוח מהחנות למחסן/);
  expect(push({ ...blisters, shipping: { ...blisters.shipping, netherlands: false, rates: [] } })).toContain("🏠 לא נמצאה דרך עד הבית");
  expect(push({ ...blisters, shipping: { ...blisters.shipping, netherlands: undefined, rates: undefined } })).toContain("🏠 המחיר עד הבית לא ידוע");
  expect(push({ ...blisters, price: { ...blisters.price, kind: "deposit" } })).not.toContain("🏠");
  expect(renderBundle([news("x", "restock", { card: blisters })], he, { rates: data.rates }).text).toContain("🏠 ≈");
  const full = renderCard(blisters, he, { rates: data.rates }).text;
  for (const part of ["עד הבית, הערכה ליחידה אחת", "ממה מורכב המחיר", "הביטוח של Redbox לא מכסה קלפי אספנות", "עמלות כרטיס והמרה לא כלולות"]) expect(full).toContain(part);
  // A shop's currency that the bot has no rate for: the card says what its price is in shekels.
  const zloty = { ...blisters, price: { ...blisters.price, minor: 74118, currency: "PLN" }, shipping: { ...blisters.shipping, rates: [{ to: "NL" as const, price: { amount: 41.18, currency: "PLN" } }] } };
  expect(push(zloty)).toContain("🏠 ≈ ₪899 עד הבית דרך Redbox באירופה");
  // A reader without a rate for the chosen currency sees shekels.
  expect(renderEvent(news("x", "restock", { card: blisters }), settings({ language: "en", currency: "JPY" }), { rates: { EUR: 3.5, USD: 3 } }).text).toContain("≈ <b>₪899</b> to your door");
});

test("a photo that cannot be fetched does not hold the news back, and other failures are kept", async () => {
  const photo = renderEvent(news("x", "restock"), settings());
  const tried: string[] = [];
  const refusing = (code: number): Sender => ({ ...to, call: (async (method: string) => { tried.push(method); if (method === "sendPhoto") throw new TelegramError("sendPhoto: failed to get HTTP URL content", code); return { message_id: 5 }; }) as Sender["call"] });
  expect(await send(refusing(400), photo)).toBe(5);
  expect(tried).toEqual(["sendPhoto", "sendMessage"]);
  await expect(send(refusing(429), photo)).rejects.toThrow();
  // A message from before the photos is text.
  const older = { ...to, call: (async (method: string) => { tried.push(method); if (method === "editMessageCaption") throw new TelegramError("editMessageCaption: 400 Bad Request: there is no caption in the message to edit", 400); return true; }) as Sender["call"] };
  await edit(older, 3, photo);
  expect(tried.slice(-2)).toEqual(["editMessageCaption", "editMessageText"]);
});

test("a button under a photo opens its screen below it", async () => {
  await onPress(env, { call, store }, { id: "q", data: "m", from: { id: OWNER }, message: { message_id: 7, photo: [{}], chat: { id: OWNER, type: "private" } } }, NOW);
  expect(calls.map((c) => c.method).toSorted()).toEqual(["answerCallbackQuery", "sendMessage"]);
});

test("every picture is a file of the site", () => {
  const files = Object.keys(import.meta.glob("../public/bot/*.jpg")).map((path) => /([^/]+)\.jpg$/.exec(path)![1]);
  expect(files.toSorted()).toEqual([...PICTURES]);
  expect(picture("nt-01-en", "booster_box")).toBe("https://almogma.github.io/NT/bot/nt-01-en-booster_box.jpg?v=3");
  expect(picture("nt-01-en", "odd")).toBe("https://almogma.github.io/NT/bot/nt-01-en.jpg?v=3");
  expect(picture("odd", null)).toBeNull();
});

test("settings survive the trip through a link", () => {
  const all: Settings = { language: "en", currency: "JPY", detail: "full", images: false, categories: ["super_hot", "update"], frequency: "daily", quiet: { from: 23, to: 7 }, urgent: true, minScore: 100, maxPremium: 0, destinations: "direct", digest: 23 };
  for (const s of [all, DEFAULTS]) {
    expect(decode(encode(s))).toEqual(s);
    expect(encode(s)).toMatch(/^[\w-]{1,57}$/);
  }
  for (const bad of ["", "short", "________________", `${encode(all)}!`]) expect(decode(bad)).toBeNull();
});

test("what the monitoring holds back is told as a bargain to nobody, and no list has it", () => {
  // R3-2: a follower and the preset "all" got "price drop, 83% below" for a price that nobody should believe.
  for (const held of ["supplier_high_risk", "preorders_broken", "sign_waits_for_review", "price_too_low"]) {
    const card = { ...offer("offer:x"), held };
    const every = settings({ categories: [...CATEGORY_IDS] });
    for (const category of ["price_drop", "new_preorder", "restock", "sealed_case", "wholesale", "good_price", "trusted_offer", "new_product"]) {
      const event = news("x", category, { card, tags: ["push"] });
      for (const [s, marks] of [[DEFAULTS, none], [every, none], [DEFAULTS, { ...none, followed: new Set([card.product.id]) }], [DEFAULTS, { ...none, saved: new Set([card.id]) }]] as const)
        expect(decide(event, s, marks, NOW).send, `${held} ${category}`).toBe("no");
      expect(decide(news("x", category), every, none, NOW).send, category).toBe("now");
    }
    expect(decide(news("x", "risk", { card }), every, none, NOW).send).toBe("now");
    const w = world({ data: { ...data, cards: [card] } });
    for (const list of ["latest", "english", "cases", "drops", "prices"]) expect(open(w, list)!.text, list).not.toContain(card.supplier!.name);
    expect(renderCard(card, settings({ language: "en" })).text).toMatch(/high risk|serious sign|cancelled or never came|far below the others/);
  }
});

test("only what is worth buying is sent until the owner chooses more", () => {
  expect(modeOf(DEFAULTS)).toBe("deals");
  expect(decide(news("x", "good_price"), DEFAULTS, none, NOW).send).toBe("now");
  expect(decide(news("x", "price_rise"), DEFAULTS, none, NOW).send).toBe("no");
  expect(decide(news("x", "price_drop"), settings({ categories: ["sealed_case"] }), none, NOW).send).toBe("no");
  expect(decide(news("x", "price_drop", { tags: ["sealed_case"] }), settings({ categories: ["sealed_case"] }), none, NOW).send).toBe("now");
});

test("followed, saved and muted", () => {
  expect(decide(news("x", "price_rise"), DEFAULTS, { ...none, followed: new Set(["nt-01-en"]) }, NOW).send).toBe("now");
  expect(decide(news("x", "price_rise"), DEFAULTS, { ...none, saved: new Set(["offer:x"]) }, NOW).send).toBe("now");
  const muted = { ...none, muted: new Set(["shop"]) };
  expect(decide(news("x", "super_hot"), DEFAULTS, muted, NOW).send).toBe("no");
  expect(decide(news("x", "risk"), settings({ categories: ["risk"] }), muted, NOW).send).toBe("now");
});

test("what is not known does not pass a limit", () => {
  const card = offer("offer:x");
  const unknown = news("x", "good_price", { card: { ...card, price: { ...card.price, premium: null }, verification: { ...card.verification, score: null } } });
  expect(decide(unknown, settings({ maxPremium: 10 }), none, NOW).send).toBe("no");
  expect(decide(unknown, settings({ minScore: 60 }), none, NOW).send).toBe("no");
  expect(decide(exampleEvent("shipmycards_deal"), settings({ destinations: "direct" }), none, NOW).send).toBe("no");
  expect(decide(exampleEvent("shipmycards_deal"), settings({ destinations: "reach" }), none, NOW).send).toBe("now");
});

test("quiet hours hold news, and let critical news through only when allowed", () => {
  const night = Date.parse("2026-12-24T23:30:00Z"); // 01:30 in Israel
  const quiet = settings({ quiet: { from: 23, to: 7 } });
  expect(decide(news("x", "good_price"), quiet, none, night)).toEqual({ send: "later", at: Date.parse("2026-12-25T05:00:00Z") });
  expect(decide(news("x", "super_hot", { critical: true }), quiet, none, night).send).toBe("later");
  expect(decide(news("x", "super_hot", { critical: true }), { ...quiet, urgent: true }, none, night).send).toBe("now");
  expect(decide(news("x", "good_price"), quiet, none, NOW).send).toBe("now");
  expect(nextHour(Date.parse("2027-03-25T22:30:00Z"), 8)).toBe(Date.parse("2027-03-26T05:00:00Z")); // the night summer time begins
});

test("an event is sent once, whatever happens", async () => {
  await store.add([news("x", "good_price")], "2026");
  await deliver(to, world());
  await store.add([news("x", "good_price")], "2026");
  await deliver(to, world());
  expect(calls.map((c) => c.method)).toEqual(["sendPhoto"]);
  expect(await statuses()).toEqual({ x: "sent" });
});

test("only news the bot does not have yet is written", async () => {
  const written: unknown[][] = [];
  const db = database();
  const watched = new Store({ ...db, prepare: (sql: string) => {
    const statement = db.prepare(sql);
    return { ...statement, bind: (...v: SQLInputValue[]) => { if (sql.startsWith("INSERT OR IGNORE INTO events")) written.push(JSON.parse(String(v[1]))); return statement.bind(...v); } };
  } } as D1Database);
  await watched.add([news("x", "good_price"), news("y", "good_price")], "2026");
  await watched.add([news("x", "good_price"), news("y", "good_price")], "2026");
  await watched.add([news("x", "good_price"), news("z", "good_price")], "2026");
  expect(written.map((rows) => rows.map((r) => (r as { id: string }).id))).toEqual([["x", "y"], ["z"]]);
});

test("a failure keeps the news and tries again later", async () => {
  await store.add([news("x", "good_price"), news("y", "good_price")], "2026");
  fail = new TelegramError("sendMessage: 429", 429, 30);
  await deliver(to, world());
  expect(await statuses()).toEqual({ x: "retry", y: "retry" });
  fail = null;
  await deliver(to, world({ now: NOW + 10_000 }));
  expect(calls).toHaveLength(0);
  await deliver(to, world({ now: NOW + 31_000 }));
  expect(calls).toHaveLength(2);
});

test("a run that broke off gives its news back", async () => {
  await store.add([news("x", "good_price")], "2026");
  await store.take(NOW, 10);
  await deliver(to, world({ now: NOW + 60_000 }));
  expect(calls).toHaveLength(0);
  await deliver(to, world({ now: NOW + 601_000 }));
  expect(calls).toHaveLength(1);
});

test("an important change answers the earlier message, a small one rewrites it", async () => {
  await store.add([news("x", "good_price", { key: "k" })], "2026");
  await deliver(to, world());
  const first = 101;
  await store.add([news("y", "super_hot", { key: "k" })], "2026");
  await deliver(to, world({ now: NOW + 1000 }));
  expect(calls[1]!.body.reply_parameters.message_id).toBe(first);
  const card = offer("offer:x");
  await store.add([news("z", "sold_out", { key: "k", card: { ...card, active: false }, changes: [{ field: "state", before: "preorder", after: "sold_out" }] })], "2026");
  await deliver(to, world({ now: NOW + 2000 }));
  expect(calls[2]!.method).toBe("editMessageCaption");
  expect(calls[2]!.body.message_id).toBe(102);
  expect(calls[2]!.body.caption).toContain("🔴 <b>אי אפשר להזמין יותר");
  expect(await statuses()).toEqual({ x: "sent", y: "sent", z: "edited" });
});

test("many at once become one message, except the critical", async () => {
  await store.add([...Array(11).keys()].map((i) => news(`n${i}`, "good_price", { critical: i === 0 })), "2026");
  await deliver(to, world());
  expect(calls).toHaveLength(2);
  expect(calls[1]!.body.text).toContain("10 עדכונים");
});

test("the clock reads the news, leaves out what came before the bot, and registers once", async () => {
  files.outbox = { version: 1, events: [news("old", "good_price", { at: "2026-12-24T14:00:00Z" })] };
  await tick(env, env.ADDRESS, NOW, call);
  files.outbox = { version: 1, events: [news("old", "good_price", { at: "2026-12-24T14:00:00Z" }), news("new", "good_price", { at: "2026-12-24T15:01:00Z" })] };
  await tick(env, env.ADDRESS, NOW + 120_000, call);
  expect(await statuses()).toEqual({ old: "old", new: "sent" });
  expect(calls.filter((c) => c.method === "setWebhook")).toHaveLength(1);
  expect(calls.find((c) => c.method === "setWebhook")!.body.secret_token).toBe(await webhookSecret("1:secret"));
});

test("a stop of the monitoring is told once, and so is its return", async () => {
  const health = (last: string) => ({ worker: { status: "ok", last_ok_at: last, next_at: null }, stopped_after_minutes: 90 });
  files.health = health("2026-12-24T13:00:00Z");
  await tick(env, env.ADDRESS, NOW, call);
  await tick(env, env.ADDRESS, NOW + 120_000, call);
  files.health = health("2026-12-24T15:03:00Z");
  await tick(env, env.ADDRESS, NOW + 240_000, call);
  await tick(env, env.ADDRESS, NOW + 360_000, call);
  const said = calls.filter((c) => c.method === "sendMessage").map((c) => c.body.text);
  expect(said).toHaveLength(2);
  expect(said[0]).toContain("הניטור נעצר");
  expect(said[1]).toContain("חזר לפעול");
});

test("with a key GitHub is asked for a short look every three minutes, for a whole pass after a stop, and a refused key is told once", async () => {
  const asked: { flow: string; body: unknown }[] = [];
  let status = 204;
  const usual = fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (!url.endsWith("/dispatches")) return usual(url);
    asked.push({ flow: /(\w+)\.yml/.exec(url)![1]!, body: JSON.parse(String(init!.body)) });
    return new Response(null, { status });
  });
  const minute = 60_000;
  const said = () => calls.filter((c) => c.method === "sendMessage" && c.body.text.includes("GITHUB_TOKEN"));
  const run = (at: number, key: string | undefined = "k") => tick({ ...env, GITHUB_TOKEN: key }, env.ADDRESS, NOW + at * minute, call);
  files.health = { worker: { status: "ok", last_ok_at: new Date(NOW).toISOString(), next_at: null }, stopped_after_minutes: 90 };
  await run(0, "");
  expect(asked).toEqual([]);
  for (const at of [0, 1, 2, 3]) await run(at);
  expect(asked).toEqual(Array(2).fill({ flow: "quick", body: { ref: "claude/project-thread-d43y0l" } }));
  status = 404;
  await run(20);
  expect(said()).toHaveLength(0);
  status = 401;
  for (const at of [30, 40]) await run(at);
  expect(said()).toHaveLength(1);
  status = 204;
  await run(50);
  status = 403;
  await run(60);
  expect(said()).toHaveLength(2);
  asked.length = 0;
  for (const at of [100, 102, 132]) await run(at);
  expect(asked).toEqual(Array(2).fill({ flow: "monitor", body: { ref: "claude/project-thread-d43y0l", inputs: { planned: "true" } } }));
});

test("with a key the news comes from GitHub's API, and from the file host when that fails", async () => {
  let api: () => Response = () => new Response(null, { status: 401 });
  const asked: [string, Record<string, string>][] = [];
  const usual = fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (/outbox\.json/.test(url)) asked.push([new URL(url).host, { ...(init?.headers as Record<string, string>) }]);
    return url.includes("/contents/outbox.json") ? api() : url.endsWith("/dispatches") ? new Response(null, { status: 204 }) : usual(url);
  });
  const run = (at: number) => tick({ ...env, GITHUB_TOKEN: "k" }, env.ADDRESS, NOW + at * 60_000, call);
  const told = () => calls.filter((c) => c.method === "sendPhoto").length;
  await store.put("from", "2026-12-24T14:00:00Z");
  files.outbox = { version: 1, events: [news("a", "good_price", { at: "2026-12-24T15:01:00Z" })] };
  await run(0);
  expect(asked.map(([host]) => host)).toEqual(["api.github.com", "data.example"]);
  expect(told()).toBe(1);
  api = () => Response.json({ version: 1, events: [news("b", "good_price", { at: "2026-12-24T15:02:00Z" })] }, { headers: { etag: '"2"' } });
  await run(1);
  expect(told()).toBe(2);
  api = () => new Response(null, { status: 304 });
  asked.length = 0;
  await run(2);
  expect(asked).toHaveLength(1);
  expect(asked[0]![1]["if-none-match"]).toBe('"2"');
  expect(told()).toBe(2);
});

test("the briefing comes once a day at the chosen hour", async () => {
  await store.put("settings", JSON.stringify(settings({ digest: 18 })));
  await tick(env, env.ADDRESS, NOW, call);
  await tick(env, env.ADDRESS, NOW + 3_600_000, call);
  await tick(env, env.ADDRESS, NOW + 3_720_000, call);
  expect(calls.filter((c) => c.body.text?.includes("התקציר היומי"))).toHaveLength(1);
});

test("nobody but the owner gets anything", async () => {
  await write("/hot", 7);
  await tap("mu:shop", 7);
  await tap("ap:" + encode(settings({ language: "en" })), 7);
  expect(calls.map((c) => c.method)).toEqual(["answerCallbackQuery", "answerCallbackQuery"]);
  expect((await store.memory()).marks.muted.size).toBe(0);
  await write("/start", 7);
  expect(calls.at(-1)!.body.text).toContain("זה בוט פרטי.");
});

test("the pairing link works once, and not after its time", async () => {
  await store.drop("owner");
  await store.put("pair", JSON.stringify({ hash: await sha256("abc"), until: NOW - 1 }));
  await write("/start pair_abc", 7);
  expect((await store.memory()).meta.get("owner")).toBeUndefined();
  await store.put("pair", JSON.stringify({ hash: await sha256("abc"), until: NOW + 1 }));
  await write("/start pair_wrong", 7);
  await write("/start pair_abc", 7);
  await write("/start pair_abc", 8);
  expect((await store.memory()).meta.get("owner")).toBe("7");
});

test("every button of the lists and the menu opens something", async () => {
  const seen = new Set<string>();
  const queue = ["m", ...COMMANDS.map((c) => `l:${c}:0`)];
  while (queue.length) {
    const data = queue.pop()!;
    if (seen.has(data)) continue;
    seen.add(data);
    calls = [];
    await tap(data);
    const shown = calls.find((c) => c.method === "editMessageText");
    expect(shown, data).toBeTruthy();
    for (const b of shown!.body.reply_markup.inline_keyboard.flat()) if (b.callback_data && /^(m|l|c|p|s|sc)(:|$)/.test(b.callback_data)) queue.push(b.callback_data);
  }
  expect(seen.size).toBeGreaterThan(20);
});

test("save, follow and mute change the button and are remembered", async () => {
  await tap(`sv:${hash("offer:a")}`);
  await tap("fo:nt-01-en");
  await tap("mu:shop");
  let { marks } = await store.memory();
  expect([marks.saved.has("offer:a"), marks.followed.has("nt-01-en"), marks.muted.has("shop")]).toEqual([true, true, true]);
  expect(calls.find((c) => c.method === "editMessageReplyMarkup")!.body.reply_markup.inline_keyboard[0][0].text).toBe("❤️ נשמר");
  await tap("mu:shop");
  ({ marks } = await store.memory());
  expect(marks.muted.size).toBe(0);
});

test("a link with settings asks first, and changes them on a press", async () => {
  const code = encode(settings({ language: "en", categories: [...MODES.all] }));
  await write(`/start set_${code}`);
  expect((await store.memory()).settings.language).toBe("he");
  await tap(`ap:${code}`);
  const { settings: now } = await store.memory();
  expect([now.language, modeOf(now)]).toEqual(["en", "all"]);
});

test("every line of the settings changes something and returns", () => {
  const lines = settingsPage(world()).buttons.flat().map((b) => b.callback_data ?? "").filter((d) => d.startsWith("st:"));
  expect(lines.length).toBeGreaterThan(12);
  for (const line of lines) {
    const [, what, value] = line.split(":");
    let s = settings({ categories: [] });
    expect(press(s, what!, value), line).not.toEqual(s);
    for (let i = 0; i < 12; i++) s = press(s, what!, value)!;
  }
  expect(press(DEFAULTS, "nothing")).toBeNull();
  expect(press(DEFAULTS, "mode", "constructor")).toBeNull();
});

test("the examples say that they are made up", async () => {
  for (const c of [...CATEGORY_IDS, "daily"]) await write(`/start test_${c}`);
  expect(calls).toHaveLength(CATEGORY_IDS.length + 1);
  for (const c of calls) expect(c.body.text ?? c.body.caption).toContain("דוגמה בלבד");
});

test("an empty hot list says so and does not fill up", () => {
  const { text } = offerList(world({ data: { ...data, cards: [data.cards[1]!] } }), "hot", 0);
  expect(text).toContain("כרגע אין הצעה שעוברת את כל הבדיקות");
  expect(prices(world({ data: { ...data, cards: [] } }), null).text).toContain("אין כאן כלום");
});

test("only Telegram may call the bot", async () => {
  const ask = (secret: string) => worker.fetch(new Request("https://bot.example/telegram", { method: "POST", headers: { "x-telegram-bot-api-secret-token": secret }, body: "{}" }), env);
  expect((await ask("wrong")).status).toBe(403);
  expect((await ask(await webhookSecret("1:secret"))).status).toBe(200);
  expect((await worker.fetch(new Request("https://bot.example/"), env)).status).toBe(404);
  const health = await (await worker.fetch(new Request("https://bot.example/health"), env)).text();
  expect(health).not.toContain(String(OWNER));
});

const mail = (more: object = {}, key = "k") => new Request("https://bot.example/mail", { method: "POST", headers: { authorization: `Bearer ${key}` }, body: JSON.stringify({ id: "m1", from: "Tom <news@mail.shop.example>", subject: "Back in stock", at: new Date(NOW).toISOString(), ...more }) });
const post = (request: Request, now = NOW) => onMail(env, { call, store }, request, now);

test("a shop's mail becomes one push, however often it is sent", async () => {
  expect(await post(mail())).toBe(401); // no key was made
  await store.put("mail_key", await sha256("k"));
  expect(await post(mail({}, "wrong"))).toBe(401);
  for (const bad of [{ id: 1 }, { id: "a b" }, { at: "soon" }, { subject: null }, { from: "x".repeat(20_001) }]) expect(await post(mail(bad)), JSON.stringify(bad).slice(0, 40)).toBe(400);
  expect(await post(new Request("https://bot.example/mail", { method: "POST", headers: { authorization: "Bearer k" }, body: "null" }))).toBe(400);
  fail = new TelegramError("sendMessage: 500", 500);
  expect(await post(mail())).toBe(503);
  fail = null;
  // The script comes again a minute later.
  expect([await post(mail(), NOW + 60_000), await post(mail(), NOW + 60_000)]).toEqual([200, 200]);
  expect(calls).toHaveLength(1);
  expect(calls[0]!.body.text).toContain("Tom &amp; &lt;Jerry&gt;");
  expect(calls[0]!.body.reply_markup.inline_keyboard[0][0].url).toBe("https://shop.example/");
  expect(await post(mail({ id: "old", at: new Date(NOW - 4 * 86_400_000).toISOString() }))).toBe(200);
  await store.toggle("muted", "shop", NOW);
  expect(await post(mail({ id: "muted" }))).toBe(200);
  expect(calls).toHaveLength(1);
  // Nothing of the mail stays.
  expect(JSON.stringify([(await env.DB.prepare("SELECT * FROM mails").all()).results, [...(await store.memory()).meta]])).not.toMatch(/Back in|news@/);
});

const told = (more: object, cards = data): string | null => mailMessage({ id: "x", from: "Tom <news@shop.example>", subject: "NT-01 back in stock", at: new Date(NOW).toISOString(), ...more }, cards, settings({ language: "en" }), none.muted)?.text ?? null;

test("a mail cannot write links, tags or hidden signs, and a stranger's is not told", () => {
  const m = mailMessage({ id: "x", from: '"<b>Bank</b>" <a@shop.example>', subject: `<a href="https://evil.example">win</a> https://evil.example \u202Eabc\n${"x".repeat(500)}`, at: new Date(NOW).toISOString() }, data, settings({ language: "en" }), none.muted)!;
  wellFormed(m.text);
  expect(JSON.stringify(m.buttons)).not.toContain("evil");
  expect(m.text).not.toMatch(/<a |\u202E/);
  expect(m.text.replace(/<code>.*?<\/code>/g, "")).not.toContain("evil");
  expect(Math.max(...m.text.split("\n").map((l) => l.length))).toBeLessThan(260);
  const at = (domain: string, url = "https://www.shop.example/en/") => shopOf(domain, [{ ...data.suppliers[0]!, url }])?.id ?? null;
  expect([at("shop.example"), at("mail.shop.example"), at("notshop.example"), at("shop.example.evil.example"), at("ebay.example", "https://ebay.example/str/tom")]).toEqual(["shop", "shop", null, null, null]);
});

test("the shop is known by its address, by where answers go, or by its name, and needs a score of 70", () => {
  expect(told({ from: "Someone <a@sender.example>" })).toBeNull();
  expect(told({ from: "Someone <a@sender.example>", reply: "Tom <hi@shop.example>" })).toContain("Tom &amp; &lt;Jerry&gt;");
  expect(told({ from: '"Tom & <Jerry>" <a@sender.example>' })).toContain("wrote about stock");
  expect(told({ from: "Tom <a@sender.example>" })).toBeNull();
  expect(told({ subject: "Weekend news" })).toContain("wrote about Naruto");
  expect(told({}, { ...data, suppliers: [{ ...data.suppliers[0]!, credibility: 69 }] })).toBeNull();
  expect(told({ id: "test-1", from: "x <test@example.com>" })).toContain("A test");
});

test("the button leads to the product of the mail, at the address we know", () => {
  const mine = data.cards.map((c, i) => ({ ...c, url: `https://shop.example/${i}`, supplier: { ...c.supplier!, id: "shop" } }));
  const button = (subject: string, cards = mine) => mailMessage({ id: "x", from: "a@shop.example", subject, at: new Date(NOW).toISOString() }, { ...data, cards }, settings(), none.muted)!.buttons[0]![0]!.url;
  expect(button("NT-01 back in stock")).toBe("https://shop.example/0");
  expect(button("NT-01 sealed case is back")).toBe("https://shop.example/1");
  expect(button("Weekend news")).toBe("https://shop.example/");
  expect(button("Weekend news", [mine[0]!])).toBe("https://shop.example/0");
});

test("only the owner connects the mails, with the fingerprint of the script's key", async () => {
  const print = await sha256("k");
  await write(`/mail ${print}`, 7);
  expect((await store.memory()).meta.has("mail_key")).toBe(false);
  calls = [];
  await write("/mail");
  expect(calls[0]!.body.text).toContain("<code>https://bot.example/mail</code>");
  await write(`/mail ${print}`);
  expect(calls[1]!.body.text).not.toContain(print);
  expect(await post(mail())).toBe(200);
  expect(await post(mail({ id: "m2", from: "x <a@stranger.example>" }))).toBe(200);
  await write("/mail");
  expect(calls.at(-1)!.body.text).toContain("<code>stranger.example</code>");
  expect((await worker.fetch(new Request("https://bot.example/mail"), env)).status).toBe(404);
});

test("no error shows the token", async () => {
  const bad = caller("1:secret", async () => Response.json({ ok: false, description: "bad 1:secret" }, { status: 400 }));
  await expect(bad("sendMessage", {})).rejects.toThrow(/^(?!.*secret).*$/);
});

test("a message that is too long is cut between paragraphs", () => {
  const long = body({ text: Array(100).fill(`<b>${"x".repeat(60)}</b>`).join("\n\n"), photo: null, buttons: [] }) as { text: string };
  expect(long.text.length).toBeLessThanOrEqual(4000);
  wellFormed(long.text);
});

test("a forwarded post is judged, and nothing of it is kept", async () => {
  files.cards = { ...data, products: [{ id: "nt-01-en", name: "Booster Pack", code: "NT-01", language: "en", release_date: null, official_url: null }] };
  await write("Naruto NT-01 English booster box, USD 40, PayPal friends and family only, DM me");
  const { text } = calls.at(-1)!.body;
  wellFormed(text);
  expect(text).toContain("לא לשלם");
  expect(text).toContain("65% מתחת לאומדן שלנו");
  await write("hello there");
  expect(calls.at(-1)!.body.text).toContain("לא מצאתי");
  expect((await env.DB.prepare("SELECT value FROM meta").all<{ value: string }>()).results).toEqual([{ value: String(OWNER) }, { value: `2026-12-24 17 ${NOW}` }]);
});

test("changes as the monitoring writes them", () => {
  const event = news("x", "price_drop", { changes: [{ field: "price", before: "USD 1,390.00", after: "10900" }, { field: "shipmycards", before: null, after: "supported" }, { field: "usa", before: "policy", after: "unsupported" }, { field: "refund", before: "a <b>", after: "x".repeat(300) }] });
  expect(renderEvent(event, settings({ language: "en" })).text).toContain("📉 Price: $1,390 USD → <b>$109 USD</b>");
  const { text } = renderEvent({ ...event, card: null }, settings({ language: "en" }));
  wellFormed(text);
  expect(text).toContain("Shipping to ShipMyCards: not confirmed → <b>confirmed</b>");
  expect(text).toContain("Shipping to the USA: confirmed → <b>no</b>");
});

test("the two editions of one release are told apart", () => {
  const title = { en: "NT-01 release", he: "השקת NT-01" };
  const both = { ...data, releases: ["en", "jp"].map((site, i) => ({ title, date: `2027-06-2${i + 5}`, url: `https://www.naruto-cardgame.com/${site}/products/` })) };
  const text = open(world({ data: both }), "releases")!.text;
  expect(text).toContain("השקת NT-01 🇬🇧");
  expect(text).toContain("השקת NT-01 🇯🇵");
  expect(open(world(), "releases")!.text).not.toMatch(/🇬🇧|🇯🇵/);
});

const seller = (id: string, credibility: number | null, more: Partial<Card> = {}): Card => { const c = offer(id, { tier: "standard" }); return { ...c, product: { ...c.product, unit: "booster_case" }, supplier: { ...c.supplier!, id, name: id, credibility }, ...more }; };

test("neither a list nor a push shows a shop without a score of 70", () => {
  const cards = [seller("Market", null), seller("Low", 69), seller("Good", 70), seller("Doubt", 80, { tier: "needs_verification" })];
  const suppliers = cards.map((c) => ({ ...data.suppliers[0]!, ...c.supplier!, id: c.id }));
  const w = world({ data: { ...data, cards, suppliers }, recent: cards.map((card) => news(card.id, "sealed_case", { card })) });
  const pages = [...COMMANDS.flatMap((c) => [0, 1, 2, 3].map((at) => open(w, c, at)!.text)), roundup(w, 0).text].join();
  expect(pages).toContain("Good");
  expect(pages).toContain("Doubt");
  expect(pages).not.toMatch(/Market|Low/);
  expect(open(w, "cases")!.text).toContain("1 מתוך 2");
  expect(open(w, "cases")!.photo).toContain("booster_case");
  expect(open(w, "cases", 99)!.text).toContain("דורשת אימות");
  for (const [card, send] of cards.map((c, i) => [c, i > 1 ? "now" : "no"] as const)) expect(decide(news("x", "sealed_case", { card, tags: ["push"] }), DEFAULTS, { ...none, followed: new Set([card.product.id]) }, NOW).send, card.id).toBe(send);
  expect(decide(news("x", "new_supplier", { card: null, supplier: suppliers[0]! }), DEFAULTS, none, NOW).send).toBe("no");
  const dated = (tags: string[]) => decide(news("x", "deadline", { card: null, tags }), DEFAULTS, none, NOW).send;
  expect([dated([]), dated(["push"])]).toEqual(["no", "now"]);
});

test("of One Piece only blisters come, with their own switch and the pages of that game", () => {
  const blister = seller("Sea", 85, { game: "one-piece", product: { id: "op-18-blister-fr", name: "Blister", code: "OP-18", language: "fr", unit: "blister" } });
  const box = { ...blister, id: "Box", product: { ...blister.product, unit: "booster_box" } };
  const w = world({ data: { ...data, cards: [blister, box] } });
  expect(open(w, "onepiece")!.text).toContain("1 מתוך 1");
  expect(open(w, "onepiece")!.photo).toMatch(/op-18-blister-fr/);
  expect(open(w, "latest")!.text + open(w, "prices")!.text).not.toContain("OP-18");
  const at = (card: Card, s = DEFAULTS, tags = ["push"]) => decide(news("x", "restock", { game: "one-piece", card, tags }), s, none, NOW).send;
  expect([at(blister), at(box), at(blister, DEFAULTS, []), at(blister, settings({ categories: ["restock"] }))]).toEqual(["now", "no", "no", "no"]);
  const m = renderEvent(news("x", "restock", { game: "one-piece", card: blister }), settings());
  expect(m.text).toContain("One Piece");
  expect(JSON.stringify(renderCard(blister, settings()).buttons)).toContain("/NT/one-piece/#/opportunities");
});

test("other news of the same shop stands under the message", () => {
  const { text } = renderEvent(news("x", "restock", { also: [{ title: { en: "A <deck> too", he: "גם <חפיסה>" }, url: "https://shop.example/d" }] }), settings());
  wellFormed(text);
  expect(text).toContain('<a href="https://shop.example/d">גם &lt;חפיסה&gt;</a>');
});

test("a round-up comes every three hours by day, once, and always with a sound", async () => {
  const at = (clock: string) => roundDue(DEFAULTS, `2026-12-24 17 ${NOW}`, Date.parse(clock));
  expect(at("2026-12-24T17:58:00Z")).toBeNull();
  expect(at("2026-12-24T18:00:00Z")).toBe("2026-12-24 20");
  expect(at("2026-12-24T22:30:00Z")).toBeNull();
  expect(at("2026-12-25T06:00:00Z")).toBe("2026-12-25 8");
  expect(roundDue(settings({ categories: [] }), undefined, NOW)).toBeNull();
  const hours = 3 * 3_600_000;
  await tick(env, env.ADDRESS, NOW + hours, call);
  await tick(env, env.ADDRESS, NOW + hours + 120_000, call);
  const sent = () => calls.filter((c) => c.method === "sendMessage");
  expect(sent()).toHaveLength(1);
  expect(sent()[0]!.body.disable_notification).toBeUndefined();
  wellFormed(sent()[0]!.body.text);
  await store.add([news("n", "price_drop", { at: new Date(NOW + hours + 60_000).toISOString() })], "2026");
  await tick(env, env.ADDRESS, NOW + 2 * hours, call);
  const last = sent().at(-1)!.body;
  expect(last.text).toContain("חדשות n");
});

test("what the monitoring marks for a push comes by itself, and the rest of its kind does not", () => {
  const at = (category: string, tags: string[], s = DEFAULTS, card: Card | null = offer("offer:x")) => decide(news("x", category, { tags, card }), s, none, NOW).send;
  for (const c of ["new_preorder", "restock", "price_drop", "sealed_case"]) {
    expect(at(c, ["push"]), c).toBe("now");
    expect(at(c, ["trusted"]), c).toBe("no");
    expect(at(c, ["push"], settings({ categories: ["super_hot"] })), c).toBe("no");
  }
  expect(at("new_preorder", ["push"], DEFAULTS, null)).toBe("now");
  expect(at("new_product", ["push"], DEFAULTS, null)).toBe("now");
  expect(at("new_product", [])).toBe("no");
  expect(renderEvent(news("x", "sealed_case", { tags: ["push"] }), settings()).text).toContain("הצעה חדשה / ");
  expect(renderEvent(news("x", "sealed_case", { tags: ["test"] }), settings()).text).toContain("הודעת בדיקה");
});

test("a run with nothing to send leaves the large file closed", async () => {
  await tick(env, env.ADDRESS, NOW, call);
  const read = () => vi.mocked(fetch).mock.calls.map(([url]) => String(url)).filter((u) => u.includes("cards")).length;
  expect(read()).toBe(0);
  files.outbox = { version: 1, events: [news("new", "good_price", { at: "2026-12-24T15:01:00Z" })] };
  await tick(env, env.ADDRESS, NOW + 120_000, call);
  expect(read()).toBe(1);
});

test("only the owner can opt into radar, and opening a deep link leaves it off", async () => {
  await write("/radar on", OWNER + 1);
  await write("/start radar");
  expect((await store.memory()).meta.has("radar_since")).toBe(false);
  await write("/radar on");
  expect((await store.memory()).meta.get("radar_since")).toBe(String(NOW));
  await write("/radar off");
  expect((await store.memory()).meta.has("radar_since")).toBe(false);
});

test("radar uses one queue, honors mutes and filters and includes One Piece boxes", async () => {
  await store.put("settings", JSON.stringify(settings({ images: false, categories: ["one_piece"], frequency: "daily", destinations: "direct" })));
  await write("/radar on");
  const fresh = exampleEvent("restock", new Date(NOW));
  const card = fresh.card!;
  const box = { ...fresh, game: "one-piece", card: { ...card, game: "one-piece" } };
  const muted = news("muted", "update", { ...fresh, id: "muted", card: offer("muted", { purchase: card.purchase }) });
  await store.toggle("muted", "shop", NOW);
  const abroad = { ...fresh, id: "abroad", card: { ...card, shipping: { ...card.shipping, israel: "no" } } };
  const hidden = { ...fresh, id: "unrated", card: { ...card, supplier: { ...card.supplier!, credibility: null } } };
  const stale = { ...fresh, id: "old", card: { ...card, verification: { ...card.verification, verified_at: new Date(NOW - 3600_000).toISOString() } } };
  const unknown = { ...fresh, id: "unknown", changes: [{ field: "state", before: "unknown", after: "in_stock" }] };
  const naruto = { ...fresh, id: "naruto", key: "naruto" };
  files.outbox = { events: [muted, abroad, hidden, stale, unknown, naruto] };
  const fetchData = fetch;
  vi.stubGlobal("fetch", (url: string) => url.endsWith("/one-piece/outbox.json") ? Response.json({ events: [box] }) : fetchData(url));
  calls = [];
  await tick(env, env.ADDRESS, NOW, call);
  files.outbox = { events: [naruto, box] };
  await tick(env, env.ADDRESS, NOW + 60_000, call);
  const sent = calls.filter((c) => c.method === "sendMessage");
  expect(sent).toHaveLength(2);
  expect(sent.filter((c) => c.body.text.includes("One Piece"))).toHaveLength(1);
});

test("a later observation cancels a pending opening in either queue", async () => {
  const at = new Date(NOW + 60_000).toISOString();
  const buy = exampleEvent("restock", new Date(NOW));
  const sold = { ...buy, id: "closed", at, category: "sold_out", card: { ...buy.card!, active: false } };
  const extra = { ...buy, id: "extra", key: "other", tags: ["radar-only"] };
  await store.add([buy, sold, extra], "");
  await store.cancelOldRadar([{ ...sold, key: extra.key }]);
  expect(await store.superseded(buy)).toBe(true);
  await deliver(to, world({ now: NOW + 60_000, settings: settings({ categories: [] }) }), NOW);
  expect(calls).toHaveLength(0);
  expect(await store.due(NOW + 60_000)).toBe(false);
});

test("radar keeps the heading of a bargain, and a new price does not hold an opening back", async () => {
  const buy = { ...exampleEvent("restock", new Date(NOW)), category: "super_hot" as const, critical: true };
  const cheaper = { ...buy, id: "cheaper", at: new Date(NOW + 30_000).toISOString(), category: "price_drop" as const, critical: false, changes: [] };
  await store.add([buy, cheaper], "");
  expect(await store.superseded(buy)).toBe(false);
  await deliver(to, world({ now: NOW + 60_000, settings: settings({ images: false, categories: ["super_hot"] }) }), NOW);
  expect(calls).toHaveLength(1);
  expect(calls[0]!.body.text).toContain("הזדמנות חמה");
});

test("the list of what came back holds a pre-order that sold out and opened again", () => {
  const listed = (before: string) => open(world({ recent: [news("a", "new_preorder", { changes: [{ field: "state", before, after: "preorder" }] })] }), "restocks")!.text;
  expect(listed("sold_out")).toContain("Jerry");
  expect(listed("announced")).not.toContain("Jerry");
});

/** As backend/ntintel/direct.py sends it. */
async function bring(sent: object, signature?: string, now = NOW): Promise<number> {
  const body = JSON.stringify({ sent_at: new Date(NOW).toISOString(), events: [], radar: [], ...sent });
  const sign = async (key: BufferSource, text: string): Promise<ArrayBuffer> => crypto.subtle.sign("HMAC", await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]), new TextEncoder().encode(text));
  const right = Array.from(new Uint8Array(await sign(await sign(new TextEncoder().encode("1:secret"), "tcg-ma event"), body)), (b) => b.toString(16).padStart(2, "0")).join("");
  return onEvents(env, { call, store }, "1:secret", new Request("https://bot.example/event", { method: "POST", body, headers: { "x-signature": signature ?? right } }), now);
}
test("news that the monitoring brings is told at once, and only once", async () => {
  await store.put("from", new Date(NOW - 3600_000).toISOString());
  const restock = news("direct", "restock", { tags: ["push"] });
  expect(await bring({ events: [restock] })).toBe(200);
  expect(calls).toHaveLength(1);
  expect(await bring({ events: [restock] })).toBe(200);
  files.outbox = { events: [restock] };
  await tick(env, env.ADDRESS, NOW + 60_000, call);
  expect(calls.filter((c) => c.body.text?.includes("Jerry") || c.body.caption?.includes("Jerry"))).toHaveLength(1);
});
test("only the monitoring may bring news, and an old message is not played again", async () => {
  await store.put("from", new Date(NOW - 3600_000).toISOString());
  const events = [news("direct", "restock", { tags: ["push"] })];
  expect(await bring({ events }, "0".repeat(64))).toBe(403);
  expect(await bring({ events }, "")).toBe(403);
  expect(await bring({ events }, undefined, NOW + 6 * 60_000)).toBe(403);
  expect(calls).toHaveLength(0);
});
test("the signature is the one the monitoring makes", async () => {
  await store.put("from", new Date(NOW - 3600_000).toISOString());
  // The same words and value as in backend/tests/test_direct.py.
  const body = '{"sent_at": "2026-12-24T15:00:00Z", "events": [], "radar": []}';
  const headers = { "x-signature": "c0f2f9b878fdc30841cdea241e3a802ac4ebb15bcf8dbf46c5f98e2cdf7a7900" };
  const come = (token: string): Promise<number> => onEvents(env, { call, store }, token, new Request("https://bot.example/event", { method: "POST", body, headers }), NOW);
  expect(await come("1:secret")).toBe(200);
  expect(await come("2:other")).toBe(403);
});
test("another game's stock news arrives only while the radar is on", async () => {
  await store.put("from", new Date(NOW - 3600_000).toISOString());
  const fresh = exampleEvent("restock", new Date(NOW));
  const box = { ...fresh, game: "one-piece", card: { ...fresh.card!, game: "one-piece" } };
  expect(await bring({ radar: [box] })).toBe(200);
  expect(calls).toHaveLength(0);
  await store.put("radar_since", String(NOW - 1000));
  expect(await bring({ radar: [box] })).toBe(200);
  expect(calls).toHaveLength(1);
});

async function pendingAlert() {
  await store.put("settings", JSON.stringify(settings({ images: false, language: "en", categories: [] })));
  await write("/radar on");
  await write("/reminders on");
  await write("/track NT-01 box @example");
  const event = exampleEvent("restock", new Date(NOW));
  const card = event.card!;
  files.outbox = { events: [event] };
  calls = [];
  await tick(env, env.ADDRESS, NOW, call);
  const pending = await store.reminders(NOW + 120_000);
  expect(pending).toHaveLength(1);
  expect(calls.some((c) => JSON.stringify(c.body).includes('"callback_data":"ack"'))).toBe(true);
  const checked = new Date(NOW + 90_000).toISOString();
  const ref = { supplier: card.supplier!.id, unit: card.product.unit, product: card.product.id };
  files.cards = { ...data, cards: [{ ...card, verification: { ...card.verification, verified_at: checked } }] };
  files.live = {
    sources: [{ offer: ref, health: "ok", status_reliable: true, url: card.url, last_checked_at: checked }],
    offers: [{ ...ref, checked_at: checked, state: card.purchase.state, currency: card.price.currency, price_minor: card.price.minor }],
    history: [],
  };
  calls = [];
  return pending[0]!.message_id;
}

test("one reminder follows a newer check, even when two timer calls overlap", async () => {
  const original = await pendingAlert();
  await tick(env, env.ADDRESS, NOW + 119_000, call);
  expect(calls.filter((c) => c.method === "sendMessage")).toHaveLength(0);
  await Promise.all([0, 1].map(() => tick(env, env.ADDRESS, NOW + 120_000, call)));
  await tick(env, env.ADDRESS, NOW + 180_000, call);
  const messages = calls.filter((c) => c.method === "sendMessage");
  expect(messages).toHaveLength(1);
  expect(messages[0]!.body.reply_parameters.message_id).toBe(original);
  expect(messages[0]!.body.text).toContain("Stock reminder");
});

test.each(["ack", "reply", "missing", "mute", "off", "tracking"])("no reminder after %s", async (reason) => {
  const message_id = await pendingAlert();
  if (reason === "ack") {
    const press = (id: number) => onPress(env, { call, store }, {
      id: "q", from: { id }, data: "ack", message: { message_id, chat: { id, type: "private" } },
    }, NOW);
    await press(OWNER + 1);
    expect(await store.reminders(NOW + 120_000)).toHaveLength(1);
    await press(OWNER);
  }
  if (reason === "reply") await onMessage(env, { call, store }, {
    message_id: 55, reply_to_message: { message_id }, text: "/ack", chat: { id: OWNER, type: "private" },
  }, NOW);
  if (reason === "missing") delete files.live;
  if (reason === "mute") await store.toggle("muted", "example", NOW);
  if (reason === "off") await write("/reminders off");
  if (reason === "tracking") {
    await write("/untrack all");
    await write("/track OP-19 case");
  }
  calls = [];
  await tick(env, env.ADDRESS, NOW + 120_000, call);
  expect(calls.filter((c) => c.method === "sendMessage")).toHaveLength(0);
});

test("stock commands are restricted to the paired owner", async () => {
  for (const command of ["/stock", "/urgent", "/monitorhealth", "/tracking", "/track NT-01", "/reminders on"]) {
    await write(command, OWNER + 1);
    expect(calls).toHaveLength(0);
  }
  await write("/monitorhealth");
  expect(calls[0]!.body.text).toMatch(/נארוטו|Naruto/);
});

test("acknowledging one opening leaves the next cycle eligible", async () => {
  const id = await pendingAlert();
  expect(await store.acknowledge(id)).toBe(true);
  const next = NOW + 300_000;
  files.outbox = { events: [{ ...exampleEvent("restock", new Date(next)), id: "new-cycle" }] };
  await tick(env, env.ADDRESS, next, call);
  expect((await store.reminders(next + 120_000)).map(r => r.id)).toEqual(["new-cycle"]);
  expect(await store.reminders(next + 901_000)).toHaveLength(0);
});

test("stock commands require matching readings and a recorded transition for urgent results", async () => {
  await pendingAlert();
  const live = files.live as { offers: Record<string, unknown>[]; sources: { failures?: number }[]; history: unknown[] };
  const query = async (command: string) => {
    calls = [];
    await onMessage(env, { call, store }, {
      message_id: 56, text: command, chat: { id: OWNER, type: "private" },
    }, NOW + 120_000);
    return calls[0]!.body.text;
  };
  expect(await query("/stock")).toContain("NT-01");
  expect(await query("/urgent")).not.toContain("NT-01");
  live.history = [{ ...live.offers[0], points: [
    { at: new Date(NOW).toISOString(), state: "sold_out" },
    { at: new Date(NOW + 90_000).toISOString(), state: "in_stock" },
  ] }];
  expect(await query("/urgent")).toContain("NT-01");
  live.sources[0]!.failures = 1;
  expect(await query("/stock")).not.toContain("NT-01");
  expect(await query("/monitorhealth")).toContain("Failed: 1");
});

test("direct delivery applies tracking rules and offers ACK for a matching alert", async () => {
  await store.put("from", new Date(NOW - 3600_000).toISOString());
  await store.put("settings", JSON.stringify(settings({ images: false, categories: [] })));
  await write("/radar on");
  await write("/reminders on");
  await write("/track NT-01");
  calls = [];
  const event = exampleEvent("restock", new Date(NOW));
  const card = event.card!;
  const other = { ...event, id: "skip", card: { ...card, product: { ...card.product, code: "NT-02" } } };
  expect(await bring({ events: [other] })).toBe(200);
  expect(calls).toHaveLength(0);
  expect(await bring({ events: [event] })).toBe(200);
  expect(await store.reminders(NOW + 120_000)).toHaveLength(1);
});

test("/stock lists open pre-orders after what is in stock, and no One Piece decks", async () => {
  await store.put("settings", JSON.stringify(settings({ language: "en" })));
  const checked = new Date(NOW - 60_000).toISOString();
  const base = exampleEvent("restock", new Date(NOW)).card!;
  const publish = (folder: string, rows: [string, string, string][]) => {
    const cards = rows.map(([code, unit, state]) => ({
      ...base, id: `offer:${code}`, url: `https://example.com/${code}`, game: folder ? "one-piece" as const : base.game,
      product: { ...base.product, id: code.toLowerCase(), code, unit }, purchase: { ...base.purchase, state },
      verification: { ...base.verification, verified_at: checked },
    }));
    const ref = (c: (typeof cards)[number]) => ({ supplier: c.supplier!.id, product: c.product.id, unit: c.product.unit });
    files[`${folder}cards`] = { ...data, cards };
    files[`${folder}live`] = {
      sources: cards.map((c) => ({ offer: ref(c), health: "ok", status_reliable: true, url: c.url, last_checked_at: checked })),
      offers: cards.map((c) => ({ ...ref(c), checked_at: checked, state: c.purchase.state, currency: c.price.currency, price_minor: c.price.minor })),
      history: [],
    };
  };
  publish("", [["NT-01", "booster_box", "preorder"], ["NT-02", "booster_box", "in_stock"], ["NT-03", "booster_box", "sold_out"], ["NT-04", "booster_box", "announced"]]);
  publish("one-piece/", [["OP-19", "booster_case", "in_stock"], ["ST-37", "starter_deck", "in_stock"]]);
  calls = [];
  await write("/stock");
  const text: string = calls[0]!.body.text;
  expect(text.indexOf("NT-02")).toBeGreaterThan(-1);
  expect(text.indexOf("NT-01")).toBeGreaterThan(text.indexOf("NT-02"));
  expect(text).toContain("OP-19");
  for (const absent of ["NT-03", "NT-04", "ST-37"]) expect(text).not.toContain(absent);
});

test("only what can be ordered now reaches the owner, by push, list or round-up", async () => {
  const listed = (id: string, state: string, active = true): Event => ({ ...news(id, "new_product", { key: id, card: offer(id, { active, purchase: { ...offer(id).purchase, state, quantity: null } }) }), tags: ["push", "trusted"] });
  const all = [listed("open", "in_stock"), listed("pre", "preorder"), listed("sold", "sold_out", false), listed("soon", "announced"), listed("silent", "unknown")];
  expect(all.map((e) => decide(e, settings(), none, NOW).send)).toEqual(["now", "now", "no", "no", "no"]);
  // Following a product does not bring its closed offers either.
  expect(decide(all[2]!, settings(), { ...none, followed: new Set([all[2]!.card!.product.id]) }, NOW).send).toBe("no");
  await store.add(all, "");
  await deliver(to, world({ settings: settings({ images: false }) }));
  expect(calls).toHaveLength(2);
  const w = world({ recent: all, data: { ...data, cards: all.map((e) => e.card!) } });
  expect(open(w, "english")!.text).toContain("1 מתוך 2");
  expect(roundup(w, 0).text.match(/🆕/g)).toHaveLength(2);
});

test("news that waited is not sent when its offer closed meanwhile", async () => {
  const first = news("w1", "restock", { key: "w", card: { ...offer("w"), active: true } });
  const closed = news("w2", "sold_out", { key: "w", at: new Date(Date.parse(first.at) + 60_000).toISOString(), card: { ...offer("w"), active: false } });
  await store.add([first, closed], "");
  await deliver(to, world({}));
  expect(calls).toHaveLength(0);
});

test("the language stands beside every offer, also in a line without its card, and whether the shop names it", () => {
  const unsaid = offer("offer:u", { product: { ...exampleCard().product, code: "OP-18", unit: "blister", language: "ja", language_stated: false } });
  const v = new Voice(settings());
  const told = "יפנית (השפה לא כתובה בחנות)";
  const event = news("u", "restock", { card: unsaid });
  for (const text of [line(v, unsaid), renderEvent(event, settings()).text, renderPage(unsaid, settings(), {}, "").text, renderCard(unsaid, settings()).text, headline(v, event)]) expect(text).toContain(told);
  expect(headline(v, news("a", "restock"))).toBe("חדשות a · אנגלית");
  expect(headline(v, news("b", "new_supplier", { card: null }))).toBe("חדשות b");
  expect(line(v, offer("offer:a"))).not.toContain("לא כתובה");
});

const at = (minute: number) => new Date(NOW + minute * 60_000).toISOString();
const state = (whole: number, quick?: number | null) => ({ worker: { status: "ok", last_ok_at: at(whole), next_at: null }, stopped_after_minutes: 90, ...(quick !== undefined && { quick_ok_at: quick === null ? null : at(quick) }) });
/** What the owner is told in each minute, with GitHub's answer to a start. */
const minutes = (status: number) => {
  const usual = fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => (url.endsWith("/dispatches") ? new Response(null, { status }) : usual(url, init)));
  return async (minute: number, key = "k") => {
    calls = [];
    await tick({ ...env, GITHUB_TOKEN: key }, env.ADDRESS, NOW + minute * 60_000, call);
    return calls.filter((c) => c.method === "sendMessage").map((c) => c.body.text as string);
  };
};

test("a stop of the short checks alone is told once, and so is their return", async () => {
  const run = minutes(204);
  files.health = state(0, null);
  expect(await run(31)).toEqual([]);
  files.health = state(0);
  expect(await run(32)).toEqual([]);
  files.health = state(28, 5);
  expect(await run(35)).toEqual([]);
  const [said, ...more] = await run(36);
  expect(more).toEqual([]);
  expect(said).toContain("הבדיקות הקצרות נעצרו");
  expect(said).toContain("17:05");
  expect(said).toContain("ביקשתי מ-GitHub");
  expect(await run(37)).toEqual([]);
  files.health = state(28, 38);
  expect((await run(39))[0]).toContain("הקצרות חזרו");
  expect(await run(40)).toEqual([]);
});

test("a whole stop says since when and what came of starting it again, and gives the short checks time afterwards", async () => {
  const run = minutes(403);
  files.health = state(0, 0);
  const said = await run(91);
  expect(said).toHaveLength(1);
  expect(said[0]).toContain("17:00");
  expect(said[0]).toContain("403");
  files.health = state(100, 0);
  expect((await run(101)).join()).toContain("הניטור חזר");
  expect((await run(120)).join()).not.toContain("הקצרות");
  expect((await run(132)).join()).toContain("הקצרות נעצרו");
});

test("without a key a stop says that nothing can be started", async () => {
  files.health = state(0);
  expect((await minutes(204)(91, ""))[0]).toContain("אין לבוט מפתח");
});

test("a status file that cannot be read is told once after half an hour, and does not hide a known stop", async () => {
  const run = minutes(204);
  expect(await run(0)).toEqual([]);
  files.health = state(0);
  expect(await run(5)).toEqual([]);
  delete files.health;
  expect(await run(10)).toEqual([]);
  expect(await run(40)).toEqual([]);
  expect((await run(41))[0]).toContain("לא נקרא מאז");
  expect(await run(42)).toEqual([]);
  files.health = state(40);
  expect((await run(43))[0]).toContain("נקרא שוב");
  expect(await run(44)).toEqual([]);
});

test("the health page shows since when nothing reaches the owner", async () => {
  const shown = async () => ((await (await worker.fetch(new Request("https://bot.example/health"), env)).json()) as { owner_failed_at: string | null }).owner_failed_at;
  const run = minutes(204);
  files.health = state(0);
  await store.put("registered", "x");
  await run(1);
  expect(await shown()).toBeNull();
  const broken: Call = async (method) => { if (method.startsWith("send")) throw new TelegramError("blocked", 403); return {} as never; };
  for (const minute of [91, 92]) await tick(env, env.ADDRESS, NOW + minute * 60_000, broken);
  expect(await shown()).toBe(at(91));
  // It was not taken, so it is told now.
  expect((await run(93))[0]).toContain("הניטור נעצר");
  expect(await shown()).toBeNull();
});

test("English offers stand before others of the same list, which stay and say their language", () => {
  const as = (id: string, language: string, premium: number) => offer(id, { product: { ...exampleCard().product, language, unit: "booster_box", id: `nt-01-${language}` }, price: { ...exampleCard().price, premium, change: premium }, verification: { ...exampleCard().verification, found_at: new Date(NOW).toISOString() } });
  // The French one is the better bargain.
  const cards = [as("offer:fr", "fr", -30), as("offer:en", "en", -5)];
  const mine = world({ data: { ...data, cards } });
  expect(offerList(mine, "latest", 0).text).toContain("אנגלית");
  expect(offerList(mine, "latest", 1).text).toContain("צרפתית");
  expect(offerList(mine, "drops", 0).text).toContain("אנגלית");
  expect(offerList(mine, "drops", 1).text).toContain("צרפתית");
  for (const text of [roundup(mine, NOW).text, renderBundle(cards.map((card) => news(card.id, "restock", { card })), settings()).text]) {
    expect(text).toContain("צרפתית");
    expect(text.indexOf("אנגלית")).toBeLessThan(text.indexOf("צרפתית"));
  }
  expect(prices(mine, null).buttons[0]![0]!.text).toContain("אנגלית");
});

test("news that waited is checked again before it is sent", async () => {
  const waited = NOW + 13 * 3_600_000;
  const [open, closed] = [offer("offer:x"), offer("offer:x", { purchase: { ...exampleCard().purchase, state: "sold_out" } })];
  const event = news("x", "restock", { card: { ...open, purchase: { ...open.purchase, state: "in_stock" } } });
  expect(outdated(event, [], NOW)).toBeNull();
  expect(outdated(event, [closed], NOW)).toBe("closed since");
  expect(outdated(event, [], waited)).toBe("not confirmed since");
  const again = { ...open, purchase: { ...open.purchase, state: "in_stock" }, verification: { ...open.verification, verified_at: new Date(waited).toISOString() } };
  expect(outdated(event, [again], waited)).toBeNull();
  // What was read before the news says nothing about it.
  const older = { ...closed, verification: { ...closed.verification, verified_at: new Date(NOW - 9 * 3_600_000).toISOString() } };
  expect(outdated(event, [older], NOW)).toBeNull();
  await store.add([event], "2026");
  await deliver(to, world({ data: { ...data, cards: [closed] } }));
  expect(calls).toEqual([]);
  expect(await statuses()).toEqual({ x: "skipped" });
});

test("the whole card names the class of the offer", () => {
  const card = offer("offer:a");
  const text = (grade?: string) => renderCard({ ...card, verification: { ...card.verification, grade } }, settings({ language: "en" }), { marks: none }).text;
  expect(text("high_risk")).toContain("Class: High risk");
  expect(text("something new")).not.toContain("Class:");
  expect(text()).not.toContain("Class:");
});
