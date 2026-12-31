import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { expect, test } from "vitest";
import check from "./check.sql?raw";
import schema from "./schema.sql?raw";
import worker, { health, step } from "./worker";

function database(): { db: DatabaseSync; DB: D1Database } {
  const db = new DatabaseSync(":memory:");
  db.exec(schema);
  const prepare = (sql: string, values: SQLInputValue[] = []): D1PreparedStatement => ({
    bind: (...v) => prepare(sql, v),
    all: async <T>() => ({ results: db.prepare(sql).all(...values) as T[], meta: { changes: 0 } }),
    run<T>() { return this.all<T>(); },
    first: async <T>() => (db.prepare(sql).get(...values) as T | undefined) ?? null,
  });
  // As D1 does it: all of them or none.
  const batch = async <T>(all: D1PreparedStatement[]): Promise<D1Result<T>[]> => {
    const out: D1Result<T>[] = [];
    db.exec("BEGIN");
    try { for (const s of all) out.push(await s.all<T>()); } catch (error) { db.exec("ROLLBACK"); throw error; }
    db.exec("COMMIT");
    return out;
  };
  return { db, DB: { prepare, batch } };
}

type Row = (string | number | null)[];
const offer = (id: string, { game = "naruto", state = "preorder", price = 14000, grade = "standard", read = "2027-01-01T00:00:00Z" } = {}): Row =>
  [id, game, id.split("/")[0]!, "nt-01-en", "booster_box", state, "active", price, "EUR", "full", "standard", grade, 55, 95, 74, "estimate", 11564, "USD", "few_reviews", read];
const file = (at: string, ranks: Row[], points: Row[] = [], games = ["naruto"]) => ({ version: 1, at, code: "abc", games, ranks, points });
const serves = (content: unknown, status = 200) => async (): Promise<Response> => new Response(typeof content === "string" ? content : JSON.stringify(content), { status });
/** A run that fetches, and one that takes in what is new. */
const take = async (env: { DB: D1Database }, ask: typeof fetch): Promise<string> => {
  const first = await step(env, ask);
  return first === "fetched" ? step(env, ask) : first;
};
const day = (n: number): string => `2027-01-${String(n).padStart(2, "0")}T00:00:00Z`;

test("a grade is kept once, and again only when something about it changed", async () => {
  const { db, DB } = database();
  expect(await take({ DB }, serves(file(day(1), [offer("a/x"), offer("b/x")])))).toBe("kept");
  expect(await take({ DB }, serves(file(day(2), [offer("a/x", { read: day(2) }), offer("b/x", { price: 13000 })])))).toBe("kept");
  expect(db.prepare("SELECT offer, at, price_minor, code FROM ranks ORDER BY id").all()).toEqual([
    { offer: "a/x", at: day(1), price_minor: 14000, code: "abc" }, { offer: "b/x", at: day(1), price_minor: 14000, code: "abc" }, { offer: "b/x", at: day(2), price_minor: 13000, code: "abc" },
  ]);
  expect(db.prepare("SELECT at, offers FROM passes").all()).toEqual([{ at: day(1), offers: 2 }, { at: day(2), offers: 2 }]);
});

test("the same file again, or an older one, changes nothing", async () => {
  const { db, DB } = database();
  await take({ DB }, serves(file(day(5), [offer("a/x")])));
  expect(await take({ DB }, serves(file(day(5), [offer("a/x", { price: 1 })])))).toBe("fetched");
  expect(await take({ DB }, serves(file(day(4), [offer("a/x", { price: 1 })])))).toBe("fetched");
  expect(db.prepare("SELECT price_minor FROM ranks").all()).toEqual([{ price_minor: 14000 }]);
});

test("an offer that left is gone, but not when its whole game is missing, and it may come back", async () => {
  const { db, DB } = database();
  await take({ DB }, serves(file(day(1), [offer("a/x"), offer("b/x"), offer("op/x", { game: "one-piece" })], [], ["naruto", "one-piece"])));
  await take({ DB }, serves(file(day(2), [offer("a/x")])));
  await take({ DB }, serves(file(day(3), [offer("a/x")])));
  expect(db.prepare("SELECT offer, at, state FROM ranks WHERE at > ?").all(day(1))).toEqual([{ offer: "b/x", at: day(2), state: "gone" }]);
  await take({ DB }, serves(file(day(4), [offer("a/x"), offer("b/x")])));
  expect(db.prepare("SELECT state FROM ranks WHERE offer = 'b/x' ORDER BY id").all()).toEqual([{ state: "preorder" }, { state: "gone" }, { state: "preorder" }]);
});

