import { agentFiles, agents, cloud, expect, test } from "./site";

type Trend = { status: string; compared: number; up: number; down: number; same: number; percent: number | null; ready_on: string | null };
interface Market { units: Record<string, { trends: Record<string, Trend> }>; moves: object[] }
const market = (): Market => structuredClone(agentFiles["market.json"]) as Market;

test("the home page holds its six parts and nothing else until asked", async ({ page }) => {
  await cloud(page);
  await agents(page);
  await page.goto("#/command");
  await expect(page.locator("#main h2:visible")).toHaveText(["Right now", "The market today", "Hot Opportunities", "Upcoming sets", "Reliable stores", "What is new in Naruto"]);
  await page.getByRole("button", { name: "Customise this page" }).click();
  await page.getByLabel("What changed").check();
  await page.getByLabel("Reliable stores").uncheck();
  await page.keyboard.press("Escape");
  await expect(page.locator("#main .since")).toBeVisible();
  await expect(page.locator(".home-stores")).toHaveCount(0);
  await page.reload();
  await expect(page.locator("#main .since")).toBeVisible();
  await expect(page.locator(".home-stores")).toHaveCount(0);
});

test("a rise and a fall are shown from readings, and a short history says from when it can compare", async ({ page }) => {
  const file = market();
  file.units.booster_box!.trends.day = { status: "ready", compared: 9, up: 1, down: 6, same: 2, percent: -4.2, ready_on: null };
  file.units.booster_case!.trends.day = { status: "collecting", compared: 0, up: 0, down: 0, same: 0, percent: null, ready_on: "2026-12-25" };
  file.moves = [{ offer: "offer:turol/nt-01-en/booster_box", supplier: "turol", product: "nt-01-en", unit: "booster_box", currency: "EUR", before_minor: 12000, after_minor: 11400, percent: -5, before_at: "2026-12-23T09:00:00Z", at: "2026-12-24T08:00:00Z", url: "https://example.com/" }];
  await agents(page, { "market.json": file });
  await page.goto("#/command");
  const block = page.locator(".market-block");
  await expect(block.locator(".stat").nth(0)).toContainText("Fell by 4.2%");
  await expect(block.locator(".stat").nth(0)).toContainText("6 fell, 1 rose, 2 unchanged");
  await expect(block.locator(".stat").nth(1)).toContainText("Complete from 25 Dec");
  await expect(block.locator(".stat").nth(1).locator(".move")).toHaveCount(0);
  await expect(block.locator(".market-moves li")).toContainText("€114");
  await block.getByRole("link", { name: "Last month" }).click();
  await expect(block.locator('[aria-current="true"]')).toHaveText("Last month");
});

test("without a price history no direction is claimed", async ({ page }) => {
  await page.goto("#/command");
  await expect(page.locator(".market-block .stat-wait")).toHaveCount(2);
  await expect(page.locator(".market-block .move")).toHaveCount(0);
  await expect(page.locator(".market-table tbody tr").first()).toContainText("NT-01 booster box");
});

test("only credible stores are compared on the home page, and none is called hot for its price", async ({ page }) => {
  await cloud(page);
  await agents(page);
  await page.goto("#/command");
  const rows = page.locator(".deal");
  const scores = await page.locator(".deal-what .muted").allTextContents();
  expect(scores.length).toBe(await rows.count());
  for (const text of scores) expect(Number(text.match(/\d+/)![0])).toBeGreaterThanOrEqual(75);
  await expect(page.locator(".hot-zone")).toContainText("No verified hot opportunities");
  await expect(page.locator(".deal .tier")).toHaveCount(0);
  for (const ring of await page.locator(".home-store > a:nth-child(2)").all()) expect(Number((await ring.getAttribute("aria-label"))!.match(/(\d+)$/)![1])).toBeGreaterThanOrEqual(75);
});

test("a blocked store stays out of the dashboard", async ({ page }) => {
  await agents(page);
  await page.goto("#/command");
  const name = (await page.locator(".home-store b").first().textContent())!;
  const id = (await page.locator(".home-store-id").first().getAttribute("href"))!.split("id=")[1]!;
  await page.evaluate((x) => localStorage.setItem("nt.blocked", JSON.stringify([x])), id);
  await page.reload();
  await expect(page.locator(".home-store").first()).toBeVisible();
  await expect(page.locator(".home-stores")).not.toContainText(name);
  await expect(page.locator(".hot-zone .deals, .hot-zone .quiet").first()).not.toContainText(name);
});
