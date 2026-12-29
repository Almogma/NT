/** Checks the lock on the orders without Cloudflare: node orders/check.mjs */
import assert from "node:assert/strict";
import { database } from "./standin.mjs";
import worker, { sha256 } from "./worker.mjs";

const DB = database();
const run = (sql, ...values) => DB.sqlite.prepare(sql).run(...values);
const ask = async (method, path, { body, token, ip = "192.0.2.1" } = {}) => {
  const response = await worker.fetch(
    new Request(`https://orders.example${path}`, { method, headers: { "cf-connecting-ip": ip, ...(token && { authorization: `Bearer ${token}` }) }, ...(body !== undefined && { body: typeof body === "string" ? body : JSON.stringify(body) }) }),
    { DB },
  );
  assert.equal(response.headers.get("access-control-allow-origin"), "https://almogma.github.io");
  assert.equal(response.headers.get("cache-control"), "no-store");
  return { status: response.status, ...(response.status !== 204 && (await response.json())) };
};
const [code, salt, right, wrong] = ["a", "b", "c", "d"].map((c) => c.repeat(64));
const link = async (until) => {
  run("DELETE FROM meta WHERE key LIKE 'setup%'");
  run("INSERT INTO meta VALUES (?, '')", `setup:${await sha256(code)}`);
  run("INSERT INTO meta VALUES ('setup_until', ?)", String(until));
};
run("INSERT INTO orders VALUES ('one', ?)", JSON.stringify({ id: "one", secret: "goods" }));
run("INSERT INTO shops VALUES ('x', ?)", JSON.stringify({ id: "x", secret: "answer" }));

// Before a password exists nothing opens.
assert.deepEqual(await ask("GET", "/state"), { status: 200, ready: false, salt: null });
assert.equal((await ask("POST", "/login", { body: { key: right } })).status, 401);
assert.equal((await ask("GET", "/orders")).status, 401);
assert.equal((await ask("POST", "/setup", { body: { code, salt, key: right } })).status, 403, "no link was made");

// A link that ended, a wrong one, and one that works once.
await link(Date.now() - 1);
assert.equal((await ask("POST", "/setup", { body: { code, salt, key: right } })).status, 403);
await link(Date.now() + 60_000);
assert.equal((await ask("POST", "/setup", { body: { code: wrong, salt, key: right } })).status, 403);
const first = await ask("POST", "/setup", { body: { code, salt, key: right } });
assert.equal(first.status, 200);
assert.equal((await ask("POST", "/setup", { body: { code, salt, key: wrong } })).status, 403, "the link works once");
assert.deepEqual(await ask("GET", "/state"), { status: 200, ready: true, salt });

// The orders open only with a session.
assert.deepEqual((await ask("GET", "/orders", { token: first.token })).orders, [{ id: "one", secret: "goods" }]);
assert.deepEqual((await ask("GET", "/orders", { token: first.token })).shops, [{ id: "x", secret: "answer" }]);
for (const token of [undefined, wrong, "x"]) assert.deepEqual(await ask("GET", "/orders", { token }), { status: 401, error: "session" });
assert.ok(!JSON.stringify([...DB.sqlite.prepare("SELECT * FROM meta").all(), ...DB.sqlite.prepare("SELECT * FROM sessions").all()]).match(`${right}|${first.token}`), "neither the key nor a token is kept");

// Eight wrong tries from one address, then it waits, even with the right password. Another address does not.
for (let i = 0; i < 8; i++) assert.equal((await ask("POST", "/login", { body: { key: wrong } })).status, 401);
assert.equal((await ask("POST", "/login", { body: { key: right } })).status, 429);
assert.equal((await ask("POST", "/login", { body: { key: right }, ip: "192.0.2.2" })).status, 200);
// Addresses of one IPv6 customer count together.
for (let i = 0; i < 8; i++) await ask("POST", "/login", { body: { key: wrong }, ip: `2001:db8:1:2::${i}` });
assert.equal((await ask("POST", "/login", { body: { key: wrong }, ip: "2001:db8:1:2:3:4:5:6" })).status, 429);
assert.equal((await ask("POST", "/login", { body: { key: wrong }, ip: "2001:db8:1:3::1" })).status, 401);
// Tries sent at once are all counted.
const burst = await Promise.all(Array.from({ length: 30 }, () => ask("POST", "/login", { body: { key: wrong }, ip: "192.0.2.9" })));
assert.equal(burst.filter((r) => r.status === 401).length, 8);
// Many addresses together reach the limit for everyone, and an hour later it opens again.
for (let i = 0; i < 80; i++) await ask("POST", "/login", { body: { key: wrong }, ip: `198.51.100.${i}` });
assert.equal((await ask("POST", "/login", { body: { key: right }, ip: "203.0.113.1" })).status, 429);
assert.equal((await ask("GET", "/orders", { token: first.token })).status, 200, "an open session goes on");
run("UPDATE attempts SET at = at - 3600001");
const later = await ask("POST", "/login", { body: { key: right } });
assert.equal(later.status, 200);

// Leaving, the end of a session, and a new password.
await ask("POST", "/logout", { token: later.token });
assert.equal((await ask("GET", "/orders", { token: later.token })).status, 401);
run("UPDATE sessions SET until = 1");
assert.equal((await ask("GET", "/orders", { token: first.token })).status, 401);
const third = await ask("POST", "/login", { body: { key: right } });
await link(Date.now() + 60_000);
assert.equal((await ask("POST", "/setup", { body: { code, salt, key: wrong } })).status, 200);
assert.equal((await ask("GET", "/orders", { token: third.token })).status, 401);
assert.equal((await ask("POST", "/login", { body: { key: right } })).status, 401);

// Anything else.
for (const body of ["{", "null", "[]", { key: 5 }, { key: "C".repeat(64) }, "x".repeat(2000)]) assert.equal((await ask("POST", "/login", { body })).status, 400);
assert.equal((await ask("GET", "/")).status, 404);
assert.equal((await ask("GET", "/login")).status, 404);
assert.equal((await ask("OPTIONS", "/orders")).status, 204);
console.log("the orders are locked");
