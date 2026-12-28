import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

/** Node's own SQLite in place of Cloudflare's D1, for the checks. */
export function database() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(readFileSync(new URL("schema.sql", import.meta.url), "utf8"));
  const statement = (sql, values = []) => ({
    bind: (...next) => statement(sql, next),
    first: async () => sqlite.prepare(sql).get(...values) ?? null,
    all: async () => ({ results: sqlite.prepare(sql).all(...values) }),
    run: async () => ({ meta: { changes: Number(sqlite.prepare(sql).run(...values).changes) } }),
  });
  return { sqlite, prepare: (sql) => statement(sql), batch: async (list) => { for (const one of list) await one.run(); } };
}
