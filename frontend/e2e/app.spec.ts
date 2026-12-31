import { agents, cloud, expect, openFilters, openRows, remember, test } from "./site";

test("counts down to the launch and lists the cheapest open box first", async ({ page }) => {
  await remember(page, { homeAdded: ["best"] });
  await page.goto("");
  await expect(page.locator(".count strong").first()).toHaveText("183");
  await expect(page.locator(".leads li").first()).toContainText("NoSoloMerch");
  await expect(page.locator(".leads li").first()).toContainText(/₪700\s*\(€/);
});

test("switches language and direction, and remembers both", async ({ page }) => {
  await page.goto("#/suppliers");
  await page.getByRole("button", { name: "עברית" }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("h1")).toHaveText("חנויות");
  await page.reload();
  await expect(page.locator("h1")).toHaveText("חנויות");
});

test("filters suppliers, keeps the filter in the address, and exports them", async ({ page }) => {
  await page.goto("#/suppliers");
  const search = page.locator("#main [name=q]");
  await search.fill("jct osaka");
  await expect(page.locator("#main .supplier")).toHaveCount(1);
  await expect(search).toBeFocused();
  expect(page.url()).toContain("q=jct+osaka");
  await openFilters(page);
  const file = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  expect((await file).suggestedFilename()).toBe("nt-suppliers.csv");
  await search.fill("nobody at all");
  await expect(page.locator(".empty")).toBeVisible();
});

test("data saved by the first version of the site still works", async ({ page }) => {
  await remember(page, { bookmarks: ["turol"], notes: { turol: "Ask about cases" } });
  await page.goto("#/suppliers?only=saved");
  await expect(page.locator("#main .supplier")).toHaveCount(1);
  await page.goto("#/watchlist");
  await expect(page.locator("#main")).toContainText("Turol Games");
  await expect(page.locator("#main")).toContainText("Ask about cases");
  await page.goto("#/suppliers?id=turol&tab=notes");
  await expect(page.locator('[data-note="turol"]')).toHaveValue("Ask about cases");
});

test("follows a product and shows it on the watchlist after a reload", async ({ page }) => {
  await page.goto("#/products?id=nt-01-en");
  await page.locator('[data-follow="product:nt-01-en"]').click();
  await page.goto("#/watchlist");
  await page.reload();
  await expect(page.locator("#main .product")).toHaveCount(1);
});

test("compares only the same product in the same unit", async ({ page }) => {
  await page.goto("#/hunter?product=nt-01-en&state=all");
  await openRows(page);
  await page.locator('[data-compare="nosolomerch~nt-01-en~booster_box"]').click();
  await expect(page.locator(".compare-block")).toBeVisible();
  await openRows(page);
  await page.locator('[data-compare="tcghaven~nt-01-en~booster_box"]').click();
  await expect(page.locator(".compare-block thead th")).toHaveCount(2);
  await expect(page.locator(".compare-block .best")).toContainText("₪700");
  await openRows(page);
  await page.locator('[data-compare="universe-tcg~nt-01-en~booster_case"]').click();
  await expect(page.locator(".toast")).toContainText("Only the same product in the same unit");
  await expect(page.locator(".compare-block thead th")).toHaveCount(1);
});

test("calculates a listing's landed cost and says what is missing", async ({ page }) => {
  await page.goto("#/prices?product=nt-01-en&only=open");
  await page.locator("tr", { hasText: "NoSoloMerch" }).getByRole("link", { name: "Calculate" }).click();
  await page.locator("[name=quantity]").fill("12");
  const result = page.locator("[data-result]");
  await expect(result).toContainText("₪8,400");
  await expect(result.locator(".warn").first()).toContainText("Shipping to Israel");
  await page.locator("[name=shippingAmount]").fill("100");
  for (const name of ["paymentFeePercent", "conversionFeePercent", "dutyPercent"]) await page.locator(`[name=${name}]`).fill("0");
  await expect(result.locator(".warn").first()).toContainText("Customs clearance");
  await page.locator("[name=carrier]").selectOption("dhl");
  // ₪8,800 with shipping, 18% on it, and ₪451.08 for clearance by DHL's list.
  await expect(result.locator(".total")).toContainText("₪10,835");
  await expect(result.getByText("Not included")).toHaveCount(0);
  await expect(result.locator(".warn", { hasText: "Commercial import rules apply" })).toBeVisible();
  await expect(result.locator(".premium")).toHaveText(/% above the estimate$/);

  await page.locator("[data-save-scenario]").click();
  await page.locator("[data-clear]").click();
  await expect(result.locator(".total")).toHaveCount(0);
  await page.locator("[data-scenarios] [data-open]").click();
  await expect(result.locator(".total")).toContainText("₪10,835");
});

test("warns when the PayPal window closes before delivery", async ({ page }) => {
  await page.goto("#/calculator");
  await page.locator("[name=payOn]").fill("2026-12-23");
  await expect(page.locator("[data-dispute]")).toContainText("4 days before");
  await page.locator("[name=payOn]").fill("2027-03-01");
  await expect(page.locator("[data-dispute] .ok")).toBeVisible();
});

test("works without exchange rates", async ({ page }) => {
  await page.context().route("https://api.frankfurter.dev/**", (route) => route.fulfill({ status: 200, json: [], headers: { "access-control-allow-origin": "*" } }));
  await page.goto("#/prices");
  await expect(page.getByText("Exchange rates are not loaded")).toBeVisible();
  await expect(page.locator("tbody tr").first()).toBeVisible();
});

test("shows an official price only where Bandai published one, with its page", async ({ page }) => {
  await page.goto("#/products?id=nt-01-en");
  await expect(page.locator(".facts.big")).toContainText("Not announced");
  await page.goto("#/products?id=pcc-00-ja");
  await expect(page.locator(".facts.big")).toContainText("¥1,650");
  await expect(page.locator('.facts.big a[href^="https://www.naruto-cardgame.com/jp/"]')).toBeVisible();
  await page.goto("#/prices?tab=msrp&product=nt-01-en");
  await expect(page.locator(".price-table .premium.estimate").first()).toContainText("the estimate");
  await expect(page.locator(".price-table .premium:not(.estimate)", { hasText: /%/ })).toHaveCount(0);
  await expect(page.getByText("Bandai has not published a price for NT-01 yet")).toBeVisible();
  await page.goto("#/prices?tab=msrp&product=nt-01-en&premium=100");
  await expect(page.locator(".empty")).toBeVisible();
});

test("rates listings as soon as the monitoring reads an official price", async ({ page }) => {
  const reading = { product: "nt-01-en", region: "global", unit: "booster_pack", amount_minor: 500, currency: "USD", tax_included: false, url: "https://www.naruto-cardgame.com/en/products/boosters/nt01.php", first_seen_at: "2026-12-24T08:00:00Z", checked_at: "2026-12-24T08:45:00Z" };
  await cloud(page, { msrp: [reading], offers: [] });
  await page.goto("#/prices?tab=msrp&product=nt-01-en");
  // 24 packs at $5 come to $120, or 480 shekels. The box costs 140 euros, or 700.
  const row = page.locator(".wide-table tr", { has: page.locator('a[href="#/suppliers?id=nosolomerch"]') });
  await expect(row.locator(".premium")).toHaveText("+46% MSRP");
  await expect(row).toContainText("1.46x");
  await row.locator("summary").click();
  await expect(row).toContainText("Calculated from ₪20 ($5 USD) per booster pack");
  await page.goto("#/hunter?product=nt-01-en&premium=50");
  await expect(page.locator(".leads-list")).toContainText("NoSoloMerch");
  await expect(page.locator(".leads-list")).not.toContainText("Universe TCG");
});

test("price colours can be changed, and refuses limits out of order", async ({ page }) => {
  await page.goto("#/settings");
  const first = page.locator("[name=edge]").first();
  await first.fill("30");
  await first.blur();
  await expect(page.locator("[data-limits] .legend")).toContainText("30–50%");
  await page.locator("[name=edge]").first().fill("90");
  await page.locator("[name=edge]").first().blur();
  await expect(page.locator(".toast")).toContainText("higher than the one before");
  await page.reload();
  await expect(page.locator("[name=edge]").first()).toHaveValue("30");
});

test("follows a purchase from first contact to payment", async ({ page }) => {
  await page.goto("#/crm?new=1&supplier=nosolomerch");
  const sheet = page.locator("#sheet");
  await sheet.locator("[name=quantity]").fill("10");
  await sheet.locator("[name=allocated]").fill("4");
  await sheet.locator("[name=unitPrice]").fill("140");
  await sheet.locator("[name=deposit]").fill("160");
  await expect(sheet.locator("[data-totals]")).toContainText("€560");
  await expect(sheet.locator("[data-totals]")).toContainText("€400");
  await sheet.locator("[data-save]").click();
  await expect(page.locator(".deal")).toHaveCount(1);
  await page.locator("[data-advance]").click();
  await page.reload();
  await expect(page.locator(".lane:not(.lane-empty) h2")).toContainText("Verified");
});

test("drafts an inquiry in Japanese and never sends it", async ({ page }) => {
  await page.goto("#/suppliers?id=jct");
  await page.locator('[data-inquire]').first().click();
  const text = page.locator("#sheet [name=text]");
  await expect(text).toHaveValue(/NARUTO CARD GAME NT-01/);
  await expect(text).toHaveValue(/イスラエル/);
  await page.locator("#sheet [name=language]").selectOption("en");
  await expect(text).toHaveValue(/Whether you ship to Israel/);
});

test("reports what changed since the last visit", async ({ page }) => {
  await remember(page, { homeAdded: ["changes"] });
  await page.goto("");
  // Kept once the live readings were asked for.
  await page.waitForFunction(() => localStorage.getItem("nt.snapshot"));
  await page.evaluate(() => {
    const seen = JSON.parse(localStorage.getItem("nt.snapshot")!);
    seen.offers["nosolomerch~nt-01-en~booster_box"] = ["sold_out", 150, "EUR"];
    localStorage.setItem("nt.snapshot", JSON.stringify(seen));
    localStorage.setItem("nt.visits", JSON.stringify({ previous: null, start: "2026-12-20T09:00:00Z", last: "2026-12-20T09:05:00Z" }));
  });
  await page.reload();
  await expect(page.locator(".since .change-offer_opened")).toContainText("NoSoloMerch");
  await expect(page.locator(".since .change-restock")).toHaveCount(0);
  await expect(page.locator(".since .change-price_down")).toContainText("€140");
});

test("writes a notification rule and copies it for the scheduled job", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("#/alerts");
  await page.locator("[data-new]").click();
  await page.locator("#sheet [name=name]").fill("Cheap boxes");
  await page.locator("#sheet [name=max]").fill("600");
  await page.locator("#sheet [name=premium]").fill("0");
  await page.locator("#sheet [data-save]").click();
  await expect(page.locator(".rules > li")).toHaveCount(3); // after the two that come with the site
  await page.getByRole("button", { name: "Copy the rules" }).click();
  const copied = JSON.parse(await page.evaluate(() => navigator.clipboard.readText()));
  expect(copied.rules[2]).toMatchObject({ name: "Cheap boxes", max_price: { amount: 600, currency: "ILS" }, max_premium: 0, min_premium_drop: null });
});

