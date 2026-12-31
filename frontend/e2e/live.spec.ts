import type { Page } from "@playwright/test";
import { expect, openFilters, openFolds, test, remember } from "./site";

const at = (time: string) => `2026-12-24T${time}:00Z`;
const item = (id: number, over: object) => ({
  id,
  kind: "other",
  title: "NT-01 booster box at Oupi: sold out",
  summary: null,
  url: "https://example.com/",
  language: "en",
  status: "unverified",
  priority: 3,
  discovered_at: at("08:00"),
  ...over,
});
const bandai = item(1, {
  title: "Bandai news: page updated",
  summary: "<b>Line one</b>\nLine two",
  language: null,
  status: "verified",
  priority: 1,
});
const cheaper = item(2, { kind: "price_change", title: "NT-01 booster box at Turol Games: price down" });
const source = (watch: string, over = {}) => ({
  watch,
  health: "ok",
  last_checked_at: at("08:30"),
  last_error: null,
  failures: 0,
  ...over,
});

/** A backend made of fixed answers. Returns the feed, so a test can add to it. */
async function backend(page: Page, status: object, stream?: string) {
  const feed = [bandai];
  await page.route("**/api/status", (route) => route.fulfill({ json: status }));
  await page.route("**/api/feed?*", (route) => route.fulfill({ json: feed }));
  await page.route("**/api/offers", (route) =>
    route.fulfill({
      json: [
        { supplier: "turol", product: "nt-01-en", unit: "booster_box", state: "sold_out", price_minor: 9950, currency: "EUR", checked_at: at("08:30") },
      ],
    }),
  );
  await page.route("**/api/stream", (route) => {
    if (!stream) return; // Left open, like a stream with nothing to say.
    feed.unshift(cheaper);
    return route.fulfill({ contentType: "text/event-stream", body: stream });
  });
  return feed;
}
const running = {
  worker: "running",
  sources: [
    source("bandai-news"),
    source("shop-turol"),
    source("shop-gameology", { health: "failing", last_checked_at: null, last_error: "the site answered 503", failures: 2 }),
  ],
};
test.use({ serviceWorkers: "block" });

test("without any monitoring the site says so", async ({ page }) => {
  await remember(page, { homeAdded: ["monitoring"] });
  await page.goto("#/command");
  await expect(page.getByText("Showing research last checked")).toBeVisible();
  await page.goto("#/feed");
  await expect(page.locator(".live-line")).toHaveCount(0);
});

test("shows, filters and escapes the live feed", async ({ page }) => {
  await backend(page, running);
  await page.goto("#/feed");
  await expect(page.locator(".reading")).toHaveCount(1);
  await expect(page.locator(".reading blockquote")).toHaveText("<b>Line one</b>\nLine two");
  await expect(page.locator(".reading .seal-verified")).toBeVisible();
  await openFilters(page);
  await page.locator("[name=kind]").selectOption("price_change");
  await expect(page.locator(".reading")).toHaveCount(0);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("a finished check updates the page and announces news", async ({ page }) => {
  await backend(page, running, "retry: 60000\nevent: change\ndata: 2\n\n");
  await page.goto("#/feed");
  await expect(page.locator(".toast")).toContainText("price down");
  await expect(page.locator(".reading")).toHaveCount(2);
});

test("live readings replace the researched price", async ({ page }) => {
  await backend(page, running);
  await page.goto("#/prices");
  const row = page.locator(".price-table tr", { hasText: "Turol Games" });
  await expect(page.locator(".price-table").first()).toBeVisible();
  await openFolds(page);
  await expect(row).toContainText("€99.50");
  await expect(row).toContainText("Sold out");
});

test("source health says what is wrong", async ({ page }) => {
  await backend(page, running);
  await page.goto("#/sources");
  await expect(page.getByText("2 of 3 pages are being read. 1 is not working.").first()).toBeVisible();
  await expect(page.locator(".health-failing")).toContainText("The site answered with error 503");
});

test("a stopped worker is not passed off as live", async ({ page }) => {
  await backend(page, { ...running, worker: "stopped" });
  await page.goto("#/feed");
  await expect(page.getByText("The monitoring is not running")).toBeVisible();
});
