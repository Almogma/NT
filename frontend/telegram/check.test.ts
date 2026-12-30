import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TelegramError, type Call } from "./api";
import { MOST_ASKED, domainOf, find, linkIn, type AskedShop, type ShopAnswer, type Shops } from "./check";
import schema from "./schema.sql?raw";
import { Store } from "./store";
import { onMessage, onPress, tick, type Env } from "./worker";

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

const NOW = Date.parse("2026-12-30T12:00:00Z");
const MINUTE = 60_000;
const [OWNER, FRIEND] = [42, 77];
const shop = (id: string, more: Partial<ShopAnswer> = {}): ShopAnswer => ({ id, name: `Shop ${id}`, country: "GR", site: `${id}.example`, score: 88, advice: "ok", because: [], warnings: [], rating: 4.7, reviews: 120, checked_at: "2026-12-28T10:00:00Z", ...more });
const seen = (host: string, failed = "", checked_at: string | null = "2026-12-30T12:03:00Z"): AskedShop => ({
  host, checked_at,
  checks: checked_at ? ["phishing_lists", "domain_age"].map((id) => ({ id, result: id === failed ? "failed" : "passed", text: `${id} text`, text_he: `טקסט ${id}`, url: "https://rdap.example/x" })) : [],
});
let shops: Shops;
let sent: { chat: number; text: string; buttons: string }[];
let started: any[];
let env: Env;
let store: Store;
let refuse: number | null;
let clock: number;
const call: Call = async <T>(method: string, body: any) => {
  if (body.chat_id === refuse) throw new TelegramError("blocked", 403);
  if (/^(send|editMessageText)/.test(method)) sent.push({ chat: body.chat_id, text: body.text ?? body.caption, buttons: JSON.stringify(body.reply_markup ?? null) });
  return { message_id: 1 } as T;
};
beforeEach(async () => {
  [sent, started, refuse, clock] = [[], [], null, NOW];
  shops = {
    generated_at: "2026-12-30T11:55:00Z",
    shops: [
      shop("good"),
      shop("bad", { score: 37, advice: "no", because: ["preorders"], warnings: [{ text: "Orders <never> came", text_he: "הזמנות <לא> הגיעו", url: "https://reviews.example/bad" }] }),
      shop("soso", { score: 72, advice: "careful", because: ["few_reviews", "orders_unknown"] }),
      shop("dim", { score: null, advice: "unknown", because: ["payment_unknown"], rating: null, reviews: null }),
      shop("stall", { site: "linktr.ee/stall", score: null, advice: "unknown" }),
      shop("mine", { site: "mine.myshopify.com" }),
    ],
    left_out: [{ host: "gone.example", name: "Gone", text: "Resealed packs", text_he: "חבילות שנאטמו מחדש", url: "https://reviews.example/gone" }],
    asked: [],
  };
  env = { DB: database(), DATA: "https://data.example", ADDRESS: "https://bot.example/telegram", TELEGRAM_BOT_TOKEN: "1:secret", GITHUB_TOKEN: "k" };
  store = new Store(env.DB);
  await store.put("owner", String(OWNER));
  await store.put("round", `2026-12-30 14 ${NOW}`);
  await store.admit(FRIEND, "Dan", NOW - MINUTE);
  const health = () => ({ worker: { status: "ok", last_ok_at: new Date(clock).toISOString(), next_at: null }, stopped_after_minutes: 90 });
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url.endsWith("/dispatches")) return started.push(JSON.parse(String(init!.body))), new Response(null, { status: 204 });
    if (url.endsWith("/shops.json")) return shops ? Response.json(shops) : new Response(null, { status: 404 });
    return url.endsWith("/health.json") ? Response.json(health()) : new Response(null, { status: 404 });
  });
});
afterEach(() => vi.unstubAllGlobals());

const write = async (text: string, id = OWNER, more: object = {}): Promise<string> => {
  sent = [];
  await onMessage(env, { call, store }, { message_id: 1, text, chat: { id, type: "private" }, ...more }, NOW);
  expect(sent).toHaveLength(1);
  return sent[0]!.text;
};
const run = async (minute: number): Promise<typeof sent> => {
  sent = [];
  clock = NOW + minute * MINUTE;
  await tick(env, env.ADDRESS, clock, call);
  // The round-up comes by its own hours.
  return (sent = sent.filter((m) => m.text.includes("ששאלת עליה")));
};
const asks = async () => (await store.asks()).map((a) => [a.host, a.chat, a.state]);

test("a link to a known shop gets its score, its warning signs and an advice", async () => {
  const good = await write("https://www.good.example/products/nt-01?x=1");
  expect(good).toContain("88/100");
  expect(good).toContain("אפשר לשלם שם");
  expect(good).toContain("לא מצאנו סימני אזהרה");
  const bad = await write("/check bad.example");
  expect(bad).toContain("⛔ לא לשלם שם");
  expect(bad).toContain("הציון נמוך");
  expect(bad).toContain('הזמנות &lt;לא&gt; הגיעו <a href="https://reviews.example/bad">');
  expect(bad).not.toContain("אפשר לשלם שם");
  const soso = await write("soso.example");
  expect(soso).toContain("רק בזהירות");
  expect(soso).toContain("לא מצאנו מידע על הזמנות אונליין");
  expect(soso).toContain("לא בהעברה");
  expect(await asks()).toEqual([]);
});

