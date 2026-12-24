import { readFileSync } from "node:fs";
import { expect, remember, test } from "./site";

test("counts down to a sale in the seller's hours and in Israel's, and opens it on time", async ({ page }) => {
  await page.clock.install({ time: new Date("2027-01-08T09:59:50Z") });
  await page.goto("./#/launch?release=launch-ja");
  const sale = page.locator(".window", { hasText: "Premium Bandai general pre-sale" });
  await expect(sale).toContainText("Not open yet");
  await expect(sale).toContainText("12:00 Israel time");
  await expect(sale).toContainText("19:00 Seller's time");
  await page.clock.runFor(12_000);
  await expect(sale).toContainText("Open now");
  await expect(sale).toContainText("Closes in");
});

test("a store's steps are ticked once and stay ticked", async ({ page }) => {
  await page.goto("./#/launch?release=launch-en");
  const store = page.locator(".entrant", { hasText: "NoSoloMerch" });
  await store.getByRole("button", { name: "Prepare for this store" }).click();
  const steps = page.locator(".ready-card", { hasText: "NoSoloMerch" });
  await steps.getByLabel("Account opened").check();
  await expect(steps.getByLabel("Account opened")).toBeChecked();
  await page.getByLabel("Budget set aside").check();
  await page.reload();
  await expect(steps.getByLabel("Account opened")).toBeChecked();
  await expect(page.getByLabel("Budget set aside")).toBeChecked();
  await steps.getByRole("button", { name: "Remove NoSoloMerch from the checklist" }).click();
  await expect(steps).toHaveCount(0);
});

test("a reminder is saved with the hour, and followed stores join the checklist by themselves", async ({ page }) => {
  await remember(page, { bookmarks: ["nosolomerch"] });
  await page.clock.setFixedTime(new Date("2027-01-02T10:00:00Z"));
  await page.goto("./#/launch?release=launch-ja");
  const saved = page.waitForEvent("download");
  await page.locator(".window", { hasText: "general pre-sale" }).getByRole("button", { name: "Add to my calendar" }).click();
  expect(readFileSync(await (await saved).path(), "utf8")).toContain("DTSTART:20270108T100000Z");
  await page.goto("./#/launch?release=launch-en");
  await expect(page.locator(".ready-card", { hasText: "NoSoloMerch" })).toBeVisible();
});
