import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { cloud, expect, test } from "./site";

type Offer = { supplier: string; product: string; unit: string; price_minor: number | null; currency: string };
const offers = JSON.parse(readFileSync(new URL("data/offers.json", import.meta.url), "utf8")) as Offer[];

/** On the fixed day no reliable store is open, so a reading of the monitoring opens two of those the page lists. */
async function opened(page: Page): Promise<string[]> {
  await page.goto("#/reliable");
  await expect(page.locator("h2").first()).toHaveText("Nothing can be ordered from the reliable stores right now");
  const listed = await page.locator(".now-line").evaluateAll((all) => all.map((x) => (x as HTMLElement).dataset.store!));
  const stores = listed.filter((id) => offers.some((o) => o.supplier === id && o.unit === "booster_box")).slice(0, 2);
  expect(stores).toHaveLength(2);
  await cloud(page, {
    offers: offers.filter((o) => stores.includes(o.supplier) && o.unit === "booster_box").map(({ supplier, product, unit }) => ({ supplier, product, unit, state: "preorder", price_minor: 14000, currency: "EUR", checked_at: "2026-12-24T08:50:00Z" })),
  });
  return stores;
}

test("one press from the home screen shows who can be ordered from, by score, with goods and prices", async ({ page }) => {
  const stores = await opened(page);
  await page.goto("#/command");
  await page.reload();
  const door = page.locator(".doors a").first();
  await expect(door).toContainText("2 are open for orders now");
  await door.click();
  await expect(page.locator("h1")).toHaveText("Reliable stores");
  await expect(page.locator("h2").first()).toHaveText("2 stores can be ordered from now");
  const open = page.locator(".now-store");
  expect(await open.evaluateAll((all) => all.map((x) => (x as HTMLElement).dataset.store))).toEqual(stores);
  for (const store of await open.all()) {
    await expect(store.locator(".now-goods li").first()).toContainText("Pre-order");
    await expect(store.locator(".now-price").first()).toContainText("€140");
    await expect(store.locator(".now-goods a").first()).toHaveAttribute("href", /^https:/);
  }
});

test("In stock leaves only what can be ordered, and a kind only its goods", async ({ page }) => {
  await opened(page);
  await page.reload();
  await expect(page.locator(".now-store")).toHaveCount(2);
  await expect(page.locator(".now-line").first()).toBeAttached();
  await page.locator(".now-bar").getByText("In stock").click();
  await expect(page).toHaveURL(/instock=1/);
  await expect(page.locator(".now-line")).toHaveCount(0);
  await expect(page.locator(".now-store")).toHaveCount(2);
  await page.locator(".now-bar").getByRole("link", { name: "Cases" }).click();
  await expect(page).toHaveURL(/kind=case/);
  await expect(page).toHaveURL(/instock=1/);
  await expect(page.locator(".now-store")).toHaveCount(0);
});

test("a price is never printed over the name of the goods", async ({ page }) => {
  await opened(page);
  await page.goto("#/reliable");
  await page.reload();
  await expect(page.locator(".now-goods li").first()).toBeVisible();
  const over = await page.locator(".now-goods li").evaluateAll((all) => all.filter((x) => {
    const [name, price] = [x.querySelector(".now-what")!.getBoundingClientRect(), x.querySelector(".now-price")!];
    const range = document.createRange();
    range.selectNodeContents(price);
    const p = range.getBoundingClientRect();
    return p.left < name.right && name.left < p.right && p.top < name.bottom && name.top < p.bottom;
  }).length);
  expect(over).toBe(0);
});
