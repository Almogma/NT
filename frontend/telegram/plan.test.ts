import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Call } from "./api";
import { doorOf } from "./door";
import { exampleCard, exampleEvent } from "./examples";
import { BOUGHT, NO_PLAN, PLAN, judge, planOf, readPlan, type Plan, type Planned } from "./plan";
import { renderBundle, renderEvent } from "./render";
import schema from "./schema.sql?raw";
import { DEFAULTS } from "./settings";
import { Store } from "./store";
import type { Card, Event } from "./types";
import { onMessage, onPress, tick, type Env } from "./worker";

const NOW = Date.parse("2026-12-24T15:00:00Z");
const RATES = { USD: 3.5, EUR: 4 };
/** A shop in Germany that sends to Israel for 20 euros an order. All numbers here are made up. */
function offer(more: { price?: Partial<Card["price"]>; purchase?: Partial<Card["purchase"]>; shipping?: Partial<Card["shipping"]>; product?: Partial<Card["product"]>; tier?: string } = {}): Card {
  const c = exampleCard(new Date(NOW));
  return {
    ...c, tier: more.tier ?? "interesting", url: "https://shop.example/products/nt-01", supplier: { ...c.supplier!, country: "DE" },
    product: { ...c.product, holds: [{ kind: "booster_case", contains: "booster_box", quantity: 12 }, { kind: "booster_box", contains: "booster_pack", quantity: 24 }], ...more.product },
    price: { ...c.price, minor: 10000, currency: "EUR", ...more.price },
    shipping: { ...c.shipping, usa: "no", shipmycards: "no", rates: [{ to: "IL", price: { amount: 20, currency: "EUR" } }], ...more.shipping },
    purchase: { ...c.purchase, quantity: null, max_per_customer: null, ...more.purchase },
  };
}
const planned = (plan: Partial<Plan>, bought: Planned["bought"] = []): Planned => ({ ...NO_PLAN, ...plan, bought });
const look = (card: Card, plan: Planned | null) => judge(card, plan, RATES, NOW);
const toDoor = (card: Card, n: number): number => doorOf(card, RATES, n)!.ways[0]!.total;

test("an offer fits up to the number, the budget and the shop's own limit", () => {
  const card = offer();
  const b = { max: 1000, count: 3 };
  expect(look(card, planned({ b }))).toMatchObject({ is: "fits", count: 3, counted: true, ceiling: null });
  expect(look(offer({ purchase: { max_per_customer: 1 } }), planned({ b }))).toMatchObject({ is: "fits", count: 1 });
  expect(look(offer({ purchase: { quantity: 2 } }), planned({ b }))).toMatchObject({ is: "fits", count: 2 });
  // To the cent: two fit a budget of exactly what two cost.
  const two = Math.ceil(toDoor(card, 2) * 100) / 100;
  expect(look(card, planned({ b, budget: two }))).toMatchObject({ is: "fits", count: 2 });
  expect(look(card, planned({ b, budget: two - 1 }))).toMatchObject({ is: "fits", count: 1 });
  expect(look(card, planned({ b: { max: 1000, count: null } }))).toMatchObject({ is: "fits", count: 1, counted: false, ceiling: null });
});

