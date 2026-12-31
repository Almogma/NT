import { agentFiles, agents, cloud, expect, test } from "./site";

type Row = { offer: string; status: string };

test("the allocation center keeps an interest list apart from an order", async ({ page }) => {
  const ids = (agentFiles["opportunities.json"] as { items: { id: string }[] }).items.map((i) => i.id);
  const file = structuredClone(agentFiles["intel.json"]) as { allocations: Row[] };
  const all = file.allocations.map((a, i) => ({ ...a, offer: ids[i]! }));
  await agents(page, { "intel.json": { ...file, allocations: all } });
  await page.goto("#/allocations?stage=registration_of_interest");
  const rows = page.locator(".alloc-row");
  await expect(rows).toHaveCount(all.filter((a) => a.status === "registration_of_interest").length);
  await expect(page.locator("#main .note")).toContainText("Nothing is reserved");
  await expect(rows.first().getByRole("link", { name: "Source" })).toHaveAttribute("href", /^https:/);
  await expect(page.getByRole("link", { name: /^Guaranteed in writing/ })).toHaveCount(0);
});

test("the allocation center opens without the file, with the reader's own requests", async ({ page }) => {
  await agents(page, { "intel.json": null });
  await page.goto("#/allocations");
  await expect(page.getByRole("heading", { name: "Your own requests" })).toBeVisible();
  await expect(page.locator(".alloc-row")).toHaveCount(0);
});

test("a budget gives plans that never cost more than it, and says what is left out", async ({ page }) => {
  const at = { product: "nt-01-en", unit: "booster_box", state: "preorder", currency: "EUR", checked_at: "2026-12-24T08:45:00Z" };
  await cloud(page, { offers: [{ ...at, supplier: "oupi", price_minor: 14000 }, { ...at, supplier: "the-uncommon-shop", price_minor: 15000 }, { ...at, supplier: "la-cite-des-nuages", price_minor: 18000 }, { ...at, supplier: "s-games", price_minor: 16000 }] });
  await page.goto("#/calculator?view=budget&budget=6000&gaps=1&open=1");
  const plans = page.locator(".plan-card");
  await expect(plans.first()).toBeVisible();
  for (const text of await plans.locator(".plan-total span").allTextContents()) expect(Number(text.replace(/[^\d.]/g, ""))).toBeLessThanOrEqual(6000);
  await expect(page.locator("#main details summary").last()).toContainText("in no plan");
  await page.locator('input[name="budget"]').fill("10");
  await page.locator('input[name="budget"]').press("Tab");
  await expect(page).toHaveURL(/budget=10(&|$)/);
  await expect(plans).toHaveCount(0);
  await expect(page.locator("#main")).toContainText("No order to the door fits this sum");
});

test("the release page keeps the dates of the two languages apart", async ({ page }) => {
  await page.goto("#/launch");
  const sides = page.locator(".timelines > div");
  await expect(sides).toHaveCount(2);
  for (const i of [0, 1]) await expect(sides.nth(i).locator("li").first()).toBeVisible();
  await expect(sides.nth(0).locator(".lang-ja")).toHaveCount(0);
  await expect(sides.nth(0).locator(".seal").first()).toBeVisible();
});