test("readings stay after they left the file, and a misreading is marked and not deleted", async () => {
  const { db, DB } = database();
  const point = (at: string, price: number | null, state = "preorder"): Row => ["a/x", at, state, price, "EUR"];
  await take({ DB }, serves(file(day(9), [offer("a/x")], [point(day(1), 100), point(day(5), 9), point(day(8), null, "unknown")])));
  await take({ DB }, serves(file(day(10), [offer("a/x")], [point(day(4), 110), point(day(8), null, "unknown")])));
  expect(db.prepare("SELECT at, price_minor, withdrawn FROM readings ORDER BY at").all()).toEqual([
    { at: day(1), price_minor: 100, withdrawn: null }, { at: day(4), price_minor: 110, withdrawn: null },
    { at: day(5), price_minor: 9, withdrawn: day(10) }, { at: day(8), price_minor: null, withdrawn: null },
  ]);
  await take({ DB }, serves(file(day(11), [offer("a/x")], [point(day(5), 9)])));
  expect(db.prepare("SELECT withdrawn FROM readings WHERE at = ?").all(day(5))).toEqual([{ withdrawn: null }]);
});

test("a file that is missing, damaged or of another shape leaves everything as it was", async () => {
  const { db, DB } = database();
  await take({ DB }, serves(file(day(1), [offer("a/x")])));
  expect(await take({ DB }, serves("", 404))).toBe("unread");
  expect(await take({ DB }, async () => { throw new Error("no network"); })).toBe("unread");
  await expect(take({ DB }, serves('{"version":1,"at":'))).rejects.toThrow();
  expect(await take({ DB }, serves({ ...file(day(2), [offer("a/x")]), version: 2 }))).toBe("fetched");
  expect(await take({ DB }, serves(file(day(2), [])))).toBe("fetched"); // no offers at all would make them all gone
  await expect(take({ DB }, serves(file(day(2), [offer("b/x"), ["c/x", "naruto"]])))).rejects.toThrow(); // one bad row: nothing of the file
  expect(db.prepare("SELECT offer FROM ranks").all()).toEqual([{ offer: "a/x" }]);
  expect(db.prepare("SELECT at FROM passes").all()).toEqual([{ at: day(1) }]);
  expect(await take({ DB }, serves(file(day(3), [offer("a/x")])))).toBe("kept"); // and it does not stand in the way of the next
});

test("its health is dates and one count, and nothing else can be asked", async () => {
  const { DB } = database();
  expect(await (await health({ DB })).json()).toEqual({ last_at: null, since: null, changes: null });
  await take({ DB }, serves(file(day(1), [offer("a/x"), offer("b/x")])));
  await take({ DB }, serves(file(day(2), [offer("a/x"), offer("b/x")])));
  expect(await (await worker.fetch(new Request("https://x.example/health"), { DB })).json()).toEqual({ last_at: day(2), since: day(1), changes: 2 });
  for (const request of [new Request("https://x.example/"), new Request("https://x.example/health", { method: "POST" })]) expect((await worker.fetch(request, { DB })).status).toBe(404);
});

test("a grade is judged by what came after it, and only when its two weeks are over", async () => {
  const { db, DB } = database();
  const read = (id: string, at: string, state: string, price: number): Row => [id, at, state, price, "EUR"];
  const all = [offer("a/x", { grade: "strong" }), offer("b/x", { grade: "strong" }), offer("unread/x")];
  await take({ DB }, serves(file(day(2), all, [read("a/x", day(1), "sold_out", 14000), read("b/x", day(1), "preorder", 14000)])));
  expect(db.prepare(check).all()).toEqual([]);
  // The one that sold out before its grade did not sell out because of it. The third was read after its two weeks.
  const later = [read("a/x", day(1), "sold_out", 14000), read("a/x", day(3), "preorder", 15000), read("b/x", day(1), "preorder", 14000), read("b/x", day(9), "sold_out", 14000), read("b/x", day(17), "preorder", 9000)];
  await take({ DB }, serves(file(day(18), all, later)));
  expect(db.prepare(check).all()).toEqual([{ game: "naruto", grade: "strong", offers: 2, shops: 2, sold_out_percent: 50, dearer_percent: 50, cheaper_percent: 0, verdict: "too few to judge" }]);
});