test("two prices make a great band, one to consider, and one around the highest", () => {
  const card = offer();
  const one = toDoor(card, 1);
  const at = (great: number, max: number, count: number | null = null) => look(card, planned({ b: { great, max, count } }));
  expect(at(one + 1, one * 2)).toMatchObject({ is: "fits", band: "great", counted: false, ceiling: null });
  expect(at(one - 1, one * 2)).toMatchObject({ is: "fits", band: "consider" });
  expect(at(one / 2, one * 1.02)).toMatchObject({ is: "fits", band: "edge" });
  expect(at(one / 2, one * 0.98)).toMatchObject({ is: "fits", band: "edge" });
  expect(at(one / 2, one * 0.9)).toMatchObject({ is: "dear" });
  // One limit has no such edge.
  expect(look(card, planned({ b: { max: one * 0.98, count: null } }))).toMatchObject({ is: "dear" });
  const event: Event = { ...exampleEvent("new_preorder", new Date(NOW)), card };
  const said = (great: number, max: number) => renderEvent(event, DEFAULTS, { rates: RATES, plan: planned({ b: { great, max, count: null } }) }).text.split("\n")[0]!;
  expect(said(one + 1, one * 2)).toContain("מחיר מצוין לפי התוכנית</b>");
  expect(said(one - 1, one * 2)).toContain("שווה לשקול לפי התוכנית</b>");
  expect(said(one / 2, one)).toContain("כנראה יקר מדי לתוכנית</b>");
  for (const text of [said(one + 1, one * 2), said(one - 1, one * 2), said(one / 2, one)]) expect(text).not.toMatch(/לקנות|undefined|NaN|\{/);
});

test("an offer that leaves too little for the rest of the plan says so", () => {
  const card = offer();
  const [one, two] = [toDoor(card, 1), toDoor(card, 2)];
  const c = { great: 6000, max: 9000, count: 1 };
  const b = { great: one / 2, max: one * 2, count: 2 };
  // Two leave enough for the case.
  expect(look(card, planned({ b, c, budget: 6000 + two }))).toMatchObject({ band: "consider", count: 2, short: 0 });
  // One leaves enough for the case and the other box at a great price, and two do not.
  const between = planned({ b, c, budget: 6000 + Math.max(one + one / 2, two - 1) });
  expect(look(card, between)).toMatchObject({ band: "consider", short: 0 });
  const short = planned({ b, c, budget: 6000 + one });
  expect(look(card, short)).toMatchObject({ band: "consider", count: 1 });
  expect((look(card, short) as { short: number }).short).toBeCloseTo(one / 2, 1);
  const said = (plan: Planned) => renderEvent({ ...exampleEvent("new_preorder", new Date(NOW)), card }, DEFAULTS, { rates: RATES, plan }).text;
  expect(said(short)).toMatch(/אחרי הקנייה יחסרו .*להשלמת שאר התוכנית/);
  expect(said(planned({ b, c, budget: 60000 }))).not.toContain("יחסרו");
  expect(said(planned({ b, c }))).not.toContain("יחסרו");
});

test("with a budget and no number, the offer says how many the budget can pay for", () => {
  const b = { max: 1000, count: null };
  const ceiling = (budget: number, card = offer(), bought: Planned["bought"] = []) => (look(card, planned({ b, budget }, bought)) as { ceiling: number }).ceiling;
  const n = ceiling(50000);
  expect(look(offer(), planned({ b, budget: 50000 }))).toMatchObject({ is: "fits", count: 1, counted: false });
  expect(n).toBeGreaterThan(12);
  expect(toDoor(offer(), n)).toBeLessThanOrEqual(50000);
  expect(Math.min(...doorOf(offer(), RATES, n + 1)!.ways.map((w) => w.total))).toBeGreaterThan(50000);
  expect(ceiling(50000, offer({ purchase: { max_per_customer: 4 } }))).toBe(4);
  expect(ceiling(50000, offer(), [{ id: "1", unit: "c", count: 2, ils: 49000, at: 1 }])).toBeLessThan(3);
  const text = renderEvent({ ...exampleEvent("new_preorder", new Date(NOW)), card: offer() }, DEFAULTS, { rates: RATES, plan: planned({ b, budget: 50000 }) }).text;
  expect(text).toContain(`התקציב שנשאר מספיק לכל היותר ל-${n}`);
  expect(text).not.toContain("לקנות");
  // A shop that takes no order of one is measured at its smallest.
  expect(look(offer({ shipping: { minimum: { amount: null, boxes: 3 } } }), planned({ b, budget: 50000 }))).toMatchObject({ count: 3 });
});

test("what was bought is taken off the number and the budget", () => {
  const b = { max: 1000, count: 3 };
  const bought = [{ id: "1", unit: "b" as const, count: 2, ils: 900, at: 1 }];
  expect(look(offer(), planned({ b }, bought))).toMatchObject({ is: "fits", count: 1 });
  // At least two were wanted. They are there, and a further one is still measured.
  expect(look(offer(), planned({ b: { max: 1000, count: 2 } }, bought))).toMatchObject({ is: "fits", count: 1, counted: false, wanted: true });
  expect(look(offer(), planned({ b, budget: 1000 }, bought))).toEqual({ is: "budget", left: 100 });
  expect(look(offer(), planned({ b, budget: 900 }, bought))).toEqual({ is: "budget", left: 0 });
});

test("the price is measured to the door and not at the shop", () => {
  const card = offer();
  const one = toDoor(card, 1);
  expect(one).toBeGreaterThan(400);
  const verdict = look(card, planned({ b: { max: 410, count: 1 } }));
  expect(verdict?.is).toBe("dear");
  expect((verdict as { over: number }).over).toBeCloseTo(one - 410, 5);
  expect(look(card, planned({ b: { max: 300, count: 1 } }))?.is).toBe("dear");
  // Two share the shipping: each costs less than one alone.
  const each = toDoor(card, 2) / 2;
  if (each < one) expect(look(card, planned({ b: { max: (each + one) / 2, count: 2 } }))).toMatchObject({ is: "fits", count: 2 });
});

test("an unknown part never makes a sure answer", () => {
  const unpriced = offer({ shipping: { rates: [] } });
  const plan = planned({ b: { max: 1000, count: 1 } });
  const verdict = look(unpriced, plan);
  expect(verdict).toMatchObject({ is: "maybe", count: 1 });
  expect((verdict as { room: number }).room).toBeCloseTo(1000 - toDoor(unpriced, 1), 5);
  expect(look(unpriced, planned({ b: { max: 300, count: 1 } }))?.is).toBe("dear");
  expect(look(offer({ tier: "needs_verification" }), plan)).toMatchObject({ is: "maybe", verify: true });
  expect(look(offer({ price: { kind: "deposit" } }), plan)).toEqual({ is: "unknown", why: "deposit" });
  expect(look(offer({ price: { minor: null } }), plan)).toEqual({ is: "unknown", why: "price" });
  expect(look(offer({ shipping: { israel: "no" } }), plan)).toEqual({ is: "unknown", why: "door" });
  expect(look(offer({ shipping: { minimum: { amount: null, boxes: 6 } } }), plan)).toEqual({ is: "unknown", why: "minimum" });
});

test("the plan is silent on what it does not name", () => {
  const plan = planned({ b: { max: 1000, count: 1 } });
  expect(look(offer(), null)).toBeNull();
  expect(look(offer(), planned({ budget: 5000 }))).toBeNull();
  expect(look(offer({ product: { unit: "booster_case" } }), plan)).toBeNull();
  expect(look(offer({ product: { unit: "starter_deck" } }), plan)).toBeNull();
  expect(look({ ...offer(), game: "one-piece" }, plan)).toBeNull();
  expect(look(offer({ purchase: { state: "sold_out" } }), plan)).toBeNull();
  expect(look(offer({ product: { language: "ja" } }), plan)).toBeNull();
  expect(look(offer({ product: { language: "ja" } }), { ...plan, every_language: true })?.is).toBe("fits");
});

test("the plan is read in Hebrew and English, and anything unclear changes nothing", () => {
  const b = { max: 900, count: 4 };
  expect(readPlan("בוקס 900 4 קייס 9,500 1 תקציב 20,000", NO_PLAN)).toEqual({ plan: { b, c: { max: 9500, count: 1 }, budget: 20000 }, bought: [] });
  expect(readPlan("box 900₪ 4\nbudget 1,000,000", NO_PLAN)?.plan).toEqual({ b, budget: 1_000_000 });
  expect(readPlan("בוקס עד 800 ש\"ח", { ...NO_PLAN, b })?.plan).toEqual({ b: { max: 800, count: 4 } });
  expect(readPlan("בוקס 800 ללא", { ...NO_PLAN, b })?.plan).toEqual({ b: { max: 800, count: null } });
  expect(readPlan("קייס ללא תקציב ללא", NO_PLAN)?.plan).toEqual({ c: null, budget: null });
  expect(readPlan("קניתי בוקס 2 1,800", NO_PLAN)).toEqual({ plan: {}, bought: [{ unit: "b", count: 2, ils: 1800 }] });
  expect(readPlan("קייס 2,000-3,000 בוקס 100", NO_PLAN)?.plan).toEqual({ c: { great: 2000, max: 3000, count: null }, b: { max: 100, count: null } });
  expect(readPlan("קייס 2000 - 3000 2", NO_PLAN)?.plan).toEqual({ c: { great: 2000, max: 3000, count: 2 } });
  for (const bad of ["", "קייס 3000-2000", "קייס 0-100", "קייס 5-6-7", "בוקס", "900", "בוקס אלף", "בוקס 900 1.5", "בוקס 900 4 5", "בוקס -5", "בוקס 0", "תקציב", "קניתי בוקס 2", "קניתי 2 בוקס 100", "בוקס 900 שלום", "תקציב 1e9", "constructor 5"]) expect(readPlan(bad, NO_PLAN), bad).toBeNull();
});

test("a push says what to do, with the product's own page behind it", () => {
  const event: Event = { ...exampleEvent("new_preorder", new Date(NOW)), card: offer() };
  const plan = planned({ b: { max: 1000, count: 2 } });
  const said = (p: Planned | null, card = offer()) => renderEvent({ ...event, card }, DEFAULTS, { rates: RATES, plan: p });
  const fits = said(plan);
  expect(fits.text).toContain("מחיר מצוין לפי התוכנית, לקנות 2");
  expect(fits.text.indexOf("מחיר מצוין")).toBeLessThan(fits.text.indexOf("Example Shop"));
  expect(fits.buttons.flat().map((b) => b.url)).toContain("https://shop.example/products/nt-01");
  expect(fits.buttons.flat().some((b) => b.callback_data?.startsWith("pb:b:2:"))).toBe(true);
  const dear = said(planned({ b: { max: 300, count: 2 } }));
  expect(dear.text).toContain("יקר לפי התוכנית");
  expect(dear.buttons.flat().some((b) => b.callback_data?.startsWith("pb:"))).toBe(false);
  expect(said(plan, offer({ shipping: { rates: [] } })).text).toMatch(/אולי מחיר מצוין.*לפחות.*נשאר מצוין רק אם משלוח עד הבית/s);
  expect(said(null).text).not.toContain("תוכנית");
  expect(renderEvent(event, DEFAULTS, { rates: RATES, plan }, true).text).not.toContain("תוכנית");
  expect(renderBundle([event, event], DEFAULTS, { rates: RATES, plan, now: NOW }).text).toContain("✅ מחיר מצוין לפי התוכנית, לקנות 2");
  for (const text of [fits.text, dear.text]) expect(text).not.toMatch(/\{|undefined|NaN/);
});

// ---------- In the bot ----------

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
const [OWNER, DANA] = [42, 77];
let calls: { method: string; body: Record<string, any> }[];
const call: Call = async <T>(method: string, body: Record<string, any>) => (calls.push({ method, body }), { message_id: 100 + calls.length } as T);
let files: Record<string, unknown>;
let env: Env;
let store: Store;
beforeEach(async () => {
  calls = [];
  files = { cards: { version: 1, generated_at: new Date(NOW).toISOString(), rates: RATES, cards: [offer()], suppliers: [], products: [], releases: [] }, outbox: { events: [] } };
  env = { DB: database(), DATA: "https://data.example", ADDRESS: "https://bot.example/telegram", TELEGRAM_BOT_TOKEN: "1:secret" };
  store = new Store(env.DB);
  for (const [key, value] of [["owner", String(OWNER)], ["from", new Date(NOW - 86_400_000).toISOString()], ["round", `2026-12-24 17 ${NOW}`]] as const) await store.put(key, value);
  await store.admit(DANA, "Dana", NOW - 1000);
  await env.DB.prepare("INSERT INTO friend_meta VALUES (?, 'round', ?)").bind(DANA, `2026-12-24 17 ${NOW}`).run();
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const file = files[/\/(\w+)\.json$/.exec(url)?.[1] ?? ""];
    return file ? Response.json(file) : new Response(null, { status: 404 });
  }));
});
afterEach(() => vi.unstubAllGlobals());
const write = (text: string, id = OWNER, message_id = 1) => onMessage(env, { call, store }, { message_id, text, chat: { id, type: "private" }, from: { id } }, NOW);
const tap = (data: string, id = OWNER, message_id = 7, rows: any[] = []) => onPress(env, { call, store }, { id: "q", data, from: { id }, message: { message_id, chat: { id, type: "private" }, reply_markup: { inline_keyboard: rows } } }, NOW);
const sent = (id: number): any[] => calls.filter((c) => c.body.chat_id === id && /^(send|edit)Message(Text)?$|sendPhoto/.test(c.method)).map((c) => c.body);
const textOf = (b: any): string => b.text ?? b.caption;
const plan = async (): Promise<Planned | null> => planOf((await store.memory()).meta);
const event = (id: string): Event => ({ ...exampleEvent("new_preorder", new Date(NOW + 1000)), id, key: `offer:${id}`, tags: ["push", "trusted"], card: { ...offer(), id } });