test("backs up and restores personal data", async ({ page }) => {
  await remember(page, { notes: { turol: "Ask about cases" } });
  await page.goto("#/settings");
  const waiting = page.waitForEvent("download");
  await page.locator("[data-backup]").click();
  const file = await (await waiting).path();
  await page.evaluate(() => localStorage.setItem("nt.notes", "{}"));
  await page.locator("[data-restore]").setInputFiles({ name: "backup.json", mimeType: "application/json", buffer: await (await import("node:fs/promises")).readFile(file) });
  await page.locator(".toast button").click();
  await page.goto("#/suppliers?id=turol&tab=notes");
  await expect(page.locator('[data-note="turol"]')).toHaveValue("Ask about cases");
});

test("the map opens a country's stores", async ({ page }) => {
  await page.goto("#/map");
  await page.locator('.spots a[href*="country=ES"]').dispatchEvent("click");
  await expect(page.locator("#main .supplier").first()).toContainText("Spain");
});

test("calendar moves between months and exports", async ({ page }) => {
  await page.goto("#/calendar?month=2027-06");
  await expect(page.locator(".month .chip-release")).toHaveCount(2);
  await page.getByRole("link", { name: "Next month" }).click();
  await expect(page.getByRole("heading", { name: "July 2027" })).toBeVisible();
  const file = page.waitForEvent("download");
  await page.getByRole("button", { name: "Add to my calendar" }).click();
  expect((await file).suggestedFilename()).toBe("nt-calendar.ics");
});

