import { cloud, expect, openFilters, openRows, remember, test } from "./site";

const phone = (width: number) => width < 1100;
const total = async (page: import("@playwright/test").Page) => Number((await page.locator(".result-bar output").innerText()).match(/\d+/)![0]);

test("a card answers where to, how reliable, and opens the evidence of each destination", async ({ page }) => {
  await page.goto("./#/suppliers?to=israel");
  await openRows(page);
  const card = page.locator("#main .supplier").first();
  await expect(card.locator(".rely .ring")).toBeVisible();
  await expect(card.locator(".dest-place")).toHaveText(["Israel", "USA", "Europe", "ShipMyCards"]);
  await expect(card.locator(".dest .pill-yes").first()).toBeVisible();
  await card.locator(".dest").first().click();
  const sheet = page.locator("#sheet");
  await expect(sheet).toContainText("What it rests on");
  await expect(sheet.locator('a.source[href^="https://"]').first()).toBeVisible();
});

test("what a reader opened stays open when new data draws the page again", async ({ page }) => {
  let arrive = () => {};
  const held = new Promise<void>((resolve) => (arrive = resolve));
  await page.context().route("https://api.frankfurter.dev/**", async (route) => {
    await held;
    await route.fallback();
  });
  await page.goto("./#/suppliers?to=israel");
  await openRows(page);
  const inside = page.locator("#main .supplier").first().locator(".rely .ring");
  await expect(inside).toBeVisible();
  const closed = page.locator(".order > details").nth(1);
  await closed.evaluate((x) => ((x as HTMLDetailsElement).open = false));
  await page.locator("#main .view-suppliers").evaluate((x) => x.setAttribute("data-old", ""));
  arrive();
  await expect(page.locator("#main [data-old]")).toHaveCount(0);
  await expect(inside).toBeVisible();
  await expect(closed).not.toHaveAttribute("open");
  // Another list starts folded.
  await page.goto("./#/suppliers?to=usa");
  await expect(page.locator(".order > details").first()).not.toHaveAttribute("open");
});

test("a yes for ShipMyCards that follows from the USA says so, and a refusal stays a no", async ({ page }) => {
  await page.goto("./#/suppliers?id=nosolomerch");
  await page.goto("./#/suppliers?to=shipmycards");
  await openRows(page);
  const derived = page.locator(".dest", { hasText: "Yes, ships to the USA" }).first();
  await derived.click();
  await expect(page.locator("#sheet")).toContainText("The store did not name the warehouse itself.");
  await page.goto("./#/suppliers?id=blue-mist-collectibles");
  await expect(page.locator('[data-dest="blue-mist-collectibles:shipmycards"]')).toContainText("Not supported");
});

test("pressing a destination filters at once, with the number it promised, and is remembered", async ({ page }) => {
  await page.goto("./#/suppliers");
  const israel = page.locator('.quick [data-destination="israel"]');
  const n = Number(await israel.locator("b").innerText());
  await israel.click();
  await expect(page.locator('.quick [data-destination="israel"]')).toHaveAttribute("aria-current", "true");
  expect(await total(page)).toBe(n);
  await page.goto("./#/products");
  await page.goto("./#/suppliers");
  await expect(page).toHaveURL(/to=israel/);
  await page.locator('.quick [data-destination="all"]').first().click();
  await expect.poll(() => total(page)).toBeGreaterThan(n);
});

test("every number on the dashboard shows exactly that many stores", async ({ page }) => {
  await page.goto("./#/suppliers");
  await expect(page.locator(".dash a")).toHaveCount(13);
  const tiles = await page.locator(".dash a").evaluateAll((all) => all.map((a) => [a.getAttribute("href")!, Number(a.querySelector("b")!.textContent)] as const));
  for (const [hash, n] of tiles) {
    await page.goto(`./${hash}`);
    await expect(page.locator(".result-bar output")).toHaveText(new RegExp(`^${n} of `));
  }
});

test("the home screen and the stores page count the stores that ship to Israel alike", async ({ page }) => {
  await remember(page, { homeAdded: ["numbers"] });
  await page.goto("./#/command");
  const stat = page.locator('#main a[href="#/suppliers?to=israel"]').first();
  const n = (await stat.locator("strong").textContent())!;
  await stat.click();
  await expect(page.locator(".result-bar output")).toHaveText(new RegExp(`^${n} of `));
});

test("several filters work together, show their counts, stay open, and come off one by one", async ({ page }) => {
  await page.goto("./#/suppliers");
  await openFilters(page);
  await page.locator('.facet-group[data-group="origin"] > summary').click();
  const box = page.locator('.facets input[name=country][value=JP]');
  const n = Number(await box.locator("..").locator("small").innerText());
  await box.check();
  await expect(page.locator(".chosen-one")).toHaveCount(1);
  expect(await total(page)).toBe(n);
  await expect(box).toBeFocused();
  await page.locator('.facets input[name=country][value=US]').check();
  await expect(page.locator(".chosen-one")).toHaveCount(2);
  await expect.poll(() => total(page)).toBeGreaterThan(n);
  await page.locator('[data-panel="close"]:visible').first().click();
  await expect(page.locator(".facets.open")).toHaveCount(0);
  await page.locator(".chosen-one").first().click();
  await expect(page.locator(".chosen-one")).toHaveCount(1);
  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(page.locator(".chosen-one")).toHaveCount(0);
});

