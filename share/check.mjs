/** Checks the gate of the shared copy without Cloudflare: node share/check.mjs */
import assert from "node:assert/strict";
import worker, { keyOf } from "./worker.js";

const HOUR = 3_600_000;
const good = "good-token-0123456789", old = "old-token-0123456789";
const entries = {
  [await keyOf(good)]: { label: "a", expires: new Date(Date.now() + HOUR).toISOString() },
  [await keyOf(old)]: { label: "b", expires: new Date(Date.now() - HOUR).toISOString() },
};
const env = { SITE: "https://owner.example/NT", LINKS: { get: async (key) => entries[key] ?? null } };
const asked = [];
globalThis.fetch = async (url, options) => {
  asked.push([url, options]);
  if (url.endsWith("/one-piece")) return new Response(null, { status: 301, headers: { location: `${env.SITE}/one-piece/` } });
  return new Response("site", { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "max-age=600" } });
};
const get = (path, cookie, options = {}) => worker.fetch(new Request(`https://share.example${path}`, { ...options, headers: { ...(cookie && { cookie }), ...options.headers } }), env);

for (const response of [await get("/"), await get("/data.json"), await get("/", `share=${old}`), await get("/", "share=never-issued-0123456789"), await get(`/s/${old}`), await get("/s/x")]) {
  assert.equal(response.status, 403);
  assert.equal(response.headers.get("set-cookie"), null);
}
assert.equal(asked.length, 0, "nothing is read for a visitor without a link");

const entry = await get(`/s/${good}`);
assert.equal(entry.status, 302);
assert.equal(entry.headers.get("location"), "/");
assert.match(entry.headers.get("set-cookie"), /HttpOnly; Secure/);
assert.ok(Number(/Max-Age=(\d+)/.exec(entry.headers.get("set-cookie"))[1]) <= HOUR / 1000);

const cookie = `other=1; share=${good}`;
const page = await get("/?x=1", cookie, { headers: { "if-none-match": '"e"' } });
assert.equal(await page.text(), "site");
assert.deepEqual([asked[0][0], asked[0][1].headers], [`${env.SITE}/?x=1`, { "if-none-match": '"e"' }], "the token never leaves for the site");
assert.equal(page.headers.get("cache-control"), "private, no-cache");
assert.ok(Number(page.headers.get("refresh")) <= HOUR / 1000 + 1);

assert.equal((await get("/one-piece", cookie)).headers.get("location"), "/one-piece/");
assert.equal(await (await get("/one-piece/sw.js", cookie)).text(), 'importScripts("./push.js");\n');
assert.equal((await get("/", cookie, { method: "POST" })).status, 405);

delete entries[await keyOf(good)];
assert.equal((await get("/", cookie)).status, 403, "a deleted link closes for whoever already opened it");
console.log("share: ok");
