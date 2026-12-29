/**
 * Keeps the owner's orders, and where things stand with each store, and gives them only to someone who knows the password. See ORDERS.md.
 *
 * The browser stretches the password (PBKDF2) and sends only the result, called `key` here. The database
 * holds the SHA-256 of that key, so neither the password nor anything that opens the orders is written down.
 */
const SITE = "https://almogma.github.io";
const HOUR = 3_600_000;
const SESSION = 12 * HOUR;
/** Wrong passwords in an hour: from one address, and from everyone together. */
const FROM_ONE = 8;
const FROM_ALL = 60;

const hex = (bytes) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
export const sha256 = async (text) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));

const HEADERS = {
  "access-control-allow-origin": SITE,
  "cache-control": "no-store",
  "content-type": "application/json",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
  "x-robots-tag": "noindex",
  vary: "Origin",
};
const answer = (status, body) => new Response(JSON.stringify(body), { status, headers: HEADERS });

/** Half of an IPv6 address belongs to one customer, so the rest does not count as another visitor. */
const visitor = (request) => {
  const ip = request.headers.get("cf-connecting-ip") ?? "";
  if (!ip.includes(":")) return ip;
  const [head, tail] = ip.split("::");
  const parts = head ? head.split(":") : [];
  if (tail !== undefined) parts.push(...Array(Math.max(0, 8 - parts.length - (tail ? tail.split(":").length : 0))).fill("0"));
  return parts.slice(0, 4).join(":");
};

const isKey = (value) => typeof value === "string" && /^[0-9a-f]{64}$/.test(value);

async function meta(db, key) {
  return (await db.prepare("SELECT value FROM meta WHERE key = ?").bind(key).first())?.value ?? null;
}

async function open(db) {
  const token = random();
  const until = Date.now() + SESSION;
  await db.prepare("INSERT INTO sessions (hash, until) VALUES (?, ?)").bind(await sha256(token), until).run();
  return answer(200, { token, until });
}

/** Counted before the password is looked at, so that many tries sent at once are all counted. */
async function mayTry(db, request) {
  const who = await sha256(visitor(request));
  const now = Date.now();
  await db.prepare("DELETE FROM attempts WHERE at < ?").bind(now - HOUR).run();
  const added = await db
    .prepare(`INSERT INTO attempts (who, at) SELECT ?1, ?2
      WHERE (SELECT count(*) FROM attempts WHERE who = ?1) < ${FROM_ONE} AND (SELECT count(*) FROM attempts) < ${FROM_ALL}`)
    .bind(who, now)
    .run();
  return added.meta.changes ? who : null;
}

const routes = {
  "GET /state": async ({ db }) => {
    const salt = await meta(db, "salt");
    return answer(200, { ready: salt !== null, salt });
  },

  /** The one-time link lets its holder choose the password. A new password closes every open session. */
  "POST /setup": async ({ db, body }) => {
    const { code, salt, key } = body;
    if (!isKey(code) || !isKey(salt) || !isKey(key)) return answer(400, { error: "bad" });
    const used = await db.prepare("DELETE FROM meta WHERE key = ?").bind(`setup:${await sha256(code)}`).run();
    // Links are written with the time they end in a second row, so an old one is refused even if nobody deleted it.
    const until = Number(await meta(db, "setup_until"));
    if (!used.meta.changes || !(until > Date.now())) return answer(403, { error: "link" });
    const put = "INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value";
    await db.batch([
      db.prepare(put).bind("salt", salt),
      db.prepare(put).bind("password", await sha256(key)),
      db.prepare("DELETE FROM sessions"),
      db.prepare("DELETE FROM attempts"),
    ]);
    return open(db);
  },

  "POST /login": async ({ db, body, request }) => {
    if (!isKey(body.key)) return answer(400, { error: "bad" });
    const who = await mayTry(db, request);
    if (!who) return answer(429, { error: "wait" });
    if ((await meta(db, "password")) !== (await sha256(body.key))) return answer(401, { error: "password" });
    await db.batch([
      db.prepare("DELETE FROM attempts WHERE who = ?").bind(who),
      db.prepare("DELETE FROM sessions WHERE until < ?").bind(Date.now()),
    ]);
    return open(db);
  },

  "GET /orders": async ({ db, session }) => {
    if (!session) return answer(401, { error: "session" });
    const rows = async (table) => (await db.prepare(`SELECT data FROM ${table} ORDER BY id`).all()).results.map((row) => JSON.parse(row.data));
    return answer(200, { orders: await rows("orders"), updated: await meta(db, "updated"), shops: await rows("shops"), shops_updated: await meta(db, "shops_updated") });
  },

  "POST /logout": async ({ db, session }) => {
    if (session) await db.prepare("DELETE FROM sessions WHERE hash = ?").bind(session).run();
    return answer(200, {});
  },
};

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: { ...HEADERS, "access-control-allow-headers": "authorization, content-type", "access-control-allow-methods": "GET, POST", "access-control-max-age": "86400" } });
    }
    const route = routes[`${request.method} ${new URL(request.url).pathname}`];
    if (!route) return answer(404, { error: "none" });
    const db = env.DB;
    try {
      let body = {};
      if (request.method === "POST") {
        const text = await request.text();
        if (text.length > 1000) return answer(400, { error: "bad" });
        try {
          body = JSON.parse(text || "{}") ?? {};
        } catch {
          return answer(400, { error: "bad" });
        }
      }
      const token = /^Bearer ([0-9a-f]{64})$/.exec(request.headers.get("authorization") ?? "")?.[1];
      const hash = token && (await sha256(token));
      const session = hash && (await db.prepare("SELECT hash FROM sessions WHERE hash = ? AND until > ?").bind(hash, Date.now()).first()) ? hash : null;
      return await route({ db, body, request, session });
    } catch (error) {
      // The reason is for the owner's log. The visitor learns only that it failed.
      console.error(error);
      return answer(500, { error: "failed" });
    }
  },
};
