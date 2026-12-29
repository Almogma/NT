import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { expect, test } from "vitest";
import pages from "./measure.json";
import schema from "./schema.sql?raw";
import { measure, readings } from "./worker";

const NOW = Date.parse("2026-12-29T12:00:00Z");
const MINUTES = 60_000;
const [first] = Object.values(pages)[0]!;

function database(): { db: DatabaseSync; DB: D1Database } {
  const db = new DatabaseSync(":memory:");
  db.exec(schema);
  const prepare = (sql: string, values: SQLInputValue[] = []): D1PreparedStatement => ({
    bind: (...v) => prepare(sql, v),
    all: async <T>() => ({ results: db.prepare(sql).all(...values) as T[], meta: { changes: 0 } }),
    run<T>() { return this.all<T>(); },
    first: async <T>() => (db.prepare(sql).get(...values) as T | undefined) ?? null,
  });
  return { db, DB: { prepare, batch: async <T>(all: D1PreparedStatement[]) => { const out: D1Result<T>[] = []; for (const s of all) out.push(await s.all<T>()); return out; } } };
}
const variant = (id: string, available: boolean) => ({ availability: { available }, inputs: [{ id }] });
const answers = (open: boolean) => async (_: unknown, init?: RequestInit): Promise<Response> => {
  const { ids } = (JSON.parse(String(init!.body)) as { params: { arguments: { catalog: { ids: string[] } } } }).params.arguments.catalog;
  expect(ids.length).toBeLessThanOrEqual(10);
  return Response.json({ result: { structuredContent: { products: ids.map((id) => ({ variants: [variant(id, id === first && open)] })) } } });
};

test("a page with several variants is open when one can be ordered", () => {
  const products = [{ variants: [variant("a", false), variant("a", true), variant("b", false)] }];
  expect(readings({ result: { structuredContent: { products } } })).toEqual([{ url: "a", open: true }, { url: "b", open: false }]);
  expect(readings({})).toBeNull();
});

test("an opening is noted once, between the two looks that saw it", async () => {
  const { db, DB } = database();
  await measure({ DB }, NOW, answers(false));
  await measure({ DB }, NOW + 5 * MINUTES, answers(true));
  await measure({ DB }, NOW + 10 * MINUTES, answers(true));
  expect(db.prepare("SELECT * FROM moves").all()).toMatchObject([{ url: first, before_at: NOW, at: NOW + 5 * MINUTES }]);
  expect(db.prepare("SELECT at FROM state").all()).toHaveLength(1);
  await measure({ DB }, NOW + 4 * 24 * 60 * MINUTES, answers(true));
  expect(db.prepare("SELECT * FROM moves").all()).toHaveLength(0);
});

test("what is older than ten minutes is not compared with", async () => {
  const { db, DB } = database();
  await measure({ DB }, NOW, answers(false));
  await measure({ DB }, NOW + 11 * MINUTES, answers(true));
  expect(db.prepare("SELECT * FROM moves").all()).toHaveLength(0);
});

test("the first refusal ends the round", async () => {
  const { db, DB } = database();
  let asked = 0;
  await measure({ DB }, NOW, async () => { asked += 1; return new Response(null, { status: 429 }); });
  expect(asked).toBe(1);
  expect(db.prepare("SELECT asked, found, status FROM rounds").all()).toMatchObject([{ asked: 1, found: 0, status: 429 }]);
});