test("the filter panel on a phone closes with Escape and gives the focus back", async ({ page }) => {
  test.skip(!phone(page.viewportSize()!.width), "a panel only on small screens");
  await page.goto("./#/suppliers");
  await openFilters(page);
  await expect(page.locator(".facets.open")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".facets.open")).toHaveCount(0);
  await expect(page.locator(".filters-fold")).toBeFocused();
});

test("the map can show where parcels leave from, and says how many are not known", async ({ page }) => {
  await remember(page, { layouts: { suppliers: "map" } });
  await page.goto("./#/suppliers");
  // The map is loaded on demand, which takes seconds on a busy machine.
  await expect(page.locator(".spots a").first()).toBeVisible({ timeout: 20_000 });
  await page.getByRole("link", { name: "Where parcels leave from" }).click();
  await expect(page.locator(".map-block")).toContainText(/\d+ stores are not on the map/);
  await page.locator('.spots a[href*="origin=JP"]').dispatchEvent("click");
  await expect(page).toHaveURL(/origin=JP/);
  await openRows(page);
  await expect(page.locator("#main .supplier").first()).toContainText("Ships from: Japan");
});

test("stores are chosen into a tray and compared, with only the differences on request", async ({ page }) => {
  await page.goto("./#/suppliers");
  await openRows(page);
  const buttons = page.locator("#main .supplier [data-compare]");
  await buttons.nth(0).click();
  await expect(page.locator(".tray li")).toHaveCount(1);
  await openRows(page);
  await buttons.nth(1).click();
  await page.locator(".tray .primary").click();
  await expect(page.locator(".versus thead th")).toHaveCount(2);
  const rows = await page.locator(".versus tbody th[scope=row]").count();
  await page.getByRole("link", { name: "Only what differs" }).click();
  await expect.poll(() => page.locator(".versus tbody th[scope=row]").count()).toBeLessThan(rows);
  await expect(page.locator(".versus tr:not(.differs):not(.versus-group) th[scope=row]")).toHaveCount(0);
  await page.locator(".versus thead .button").first().click();
  await expect(page.locator("#main")).toContainText("Choose one more store");
});

test("a collection is made from a card, filters the list, and stays after a reload", async ({ page }) => {
  await page.goto("./#/suppliers");
  await openRows(page);
  await page.locator("[data-collect]").first().click();
  await page.locator("#sheet [name=name]").fill("Japan trip");
  await page.locator("#sheet").getByRole("button", { name: "Create" }).click();
  await expect(page.locator("#sheet .coll-list input")).toBeChecked();
  await page.locator("#sheet [data-close]").click();
  const id = await page.evaluate(() => JSON.parse(localStorage.getItem("nt.collections")!)[0].id as string);
  await page.goto(`./#/suppliers?collection=${id}`);
  await page.reload();
  await expect(page.locator("#main .supplier")).toHaveCount(1);
  await openRows(page);
  await page.locator("[data-collect]").first().click();
  await page.locator("#sheet [data-drop]").click();
  await page.locator("#sheet [data-drop]").click();
  await expect(page.locator("#sheet .coll-list li")).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("nt.collections")!)[0])).toMatchObject({ deleted: true, stores: [] });
});

