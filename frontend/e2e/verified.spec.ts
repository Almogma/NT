import { agentFiles, agents, expect, test } from "./site";

test("only a store that passed every condition is a card, with what was checked", async ({ page }) => {
  await agents(page);
  await page.goto("#/verified");
  const cards = page.locator(".supplier.card");
  await expect(cards).toHaveCount(1);
  await expect(cards.locator("h2")).toHaveText("JumpIchiban");
  await expect(cards).not.toContainText("Needs verification");
  await cards.getByText("What was checked on the site").click();
  await expect(cards.locator(".checks")).toContainText("Phishing and malware lists: Passed");
});

test("without the checks, or with old ones, no store is called verified", async ({ page }) => {
  await page.goto("#/verified");
  await expect(page.locator(".empty")).toContainText("have not been checked yet");
  await agents(page, { "sites.json": { ...(agentFiles["sites.json"] as object), generated_at: "2026-12-20T12:00:00Z" } });
  await page.reload();
  await expect(page.locator(".empty")).toContainText("more than three days old");
  await expect(page.locator(".supplier.card")).toHaveCount(0);
});

test("the cover is whole, credited and said to be unofficial", async ({ page }) => {
  await page.goto("#/command");
  const cover = page.locator("img.cover");
  await expect(cover).toBeVisible();
  // The page may be drawn again when fresh data arrives, so the picture is measured until it stands.
  await expect(async () => {
    const box = (await cover.boundingBox())!;
    expect(box.width / box.height).toBeCloseTo(480 / 640, 1);
  }).toPass({ timeout: 10_000 });
  expect(await cover.evaluate((x: HTMLImageElement) => x.naturalWidth)).toBeGreaterThan(0);
  await expect(page.locator(".cover-credit")).toContainText("MASASHI KISHIMOTO");
  await expect(page.locator(".cover-credit")).toContainText("not an official Bandai site");
  // The owner found the first version too big: what follows must show on the first screen.
  const screen = page.viewportSize()!.height;
  expect((await page.locator(".hero").boundingBox())!.height).toBeLessThan(420);
  expect((await page.locator(".doors").boundingBox())!.y).toBeLessThan(screen);
});

test("the logo stands beside the name TCG MA, and every page says the site is unofficial", async ({ page }) => {
  await page.goto("#/suppliers");
  const brand = page.locator(".brand:visible");
  await expect(brand).toContainText("TCG MA");
  expect(await brand.locator("img").evaluate((x: HTMLImageElement) => x.naturalWidth)).toBeGreaterThan(0);
  await expect(page.locator("footer")).toContainText("unofficial fan site");
  await expect(page).toHaveTitle("Stores · TCG MA");
});