test("a shop that was left out, a marketplace, a short link and Bandai are told apart", async () => {
  expect(await write("https://shop.gone.example")).toContain("החלטת להשאיר");
  expect(await write("https://gone.example", FRIEND)).not.toContain("החלטת");
  expect(await write("https://www.ebay.com/itm/1")).toContain("המוכר");
  expect(await write("https://bit.ly/abc")).toContain("קישור מקוצר");
  expect(await write("https://www.naruto-cardgame.com/en/")).toContain("Bandai");
  expect(await write("/check")).toContain("example.com");
  expect(await write("/check hello")).toContain("לא מצאתי");
  expect(await write("https://linktr.ee/stall/x")).toContain("אין מספיק מידע");
  expect(await asks()).toEqual([]);
});

test("only the shop's own domain is the shop", () => {
  const kind = (url: string): string => { const f = find(shops, linkIn(url, []).found!); return f.kind === "shop" ? f.shop.id : f.kind; };
  expect(kind("https://m.good.example/")).toBe("good");
  expect(["https://good.example.evil.test", "https://good.example@evil.test/", "https://notgood.example", "https://ebay.shop", "https://other.myshopify.com", "https://linktr.ee/stallion"].map(kind)).toEqual(["new", "new", "new", "new", "new", "market"]);
  expect(kind("https://mine.myshopify.com/x")).toBe("mine");
  expect([domainOf("a.b.co.uk"), domainOf("a.b.com")]).toEqual(["b.co.uk", "b.com"]);
  for (const odd of ["https://127.0.0.1/", "https://localhost/", "https://[::1]/", "$(id).example", "a@b.example"]) expect(linkIn(odd, []).found).toBeNull();
  expect(linkIn("https://пример.example", []).found!.host).toMatch(/^xn--/);
});

test("a sale post is still read as a post, and offers to check the shop", async () => {
  const post = "Naruto Card Game NT-01 booster box English $100 https://fresh.example/p";
  expect(await write(post)).toContain("הפוסט ששלחת");
  expect(sent[0]!.buttons).toContain("ck:fresh.example");
  expect(await write("My favourite shop https://fresh.example/p")).toContain("עוד לא מכירים");
  sent = [];
  await onPress(env, { call, store }, { id: "q", data: "ck:good.example", from: { id: OWNER }, message: { message_id: 7, chat: { id: OWNER, type: "private" } } }, NOW);
  expect(sent[0]!.text).toContain("88/100");
});

test("an unknown shop is never called safe, is passed on, and each result comes by itself", async () => {
  const first = await write("https://fresh.example/box");
  expect(first).toContain("לא לשלם מראש");
  expect(first).toContain("רבע שעה");
  await write("fresh.example", FRIEND);
  expect(await run(0)).toEqual([]);
  expect(started).toEqual([{ ref: "claude/project-thread-d43y0l", inputs: { asked: "fresh.example" } }]);
  shops.asked = [seen("fresh.example", "domain_age")];
  const told = await run(3);
  expect(told.map((m) => m.chat).toSorted()).toEqual([OWNER, FRIEND]);
  expect(told[0]!.text).toContain("⚠️ טקסט domain_age");
  expect(told[0]!.text).toContain("לא לשלם מראש");
  await run(6);
  expect(started.at(-1)).toEqual({ ref: "claude/project-thread-d43y0l" });
  expect(await run(40)).toEqual([]);
  shops = { ...shops, shops: [...shops.shops, shop("fresh", { score: 81 })], asked: [] };
  expect((await run(80)).every((m) => m.text.includes("81/100"))).toBe(true);
  expect(sent).toHaveLength(2);
  expect(await asks()).toEqual([]);
});

test("a website on a list of dangerous ones is a clear no", async () => {
  shops.asked = [seen("trap.example", "phishing_lists")];
  expect(await write("https://trap.example")).toContain("⛔ לא לשלם שם");
  expect(sent[0]!.text).not.toContain("רבע שעה");
  expect(await run(0)).toEqual([]);
});

test("a known shop without a score goes first in the research, without a message until there is one", async () => {
  expect(await write("https://dim.example")).toContain("בראש התור");
  await run(0);
  expect(started[0].inputs).toEqual({ asked: "dim.example" });
  shops.asked = [seen("dim.example", "", null)];
  expect(await run(3)).toEqual([]);
  expect(await asks()).toEqual([["dim.example", OWNER, "checked"]]);
  expect((await run(31 * 1440))[0]!.text).toContain("עבר חודש");
  expect(await asks()).toEqual([]);
});

test("there is an end to what one person may ask, to what is sent again, and to who left", async () => {
  for (let i = 0; i < MOST_ASKED; i++) await write(`https://n${i}.example`, FRIEND);
  expect(await write("https://more.example", FRIEND)).toContain("שמחכות לבדיקה");
  expect(await write("https://n1.example", FRIEND)).toContain("רבע שעה");
  expect(await write("https://more.example")).toContain("רבע שעה");
  await run(1441);
  expect(started.at(-1).inputs).toBeUndefined();
  await store.dismiss(FRIEND);
  expect(await asks()).toEqual([["more.example", OWNER, "new"]]);
});

test("a friend who blocked the bot does not hold back the others", async () => {
  await write("https://fresh.example", FRIEND);
  await write("https://fresh.example");
  shops.asked = [seen("fresh.example")];
  refuse = FRIEND;
  expect((await run(0)).map((m) => m.chat)).toEqual([OWNER]);
  expect(await asks()).toEqual([["fresh.example", OWNER, "checked"]]);
});

test("without data nobody is told to pay, and without the table the news goes on", async () => {
  shops = null as never;
  expect(await write("https://good.example")).toContain("לא לשלם שם");
  await env.DB.prepare("DROP TABLE asks").run();
  await run(0);
  expect(started).toHaveLength(1);
});
