import type { Page } from "@playwright/test";
import { database } from "../../orders/standin.mjs";
import worker, { sha256 } from "../../orders/worker.mjs";
import { expect, test } from "./site";

const CODE = "a1".repeat(32);
const [PASSWORD, OTHER] = ["correct horse battery", "another long password"];
/** Made up. */
const order = (product: string, title: string, over: object = {}) => ({
  id: `x-${product}`, supplier: "x", supplierName: "Sample Store", number: "1001", product, title: { en: `${title}, English`, he: `${title}, אנגלית` }, release: "2027-06-25", unit: "starter_deck", quantity: 1, allocated: null, unitPrice: 20, currency: "SGD",
  deposit: null, paid: 20, refunded: null, payments: [], carrier: "", tracking: "", arrivesOn: "", stage: "fully_paid", log: [], allocation: "unconfirmed", shipping: { amount: 0, currency: "SGD" }, shippingPaid: true, disputeBy: "2027-06-22", cancelled: false, ...over,
});
const ORDERS = [
  order("nt-01-en", "NT-01 Sample", { unit: "booster_box", quantity: 2, unitPrice: 150, paid: 300, shipping: { amount: 45.5, currency: "SGD" }, log: [{ at: "2026-12-24T08:00:00Z", text: "ההזמנה אושרה <b>במייל</b>" }] }),
  order("st-01-en", "ST-01 Sample"),
];

const words = (en: string) => ({ en, he: `${en} בעברית` });
const shop = (id: string, stand: string, over: object = {}) => ({ id, name: `Shop ${id}`, country: "GR", score: 80, stand, status: words(`Status of ${id}`), next: words(`Next for ${id}`), turn: "store", heard: "2026-12-24", ...over });
const SHOPS = [
  shop("x-open", "open", { price: words("EUR 100"), turn: "you", url: "https://shop.example/box" }), shop("x-later", "back", { due: "2099-06-07" }),
  shop("x-passed", "ask", { due: "2020-01-07", turn: "us" }), shop("x-silent", "silent"), shop("x-weak", "will", { score: 69 }),
];

/** The real service, on a database in memory. */
async function service(page: Page, orders = ORDERS): Promise<ReturnType<typeof database>> {
  const DB = database();
  const put = (sql: string, ...values: (string | number)[]) => DB.sqlite.prepare(sql).run(...values);
  put("INSERT INTO meta VALUES (?, '')", `setup:${await sha256(CODE)}`);
  put("INSERT INTO meta VALUES ('setup_until', ?)", String(Date.now() + 3_600_000));
  put("INSERT INTO meta VALUES ('updated', '2026-12-24T08:30:00Z')");
  for (const o of orders) put("INSERT INTO orders VALUES (?, ?)", o.id, JSON.stringify(o));
  for (const o of SHOPS) put("INSERT INTO shops VALUES (?, ?)", o.id, JSON.stringify(o));
  await page.context().route("https://tcg-ma-orders.pages.dev/**", async (route) => {
    const request = route.request();
    const answer = await worker.fetch(new Request(request.url(), { method: request.method(), headers: { ...(await request.allHeaders()), "cf-connecting-ip": "192.0.2.1" }, body: request.postData() }), { DB });
    // The real address, so that the browser checks what the service allows.
    await route.fulfill({ status: answer.status, headers: { ...Object.fromEntries(answer.headers), "access-control-allow-origin": new URL(page.url()).origin }, body: await answer.text() });
  });
  return DB;
}
const choose = async (page: Page, password: string, again = password) => {
  await page.getByLabel("New password").fill(password);
  await page.getByLabel("The same password again").fill(again);
  await page.getByRole("button", { name: "Save and open" }).click();
};

