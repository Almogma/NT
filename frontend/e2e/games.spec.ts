/** The other games, each built into its own folder with its real data. Like published.spec.ts, it expects no particular store, price or state. */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import type { AxeResults } from "axe-core";
import { expect, openFolds, PAGES, remember, test } from "./site";

const axe = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const [first] = JSON.parse(readFileSync(new URL("../../games/one-piece/data/products.json", import.meta.url), "utf8")) as { id: string }[];
const DEEPER = [`products?id=${first!.id}`, "products?view=compare", "products?view=timeline", "products?view=identify&text=One+Piece+OP-19+booster+box+English", "prices?tab=msrp", "prices?tab=official", "prices?tab=editions", "calendar?view=list", "suppliers?id=universe-tcg", "suppliers?report=gts", "calculator?view=routes", "opportunities?view=rules", "sources?tab=quality", "sources?tab=backlog", "feed?tab=channels", "alerts?tab=channels", "agents?tab=settings", "ask?q=cheapest+OP-19+English+case", "collection?view=value"];

test.use({ bypassCSP: true });
for (const [language, theme] of [["en", "light"], ["he", "dark"]] as const) {
  test(`every page of One Piece opens and fits, and the main ones are accessible, ${language} and ${theme}`, async ({ page }) => {
    test.slow();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript(([l, c]) => {
      localStorage.setItem("nt.language", JSON.stringify(l));
      localStorage.setItem("nt.theme", JSON.stringify(c));
    }, [language, theme] as const);
    const found: string[] = [];
    for (const name of [...PAGES, ...DEEPER]) {
      await page.goto(`one-piece/#/${name}`);
      await expect(page.locator("#main h1")).toHaveCount(1);
      await page.waitForLoadState("networkidle");
      if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) found.push(`${name}: wider than the screen`);
      const words = await page.locator("#main").innerText();
      if (/\b(undefined|NaN|null|\[object)\b|\{(game|official|code)\}/.test(words)) found.push(`${name}: a missing text`);
      if (DEEPER.includes(name)) continue;
      await page.evaluate(axe);
      const result = await page.evaluate(() => (globalThis as unknown as { axe: { run: (root: Document, options: { runOnly: string[] }) => Promise<AxeResults> } }).axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] }));
      found.push(...result.violations.map((v) => `${name}: ${v.id}, ${v.nodes[0]!.target.join(" ")}`));
    }
    expect(found).toEqual([]);
  });
}

test("the switch opens the same page in the other game and back", async ({ page }) => {
  await page.goto("#/products");
  await page.locator(".games summary").click();
  await page.locator('.games [data-game="one-piece"]').click();
  await expect(page).toHaveURL(/\/one-piece\/#\/products$/);
  await expect(page.locator("html")).toHaveAttribute("data-game", "one-piece");
  await expect(page.locator("#main")).toContainText("OP-");
  await expect(page.locator("#main")).not.toContainText("NT-01");
  await page.locator(".games summary").click();
  await page.locator('.games [data-game="naruto"]').click();
  await expect(page).not.toHaveURL(/one-piece/);
  await expect(page.locator("#main")).toContainText("NT-01");
});

test("a game that is only planned is named and cannot be opened", async ({ page }) => {
  await page.goto("#/command");
  await page.locator(".games summary").click();
  await expect(page.locator(".games")).toContainText("Pokémon");
  await expect(page.locator(".games a", { hasText: "Pokémon" })).toHaveCount(0);
});

test("a set shows its own picture and says what it is about", async ({ page }) => {
  await page.goto("one-piece/#/products?id=op-01-en");
  const picture = page.locator(".stage > .picture img");
  await expect(picture).toHaveAttribute("src", /op-01/);
  await expect.poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(page.locator(".about-set")).toContainText("2022");
  await expect(page.locator(".stage")).toContainText("©Eiichiro Oda/Shueisha");
});

test("stores in Israel are one press away, with prices in shekels", async ({ page }) => {
  await page.goto("one-piece/#/suppliers");
  await page.locator("[data-local]").click();
  await expect(page).toHaveURL(/country=IL/);
  await expect(page.locator("[data-local]")).toHaveAttribute("aria-current", "true");
  await page.goto("one-piece/#/hunter?state=all&country=IL&unit=booster_box");
  await expect(page.locator(".order-price strong").first()).toContainText("₪");
});

test("the look is shared between the games, and what you follow is not", async ({ page }) => {
  await page.goto("#/command");
  await page.evaluate(() => {
    localStorage.setItem("nt.theme", '"dark"');
    localStorage.setItem("nt.follows", '[{"kind":"product","id":"nt-01-en"}]');
  });
  await page.goto("one-piece/#/watchlist");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("#main")).not.toContainText("NT-01");
});