test("search opens from the keyboard, finds in both languages and goes to the result", async ({ page }) => {
  await page.goto("");
  await expect(page.locator(".hero")).toBeVisible();
  await page.keyboard.press("/");
  const input = page.locator("#palette input");
  await input.fill("ספרד");
  await expect(page.locator("#palette-list")).toContainText("NoSoloMerch");
  await input.fill("gametrade");
  await page.keyboard.press("Enter");
  await expect(page.locator("h1")).toContainText("Gametrade");
});

test("remembers the theme", async ({ page }) => {
  await page.goto("");
  await page.getByRole("button", { name: "Switch theme" }).click();
  const theme = await page.evaluate(() => document.documentElement.dataset.theme);
  await page.reload();
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe(theme);
});

test("text keeps enough contrast in both themes", async ({ page }) => {
  await page.goto("");
  for (const theme of ["dark", "light"]) {
    await page.evaluate((name) => { document.documentElement.dataset.theme = name; }, theme);
    const ratios = await page.evaluate(() => {
      const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
      const light = (name: string) => {
        const probe = document.createElement("i");
        probe.style.color = `var(--${name})`;
        document.body.append(probe);
        canvas.fillStyle = getComputedStyle(probe).color;
        probe.remove();
        canvas.fillRect(0, 0, 1, 1);
        const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
      };
      const pairs = [["ink", "ground"], ["ink-2", "surface"], ["ink-3", "surface"], ["ink-3", "raised"], ["accent-text", "surface"], ["accent-ink", "accent"], ["good", "good-soft"], ["warn", "warn-soft"], ["bad", "bad-soft"], ["cool", "cool-soft"], ["violet", "violet-soft"], ["seal", "surface"]];
      return pairs.map(([a, b]) => {
        const [x, y] = [light(a!), light(b!)];
        return { pair: `${a} on ${b}`, ratio: (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) };
      });
    });
    expect(ratios.filter((r) => r.ratio < 4.5).map((r) => `${theme}: ${r.pair} ${r.ratio.toFixed(2)}`)).toEqual([]);
  }
});

