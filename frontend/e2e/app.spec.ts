import { expect, test as base, type Page } from "@playwright/test";

/** Every test runs on a fixed day with fixed exchange rates, and fails on any page error. */
const test = base.extend<{ page: Page }>({
  page: async ({ page }, use) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    // A missing backend is a normal state: the site looks for one and goes on without it.
    page.on("console", (m) => m.type() === "error" && !m.location().url.includes("/api/") && errors.push(m.text()));
    await page.clock.setFixedTime(new Date("2026-12-24T09:00:00Z"));
    await page.context().route("https://api.frankfurter.dev/**", (route) =>
      route.fulfill({
        headers: { "access-control-allow-origin": "*" },
        json: ["USD", "EUR", "CAD", "AUD", "JPY"].map((quote) => ({
          date: "2026-12-23",
          base: "ILS",
          quote,
          rate: { USD: 0.25, EUR: 0.2, CAD: 0.4, AUD: 0.5, JPY: 40 }[quote],
        })),
      }),
    );
    await use(page);
    expect(errors).toEqual([]);
  },
});

const PAGES = ["command", "feed", "suppliers", "prices", "calculator", "products", "calendar", "sources"];

for (const path of PAGES) {
  test(`${path} opens and fits the screen`, async ({ page }) => {
    await page.goto(`#/${path}`);
    await expect(page.locator("h1")).toHaveCount(1);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test("counts down to the English launch and sorts open leads by box price", async ({ page }) => {
  await page.goto("");
  await expect(page.locator(".count strong")).toHaveText("183");
  await expect(page.locator(".leads li").first()).toContainText("NoSoloMerch");
  await expect(page.locator(".leads li").first()).toContainText("about ₪700");
});

test("every internal link leads to a known page", async ({ page }) => {
  for (const path of PAGES) {
    await page.goto(`#/${path}`);
    const links = await page.locator('#main a[href^="#/"]').evaluateAll((all) => all.map((a) => a.getAttribute("href")!));
    for (const link of links) expect(PAGES).toContain(link.slice(2).split("?")[0]);
  }
});

test("filters suppliers, keeps the filter in the address, and exports them", async ({ page }) => {
  await page.goto("#/suppliers");
  await page.getByLabel("Search").first().fill("osaka");
  await expect(page.locator(".supplier")).toHaveCount(1);
  await expect(page.getByLabel("Search").first()).toBeFocused();
  expect(page.url()).toContain("q=osaka");
  const file = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  expect((await file).suggestedFilename()).toBe("nt-suppliers.csv");
  await page.getByLabel("Search").first().fill("nobody at all");
  await expect(page.getByText("No supplier matches")).toBeVisible();
});

test("saved suppliers and notes survive a reload", async ({ page }) => {
  await page.goto("#/suppliers?id=turol");
  await page.getByRole("button", { name: "Save supplier" }).click();
  await page.locator('[data-note="turol"]').fill("Ask about cases");
  await page.locator('[data-note="turol"]').blur();
  await page.goto("#/suppliers?only=saved&id=turol");
  await page.reload();
  await expect(page.locator(".supplier")).toHaveCount(1);
  await expect(page.locator('[data-note="turol"]')).toHaveValue("Ask about cases");
});

test("calculates a listing's landed cost and says what is missing", async ({ page }) => {
  await page.goto("#/prices?product=nt-01-en&only=open");
  await page.locator("tr", { hasText: "NoSoloMerch" }).getByRole("link", { name: "Calculate" }).click();
  await page.getByLabel("Quantity").fill("12");
  await expect(page.locator(".result")).toContainText("₪8,400");
  await expect(page.locator("aside .warn")).toContainText("shipping, payment fee, currency conversion fee, customs duty");
  await page.locator("[name=shippingAmount]").fill("100");
  await page.locator("[name=paymentFeePercent]").fill("0");
  await page.locator("[name=conversionFeePercent]").fill("0");
  await page.locator("[name=dutyPercent]").fill("0");
  await expect(page.locator(".total")).toContainText("₪10,384");
  await expect(page.locator("aside .warn")).toHaveCount(0);

  await page.getByRole("button", { name: "Save scenario" }).click();
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(page.locator(".result")).toHaveCount(0);
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await expect(page.locator(".total")).toContainText("₪10,384");
});

test("warns when the PayPal window closes before delivery", async ({ page }) => {
  await page.goto("#/calculator");
  await page.getByLabel("You pay on").fill("2026-12-23");
  await expect(page.locator("[data-dispute]")).toContainText("4 days before");
  await page.getByLabel("You pay on").fill("2027-03-01");
  await expect(page.locator("[data-dispute]")).toContainText("stays open");
});

test("works without exchange rates", async ({ page }) => {
  await page.context().route("https://api.frankfurter.dev/**", (route) => route.fulfill({ status: 200, json: [], headers: { "access-control-allow-origin": "*" } }));
  await page.goto("#/prices");
  await expect(page.getByText("Exchange rates are not loaded")).toBeVisible();
  await expect(page.locator("tbody tr").first()).toBeVisible();
});

test("calendar moves between months and exports", async ({ page }) => {
  await page.goto("#/calendar?month=2027-06");
  await expect(page.locator(".chip-release")).toHaveCount(2);
  await page.getByRole("link", { name: "Next month" }).click();
  await expect(page.getByRole("heading", { name: "July 2027" })).toBeVisible();
  const file = page.waitForEvent("download");
  await page.getByRole("button", { name: "Add to my calendar" }).click();
  expect((await file).suggestedFilename()).toBe("nt-calendar.ics");
});

test("search opens from the keyboard and goes to the result", async ({ page }) => {
  await page.goto("");
  await page.keyboard.press("/");
  await page.getByRole("searchbox", { name: "Search" }).fill("gametrade");
  await page.keyboard.press("Enter");
  await expect(page.locator("#s-gametrade")).toHaveAttribute("open", "");
});

test("remembers the theme", async ({ page }) => {
  await page.goto("");
  await page.getByRole("button", { name: "Switch theme" }).click();
  const theme = await page.evaluate(() => document.documentElement.dataset.theme);
  await page.reload();
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe(theme);
});

test("opens offline after the first visit", async ({ page, context }) => {
  await page.goto("");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect(page.locator(".leads li").first()).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator(".leads li").first()).toBeVisible();
  await context.setOffline(false);
});
