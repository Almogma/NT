import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import ordersSchema from "../../orders/schema.sql?raw";
import { TelegramError, type Call } from "./api";
import { nextDay, purchases, type Ordered } from "./orders";
import { NEXT } from "./orderspage";
import schema from "./schema.sql?raw";
import { DEFAULTS } from "./settings";
import { Store } from "./store";
import { onMessage, onPress, tick, type Env } from "./worker";

/** Everything here is made up. */
const order = (over: Partial<Ordered> = {}): Ordered => ({
  id: "x-1", supplier: "x", supplierName: "Example <Shop>", number: "1001", title: { en: "NT-01 Example, English", he: "NT-01 דוגמה, אנגלית" }, unit: "booster_box", quantity: 2, allocated: null, allocation: "unconfirmed",
  paid: 100, refunded: null, stage: "fully_paid", shipping: null, shippingPaid: false, disputeBy: "2027-06-25", cancelled: false, release: "2027-06-25", ...over,
});
const one = (rows: Ordered[], notes: Record<string, object> = {}) => {
  const key = purchases(rows, new Map())[0]!.key;
  return purchases(rows, new Map(Object.entries(notes).map(([k, v]) => [`order:${key}:${k}`, JSON.stringify(v)])))[0]!;
};

test("the days of the reminders, and that a missed day is made up for once", () => {
  const p = one([order()]);
  expect([nextDay(p, "a", "2027-01-01"), nextDay(p, "s", "2027-01-01"), nextDay(p, "d", "2027-01-01")]).toEqual(["2027-04-26", null, "2027-05-26"]);
  expect(nextDay(p, "d", "2027-06-13")).toBe("2027-06-13");
  expect(nextDay(one([order()], { d: { last: "2027-06-13" } }), "d", "2027-06-13")).toBe("2027-06-18");
  expect(nextDay(one([order()], { d: { last: "2027-06-24" } }), "d", "2027-06-25")).toBe("2027-06-25");
  expect(nextDay(one([order()], { d: { last: "2027-06-25" } }), "d", "2027-06-25")).toBeNull();
  expect(nextDay(p, "d", "2027-06-26")).toBeNull();
  expect(nextDay(one([order({ release: null })]), "a", "2027-01-01")).toBeNull();
});

test("shipping is asked about after the allocation, or once it has a price", () => {
  const firm = [order({ allocation: "retailer_confirmed", allocated: 1 })];
  expect(nextDay(one(firm), "a", "2027-05-01")).toBeNull();
  expect(nextDay(one(firm), "s", "2027-05-01")).toBe("2027-05-01");
  expect(nextDay(one(firm, { s: { last: "2027-05-01" } }), "s", "2027-05-01")).toBe("2027-05-08");
  const priced = [order({ shipping: { amount: 50, currency: "USD" } })];
  expect(nextDay(one(priced, { s: { last: "2027-05-01" } }), "s", "2027-05-02")).toBe("2027-05-04");
  // No day passes without an end: what was missed is due today.
  expect(nextDay(one(priced, { s: { last: "2027-05-01" } }), "s", "2027-05-20")).toBe("2027-05-20");
  for (const settled of [order({ shippingPaid: true, allocated: 2 }), order({ stage: "shipped" })]) expect(nextDay(one([settled]), "s", "2027-05-01")).toBeNull();
});

test("records with one number are one order, and only money that is at risk counts", () => {
  const all = purchases([order(), order({ id: "x-2", unit: "starter_deck" }), order({ id: "y", number: null })], new Map());
  expect(all.map((p) => p.rows.length)).toEqual([2, 1]);
  expect(one([order({ stage: "delivered" })]).over).toBe(true);
  expect(one([order({ cancelled: true, refunded: 100 })]).over).toBe(true);
  const unrefunded = one([order({ cancelled: true })]);
  expect([unrefunded.over, unrefunded.disputeBy]).toEqual([false, "2027-06-25"]);
  expect(nextDay(unrefunded, "a", "2027-06-20")).toBeNull();
  expect(one([order()], { d: { done: true } }).over).toBe(true);
});

