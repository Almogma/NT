import { CATEGORY_IDS } from "../telegram/categories";
import { DEFAULTS, decode, encode } from "../telegram/settings";
import { expect, remember, test } from "./site";

const kind = "[data-tg-kind]";

test("every kind of message is shown as the bot would send it, in both languages", async ({ page }) => {
  await page.goto("#/alerts?tab=telegram");
  const bubble = page.locator(".tg-bubble");
  for (const language of ["he", "en"]) {
    await page.locator('[name="language"]').selectOption(language);
    await expect(page.locator(".tg-screen")).toHaveAttribute("dir", language === "he" ? "rtl" : "ltr");
    for (const id of [...CATEGORY_IDS, "daily"]) {
      await page.locator(kind).selectOption(id);
      await expect(bubble, id).toContainText("🧪");
      await expect(bubble, id).not.toContainText(/undefined|NaN|<b>|\{\w+\}/);
    }
  }
  await page.locator(kind).selectOption("super_hot");
  await expect(bubble.locator("img")).toHaveJSProperty("complete", true);
  expect(await bubble.locator("img").evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(300);
  await page.locator('[name="images"]').uncheck();
  await expect(bubble.locator("img")).toHaveCount(0);
});

test("choices are kept, and a mode changes the kinds", async ({ page }) => {
  await page.goto("#/alerts?tab=telegram");
  await page.locator('[data-tg-mode="official"]').click();
  await expect(page.locator('[data-tg-mode="official"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("[data-tg-preview] .notice")).toContainText("This kind is off");
  await page.locator('[name="quiet"]').check();
  await page.locator('[name="from"]').selectOption("22");
  await page.locator('[name="minScore"]').fill("80");
  await page.reload();
  await expect(page.locator('[data-tg-mode="official"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('[name="from"]')).toHaveValue("22");
  await expect(page.locator('[name="minScore"]')).toHaveValue("80");
  const kept = decode(JSON.parse(await page.evaluate(() => localStorage.getItem("nt.botSettings")!)))!;
  expect(kept).toMatchObject({ quiet: { from: 22, to: 7 }, minScore: 80 });
  await page.locator("[data-tg-reset]").click();
  await expect(page.locator('[data-tg-mode="deals"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('[name="minScore"]')).toHaveValue("");
});

test("a link from the bot opens with what the bot holds, not with what this browser kept", async ({ page }) => {
  await remember(page, { botSettings: encode({ ...DEFAULTS, minScore: 60 }) });
  await page.goto(`#/alerts?bot=${encode({ ...DEFAULTS, currency: "EUR", minScore: 90 })}`);
  await expect(page.locator('[name="currency"]')).toHaveValue("EUR");
  await expect(page.locator('[name="minScore"]')).toHaveValue("90");
  await page.goto("#/alerts?bot=broken");
  await expect(page.locator('[name="minScore"]')).toHaveValue("60");
});

test("the test and save buttons open the bot with what is chosen here", async ({ page }) => {
  await page.goto("#/alerts?tab=telegram");
  await page.locator(kind).selectOption("restock");
  await expect(page.locator('a[href="https://t.me/tcg_ma_bot?start=test_restock"]')).toBeVisible();
  await page.locator('[name="minScore"]').fill("80");
  await page.locator('[name="minScore"]').blur();
  await expect(page.locator(`a[href="https://t.me/tcg_ma_bot?start=set_${encode({ ...DEFAULTS, minScore: 80 })}"]`)).toBeVisible();
});