test("both games work offline from the one site", async ({ page, context }) => {
  for (const path of ["#/products", "one-piece/#/products"]) {
    await page.goto(path);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
  }
  // The page may load itself again when its service worker takes over.
  await expect(async () => expect(await page.evaluate(async () => (await caches.keys()).map((k) => k.split("-").slice(0, -1).join("-")).toSorted())).toEqual(["nt-naruto", "nt-one-piece"])).toPass();
  await context.setOffline(true);
  for (const path of ["one-piece/#/calendar", "#/calendar"]) {
    await page.goto(path);
    await expect(page.locator("#main h1")).toHaveCount(1);
  }
});

test("One Piece has the same dashboard with its own sets", async ({ page }) => {
  await remember(page, { language: "he" });
  await page.goto("one-piece/#/command");
  await expect(page.locator(".next-set").first()).toBeVisible();
  await expect(page.locator(".next-sets")).not.toContainText("NT-01");
  await expect(page.locator(".market-table").first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("stores that stand in Israel are one press away, apart from those that ship there", async ({ page }) => {
  await page.goto("one-piece/#/suppliers");
  const local = page.locator(".quick [data-local]");
  const promised = Number(await local.locator("b").innerText());
  await expect(page.locator('.quick [data-destination="israel"]:not([data-local])')).toBeVisible();
  await local.click();
  await expect(local).toHaveAttribute("aria-current", "true");
  await expect(page).toHaveURL(/country=IL/);
  await expect(page.locator("#main .supplier")).toHaveCount(promised);
});

test("every blister says its language, in the orders and beside the store", async ({ page }) => {
  await page.goto("one-piece/#/hunter?q=blister&state=all");
  const orders = page.locator("#main .order");
  await expect(orders.first()).toBeVisible();
  expect(await orders.count()).toBeGreaterThan(20);
  await expect(orders.filter({ hasNot: page.locator("summary .lang") })).toHaveCount(0);
  await expect(orders.locator("summary .lang-unstated").first()).toHaveText("language not stated by the store");
  await page.goto("one-piece/#/suppliers?q=blister");
  const stores = page.locator("#main .supplier");
  await expect(stores.first()).toBeVisible();
  expect(await stores.count()).toBeGreaterThan(5);
  await expect(stores.filter({ hasNot: page.locator("summary .lang") })).toHaveCount(0);
});

for (const path of ["", "one-piece/"]) {
  test(`the reliable list shows every store with its reviews and their source in ${path || "naruto"}`, async ({ page }) => {
    await page.goto(`${path}#/suppliers?to=all`);
    const button = page.locator("[data-reliable]");
    const promised = Number(await button.locator("b").innerText());
    await button.click();
    await expect(button).toHaveAttribute("aria-current", "true");
    const rows = page.locator("#main .supplier");
    await openFolds(page);
    await expect(rows).toHaveCount(promised);
    for (const row of await rows.all()) {
      expect(Number(/(\d+) of 100/.exec((await row.locator("> details > summary").textContent())!)![1])).toBeGreaterThanOrEqual(70);
      expect(await row.locator('.row-reviews a[href^="http"]').count()).toBeGreaterThan(0);
    }
    const titles = await page.locator("#main .group-title").allTextContents();
    expect(titles.every((x) => /^With(out)? /.test(x)), titles.join()).toBe(true);
    const game = page.locator(".reliable-head .switch a").nth(1);
    const some = Number(await game.locator("b").innerText());
    await expect(page.locator(".reliable-count")).toContainText(`${some} reliable`);
    await game.click();
    await expect(page).toHaveURL(/sells=/);
    // The address changes before the new rows are drawn with folds of their own.
    await expect.poll(async () => { await openFolds(page); return rows.count(); }).toBe(some);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await button.click();
    await expect(page).not.toHaveURL(/reliable=1|sells=/);
  });

  test(`reliable stores without payment protection stand apart, with the reason and its source, in ${path || "naruto"}`, async ({ page }) => {
    await page.goto(`${path}#/suppliers?to=all`);
    const button = page.locator("[data-unprotected]");
    const promised = Number(await button.locator("b").innerText());
    if (!path) expect(promised).toBeGreaterThan(0);
    await button.click();
    await expect(button).toHaveAttribute("aria-current", "true");
    await expect(page.locator(".reliable-head .warn")).toContainText("no card company or PayPal will return the money");
    const rows = page.locator("#main .supplier");
    await expect(rows).toHaveCount(promised);
    if (!promised) await expect(page.locator("#main")).toContainText("No reliable store is known");
    for (const row of await rows.all()) {
      expect(Number(/(\d+) of 100/.exec((await row.locator("> details > summary").textContent())!)![1])).toBeGreaterThanOrEqual(70);
      await expect(row.locator("> details > summary")).toContainText("Payment not protected");
      expect(await row.locator('.row-pay .warn a[href^="http"]').count()).toBe(1);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await page.locator("[data-reliable]").click();
    await expect(page).toHaveURL(/reliable=1/);
    await expect(page).not.toHaveURL(/unprotected=1/);
    await expect(page.locator("#main .supplier .pill", { hasText: "Payment not protected" })).toHaveCount(0);
  });

  test(`In stock lists only stores scored 65 or more, from high to low, in ${path || "naruto"}`, async ({ page }) => {
    await page.goto(`${path}#/suppliers?to=all`);
    const button = page.locator("[data-ready]");
    await button.click();
    await expect(page).toHaveURL(/ready=1/);
    await expect(button).toHaveAttribute("aria-current", "true");
    const rows = page.locator("#main .supplier");
    // The live data may arrive after the page opens and change both, so they are read together.
    const promise = async () => (await button.locator("b").allInnerTexts()).reduce((n, x) => n + Number(x), 0);
    await expect.poll(async () => { await openFolds(page); return (await rows.count()) - (await promise()); }).toBe(0);
    const promised = await promise();
    await expect(page.locator("#main .group-title")).toHaveCount(0);
    // The figure in the ring. The real data may have no such store on some days, and then the page says so.
    const scores = (await rows.locator("> details > summary").allTextContents()).map((x) => Number(/(\d+) of 100/.exec(x)![1]));
    expect(scores.every((n) => n >= 65)).toBe(true);
    expect(scores).toEqual(scores.toSorted((a, b) => b - a));
    await expect(page.locator(".ready-why")).toContainText("65");
    if (!promised) await expect(page.locator("#main .empty")).toContainText("65");
    if (path && promised) await expect(rows.first().locator("summary .pill").first()).toHaveText("In stock");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await button.click();
    await expect(page).not.toHaveURL(/ready=1/);
  });
}

test("One Piece has the same search and switch", async ({ page }) => {
  await page.goto("one-piece/#/hunter?q=OP15+boxes");
  await expect(page.locator(".hunt-bar .stock-toggle")).toBeVisible();
  await expect(page.locator(".order-what b").filter({ hasNotText: "OP-15" })).toHaveCount(0);
});

test("my orders are in the menu of One Piece too", async ({ page }) => {
  await page.goto("one-piece/#/command");
  await expect(page.locator(".my-orders")).toHaveCount(2);
});

test("products stand under their kind, and each number is true in One Piece too", async ({ page }) => {
  await page.goto("one-piece/#/products");
  const all = Number(await page.locator(".kinds a").first().locator("b").innerText());
  await openFolds(page);
  await expect(page.locator("#main .product")).toHaveCount(all);
  const kind = page.locator(".kinds a").nth(1);
  const n = Number(await kind.locator("b").innerText());
  await kind.click();
  await expect(page.locator("#main .kind-group")).toHaveCount(1);
  await openFolds(page);
  await expect(page.locator("#main .product")).toHaveCount(n);
});
