import { agents, expect, remember, test } from "./site";

const deal = (over: object) => ({ id: "d1", supplier: "nosolomerch", supplierName: "NoSoloMerch", contact: "", product: "nt-01-en", unit: "booster_case", quantity: 4, allocated: null, unitPrice: 1300, currency: "EUR", deposit: null, paid: null, refunded: null, payments: [], arrivesOn: "", carrier: "", tracking: "", followUpOn: "", stage: "contacted", log: [], createdAt: "2026-12-20T09:00:00Z", updatedAt: "2026-12-20T09:00:00Z", ...over });

test("the market opens with what it says, and links to the stores behind it", async ({ page }) => {
  await page.goto("#/analytics");
  const countries = page.locator(".insight").filter({ hasText: "Where the stores are" });
  await expect(countries.locator(".insight-say")).toContainText("confirm they ship to Israel");
  await countries.locator(".bars a").first().click();
  await expect(page).toHaveURL(/#\/suppliers\?country=/);
});

test("another product changes the prices and stays on the page", async ({ page }) => {
  await page.context().route("https://api.frankfurter.dev/**", (route) => route.fulfill({ headers: { "access-control-allow-origin": "*" }, json: Object.entries({ EUR: 0.25, USD: 0.27, HKD: 2.1 }).map(([quote, rate]) => ({ date: "2026-12-23", base: "ILS", quote, rate })) }));
  await page.goto("#/analytics");
  const prices = page.locator(".insight").filter({ hasText: "Asking price by country" });
  const before = await prices.locator(".bars").innerText();
  await prices.getByLabel("Product").selectOption({ index: 1 });
  await expect(prices.locator(".bars")).not.toHaveText(before);
});

test("my own deals are counted, and nothing is invented without them", async ({ page }) => {
  await page.goto("#/analytics?view=mine");
  await expect(page.locator(".empty")).toContainText("built from your own deals");
  await remember(page, { deals: [deal({}), deal({ id: "d2", supplierName: "Second", stage: "deposit_paid", allocated: 3, deposit: 900 })] });
  await page.reload();
  await expect(page.getByText("1 of the 2 suppliers you wrote to moved forward.")).toBeVisible();
  await expect(page.getByText("You asked for 8. 3 are confirmed and 4 have no answer yet.")).toBeVisible();
  await expect(page.locator(".insight").filter({ hasText: "Committed, paid" })).toContainText("€3,000");
});

test("a young record is not called a trend", async ({ page }) => {
  await agents(page);
  await page.goto("#/analytics?view=moves");
  await expect(page.locator(".insight").filter({ hasText: "New finds each day" }).locator(".insight-say")).toContainText("new offers");
  await expect(page.locator(".insight").filter({ hasText: "What was checked" })).toContainText("of");
});

test("a slow file still reaches a page that was drawn again meanwhile", async ({ page }) => {
  await agents(page);
  let send = () => {};
  const held = new Promise<void>((resolve) => (send = resolve));
  await page.context().route("https://raw.githubusercontent.com/**/freshness.json", async (route) => { await held; await route.fallback(); });
  await page.goto("#/analytics?view=moves");
  await expect(page.locator(".insight").filter({ hasText: "New finds each day" })).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new HashChangeEvent("hashchange")));
  await page.waitForTimeout(200);
  send();
  await expect(page.locator(".insight").filter({ hasText: "What was checked" })).toBeVisible();
});