test("the plan is set by a message, shown with what fits now, and deleted after a question", async () => {
  await write("/plan");
  expect(textOf(sent(OWNER).at(-1))).toContain("לא נקבע");
  await write("/plan בוקס 1000 3 תקציב 5000");
  const page = textOf(sent(OWNER).at(-1));
  expect(page).toMatch(/התוכנית נשמרה[\s\S]*מתאים עכשיו[\s\S]*Example Shop[\s\S]*לקנות 3/);
  await write("/plan בוקס abc");
  expect(textOf(sent(OWNER).at(-1))).toContain("שום דבר לא השתנה");
  expect(await plan()).toMatchObject({ b: { max: 1000, count: 3 }, budget: 5000 });
  await write("/plan קניתי בוקס 1 480", OWNER, 9);
  await write("/plan קניתי בוקס 1 480", OWNER, 9); // Telegram may call twice
  expect((await plan())!.bought).toHaveLength(1);
  await tap("pl:undo:m9-0");
  expect((await plan())!.bought).toEqual([]);
  await tap("pl:lang");
  expect((await plan())!.every_language).toBe(true);
  await tap("pl:ask");
  expect(await plan()).not.toBeNull();
  await tap("pl:clear");
  expect(await plan()).toBeNull();
  for (const b of sent(OWNER)) expect(textOf(b)).not.toMatch(/undefined|NaN|\{\w/);
});

test("a purchase is noted once under its message and can be taken back", async () => {
  await store.put(PLAN, JSON.stringify({ b: { max: 1000, count: 3 } }));
  const other = [{ text: "x", url: "https://shop.example" }];
  const rows = () => calls.findLast((c) => c.method === "editMessageReplyMarkup")!.body.reply_markup.inline_keyboard;
  await tap("pb:b:3:450", OWNER, 7, [other, [{ text: "b", callback_data: "pb:b:3:450" }]]);
  expect(await store.memory().then((m) => [...m.meta.keys()].filter((k) => k.startsWith(BOUGHT)))).toEqual([]);
  expect(rows()[0]).toEqual(other);
  expect(rows()[1].map((b: any) => b.callback_data)).toEqual(["pn:b:1:450", "pn:b:2:450", "pn:b:3:450", "pn:b:4:450"]);
  const choice = rows();
  await tap("pn:b:2:450", OWNER, 7, choice);
  await tap("pn:b:2:450", OWNER, 7, choice);
  expect((await plan())!.bought).toMatchObject([{ id: "7", unit: "b", count: 2, ils: 900 }]);
  await tap("pd:b:2:450", OWNER, 7, rows());
  expect((await plan())!.bought).toEqual([]);
  expect(rows()).toHaveLength(2);
});

test("a friend never sees the plan, and cannot touch it", async () => {
  await write("/plan בוקס 1000 3");
  calls = [];
  await write("/plan", DANA);
  await write("/plan בוקס 1 1", DANA);
  expect(sent(DANA).map(textOf)).toEqual(Array(2).fill("אני לא מכיר את הפקודה הזאת."));
  for (const data of ["pl", "pl:clear", "pl:lang", "pn:b:1:5"]) await tap(data, DANA);
  await write("/cases", DANA);
  await write("/english", DANA);
  files.outbox = { events: [event("one")] };
  await tick(env, env.ADDRESS, NOW + 60_000, call);
  expect(textOf(sent(OWNER).at(-1))).toContain("מחיר מצוין לפי התוכנית, לקנות 3");
  expect(sent(DANA).length).toBeGreaterThan(4);
  expect(JSON.stringify(calls.filter((c) => c.body.chat_id === DANA))).not.toMatch(/תוכנית|"p[lbnd]:/);
  expect(await plan()).toMatchObject({ b: { max: 1000, count: 3 }, every_language: false, bought: [] });
});

test("among many updates, what fits comes on its own", async () => {
  await store.put(PLAN, JSON.stringify({ b: { max: 1000, count: 3 } }));
  const many = Array.from({ length: 10 }, (_, i) => event(`e${i}`)).map((e, i) => (i === 4 ? e : { ...e, card: { ...e.card!, price: { ...e.card!.price, minor: 90000 } } }));
  files.outbox = { events: many };
  await tick(env, env.ADDRESS, NOW + 60_000, call);
  const texts = sent(OWNER).map(textOf);
  expect(texts).toHaveLength(2);
  expect(texts[0]).toContain("לקנות 3");
  expect(texts[1]).toContain("יקר");
});
