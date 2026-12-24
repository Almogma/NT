import { agentFiles, agents, expect, openFilters, remember, test } from "./site";

for (const [path, card] of [["hunter", ".lead"], ["suppliers", ".supplier"], ["products", ".product"], ["opportunities?view=check", ".opportunity"]] as const) {
  test(`${path} switches between cards and a table, and remembers it`, async ({ page }) => {
    await agents(page);
    await page.goto(`#/${path}`);
    const cards = page.locator(`#main ${card}.card`);
    // The orders keep this choice behind their filters.
    const reach = async () => {
      if (path !== "hunter") return;
      if (!(await page.locator("#main form.open").count())) await openFilters(page);
      if (!(await page.locator(".more-filters[open]").count())) await page.locator(".more-filters > summary").click();
    };
    await expect(cards.first()).toBeVisible();
    await reach();
    await page.locator('#main [data-layout$=":table"]').click();
    await expect(cards).toHaveCount(0);
    await expect(page.locator("#main table tbody tr").first()).toBeVisible();
    await page.reload();
    await expect(page.locator('#main [data-layout$=":table"]')).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await reach();
    await page.locator('#main [data-layout$=":cards"]').click();
    await expect(cards.first()).toBeVisible();
  });
}

test("filters in use are chips that come off one at a time or together", async ({ page }) => {
  await page.goto("#/suppliers?country=JP&israel=1");
  const chips = page.locator(".chosen-one");
  await expect(chips).toHaveCount(2);
  const both = await page.locator("#main .supplier").count();
  await page.getByRole("button", { name: /Remove the filter.*Israel/ }).click();
  await expect(chips).toHaveCount(1);
  expect(page.url()).toContain("country=JP");
  expect(page.url()).not.toContain("israel");
  expect(await page.locator("#main .supplier").count()).toBeGreaterThanOrEqual(both);
  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(chips).toHaveCount(0);
  await expect(page.locator("#main [name=country]:checked")).toHaveCount(0);
});

test("the menu folds to icons that keep their names", async ({ page, isMobile }) => {
  test.skip(isMobile, "a phone has the bottom bar");
  await page.goto("#/products");
  await page.getByRole("button", { name: "Fold the menu" }).click();
  await page.reload();
  await expect(page.locator("#app")).toHaveClass(/slim/);
  await page.locator(".rail").getByRole("link", { name: "Calendar" }).click();
  await expect(page.locator("h1")).toHaveText("Calendar");
  await page.getByRole("button", { name: "Open the menu" }).click();
  await expect(page.locator("#app")).not.toHaveClass(/slim/);
});

test("what changed can be read by period", async ({ page }) => {
  await agents(page);
  await remember(page, { language: "en", homeAdded: ["changes"] });
  await page.goto("#/command");
  await page.getByRole("link", { name: "Last 30 days" }).click();
  await expect(page.locator('.since .segments [aria-current="true"]')).toHaveText("Last 30 days");
  await expect(page.locator(".since .change").first()).toBeVisible();
  await expect(page.locator(".since .change a").first()).toHaveAttribute("href", /.+/);
});

test("opportunities can be saved as a list, which says what is new in it", async ({ page }) => {
  const file = structuredClone(agentFiles["opportunities.json"]) as { items: { id: string; tier: string; unit: string }[] };
  const cases = file.items.filter((i) => i.tier === "needs_verification" && i.unit === "booster_case");
  expect(cases.length).toBeGreaterThan(0);
  await agents(page);
  await page.goto("#/opportunities?view=check&cases=1");
  await openFilters(page);
  await page.getByRole("button", { name: "Save as a list" }).click();
  await page.locator("#sheet input[name=name]").fill("Cases to check");
  await page.locator("#sheet button[type=submit]").click();
  await page.goto("#/watchlist");
  const row = page.locator(".list-row", { hasText: "Cases to check" });
  await expect(row).toContainText(String(cases.length));
  await expect(row.locator(".tag.urgent")).toHaveCount(0);
});

test("what is still loading shows shapes, not an empty page", async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  await agents(page);
  await page.context().route("https://raw.githubusercontent.com/**/opportunities.json", async (route) => {
    await held;
    await route.fulfill({ headers: { "access-control-allow-origin": "*" }, json: agentFiles["opportunities.json"] });
  });
  await page.goto("#/opportunities?view=check");
  await expect(page.locator("#main .ghost").first()).toBeVisible();
  await expect(page.locator("#main .waiting")).toContainText("Reading what the agents published");
  release();
  await expect(page.locator("#main .opportunity").first()).toBeVisible();
  await expect(page.locator("#main .ghost")).toHaveCount(0);
});

test("a supplier's score is drawn once it was recorded twice", async ({ page }) => {
  const entry = (at: string, score: number) => ({ at, score, coverage: 80, band: "high", reasons: [] });
  const trust = { version: 1, generated_at: "2026-12-24T08:00:00Z", suppliers: { nosolomerch: { entries: [entry("2026-12-24T08:00:00Z", 71), entry("2026-12-20T08:00:00Z", 64)], flags: [] } } };
  await agents(page, { "trust.json": trust });
  await page.goto("#/suppliers?report=nosolomerch");
  await expect(page.locator("#main .line-chart .point")).toHaveCount(2);
});

test("Hebrew dates in two days read naturally", async ({ page }) => {
  await remember(page, { language: "he" });
  await page.goto("#/calendar?view=list");
  await expect(page.locator(".date-card .countdown", { hasText: "בעוד יומיים" }).first()).toHaveText("בעוד יומיים");
});
