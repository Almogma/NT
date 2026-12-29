import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TelegramError, type Call } from "./api";
import { exampleCard, exampleEvent } from "./examples";
import { Store } from "./store";
import type { Event } from "./types";
import schema from "./schema.sql?raw";
import { MOST_FRIENDS, onMessage, onPress, tick, type Env } from "./worker";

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

const NOW = Date.parse("2026-12-24T15:00:00Z");
const [OWNER, DANA, STRANGER] = [42, 77, 99];
let calls: { method: string; body: Record<string, any> }[];
let blocked: Set<number>;
const call: Call = async <T>(method: string, body: Record<string, any>) => {
  if (blocked.has(body.chat_id)) throw new TelegramError(`${method}: 403 blocked by the user`, 403);
  calls.push({ method, body });
  return { message_id: 100 + calls.length } as T;
};
let files: Record<string, unknown>;
let env: Env;
let store: Store;
beforeEach(async () => {
  calls = [];
  blocked = new Set();
  files = { cards: { version: 1, generated_at: new Date(NOW).toISOString(), rates: {}, cards: [], suppliers: [], products: [], releases: [] }, outbox: { events: [] } };
  env = { DB: database(), DATA: "https://data.example", ADDRESS: "https://bot.example/telegram", TELEGRAM_BOT_TOKEN: "1:secret" };
  store = new Store(env.DB);
  await store.put("owner", String(OWNER));
  await store.put("from", new Date(NOW - 86_400_000).toISOString());
  await store.put("round", `2026-12-24 17 ${NOW}`);
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const file = files[/\/(\w+)\.json$/.exec(url)?.[1] ?? ""];
    return file ? Response.json(file) : new Response(null, { status: 404 });
  }));
});
afterEach(() => vi.unstubAllGlobals());

const write = (text: string, id: number, first_name = "Dana <b>", now = NOW) => onMessage(env, { call, store }, { message_id: 1, text, chat: { id, type: "private" }, from: { id, first_name } }, now);
const tap = (data: string, id: number) => onPress(env, { call, store }, { id: "q", data, from: { id }, message: { message_id: 7, chat: { id, type: "private" } } }, NOW);
const texts = (id: number): string[] => calls.filter((c) => c.body.chat_id === id && /^(send|edit)Message|sendPhoto/.test(c.method)).map((c) => c.body.text ?? c.body.caption);
async function link(): Promise<string> {
  await write("/invite", OWNER);
  return /start=(join_[0-9a-f]{32})/.exec(texts(OWNER).at(-1)!)![1]!;
}
async function welcome(id = DANA): Promise<void> {
  await write(`/start ${await link()}`, id);
  await env.DB.prepare("INSERT OR REPLACE INTO friend_meta VALUES (?, 'round', ?)").bind(id, `2026-12-24 17 ${NOW}`).run();
  calls = [];
}
const fresh = (id: string, minutes = 1, more: Partial<Event> = {}): Event => {
  const event = exampleEvent("restock", new Date(NOW + minutes * 60_000));
  return { ...event, id, key: `offer:${id}`, tags: ["push", "trusted"], ...more };
};
const clock = (minutes: number) => tick(env, env.ADDRESS, NOW + minutes * 60_000, call);

test("an invite lets in one friend, once, and tells the owner", async () => {
  const code = await link();
  await write(`/start ${code}`, OWNER);
  expect(texts(OWNER).at(-1)).toContain("לא נוצל");
  await write(`/start ${code}`, DANA);
  expect(texts(DANA)[0]).toContain("ברוך הבא");
  expect(texts(OWNER).at(-1)).toContain("Dana &lt;b&gt;");
  await write(`/start ${code}`, STRANGER);
  expect(texts(STRANGER)).toHaveLength(1);
  expect(texts(STRANGER)[0]).toContain("כבר נוצל");
  expect((await store.friends()).map((f) => f.chat)).toEqual([DANA]);
  // The link itself is not kept.
  const { results } = await env.DB.prepare("SELECT key, value FROM meta").all<{ key: string; value: string }>();
  expect(JSON.stringify(results)).not.toContain(code.slice(5));
});

