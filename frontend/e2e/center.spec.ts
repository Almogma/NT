import { agentFiles, agents, cloud, expect, test } from "./site";

type Center = { operations: { at: string; state: string }; events: { kind: string; supplier?: string }[]; reviews: { kind: string }[]; counts: { suppliers_active: number } };
const intel = (): Center => structuredClone(agentFiles["intel.json"]) as Center;

test("the command center shows real counts, and every event says what it rests on", async ({ page }) => {
  const file = intel();
  await agents(page);
  await page.goto("#/command");
  const block = page.locator(".center-block");
  await expect(block.locator(".center-stats .stat").first()).toContainText(String(file.counts.suppliers_active));
  await expect(block.locator(".center-stats .stat").nth(2)).toContainText(String(file.reviews.length));
  const card = block.locator(".event-card").first();
  await expect(card.locator(".event-next")).not.toBeEmpty();
  await card.locator("summary").click();
  await expect(card.getByRole("link", { name: "Source" })).toHaveAttribute("href", /^https:/);
  await block.getByRole("link", { name: "Risks", exact: true }).click();
  await expect(block.locator(".event-card")).toHaveCount(file.events.filter((e) => e.kind === "risk").length);
  await expect(block.locator(".event-card:not(.event-risk)")).toHaveCount(0);
});

test("an old measurement never says that everything works", async ({ page }) => {
  const file = intel();
  file.operations = { ...file.operations, at: "2026-12-23T09:00:00Z", state: "ok" };
  await agents(page, { "intel.json": file });
  await page.goto("#/command");
  await expect(page.locator(".center-state .verdict")).toHaveText("Not measured yet");
});

test("without the file the home page stands as before", async ({ page }) => {
  await agents(page, { "intel.json": null });
  await page.goto("#/command");
  await expect(page.locator(".market-block")).toBeVisible();
  await expect(page.locator(".center-block")).toHaveCount(0);
});

test("a decision takes a question off the queue, and can be taken back", async ({ page }) => {
  const all = intel().reviews.length;
  await agents(page);
  await page.goto("#/agents?tab=review");
  const open = page.locator("[data-decide=fine]");
  await expect(open).toHaveCount(all);
  await open.first().click();
  await expect(open).toHaveCount(all - 1);
  await page.reload();
  await expect(open).toHaveCount(all - 1);
  await page.getByText("What you decided").click();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(open).toHaveCount(all);
});

test("a store shows seven scores, and what is not known is not a number", async ({ page }) => {
  await cloud(page);
  await agents(page);
  await page.goto("#/suppliers?id=nosolomerch");
  await expect(page.locator(".dim")).toHaveCount(7);
  await expect(page.locator(".dim-none .dim-score").first()).toHaveText("Not known");
  await expect(page.locator(".risks-verified_complaint li").first()).toBeVisible();
});

test("an offer with a danger sign is kept apart, and says why", async ({ page }) => {
  const file = structuredClone(agentFiles["opportunities.json"]) as { items: { tier: string; grade?: string; grade_because?: string[] }[] };
  file.items.filter((i) => i.tier !== "expired").forEach((i, n) => Object.assign(i, n ? { grade: "standard", grade_because: ["not_attractive"] } : { grade: "high_risk", grade_because: ["preorders_broken"] }));
  await agents(page, { "opportunities.json": file });
  await page.goto("#/opportunities");
  await expect(page.locator(".group-title").first()).toContainText("Standard listing");
  await expect(page.locator(".grade-high_risk")).toHaveCount(0);
  await page.locator(".tabs").getByRole("link", { name: "High risk" }).click();
  await expect(page.locator("#main .opportunity")).toHaveCount(1);
  await expect(page.locator("#main .opportunity .warn")).toContainText("pre-orders");
});
