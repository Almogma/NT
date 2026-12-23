import { agents, expect, remember, test } from "./site";

test("a question is answered with its records, sources and times", async ({ page }) => {
  await page.goto("#/ask");
  await page.getByLabel("Your question").fill("cheapest NT-01 English case");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.locator(".answer .tag")).toHaveText(["NT-01", "Booster case", "English"]);
  await expect(page.locator(".answer-say")).toContainText("asks the least");
  await expect(page.locator(".facts-list li").first().locator('a[href^="https://"]')).toBeVisible();
  await page.goBack();
  await expect(page.locator(".answer")).toHaveCount(0);
});

test("what the records cannot answer is not guessed", async ({ page }) => {
  await page.goto("#/ask?q=who%20wins%20the%20cup");
  await expect(page.locator(".answer-say")).toContainText("no answer rather than a guess");
  await page.getByRole("button", { name: "Search all the records" }).click();
  await expect(page.locator("#palette")).toBeVisible();
});

test("the user's own deals and what was found are answered too", async ({ page }) => {
  await agents(page);
  await remember(page, { deals: [{ id: "d1", supplier: null, supplierName: "Quiet Shop", contact: "", product: "nt-01-en", unit: "booster_box", quantity: 4, allocated: null, unitPrice: null, currency: "EUR", deposit: null, paid: null, refunded: null, payments: [], arrivesOn: "", carrier: "", tracking: "", followUpOn: "", stage: "contacted", log: [], createdAt: "2026-12-20T09:00:00Z", updatedAt: "2026-12-20T09:00:00Z" }] });
  await page.goto("#/ask?q=which%20suppliers%20have%20not%20answered%20me");
  await expect(page.locator(".facts-list")).toContainText("Quiet Shop");
  await expect(page.locator(".facts-list")).toContainText("Waiting 4 days");
  await page.goto("#/ask?q=is%20there%20a%20hot%20opportunity");
  await expect(page.locator(".facts-list li").first()).toContainText("checks passed");
});

test("the estimate is shown with its basis, apart from Bandai's prices", async ({ page }) => {
  for (const path of ["#/products?id=nt-01-en", "#/prices?tab=official"]) {
    await page.goto(path);
    const block = page.locator("section").filter({ has: page.getByRole("heading", { name: "Estimated reference, not from Bandai" }) });
    await expect(block).toContainText("One Piece");
    await expect(block.locator('a[href^="https://"]').first()).toBeVisible();
  }
});
