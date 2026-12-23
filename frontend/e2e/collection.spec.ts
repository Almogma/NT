import { expect, remember, test } from "./site";

const deal = { id: "d1", supplier: "nosolomerch", supplierName: "NoSoloMerch", contact: "", product: "nt-01-en", unit: "booster_case", quantity: 4, allocated: 3, unitPrice: 1300, currency: "EUR", deposit: null, paid: null, refunded: null, payments: [], arrivesOn: "", carrier: "", tracking: "", followUpOn: "", stage: "delivered", log: [], createdAt: "2026-12-20T09:00:00Z", updatedAt: "2026-12-20T09:00:00Z" };

test("a delivered deal becomes an item with what was allocated", async ({ page }) => {
  await remember(page, { deals: [deal] });
  await page.goto("#/collection");
  await page.getByRole("link", { name: "Add to the collection" }).click();
  await expect(page.locator("#sheet [name=quantity]")).toHaveValue("3");
  await page.locator("#sheet [data-save]").click();
  await expect(page.locator(".holding")).toContainText("NoSoloMerch");
  await expect(page.locator(".arrived")).toHaveCount(0);
  await expect(page.locator(".holding .basis")).toContainText("asking price");
});

test("a graded card keeps its details, a price seen and a sale", async ({ page }) => {
  await page.goto("#/collection?new=1");
  const sheet = page.locator("#sheet");
  await sheet.locator("[name=form]").selectOption("graded");
  await expect(sheet.locator("[name=unit]")).toBeHidden();
  await sheet.locator("[data-save]").click();
  await expect(page.locator("#toasts")).toContainText("Write the name of the card first");
  await sheet.locator("[name=card]").fill("Kakashi");
  await sheet.locator("[name=grade]").fill("9");
  await sheet.locator("[name=quantity]").fill("2");
  await sheet.locator("[name=cost]").fill("100");
  await sheet.locator('[name="v.amount"]').fill("150");
  await sheet.locator("[data-add-value]").click();
  await expect(sheet.locator("[data-values] li")).toContainText("completed sale");
  await sheet.locator('[name="s.price"]').fill("180");
  await sheet.locator('[name="s.fees"]').fill("20");
  // A sale typed in and not added yet is kept as well.
  await sheet.locator("[data-save]").click();
  await expect(page.locator(".holding")).toContainText("PSA 9");
  await expect(page.locator(".holding .basis")).toContainText("completed sale");
  await expect(page.locator(".count-badge")).toHaveText("× 1");
  await page.locator(".tabs").getByRole("link", { name: /Sales/ }).click();
  await expect(page.locator("#main tbody tr")).toContainText("₪60");
});

test("an item can be deleted and brought back, and the list exported", async ({ page }) => {
  await remember(page, { deals: [deal] });
  await page.goto("#/collection?deal=d1");
  await page.locator("#sheet [data-save]").click();
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export CSV" }).click()]);
  expect(file.suggestedFilename()).toContain("nt-collection");
  await page.locator(".holding h3 a").click();
  await page.locator("#sheet [data-delete]").click();
  await expect(page.locator(".holding")).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator(".holding")).toHaveCount(1);
});

test("the value over time needs two days", async ({ page }) => {
  const item = { id: "a", form: "sealed", product: "nt-01-en", unit: "booster_box", card: "", number: "", language: "en", promo: false, condition: "factory_sealed", grader: "PSA", grade: "", cert: "", quantity: 1, cost: 400, currency: "ILS", boughtOn: "", supplier: null, supplierName: "", deal: null, location: "", note: "", values: [], sales: [], createdAt: "2026-12-20T09:00:00Z" };
  await remember(page, { collection: [item], collectionDays: [{ on: "2026-12-22", value: 500, cost: 400 }] });
  await page.goto("#/collection?view=value");
  await expect(page.locator(".line-chart .point")).toHaveCount(2);
});
