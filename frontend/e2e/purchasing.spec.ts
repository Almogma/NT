import { readFileSync } from "node:fs";
import { agents, expect, remember, test } from "./site";

const evidence = JSON.parse(readFileSync(new URL("../src/samples/evidence.json", import.meta.url), "utf8"));
const file = `evidence/opportunity/${evidence.ref.replaceAll(":", "=").replaceAll("/", "~")}.json`;
const index = { version: 1, generated_at: evidence.updated_at, records: [{ record: "opportunity", ref: evidence.ref, title: evidence.title, facts: 3, readings: 4, changed: 1, updated_at: evidence.updated_at }] };
const line = (offer: string, quantity: number, amount: number) => ({ label: offer.split("~")[0], quantity, price: { amount, currency: "USD" }, offer });
const draft = { lines: [line("nosolomerch~nt-01-en~booster_box", 2, 100), line("tcghaven~nt-01-en~booster_box", 1, 100)] };

test("a listing's title is told apart by edition, package and kind of price", async ({ page }) => {
  await page.goto("./#/products?view=identify");
  await page.getByLabel("Title or description").fill("Naruto Card Game NT-01 booster box English");
  await expect(page.locator(".identified")).toContainText("The price can be compared");
  await page.getByLabel("Title or description").fill("Naruto Card Game NT-01 booster box English deposit");
  await expect(page.locator(".identified")).toContainText("Do not compare the price yet");
  await expect(page.locator(".identified")).toContainText("The amount is a deposit");
  await page.getByLabel("Title or description").fill("One Piece OP-01 booster box");
  await expect(page.locator(".identified")).toContainText("Nothing here names Bandai's Naruto Card Game");
  await page.getByLabel("Title or description").fill("");
  await page.getByLabel("Barcode").fill("810233920491");
  await expect(page.locator(".identified")).toContainText("Identified");
});

test("a redraw for news that came by itself leaves what someone starts to type", async ({ page }) => {
  let arrive = () => {};
  const held = new Promise<void>((done) => (arrive = done));
  await page.context().route("https://api.frankfurter.dev/**", async (route) => (await held, route.fallback()));
  await page.goto("./#/products?view=identify");
  const title = page.getByLabel("Title or description");
  await title.waitFor();
  // The reader starts after the redraw has begun and before it is ready.
  await title.evaluate((field: HTMLInputElement) => {
    const create = document.createElement.bind(document);
    document.createElement = ((...about: Parameters<typeof create>) => {
      document.createElement = create;
      queueMicrotask(() => {
        field.focus();
        field.value = "Naruto Card Game NT-01 booster box English";
        field.dispatchEvent(new Event("input", { bubbles: true }));
      });
      return create(...about);
    }) as typeof create;
  });
  arrive();
  await expect(page.locator(".identified")).toContainText("The price can be compared");
});

test("routes are compared, and none is called the cheapest while a part is missing", async ({ page }) => {
  await remember(page, { draft });
  await page.goto("./#/calculator?view=routes");
  const direct = page.locator(".route").first();
  await expect(page.locator(".route")).toHaveCount(3);
  await expect(direct).toContainText("Goods₪1,200");
  await expect(page.getByText("Lowest total")).toHaveCount(0);
  // Tax is worked out for each shipment, so combining two small orders can cost more.
  await page.getByLabel("Straight to Israel").first().fill("20");
  await page.getByLabel("Straight to Israel").first().blur();
  await expect(direct).toContainText("₪80");
  await direct.getByText("Your amounts, in shekels").click();
  for (const [name, amount] of [["Shipping to Israel", "100"], ["Payment fee", "0"], ["Currency conversion fee", "0"], ["Customs clearance", "50"]] as const) {
    await direct.getByLabel(name).fill(amount);
    await direct.getByLabel(name).blur();
  }
  await expect(direct).toContainText("calculated");
  await expect(direct.locator(".route-total")).not.toContainText("At least");
  await page.reload();
  await expect(page.locator(".route").first().locator(".route-total")).not.toContainText("At least");
});

test("the evidence behind a value is read when its panel is opened", async ({ page }) => {
  let asked = 0;
  page.on("request", (r) => (asked += Number(r.url().includes("/evidence/opportunity/"))));
  await agents(page, { [file]: evidence, "evidence/index.json": index });
  await page.goto("./#/sources?tab=evidence");
  await expect(page.locator(".vault > li")).toHaveCount(1);
  expect(asked).toBe(0);
  await page.getByText("Show the evidence").click();
  await expect(page.locator(".evidence-fact").first()).toContainText("Medium confidence");
  await page.locator(".evidence-fact summary").first().click();
  await expect(page.locator(".proofs").first()).toContainText("Fingerprint");
  expect(asked).toBe(1);
  if (await page.getByRole("button", { name: "Filters", exact: true }).isVisible()) await page.getByRole("button", { name: "Filters", exact: true }).click();
  await page.getByLabel("Search the vault").fill("nothing like this");
  await expect(page.getByText("Nothing in the vault fits.")).toBeVisible();
});

test("a store's allocation takes the owner's own answered orders into account", async ({ page }) => {
  await page.goto("./#/suppliers?id=tcghaven");
  const box = page.locator(".sure-block");
  await expect(box).toContainText("Allocation confidence");
  await expect(box).not.toContainText("from it before");
  const deal = { id: "d1", supplier: "tcghaven", supplierName: "TCG Haven", contact: "", product: "nt-01-en", unit: "booster_box", quantity: 10, allocated: 3, unitPrice: null, currency: "EUR", deposit: null, paid: null, refunded: null, payments: [], carrier: "", tracking: "", arrivesOn: "", followUpOn: "", stage: "allocation_confirmed", log: [], createdAt: "2026-12-20T00:00:00Z", updatedAt: "2026-12-20T00:00:00Z" };
  await page.evaluate((d) => localStorage.setItem("nt.deals", JSON.stringify([d])), deal);
  await page.reload();
  await expect(box).toContainText("You got less than half of what you ordered from it before");
});

test("offers are filtered by how far buying them was checked", async ({ page }) => {
  await page.goto("./#/hunter");
  await expect(page.locator(".lead").first()).toBeVisible();
  const all = await page.locator(".lead").count();
  await page.goto("./#/hunter?stage=checkout");
  await expect.poll(() => page.locator(".lead").count()).toBeLessThan(all);
  await page.goto("./#/hunter?compare=nosolomerch~nt-01-en~booster_box,tcghaven~nt-01-en~booster_box");
  await expect(page.locator(".versus")).toContainText("Can it be bought?");
  await expect(page.locator(".versus")).toContainText("Allocation confidence");
});

test("the routes appear when the first exchange rates arrive after the page", async ({ page }) => {
  await remember(page, { draft });
  let answer = () => {};
  const wait = new Promise<void>((resolve) => { answer = resolve; });
  await page.context().route("https://api.frankfurter.dev/**", async (route) => { await wait; await route.fallback(); });
  await page.goto("./#/calculator?view=routes");
  await expect(page.locator('[data-part="result"] .warn')).toBeVisible();
  answer();
  await expect(page.locator(".route")).toHaveCount(3);
});
