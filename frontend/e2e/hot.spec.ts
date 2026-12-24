import { agentFiles, agents, cloud, expect, openFilters, remember, test } from "./site";

type Item = Record<string, unknown> & { id: string; tier: string; unit: string | null; product: string; price_minor: number | null; checks: { passed: boolean | null }[] };
type File = { items: Item[]; counts: Record<string, number>; blockers: unknown[] };
const real = agentFiles["opportunities.json"] as File;

/** The real sample, with its first priced offers made to pass. Used only here. */
function hot(...tiers: string[]): File {
  const file = structuredClone(real);
  const chosen = file.items.filter((i) => i.price_minor && i.tier !== "expired");
  tiers.forEach((tier, n) => Object.assign(chosen[n]!, {
    tier, score: 95 - n, gates: [], state: "preorder", stage: "active", route: tier === "hot_forwarding" ? "us_forwarding" : "direct",
    ships_to_israel: tier === "hot_forwarding" ? "no" : "confirmed", paypal: true, checks: chosen[n]!.checks.map((c) => ({ ...c, passed: true })),
  }));
  return file;
}
const runs = agentFiles["runs.json"] as { runs: Record<string, unknown>[] };
const planned = { ...runs, runs: [{ ...runs.runs[0], agent: "monitor", trigger: "schedule", status: "ok", started_at: "2026-12-24T08:49:00Z", finished_at: "2026-12-24T08:50:00Z" }] };
const zone = "#main .hot-zone";

test("with nothing hot, the home page says so and shows what holds offers back", async ({ page }) => {
  await cloud(page);
  await agents(page, { "runs.json": planned });
  await page.goto("#/command");
  await expect(page.locator(zone)).toContainText("No verified hot opportunities currently match your preferences.");
  await expect(page.locator(zone)).toContainText("Monitoring remains active.");
  await expect(page.locator(`${zone} .hot-grid`)).toHaveCount(0);
  await expect(page.locator(`${zone} .blockers li`).first()).toContainText("The seller has no credibility score yet");
  await expect(page.locator(`${zone} .near li`)).toHaveCount(3);
});

test("a check started by hand does not make the monitoring active", async ({ page }) => {
  await cloud(page);
  await agents(page, { "runs.json": { ...planned, runs: [{ ...planned.runs[0], trigger: "manual" }] } });
  await page.goto("#/command");
  await expect(page.locator(zone)).toContainText("started by hand");
  await expect(page.locator(zone)).not.toContainText("Monitoring remains active");
});

test("monitoring that stopped is never called active", async ({ page }) => {
  await cloud(page, { ran_at: "2026-12-22T08:50:00Z" });
  await agents(page, { "runs.json": planned });
  await page.goto("#/command");
  await expect(page.locator(zone)).toBeVisible();
  await expect(page.locator(zone)).not.toContainText("Monitoring remains active");
});

test("the best offer leads, and one through a US warehouse is never shown as direct", async ({ page }) => {
  await agents(page, { "opportunities.json": hot("hot", "super_hot", "hot_forwarding") });
  await page.goto("#/command");
  const cards = page.locator(`${zone} .hot-grid .opportunity`);
  await expect(cards).toHaveCount(3);
  await expect(cards.first()).toContainText("Super Hot");
  await expect(cards.last()).toContainText("Good through ShipMyCards");
  await expect(cards.last().locator(".signs")).toContainText("Via US");
  await expect(cards.last()).not.toContainText("Ships directly to Israel");
  await cards.first().getByRole("link", { name: "Full details" }).click();
  await expect(page.locator(".check-yes")).toHaveCount(11);
  await expect(page.locator("#main")).toContainText("not completed sales");
});

test("personal rules hide an offer and say so, and never make one hot", async ({ page }) => {
  await remember(page, { hotPrefs: { all: { quantity: 500 }, products: {} } });
  await agents(page, { "opportunities.json": hot("hot") });
  await page.goto("#/command");
  await expect(page.locator(`${zone} .hot-grid`)).toHaveCount(0);
  await expect(page.locator(zone)).toContainText("your rules");
  await page.goto("#/opportunities?tier=hot");
  await expect(page.locator(".opportunity")).toHaveCount(1);
  await page.goto("#/opportunities?view=rules");
  await expect(page.locator('[name="quantity"]').first()).toHaveValue("500");
  await page.getByRole("button", { name: "Clear my rules" }).click();
  await page.goto("#/command");
  await expect(page.locator(`${zone} .hot-grid .opportunity`)).toHaveCount(1);
});

test("a rule typed in is kept", async ({ page }) => {
  await agents(page);
  await page.goto("#/opportunities?view=rules");
  await page.locator('[name="trust"]').fill("75");
  await page.locator('[name="trust"]').blur();
  await page.reload();
  await expect(page.locator('[name="trust"]')).toHaveValue("75");
});

test("an offer at a target price is marked", async ({ page }) => {
  // A currency with a rate, because without one nothing can be compared.
  const item = real.items.find((i) => i.price_minor && i.currency === "EUR" && i.tier === "needs_verification" && i.unit)!;
  await remember(page, { hotTargets: [{ id: "t", product: item.product, unit: item.unit, price: { amount: 999999, currency: "ILS" } }] });
  await agents(page);
  await page.goto("#/opportunities?view=check&show=targets");
  await expect(page.locator(".opportunity").first()).toContainText("At your target");
});

test("the ranking sorts, filters and saves an offer to the watchlist", async ({ page }) => {
  await agents(page);
  await page.goto("#/opportunities?view=check");
  await openFilters(page);
  await page.locator('#main [name="sort"]').selectOption("price");
  await expect(page.locator(".group-title")).toHaveCount(0);
  await page.locator(".opportunity [data-follow]").first().click();
  await page.goto("#/watchlist");
  await expect(page.locator("#main .opportunity")).toHaveCount(1);
});

test("the estimate is never called an official price", async ({ page }) => {
  await agents(page);
  await page.goto("#/opportunities?id=offer:turol/nt-01-en/booster_box");
  await expect(page.locator(".premium.estimate").first()).toContainText("the estimate");
  await expect(page.locator(".msrp-line").first()).toContainText("not official");
  await expect(page.locator(".check-list ~ .notice").first()).toContainText("can't be Super Hot");
});

test("a copy from before the checks existed still opens", async ({ page }) => {
  const file = structuredClone(real) as unknown as Record<string, unknown> & { items: Record<string, unknown>[] };
  delete file.counts;
  delete file.blockers;
  file.items = file.items.map(({ checks, reasons, limits, prices, reviews, route, promising, tier_changed, ...old }) => ({ ...old, tier: old.tier === "interesting" ? "good" : old.tier }));
  await agents(page, { "opportunities.json": file });
  for (const path of ["command", "opportunities", "opportunities?view=check", "opportunities?id=offer:turol/nt-01-en/booster_box"]) {
    await page.goto(`#/${path}`);
    await expect(page.locator("#main h1")).toBeVisible();
  }
  await expect(page.locator(".check-row")).toHaveCount(0);
});

test("an alert rule can ask for a class and a credible seller", async ({ page }) => {
  await page.goto("#/alerts");
  await page.locator("[data-new]").first().click();
  const sheet = page.locator("#sheet");
  await sheet.locator("summary", { hasText: "Class of the opportunity" }).click();
  await sheet.locator('[name="tiers"][value="super_hot"]').check();
  await sheet.locator('[name="min_credibility"]').fill("70");
  await sheet.locator("[data-save]").click();
  await expect(page.locator("#main")).toContainText("Super Hot");
  await expect(page.locator("#main")).toContainText("Seller credibility, at least 70");
});
