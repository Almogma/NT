// Opens the page against a stand-in for the private database: `node account-desk/check.mjs [stores.json] [pictures/]`
// Without a file it uses two made-up records with the ids the steps below need.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const { chromium } = createRequire(new URL("../frontend/package.json", import.meta.url))("@playwright/test");
const sample = (id) => ({
  id, name: `Sample ${id}`, country: "ES", website: "https://shop.example/", lists_naruto: true, score: null, advice: "register", route: "ask", to_buy: "required",
  audience: null, sign_in: "password", register_url: "https://shop.example/account", automation: "not_stated", paid: null, limits: [], offers: [],
  evidence: [{ en: "Sample", he: "דוגמה", url: "https://shop.example/terms" }], benefits: [{ kind: "buying", free: true, en: "Sample", he: "דוגמה", url: "https://shop.example/terms" }],
});
const [file, pictures] = process.argv.slice(2);
const stores = file ? JSON.parse(readFileSync(file, "utf8")) : [sample("nosolomerch"), sample("gameology")];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.addInitScript((rows) => {
  const data = { stores: Object.fromEntries(rows.map((r) => [r.id, r])), accounts: {}, addresses: {}, readings: {}, log: {} };
  const heard = {};
  const tell = (name) => heard[name]?.({ docs: Object.entries(data[name]).map(([id, d]) => ({ id, data: () => structuredClone(d) })) });
  window.saved = data;
  window.claude = { use: async () => ({
    collection: (name) => ({ onSnapshot: (f) => { heard[name] = f; tell(name); } }),
    doc: (path) => ({ set: async (d) => { if (window.refuse) throw Error("refused"); const [name, id] = path.split("/"); data[name][id] = d; tell(name); } }),
  }) };
}, stores);
await page.goto(new URL("index.html", import.meta.url).href);
await page.waitForSelector("article.card");
const saved = () => page.evaluate(() => window.saved);
const fits = async () => assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, "wider than the screen");
assert.equal(await page.locator("article.card").count(), stores.length);
assert.doesNotMatch(await page.locator("body").innerText(), /\b(undefined|NaN|\[object)/);

// A reviewed batch: choosing does nothing until it is approved.
await page.locator("[data-pick=nosolomerch]").check();
await page.locator("[data-pick=gameology]").check();
assert.deepEqual((await saved()).accounts, {});
await page.locator("[data-batch]").click();
await page.waitForFunction(() => Object.keys(window.saved.accounts).length === 2);
assert.equal((await saved()).accounts.gameology.status, "available", "approval is not a created account");

// The status changes only when it was saved.
await page.locator("[data-edit=nosolomerch]").click();
await page.locator("#d-status").selectOption("active");
await page.evaluate(() => (window.refuse = true));
await page.locator("#form .go").click();
await page.waitForFunction(() => document.querySelector("#say").textContent);
assert.equal((await saved()).accounts.nosolomerch.status, "available");
assert.ok(await page.locator("#box").isVisible(), "a failed save keeps the form open");
await page.evaluate(() => (window.refuse = false));
await page.locator("#form .go").click();
await page.waitForFunction(() => window.saved.accounts.nosolomerch.status === "active");

// What someone saved is shown as text, never run.
await page.evaluate(() => { window.claude.use().then((db) => db.doc("addresses/israel").set({ name: "<img src=x onerror=window.hit=1>", city: "Sample City" })); });
await page.waitForFunction(() => document.querySelector("#addresses bdi"));
assert.equal(await page.evaluate(() => window.hit), undefined);

const { routes, tiers, strong } = await page.evaluate(() => ({
  routes: [window.desk.routes({ goods: 100, direct: 60, domestic: 10, onward: 30, boxes: 2, cases: null }), window.desk.routes({ goods: 100, direct: null, domestic: 10, onward: 30, boxes: 1, cases: 0 })],
  tiers: window.desk.tiers([
    { tier: "guest", price: 150, currency: "USD", at: "2026-12-01", shipping: 20 }, { tier: "guest", price: 140, currency: "USD", at: "2026-12-20", shipping: null },
    { tier: "registered", price: 126, currency: "USD", at: "2026-12-20", shipping: 20, msrp: 120 }, { tier: "wholesale", price: 90, currency: "EUR", at: "2026-12-20", shipping: null }]),
  strong: Array.from({ length: 50 }, window.desk.password),
}));
assert.deepEqual(routes, [{ israel: 160, us: 155 }, null], "2 + 2 boxes at 5 + 3 + 40 of postage; unknown stays unknown");
assert.deepEqual(tiers.map((x) => [x.tier, x.price, x.saving, x.premium, x.total, x.earlier]), [["guest", 140, null, null, null, 1], ["registered", 126, 14, 5, 146, 0], ["wholesale", 90, null, null, null, 0]]);
assert.ok(new Set(strong).size === 50 && strong.every((p) => p.length === 24));

for (const [name, width] of [["desktop", 1200], ["pane", 720], ["phone", 390]]) {
  await page.setViewportSize({ width, height: 900 });
  await fits();
  if (pictures) await page.screenshot({ path: `${pictures}/${name}.png` });
}
await page.locator("#lang").click();
assert.equal(await page.locator("h1").innerText(), "Supplier accounts");
await fits();
assert.deepEqual(errors, []);
await browser.close();
console.log("the page works");