test("a link ends after a day, and a stranger gets nothing", async () => {
  const code = await link();
  await write(`/start ${code}`, DANA, "Dana", NOW + 25 * 3_600_000);
  await env.DB.prepare("DELETE FROM meta WHERE key LIKE 'invite:%'").run();
  await write("/start join_00000000000000000000000000000000", STRANGER);
  expect(await store.friends()).toEqual([]);
  calls = [];
  for (const text of ["/cases", "/invite", "/friends", "/settings", "hello"]) await write(text, STRANGER);
  await tap("m", STRANGER);
  await tap("fr:new", STRANGER);
  expect(texts(STRANGER)).toEqual([]);
});

test("a friend cannot do what is the owner's", async () => {
  await welcome();
  for (const text of ["/mail new", "/mail", "/invite", "/friends"]) await write(text, DANA);
  expect(new Set(texts(DANA))).toEqual(new Set(["אני לא מכיר את הפקודה הזאת."]));
  for (const data of ["fr", "fr:new", `fr:del:${DANA}`]) await tap(data, DANA);
  expect(texts(DANA)).toHaveLength(4);
  expect((await store.memory()).meta.has("mail_key")).toBe(false);
  expect(await store.friends()).toHaveLength(1);
  await write("/help", DANA);
  expect(texts(DANA).at(-1)).not.toMatch(/\/(mail|invite|friends)\b/);
  await write("/help", OWNER);
  expect(texts(OWNER).at(-1)).toMatch(/\/friends/);
});

test("news reaches both, each by settings, marks and queue of their own", async () => {
  await welcome();
  files.outbox = { events: [fresh("early", -5), fresh("one")] };
  await clock(1);
  // What came before the friend is not news for them.
  expect(texts(OWNER)).toHaveLength(2);
  expect(texts(DANA)).toHaveLength(1);
  await clock(2);
  expect(texts(DANA)).toHaveLength(1);
  const before = (await store.memory()).settings;
  await tap("st:language", DANA);
  await tap("fo:nt-01-en", DANA);
  const friend = (await store.friend(DANA))!.memory;
  expect([friend.settings.language, friend.marks.followed.size]).toEqual(["en", 1]);
  expect((await store.memory()).settings).toEqual(before);
  expect((await store.memory()).marks.followed.size).toBe(0);
  const shop = exampleEvent("restock").card!.supplier!.id;
  await tap(`mu:${shop}`, DANA);
  calls = [];
  files.outbox = { events: [fresh("two", 3)] };
  await clock(3);
  expect([texts(OWNER).length, texts(DANA).length]).toEqual([1, 0]);
});

test("what may not be passed on stays with the owner", async () => {
  await welcome();
  files.outbox = { events: [fresh("secret", 1, { tags: ["push", "trusted", "owner-only"] })] };
  await clock(1);
  expect([texts(OWNER).length, texts(DANA).length]).toEqual([1, 0]);
  expect(await (await store.friend(DANA))!.store.since("2026")).toEqual([]);
});

test("a round-up comes to a friend too", async () => {
  await welcome();
  await env.DB.prepare("DELETE FROM friend_meta").run();
  await clock(1);
  await clock(2);
  expect(texts(DANA)).toHaveLength(1);
  expect(texts(DANA)[0]).toContain("🧭");
  expect(texts(OWNER)).toHaveLength(0);
});

test("a friend who blocked the bot costs nothing, does not disturb the owner, and can come back", async () => {
  await welcome();
  blocked.add(DANA);
  files.outbox = { events: [fresh("one")] };
  await clock(1);
  expect(texts(OWNER)).toHaveLength(1);
  expect((await store.friend(DANA))!.blocked).toBe(true);
  expect(await store.waiting(NOW + 86_400_000)).toEqual(new Set());
  blocked.clear();
  await write("/start", DANA);
  expect((await store.friend(DANA))!.blocked).toBe(false);
});