test("opens offline after the first visit", async ({ page, context }) => {
  await page.goto("");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload({ waitUntil: "networkidle" }); // Pictures are kept once they have loaded.
  await expect(page.locator(".home-stores li").first()).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator(".home-stores li").first()).toBeVisible();
  await page.goto("#/map"); // A page that was never opened while online.
  await expect(page.locator(".map")).toBeVisible();
  await context.setOffline(false);
});

test("reads the scheduled job, and stops calling it live once checks stop", async ({ page }) => {
  await cloud(page);
  await page.goto("#/feed");
  await expect(page.locator(".live-ok")).toContainText("16 of 16");
  await cloud(page, { ran_at: "2026-12-23T09:00:00Z" });
  await page.reload();
  await expect(page.locator(".live-bad")).toBeVisible();
  await expect(page.locator(".live-ok")).toHaveCount(0);
});

test("saves a filtered page as a list and says what is new in it", async ({ page }) => {
  await page.goto("#/hunter?product=nt-01-en&unit=booster_box");
  await openFilters(page);
  await page.locator(".more-filters > summary").click();
  await page.locator("[data-save-list]").click();
  await expect(page.locator("#sheet [name=name]")).toHaveValue(/NT-01, English, Booster box/);
  await page.locator("#sheet [name=name]").fill("My boxes");
  await page.locator("#sheet [type=submit]").click();
  const all = await page.evaluate(() => {
    const lists = JSON.parse(localStorage.getItem("nt.lists")!);
    const { length } = lists[0].seen;
    lists[0].seen = lists[0].seen.slice(1);
    localStorage.setItem("nt.lists", JSON.stringify(lists));
    return length;
  });
  await page.goto("#/watchlist");
  await page.reload();
  const row = page.locator(".list-row", { hasText: "My boxes" });
  await expect(row).toContainText("1 new");
  await row.locator("a").first().click();
  await expect(page.locator("#main .lead").first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => { const [l] = JSON.parse(localStorage.getItem("nt.lists")!); return l.seen.length; })).toBe(all);
  await page.goto("#/watchlist");
  await expect(row).not.toContainText("new");
  await row.getByRole("link", { name: /Alert me/ }).click();
  await expect(page.locator("#sheet [name=name]")).toHaveValue("My boxes");
  await expect(page.locator('#sheet [name=products][value="nt-01-en"]')).toBeChecked();
});