test("the owner chooses a password through the link, once, and the orders open with it", async ({ page }) => {
  const DB = await service(page);
  await page.goto(`#/orders?setup=${CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Choose a password");
  expect(page.url()).not.toContain(CODE);
  await choose(page, "short");
  await expect(page.getByRole("alert")).toHaveText("The password needs at least 10 characters.");
  await choose(page, PASSWORD, OTHER);
  await expect(page.getByRole("alert")).toHaveText("The two passwords are not the same.");
  await choose(page, PASSWORD);

  const card = page.locator(".purchase");
  await expect(card).toHaveCount(1);
  await expect(card.locator(".goods li")).toHaveCount(2);
  await expect(card).toContainText("NT-01 Sample, English");
  await expect(card.locator(".facts")).toContainText("$365.50 SGD");
  await expect(card).toContainText("Allocation not confirmed");
  await card.locator("summary").click();
  await expect(card.locator(".log")).toContainText("ההזמנה אושרה <b>במייל</b>");

  // Nothing that opens or shows the orders is left in the browser's storage, and the password is nowhere in the database.
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toMatch(/Sample Store|ordersSession/);
  expect(JSON.stringify(DB.sqlite.prepare("SELECT * FROM meta").all())).not.toContain(PASSWORD);

  // A reload stays open, and locking closes it.
  await page.reload();
  await expect(card).toHaveCount(1);
  await page.getByRole("button", { name: "Lock" }).click();
  await expect(page.getByLabel("Password")).toBeVisible();
  await expect(page.locator("body")).not.toContainText("Sample Store");
  await expect.poll(() => DB.sqlite.prepare("SELECT * FROM sessions").all().length).toBe(0);

  await page.goto(`#/orders?setup=${CODE}`);
  await choose(page, OTHER);
  await expect(page.getByRole("alert")).toContainText("already used");
});

test("a wrong password shows nothing, and after too many of them the door waits", async ({ page }) => {
  const DB = await service(page);
  await page.goto(`#/orders?setup=${CODE}`);
  await choose(page, PASSWORD);
  await page.getByRole("button", { name: "Lock" }).click();
  const [field, open] = [page.getByLabel("Password"), page.getByRole("button", { name: "Open", exact: true })];
  await field.fill(OTHER);
  await open.click();
  await expect(page.getByRole("alert")).toHaveText("This is not the password.");
  await expect(page.locator("body")).not.toContainText("Sample Store");
  await field.fill(PASSWORD);
  await open.click();
  await expect(page.locator(".purchase")).toHaveCount(1);

  // A session that ended elsewhere asks for the password again.
  DB.sqlite.prepare("DELETE FROM sessions").run();
  await page.reload();
  await expect(field).toBeVisible();
  const who = DB.sqlite.prepare("INSERT INTO attempts (who, at) VALUES (?, ?)");
  for (let i = 0; i < 60; i++) who.run(`other-${i}`, Date.now());
  await field.fill(PASSWORD);
  await open.click();
  await expect(page.getByRole("alert")).toContainText("Too many tries");
});

test("behind the same password stands a summary of every reliable store", async ({ page }) => {
  await service(page);
  await page.goto(`#/orders?setup=${CODE}`);
  await choose(page, PASSWORD);
  await page.getByRole("link", { name: "Where we stand with stores" }).click();
  await expect(page.locator("#main h1")).toHaveText("Where we stand with stores");
  await expect(page.locator(".stand")).toHaveCount(3);
  // The nearest date is first, and one that passed says so.
  await expect(page.locator(".stand-dates li")).toHaveCount(2);
  await expect(page.locator(".stand-dates li").first()).toContainText("passed");
  await expect(page.locator(".stand-dates li").first()).toContainText("Next for x-passed");
  await expect(page.locator(".stand").first()).toContainText("Waiting for your decision");
  await expect(page.locator(".stand").first().getByRole("link", { name: "To the store" })).toHaveAttribute("href", "https://shop.example/box");
  await page.locator(".stand-silent summary").click();
  await expect(page.locator(".stand-silent")).toContainText("Shop x-silent");
  await expect(page.locator("#main")).not.toContainText("x-weak");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  // Locking closes it, and the password opens it on the same address.
  await page.getByRole("button", { name: "Lock" }).click();
  await expect(page.locator("body")).not.toContainText("Shop x");
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await expect(page.locator(".stand")).toHaveCount(3);
});

test("before a password exists, and when the service cannot be reached, the page says so", async ({ page }) => {
  await service(page);
  await page.goto("#/orders");
  await expect(page.getByRole("alert")).toContainText("No password was chosen yet");
  await expect(page.getByLabel("Password")).toBeDisabled();
  // Laid over the first route, not put in its place: with no route for a moment, a late request would reach the real service.
  await page.context().route("https://tcg-ma-orders.pages.dev/**", (route) => route.abort());
  await page.goto(`#/orders?setup=${CODE}`);
  await choose(page, PASSWORD);
  await expect(page.getByRole("alert")).toContainText("cannot be reached");
});

test("my orders are one press away in the menu, on the deals page and in the search", async ({ page }) => {
  await service(page);
  await page.goto("");
  await expect(page.locator("#main h1")).toBeVisible();
  const phone = await page.locator("[data-more]").isVisible();
  if (phone) await page.locator("[data-more]").click();
  const orders = page.locator(phone ? "#more .my-orders" : ".rail .my-orders");
  await expect(orders).toBeInViewport();
  await expect(orders).toContainText("My orders");
  await orders.click();
  await expect(page.locator("#main h1")).toHaveText("My orders");
  await page.goto("#/crm");
  await expect(page.locator("#main").getByRole("link", { name: "My orders" })).toHaveAttribute("href", "#/orders");
  await page.keyboard.press("/");
  await page.locator("#palette input").fill("הזמנות");
  await expect(page.locator("#palette-list a[data-entry='page:orders']")).toHaveAttribute("href", "#/orders");
});