test("a removed friend is out, and nothing of theirs stays", async () => {
  await welcome();
  await tap("fo:nt-01-en", DANA);
  files.outbox = { events: [fresh("one")] };
  await clock(1);
  await tap(`fr:ask:${DANA}`, OWNER);
  expect(await store.friends()).toHaveLength(1);
  await tap(`fr:del:${DANA}`, OWNER);
  for (const table of ["friends", "friend_meta", "friend_marks", "inbox"]) expect((await env.DB.prepare(`SELECT 1 FROM ${table}`).all()).results, table).toEqual([]);
  calls = [];
  await write("/cases", DANA);
  files.outbox = { events: [fresh("two", 2)] };
  await clock(2);
  expect(texts(DANA)).toEqual([]);
  expect(texts(OWNER)).toHaveLength(1);
});

test("the extra stock alerts and their reminders are each person's own", async () => {
  await welcome();
  await write("/radar on", DANA);
  await write("/reminders on", DANA);
  expect((await store.memory()).meta.has("radar_since")).toBe(false);
  files.outbox = { events: [exampleEvent("restock", new Date(NOW + 60_000))] };
  await clock(1);
  const mine = (await store.friend(DANA))!.store;
  const [pending] = await mine.reminders(NOW + 4 * 60_000);
  expect(pending).toBeTruthy();
  expect(await store.reminders(NOW + 4 * 60_000)).toEqual([]);
  expect(await store.acknowledge(pending!.message_id)).toBe(false);
  expect(await mine.acknowledge(pending!.message_id)).toBe(true);
});

test("there is room for a few friends only", async () => {
  for (let i = 0; i < MOST_FRIENDS; i++) await store.admit(1000 + i, `F${i}`, NOW);
  await write("/invite", OWNER);
  expect(texts(OWNER).at(-1)).toContain(String(MOST_FRIENDS));
  expect(texts(OWNER).at(-1)).not.toContain("join_");
});

test("a friend who only pressed Start is let in by the owner, and sees at once what can be ordered", async () => {
  files.cards = { ...(files.cards as object), cards: [exampleCard(new Date(NOW))] };
  await write("/start", STRANGER);
  expect(texts(STRANGER).at(-1)).toContain("בוט פרטי");
  await link();
  calls = [];
  await write("/start", DANA);
  await write("/cases", DANA);
  expect(texts(OWNER)).toHaveLength(1);
  expect(texts(OWNER)[0]).toContain("Dana &lt;b&gt;");
  expect(calls.find((c) => c.body.chat_id === OWNER)!.body.reply_markup.inline_keyboard[0].map((b: { callback_data: string }) => b.callback_data)).toEqual([`fr:yes:${DANA}`, `fr:no:${DANA}`]);
  await tap(`fr:yes:${DANA}`, DANA);
  await tap(`fr:yes:${STRANGER}`, OWNER);
  expect(await store.friends()).toEqual([]);
  calls = [];
  await tap(`fr:yes:${DANA}`, OWNER);
  expect((await store.friends()).map((f) => f.chat)).toEqual([DANA]);
  expect(texts(DANA)).toHaveLength(3);
  expect(texts(DANA)[0]).toContain("ברוך הבא");
  expect(texts(DANA)[2]).toContain("אפשר להזמין עכשיו");
  // The invite is used up, and the round-up does not come twice.
  calls = [];
  await clock(1);
  await write("/start", STRANGER);
  expect(texts(DANA)).toHaveLength(0);
  expect(texts(OWNER)).toHaveLength(0);
});

test("who was refused stays out and cannot ask again", async () => {
  await link();
  await write("/start", STRANGER);
  await tap(`fr:no:${STRANGER}`, OWNER);
  calls = [];
  await write("/start", STRANGER);
  await tap(`fr:yes:${STRANGER}`, OWNER);
  expect(await store.friends()).toEqual([]);
  expect(texts(OWNER)).toHaveLength(1);
  expect(texts(OWNER)[0]).toContain("כבר טופלה");
  expect(texts(STRANGER).at(-1)).toContain("בוט פרטי");
});