test("adds a post by hand, reads its text, and marks it as the user's own", async ({ page }) => {
  await page.goto("#/feed?add=1&text=" + encodeURIComponent("NT-01 English booster box €120 https://www.facebook.com/groups/9/posts/8/"));
  const sheet = page.locator("#sheet");
  await expect(sheet.locator("[name=price]")).toHaveValue("120");
  await expect(sheet.locator("[name=currency]")).toHaveValue("EUR");
  await expect(sheet.locator("[name=product]")).toHaveValue("nt-01-en");
  await expect(sheet.locator("[name=url]")).toHaveValue("https://www.facebook.com/groups/9/posts/8/");
  await sheet.locator("[name=seller]").fill("Card group");
  await sheet.locator("[name=deadline]").fill("2027-01-10");
  await sheet.locator("[data-save]").click();
  await expect(page).not.toHaveURL(/add=1/);
  await page.reload();
  const post = page.locator(".post", { hasText: "Card group" });
  await expect(post).toContainText("Added by you");
  await expect(post).toContainText("Unconfirmed");
  await page.goto("#/hunter");
  await expect(page.locator(".posts")).toContainText("Card group");
  await page.goto("#/calendar?origin=personal&view=list");
  await expect(page.locator(".agenda")).toContainText("booster box €120");
  await page.goto("#/feed?platform=mine");
  await expect(page.locator(".post")).toHaveCount(1);
  await post.locator("[data-find]").click();
  await sheet.locator("[data-delete]").click();
  await expect(post).toHaveCount(0);
});

test("a payment plan counts what is paid and puts the rest in the calendar", async ({ page }) => {
  // A deal saved before payment plans existed.
  await remember(page, { deals: [{ id: "d1", supplier: "nosolomerch", supplierName: "NoSoloMerch", contact: "", product: "nt-01-en", unit: "booster_box", quantity: 4, allocated: null, unitPrice: 100, currency: "EUR", deposit: 100, paid: null, refunded: null, carrier: "", tracking: "", followUpOn: "", stage: "deposit_paid", log: [], createdAt: "2026-12-20T09:00:00Z", updatedAt: "2026-12-20T09:00:00Z" }] });
  await page.goto("#/crm?id=d1");
  const sheet = page.locator("#sheet");
  await sheet.locator("[data-add-payment]").click();
  await sheet.locator("[data-part=due]").fill("2027-01-15");
  await sheet.locator("[data-part=amount]").fill("350");
  await expect(sheet.locator("[data-over]")).toBeVisible();
  await sheet.locator("[data-part=amount]").fill("300");
  await expect(sheet.locator("[data-over]")).toBeHidden();
  await sheet.locator("[name=arrivesOn]").fill("2027-07-01");
  await sheet.locator("[data-save]").click();
  await page.goto("#/calendar?origin=personal&view=list");
  await expect(page.locator(".agenda")).toContainText("Pay €300 to NoSoloMerch");
  await expect(page.locator(".agenda")).toContainText("Delivery expected from NoSoloMerch");
  await page.goto("#/suppliers?id=nosolomerch");
  await expect(page.locator("#main")).toContainText("Still to pay €300");
  await page.goto("#/crm?id=d1");
  await sheet.locator("[data-part=paid]").check();
  await expect(sheet.locator("[data-totals]")).toContainText("€400");
  await sheet.locator("[data-save]").click();
  await page.goto("#/calendar?origin=personal&view=list");
  await expect(page.locator("#main")).not.toContainText("Pay €300");
});