// ---------- In the bot ----------

function database(sql: string): D1Database {
  const db = new DatabaseSync(":memory:");
  db.exec(sql);
  const prepare = (text: string, values: SQLInputValue[] = []): D1PreparedStatement => ({
    bind: (...v) => prepare(text, v),
    async all<T>() {
      const results = db.prepare(text).all(...values) as T[];
      return { results, meta: { changes: (db.prepare("SELECT changes() AS n").get() as { n: number }).n } };
    },
    run<T>() { return this.all<T>(); },
    async first<T>() { return ((db.prepare(text).get(...values) as T | undefined) ?? null); },
  });
  return { prepare, batch: async <T>(all: D1PreparedStatement[]) => { const out: D1Result<T>[] = []; for (const s of all) out.push(await s.all<T>()); return out; } };
}
const [OWNER, DANA] = [42, 77];
const DAY = 86_400_000;
/** 12:20 in Israel. */
const at = (day: string): number => Date.parse(`${day}T10:20:00Z`);
let calls: { method: string; body: Record<string, any> }[];
let fail: TelegramError | null;
const call: Call = async <T>(method: string, body: Record<string, any>) => {
  if (fail && method === "sendMessage") throw fail;
  calls.push({ method, body });
  return { message_id: 100 + calls.length } as T;
};
let env: Env;
let store: Store;
const record = async (...rows: Ordered[]): Promise<void> => {
  await env.ORDERS!.prepare("DELETE FROM orders").run();
  for (const row of rows) await env.ORDERS!.prepare("INSERT INTO orders VALUES (?, ?)").bind(row.id, JSON.stringify({ ...row, log: [{ text: "a private note" }], payments: [] })).run();
};
beforeEach(async () => {
  calls = [];
  fail = null;
  env = { DB: database(schema), ORDERS: database(ordersSchema), DATA: "https://data.example", ADDRESS: "https://bot.example/telegram", TELEGRAM_BOT_TOKEN: "1:secret" };
  store = new Store(env.DB);
  await store.put("owner", String(OWNER));
  await store.put("settings", JSON.stringify({ ...DEFAULTS, categories: [] }));
  await store.admit(DANA, "Dana", at("2027-01-01"));
  await record(order(), order({ id: "x-2", unit: "starter_deck", quantity: 1 }));
  vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 404 })));
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const texts = (id = OWNER): string[] => calls.filter((c) => c.body.chat_id === id && c.body.text).map((c) => c.body.text);
const ours = (): string[] => texts().filter((t) => t.includes("Example"));
const run = async (now: number): Promise<void> => {
  await tick(env, env.ADDRESS, now, call);
};
const write = (text: string, id = OWNER) => onMessage(env, { call, store }, { message_id: 1, text, chat: { id, type: "private" }, from: { id } }, at("2027-01-01"));
const tap = (data: string, id = OWNER, rows: any[] = []) => onPress(env, { call, store }, { id: "q", data, from: { id }, message: { message_id: 7, chat: { id, type: "private" }, reply_markup: { inline_keyboard: rows } } }, at("2027-01-01"));

