import { expect, test } from "./site";

const ORDERS = /^https:\/\/claude\.ai\/artifact\/\w+#desk-orders$/;

test("my orders are one press away in the menu, and lead to the private page", async ({ page }) => {
  await page.goto("");
  await expect(page.locator("#main h1")).toBeVisible();
  const phone = await page.locator("[data-more]").isVisible();
  if (phone) await page.locator("[data-more]").click();
  const orders = page.locator(phone ? "#more .my-orders" : ".rail .my-orders");
  await expect(orders).toBeInViewport();
  await expect(orders).toContainText("My orders");
  await expect(orders).toContainText("only for its owner");
  await expect(orders).toHaveAttribute("href", ORDERS);
  await expect(orders).toHaveAttribute("target", "_blank");
});

test("the deals page and the search lead to my orders too", async ({ page }) => {
  await page.goto("#/crm");
  await expect(page.locator("#main").getByRole("link", { name: "My orders" })).toHaveAttribute("href", ORDERS);
  await page.keyboard.press("/");
  await page.locator("#palette input").fill("הזמנות");
  await expect(page.locator("#palette-list a[data-entry='page:orders']")).toHaveAttribute("href", ORDERS);
});