test("every part of a store's page opens at its own address", async ({ page }) => {
  await cloud(page);
  await page.goto("./#/suppliers?id=nosolomerch");
  await page.locator("#main .tabs a").first().waitFor();
  const parts = await page.locator("#main .tabs a").evaluateAll((all) => all.map((a) => a.getAttribute("href")!));
  expect(parts).toHaveLength(10);
  for (const hash of parts) {
    await page.goto(`./${hash}`);
    await expect(page.locator('#main .tabs [aria-current="page"]')).toHaveAttribute("href", hash);
    await expect(page.locator("#main .profile + .tabs ~ *").first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});

test("the stores can be searched in Hebrew and Japanese, and an unknown origin is never filled in from the country", async ({ page }) => {
  await page.goto("./#/suppliers");
  for (const word of ["יפן", "日本"]) {
    await page.locator("#main [name=q]").fill(word);
    await expect(page.locator("#main .supplier").first()).toContainText("Japan");
  }
  await page.goto("./#/suppliers?country=JP&origin=unknown");
  await expect(page).toHaveURL(/origin=unknown/);
  await openRows(page);
  await expect(page.locator("#main .supplier .way").first()).toContainText("Ships from: Not known");
});

test("the panel, the table and the comparison read right to left in Hebrew", async ({ page }) => {
  await remember(page, { language: "he", layouts: { suppliers: "table" } });
  await page.goto("./#/suppliers");
  await expect(page.locator(".explorer-table tbody tr").first()).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  for (const hash of ["suppliers", "suppliers?view=compare&compare=nosolomerch,tcghaven", "suppliers?id=nosolomerch&tab=shipping"]) {
    await page.goto(`./#/${hash}`);
    await expect(page.locator("#main h1")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await expect(page.locator("#main")).not.toContainText(/undefined|\{\w+\}/);
  }
});

test("a store that is sold out says so before its price, and stands apart from those that can be ordered from", async ({ page }) => {
  await page.goto("./#/suppliers?set=nt-01&sort=best");
  await expect(page.locator(".group-title").first()).toContainText("Can be ordered now");
  await expect(page.locator(".group-title", { hasText: "Sold out" })).toBeVisible();
  await page.goto("./#/suppliers?set=nt-01&sort=best&stock=out");
  await expect(page.locator(".group-title")).toHaveCount(1);
  const cards = page.locator("#main .supplier");
  const shop = cards.filter({ has: page.locator('a[href="#/suppliers?id=punkouter-games"]') });
  await openRows(page);
  await expect(shop.locator(".stock-head")).toHaveText("Sold out");
  await expect(shop.locator(".stock")).toContainText("Price on the sold out page:");
  // Nothing on the card may look like a price to pay.
  await expect(shop.locator(".low")).toHaveCount(0);
  await expect(page.locator("#main .supplier .low")).toHaveCount(0);
  await page.locator('[data-stock="open"]').click();
  await expect(page).toHaveURL(/stock=open/);
  await openRows(page);
  await expect(cards.first().locator(".stock-head")).toHaveText("Can be ordered now");
  await expect(cards.filter({ has: page.locator('a[href="#/suppliers?id=punkouter-games"]') })).toHaveCount(0);
});

test("the set is chosen from a list or by its code, and only credible stores can be kept", async ({ page }) => {
  await page.goto("./#/suppliers");
  await openFilters(page);
  await page.locator("select[name=set]").selectOption("st-01");
  await expect(page).toHaveURL(/set=st-01/);
  await openRows(page);
  await expect(page.locator("#main .supplier .stock", { hasText: "ST-01" })).not.toHaveCount(0);
  await page.locator('[data-panel="close"]:visible').first().click();
  await expect(page.locator("#main .supplier .stock a", { hasText: "NT-01" })).toHaveCount(0);
  await page.goto("./#/suppliers?q=NT-01");
  await expect(page.locator("select[name=set]")).toHaveValue("nt-01");
  await openFilters(page);
  await page.locator("#explorer [name=trust]").selectOption("credible");
  await expect(page).toHaveURL(/trust=credible/);
  await openRows(page);
  await expect(page.locator("#main .supplier .stock").first()).toBeAttached();
  await expect(page.locator("#main .supplier .cred-unrated")).toHaveCount(0);
  // With nothing to order in the list, the page says so instead of only showing the rest.
  const open = await page.locator("#main .supplier .stock-open").count();
  await expect(page.locator(".no-open")).toHaveCount(open ? 0 : 1);
});

test("on a narrow phone nothing in the top bar covers the name", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const language of ["en", "he"]) {
    await page.addInitScript((l) => localStorage.setItem("nt.language", JSON.stringify(l)), language);
    await page.goto("./#/suppliers");
    await page.reload();
    await expect(page.locator(".brand.small")).toBeVisible();
    const [name, search] = [await page.locator(".brand.small span").boundingBox(), await page.locator(".search-open").boundingBox()];
    expect(name!.x + name!.width <= search!.x || search!.x + search!.width <= name!.x || name!.y + name!.height <= search!.y).toBe(true);
    // A bar that is too wide makes a phone draw the whole page wider than its screen.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  }
});

test("In stock says so when no reliable store has any, and explains why pre-orders count before the first release", async ({ page }) => {
  // In the fixed copy every store with an open pre-order has a lower score or none.
  await page.goto("./#/suppliers?to=all");
  await expect(page.locator("[data-ready] b")).toHaveText("0");
  await page.locator("[data-ready]").click();
  await expect(page.locator("#main .supplier")).toHaveCount(0);
  await expect(page.locator("#main .empty")).toContainText("No store with a score of 65 or more has stock right now.");
  await expect(page.locator(".ready-why")).toContainText("Nothing here has been released yet");
  await expect(page.locator('[data-stock="open"]')).toHaveCount(0);
  await openFilters(page);
  await expect(page.locator("#explorer [name=ready]")).toBeChecked();
});

test("says under each store whether it ships to Europe, and narrows the list by it", async ({ page }) => {
  await page.goto("./#/suppliers?to=europe");
  const row = page.locator("#main li.supplier", { hasText: "Dracoon" });
  await expect(row.locator("summary .pill", { hasText: "Europe: Yes" })).toBeVisible();
  await expect(page.locator("#main li.supplier").filter({ visible: true })).toHaveCount(2);
  await row.locator("summary").first().click();
  await row.locator(".dest", { hasText: "Europe" }).click();
  await expect(page.getByRole("dialog")).toContainText("The Netherlands: yes");
  await expect(page.getByRole("dialog").locator('a[href^="https://dracoon.nl/"]').first()).toBeVisible();
  await page.goto("./#/suppliers?netherlands=1");
  await expect(page.locator("#main li.supplier").filter({ visible: true })).toHaveCount(1);
});