test("a new order is announced once, and its reminders come by themselves", async () => {
  await run(at("2027-01-01"));
  await run(at("2027-01-01") + 60_000);
  await run(at("2027-01-02"));
  expect(ours()).toHaveLength(1);
  expect(ours()[0]).toMatch(/Example &lt;Shop&gt;[\s\S]*1001[\s\S]*26 באפריל 2027[\s\S]*25 ביוני 2027[\s\S]*26 במאי 2027/);
  calls = [];
  await run(at("2027-05-26"));
  await run(at("2027-05-26") + 3_600_000);
  expect(ours()).toHaveLength(2); // the allocation's missed day, and the dispute
  expect(ours()[1]).toMatch(/מחלוקת[\s\S]*בעוד 30 ימים[\s\S]*ההשקה ב/);
  expect(ours().join()).not.toMatch(/undefined|NaN|\{\w|private note/);
  calls = [];
  await record(order({ allocated: 2, allocation: "retailer_confirmed", shipping: { amount: 45.5, currency: "SGD" } }));
  await run(at("2027-05-27"));
  expect(ours()).toHaveLength(1);
  expect(ours()[0]).toContain("45.50");
  expect(texts(DANA).join()).not.toMatch(/Example|הזמנות שלי/);
});

test("nothing comes at night or in quiet hours, but later that day", async () => {
  await run(Date.parse("2027-01-01T04:00:00Z"));
  await store.put("settings", JSON.stringify({ ...DEFAULTS, categories: [], quiet: { from: 9, to: 14 } }));
  await run(at("2027-01-01"));
  expect(ours()).toEqual([]);
  await run(at("2027-01-01") + 2 * 3_600_000);
  expect(ours()).toHaveLength(1);
});

test("what Telegram refused is tried again, and not every minute", async () => {
  fail = new TelegramError("no", 400);
  await run(at("2027-01-01"));
  fail = null;
  await run(at("2027-01-01") + 60_000);
  expect(ours()).toEqual([]);
  await run(at("2027-01-01") + 16 * 60_000);
  expect(ours()).toHaveLength(1);
});

test("when the orders cannot be read for a day, it says so once", async () => {
  await env.ORDERS!.prepare("DROP TABLE orders").run();
  for (const day of ["2027-01-01", "2027-01-03", "2027-01-04"]) await run(at(day));
  expect(texts().filter((t) => t.includes("אי אפשר לקרוא"))).toHaveLength(1);
  await write("/orders");
  expect(texts().at(-1)).toContain("אי אפשר לקרוא");
});

test("a mark stops its reminder, starts the next one and can be taken back", async () => {
  const key = purchases([order()], new Map())[0]!.key;
  await write("/orders");
  const buttons = calls.at(-1)!.body.reply_markup.inline_keyboard.flat().map((b: any) => b.callback_data);
  expect(buttons).toEqual([`or:a:${key}:p`, `or:d:${key}:p`, undefined, "m"]);
  await tap(`or:a:${key}:p`);
  expect(texts().at(-1)).toContain("המשלוח עוד לא שולם. תזכורת: היום");
  const row = [[{ text: "x", callback_data: `or:d:${key}` }], [{ text: "y", callback_data: "or" }]];
  await tap(`or:d:${key}`, OWNER, row);
  const edited = calls.findLast((c) => c.method === "editMessageReplyMarkup")!.body.reply_markup.inline_keyboard;
  expect(edited[0][0].text).toContain("ביטול");
  expect(edited[1]).toEqual(row[1]);
  await run(at("2027-06-25"));
  expect(ours().filter((t) => t.includes("🔔"))).toEqual([]);
  await tap(`or:d:${key}`, OWNER, edited);
  await store.drop(NEXT);
  await run(at("2027-06-25") + 60_000);
  expect(ours().filter((t) => t.includes("🔔"))).toHaveLength(2);
});

test("a friend cannot see or touch the orders", async () => {
  const key = purchases([order()], new Map())[0]!.key;
  await write("/orders", DANA);
  await write("/menu", DANA);
  for (const data of ["or", `or:d:${key}`, `or:d:${key}:p`]) await tap(data, DANA);
  await run(at("2027-06-25"));
  expect(JSON.stringify(calls.filter((c) => c.body.chat_id === DANA))).not.toMatch(/Example|"or[:"]|1001/);
  expect((await store.memory()).meta.has(`order:${key}:d`) && JSON.parse((await store.memory()).meta.get(`order:${key}:d`)!).done).toBeFalsy();
});

test("without the orders' database nothing breaks", async () => {
  delete env.ORDERS;
  await run(at("2027-01-01") + DAY);
  expect(ours()).toEqual([]);
});
