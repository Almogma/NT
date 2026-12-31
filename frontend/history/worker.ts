/**
 * Keeps the history of grades, prices and stock for good: a Cloudflare Worker of its own, `tcg-ma-history`, on the free plan.
 * Every ten minutes it fetches ledger.json from the live-data branch, or takes in the one it fetched. Nobody can write to it, and it tells nobody anything. See HISTORY.md.
 *
 * The file goes to the database once, as it is, and SQLite takes it apart. So the Worker needs almost none of its 10 ms.
 */
export interface Env {
  DB: D1Database;
}

const FILE = "https://raw.githubusercontent.com/Almogma/NT/live-data/ledger.json";
/** D1 takes no longer text. */
const LONGEST = 1_900_000;

/** The columns of `current` after `at` and `code`, in the order of `rank` in backend/ntintel/ledger.py. */
const COLUMNS = [
  "game", "supplier", "product", "unit", "state", "stage", "price_minor", "currency", "price_kind", "tier", "grade",
  "score", "coverage", "credibility", "measure", "measure_minor", "measure_currency", "gates", "read_at",
];
/** A newer reading that found the same is no change. */
const COMPARED = COLUMNS.filter((c) => c !== "read_at");

const PUT = "INSERT OR REPLACE INTO inbox (id, file) VALUES (1, ?)";
/** Whether a whole file that is newer than the last pass was put there by an earlier run. */
const WAITING = "SELECT 1 FROM inbox WHERE file ->> '$.version' = 1 AND offers > 0 AND at > coalesce((SELECT max(at) FROM passes), '')";
const [WHOLE, AT, CODE] = ["(SELECT file FROM inbox)", "(SELECT at FROM inbox)", "(SELECT code FROM inbox)"];

const GRADES = `INSERT INTO current (offer, at, code, ${COLUMNS.join(", ")})
  SELECT value ->> 0, ${AT}, ${CODE}, ${COLUMNS.map((_, i) => `value ->> ${i + 1}`).join(", ")}
  FROM json_each(${WHOLE}, '$.ranks') WHERE true
  ON CONFLICT (offer) DO UPDATE SET at = excluded.at, code = excluded.code, ${COLUMNS.map((c) => `${c} = excluded.${c}`).join(", ")}
  WHERE ${COMPARED.map((c) => `current.${c} IS NOT excluded.${c}`).join(" OR ")}`;

/** Only of games that the file holds: a game that could not be read has lost nothing. */
const GONE = `UPDATE current SET at = ${AT}, code = ${CODE}, state = 'gone', stage = NULL, tier = NULL, grade = NULL, gates = NULL
  WHERE state <> 'gone' AND game IN (SELECT value FROM json_each(${WHOLE}, '$.games'))
  AND offer NOT IN (SELECT value ->> 0 FROM json_each(${WHOLE}, '$.ranks'))`;

const READINGS = `INSERT INTO readings (offer, at, state, price_minor, currency)
  SELECT value ->> 0, value ->> 1, value ->> 2, value ->> 3, value ->> 4 FROM json_each(${WHOLE}, '$.points') WHERE true
  ON CONFLICT (offer, at) DO UPDATE SET state = excluded.state, price_minor = excluded.price_minor, currency = excluded.currency, withdrawn = NULL
  WHERE readings.withdrawn IS NOT NULL OR readings.state <> excluded.state OR readings.price_minor IS NOT excluded.price_minor OR readings.currency IS NOT excluded.currency`;

/** The file holds each offer's readings without a gap from some day on. One of ours from then that it lacks was a misreading. */
const WITHDRAWN = `WITH sent AS MATERIALIZED (SELECT value ->> 0 offer, value ->> 1 at FROM json_each(${WHOLE}, '$.points')),
    since AS MATERIALIZED (SELECT offer, min(at) at FROM sent GROUP BY offer)
  UPDATE readings SET withdrawn = ${AT} WHERE (offer, at) IN (
    SELECT r.offer, r.at FROM since CROSS JOIN readings r ON r.offer = since.offer AND r.at >= since.at
    WHERE r.withdrawn IS NULL AND NOT EXISTS (SELECT 1 FROM sent WHERE sent.offer = r.offer AND sent.at = r.at))`;

const PASS = "INSERT INTO passes SELECT at, code, offers FROM inbox";

/**
 * One step of the work, because fetching a file and taking it apart in one run came to 9.5 ms of the 10 that a run may use.
 * An older file than the last one changes nothing. All of a file is taken in, or none.
 */
export async function step(env: Env, ask: typeof fetch = fetch): Promise<"kept" | "fetched" | "unread"> {
  if (await env.DB.prepare(WAITING).first()) {
    try {
      await env.DB.batch([GRADES, GONE, READINGS, WITHDRAWN, PASS].map((sql) => env.DB.prepare(sql)));
    } catch (error) {
      await env.DB.prepare("DELETE FROM inbox").run(); // or it would stand in the way of every later one
      throw error;
    }
    return "kept";
  }
  const answer = await ask(FILE, { signal: AbortSignal.timeout(15_000), cf: { cacheTtl: 0 } }).catch(() => null);
  if (!answer?.ok) return "unread";
  const file = await answer.text();
  if (file.length > LONGEST) throw new Error("ledger.json is too long for D1");
  await env.DB.prepare(PUT).bind(file).run();
  return "fetched";
}

/** For guard.py: when a pass was last taken in, since when, and how many grades are kept. Each is one look at the end of a table. */
export async function health(env: Env): Promise<Response> {
  const kept = await env.DB.prepare("SELECT (SELECT max(at) FROM passes) last_at, (SELECT min(at) FROM passes) since, (SELECT max(id) FROM ranks) changes").first();
  return Response.json(kept, { headers: { "cache-control": "no-store" } });
}

export default {
  fetch: (request: Request, env: Env): Promise<Response> | Response =>
    request.method === "GET" && new URL(request.url).pathname === "/health" ? health(env) : new Response(null, { status: 404 }),
  scheduled: async (_: ScheduledController, env: Env): Promise<void> => {
    console.log(await step(env));
  },
};
