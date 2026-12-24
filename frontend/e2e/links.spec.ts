/** Messages of the Telegram bot stay in a chat for months, so the addresses they carry may never change. */
import { agents, cloud, expect, pass, test } from "./site";

const OFFER = "offer:turol/nt-01-en/booster_box";
const LINKS: [string, string][] = [
  ["products?id=nt-01-en", "NT-01"],
  ["suppliers?id=turol", "Turol"],
  ["suppliers?id=turol&tab=shipping", "Shipping"],
  ["suppliers?report=turol", "Turol"],
  ["prices?product=nt-01-en", "Prices"],
  ["hunter?product=nt-01-en&state=all", "NT-01"],
  [`opportunities?id=${encodeURIComponent(OFFER)}`, "Turol"],
  ["agents", "Monitoring"],
  ["agents?tab=health", "The monitoring is running"],
  ["agents?tab=coverage", "coverage"],
];

test("every address that a message can carry opens what it names", async ({ page }) => {
  await cloud(page);
  await agents(page);
  for (const [address, text] of LINKS) {
    await page.goto(`#/${address}`);
    await expect(page.locator("#main"), address).toContainText(new RegExp(text, "i"));
    await expect(page.locator("#main .empty"), address).toHaveCount(0);
  }
});

test("a link to the proof opens it, and an offer that ended leads to its shop and product", async ({ page }) => {
  await agents(page);
  for (const address of [`opportunities?id=${encodeURIComponent(OFFER)}`, "suppliers?id=turol&tab=evidence", "products?id=nt-01-en"]) {
    await page.goto(`#/${address}&open=evidence`);
    await expect(page.locator("details[data-evidence]").first()).toHaveAttribute("open", "");
    await expect(page.locator("details[data-evidence]").first()).toBeInViewport();
  }
  await page.goto(`#/opportunities?id=${encodeURIComponent("offer:turol/nt-01-en/gone")}`);
  await expect(page.locator(".notice")).toContainText("left the ranking");
  await expect(page.locator('.notice a[href="#/suppliers?id=turol"]')).toBeVisible();
  await expect(page.locator('.notice a[href^="#/hunter?product=nt-01-en"]')).toBeVisible();
});

test("the health page counts what fails and never calls a late monitoring running", async ({ page }) => {
  const sources = structuredClone(pass.sources);
  Object.assign(sources[0], { health: "failing", failures: 3, last_error: "the site answered 429" });
  const channels = pass.channels.map((c: { channel: string }) => (c.channel === "telegram" ? { ...c, configured: true, last_test_at: "2026-12-24T08:00:00Z" } : c));
  const health = {
    queue: { waiting: 2, retrying: 1, dead: 0, oldest_at: null }, delivery: [{ channel: "telegram", sent_24h: 7, failed_24h: 1, last_error: null }], usage: [{ name: "pages_read", used: 412, limit: null, period: "day" }],
    incidents: [{ at: "2026-12-24T02:00:00Z", ended_at: "2026-12-24T03:00:00Z", what: { en: "The monitoring stopped", he: "הניטור נעצר" } }],
  };
  await cloud(page, { sources, channels, health });
  await agents(page);
  await page.goto("#/agents?tab=health");
  const main = page.locator("#main");
  await expect(main.locator(".live-line")).toHaveText("The monitoring is running");
  await expect(main.locator("tbody tr")).toHaveCount(sources.filter((s: { health: string }) => s.health === "failing").length);
  await expect(main.locator("tbody")).toContainText("asked for fewer visits");
  await expect(main).toContainText("Last test");
  await expect(main).toContainText("7 sent, 1 failed");
  await expect(main).toContainText("The monitoring stopped");
  await expect(main.locator(".stats")).toContainText("Messages in the queue");
  await expect(main).toContainText("Pages read412");
  await cloud(page, { ran_at: "2026-12-24T01:00:00Z" });
  await page.reload();
  await expect(main.locator(".live-line")).toHaveText("The monitoring is late. What is shown may be old.");
  // What was not measured is left out, not shown as zero.
  await expect(main).not.toContainText("Messages in the queue");
});