test("filters the map by layer and the hunter by price and by what is followed", async ({ page }) => {
  await page.goto("#/map?layer=israel");
  const [shown, total] = (await page.locator("#main output").innerText()).match(/\d+/g)!.map(Number);
  expect(shown).toBeGreaterThan(0);
  expect(shown).toBeLessThan(total!);
  await page.goto("#/hunter?product=nt-01-en&unit=booster_box&max=710");
  await expect(page.locator(".lead")).toHaveCount(1);
  await remember(page, { bookmarks: ["nosolomerch"] });
  await page.goto("#/hunter?mine=1");
  await page.reload();
  await expect(page.locator(".lead").first()).toContainText("You follow this");
});

test("blocks of the home screen can be switched off", async ({ page }) => {
  await page.goto("");
  await expect(page.locator(".market-block")).toBeVisible();
  await expect(page.locator(".road-block")).toHaveCount(0);
  await page.locator("[data-customise]").click();
  await page.locator("#sheet [name=market]").uncheck();
  await page.locator("#sheet [name=road]").check();
  await page.locator("#sheet [data-close]").click();
  await expect(page.locator(".market-block")).toHaveCount(0);
  await expect(page.locator(".road-block")).toBeVisible();
  await page.reload();
  await expect(page.locator(".road-block")).toBeVisible();
  await expect(page.locator(".market-block")).toHaveCount(0);
});

test("receives a post shared from another app without sending it to a server", async ({ page }) => {
  await page.goto("");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect(page.locator(".hero")).toBeVisible();
  // The phone opens the page with the post in the body, as a form on another site would.
  const target = new URL("./share", page.url()).href;
  await page.route("http://localhost:9/", (route) => route.fulfill({ contentType: "text/html", body: `<form method="post" enctype="multipart/form-data" action="${target}"><input name="text" value="NT-01 case $900"><button>Share</button></form>` }));
  await page.goto("http://localhost:9/");
  await page.getByRole("button").click();
  await expect(page.locator("#sheet [name=price]")).toHaveValue("900");
  await expect(page.locator("#sheet [name=unit]")).toHaveValue("booster_case");
});

test("the back button closes an open form", async ({ page }) => {
  await page.goto("#/hunter");
  await page.goto("#/feed?add=1");
  await expect(page.locator("#sheet")).toBeVisible();
  await page.goBack();
  await expect(page.locator("#sheet")).toBeHidden();
  await expect(page.locator("h1")).toHaveText("What can be ordered");
  await page.goto("#/crm?new=1");
  await page.goto("#/feed?add=1");
  await expect(page.locator("#sheet [name=url]")).toBeVisible();
});

