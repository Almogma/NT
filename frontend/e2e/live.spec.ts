import { expect, test, type Page } from "@playwright/test";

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
  await page.clock.setFixedTime(new Date(at("09:00")));
  await page.route("https://api.frankfurter.dev/**", (route) => route.abort());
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

test("without a backend the feed is not offered", async ({ page }) => {
  await page.route("https://api.frankfurter.dev/**", (route) => route.abort());
  await page.goto("#/command");
  await expect(page.getByText("not monitored live")).toBeVisible();
  await expect(page.locator('[data-path="feed"]')).toBeHidden();
});

test("shows, filters and escapes the live feed", async ({ page }) => {
  await backend(page, running);
  await page.goto("#/feed");
  await expect(page.locator(".feed > li")).toHaveCount(1);
  await expect(page.locator("blockquote")).toHaveText("<b>Line one</b>\nLine two");
  await expect(page.locator(".feed .seal-verified")).toBeVisible();
  await page.locator("[name=kind]").selectOption("restock");
  await expect(page.getByText("Nothing in the feed matches.")).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("a finished check updates the page and announces news", async ({ page }) => {
  await backend(page, running, "retry: 60000\nevent: change\ndata: 2\n\n");
  await page.goto("#/feed");
  await expect(page.locator(".toast")).toContainText("price down");
  await expect(page.locator(".feed > li")).toHaveCount(2);
});

test("live readings replace the researched price", async ({ page }) => {
  await backend(page, running);
  await page.goto("#/prices");
  const row = page.locator("tr", { hasText: "Turol Games" });
  await expect(row).toContainText("€99.50");
  await expect(row).toContainText("Sold out");
});

test("source health says what is wrong", async ({ page }) => {
  await backend(page, running);
  await page.goto("#/sources");
  await expect(page.getByText("2 of 3 pages are being read. 1 is not working.")).toBeVisible();
  await expect(page.getByText("Not working: the site answered 503. 2 failed in a row")).toBeVisible();
});

test("a stopped worker is not passed off as live", async ({ page }) => {
  await backend(page, { ...running, worker: "stopped" });
  await page.goto("#/feed");
  await expect(page.getByText("monitoring is not running")).toBeVisible();
});