test("a form that was drawn before its address event came stays open", async ({ page }) => {
  // Live data can redraw the page in between, so the late event finds the form open already.
  await page.addInitScript(() => {
    let held = false;
    addEventListener("hashchange", (event) => {
      if (held || !event.newURL.endsWith("#/feed?add=1")) return;
      held = true;
      event.stopImmediatePropagation();
      const { oldURL, newURL } = event;
      dispatchEvent(new Event("nt:language"));
      setTimeout(() => {
        dispatchEvent(new HashChangeEvent("hashchange", { oldURL, newURL }));
        document.documentElement.dataset.late = "";
      }, 500);
    }, true);
  });
  await page.goto("#/feed");
  await expect(page.locator(".view-feed")).toBeVisible();
  await page.goto("#/feed?add=1");
  await expect(page.locator("html")).toHaveAttribute("data-late", "");
  await page.waitForTimeout(300);
  await expect(page.locator("#sheet [name=url]")).toBeVisible();
  expect(page.url()).toContain("add=1");
});

test("a form stays open when the address changes twice in a row", async ({ page }) => {
  // On a busy computer the event of the second change arrives late, after the page was drawn for the first.
  await page.addInitScript(() => {
    let held = false;
    addEventListener("hashchange", (event) => {
      if (held || !event.newURL.endsWith("#/feed?add=1")) return;
      held = true;
      event.stopImmediatePropagation();
      const { oldURL, newURL } = event;
      setTimeout(() => {
        dispatchEvent(new HashChangeEvent("hashchange", { oldURL, newURL }));
        document.documentElement.dataset.late = "";
      }, 300);
    }, true);
  });
  await page.goto("#/feed");
  await expect(page.locator(".view-feed")).toBeVisible();
  await page.goto("#/hunter");
  await expect(page.locator(".view-hunter")).toBeVisible();
  await page.evaluate(() => {
    location.hash = "#/crm?new=1";
    location.hash = "#/feed?add=1";
  });
  await expect(page.locator("html[data-late]")).toBeAttached();
  await expect(page.locator("#sheet [name=url]")).toBeVisible();
  await expect(page).toHaveURL(/#\/feed\?add=1$/);
});

test("a verification report shows its evidence, and says when there is too little of it", async ({ page }) => {
  await page.goto("#/suppliers?trust=credible");
  await expect(page.locator(".supplier").first()).toBeVisible();
  await expect(page.locator(".supplier .cred-unrated")).toHaveCount(0);
  await openRows(page);
  await page.locator('.supplier a[href="#/suppliers?report=cardotaku"]').first().click();
  await expect(page.locator("h1")).toBeFocused();
  await expect(page.locator(".score strong").first()).toHaveText(/^\d+$/);
  await expect(page.locator('.review a[href^="https://www.trustpilot.com/"]').first()).toBeVisible();
  await page.goto("#/suppliers?report=rotemz");
  await expect(page.locator(".report .cred")).toHaveText("Unrated, too little evidence");
  await expect(page.locator(".score").first()).toHaveText("Not known");
});

test("credibility weights can be changed and put back", async ({ page }) => {
  const score = async () => {
    await page.goto("#/suppliers?report=play-in");
    return Number(await page.locator(".score strong").first().innerText());
  };
  const before = await score();
  await page.goto("#/settings");
  await page.locator("[data-weights] [name=fulfilment]").fill("90");
  await page.locator("[data-weights] [name=fulfilment]").blur();
  expect(await score()).toBeLessThan(before);
  await page.goto("#/settings");
  await page.locator("[data-reset-weights]").click();
  expect(await score()).toBe(before);
});

test("a report says how the score changed and what to look at", async ({ page }) => {
  await agents(page);
  await page.goto("#/suppliers?report=jumpichiban");
  const history = page.locator(".score-log > li");
  await expect(history).toHaveCount(2);
  await expect(history.first()).toContainText("The review page went from");
  await expect(page.getByText("The rating fell from")).toBeVisible();
  await expect(page.getByText("They are not proof of anything")).toBeVisible();
  await page.goto("#/suppliers?report=cardotaku");
  await expect(page.getByText("No change since we began to record")).toBeVisible();
  await expect(page.locator(".score-log")).toHaveCount(0);
});

test("a report says so when no score history was published", async ({ page }) => {
  await page.goto("#/suppliers?report=jumpichiban");
  await expect(page.getByText("No score history was recorded yet.")).toBeVisible();
});
