import { readFileSync } from "node:fs";
import { expect, test as base, type Page } from "@playwright/test";

export const NOW = "2026-12-24T09:00:00Z";
export const PAGES = ["command", "reliable", "ask", "radar", "changes", "hunter", "opportunities", "feed", "launch", "reports", "calendar", "map", "products", "prices", "analytics", "calculator", "allocations", "suppliers", "verified", "ebay", "accounts", "crm", "collection", "watchlist", "alerts", "agents", "sources", "settings", "orders"];
/** Pages one step further in. */
export const INNER = [
  "launch?release=launch-ja", "launch?release=limited-en", "products?id=nt-01-en", "products?id=pcc-00-ja", "products?view=compare", "products?view=timeline", "products?view=identify&text=One+Piece+OP-01+booster+box", "products?view=identify&text=Naruto+Card+Game+NT-01+booster+box+English", "calculator?view=routes", "calculator?view=budget&budget=3000", "allocations?stage=preorder", "sources?tab=evidence", "hunter?stage=available&sure=low", "suppliers?id=nosolomerch", "suppliers?report=jumpichiban", "suppliers?report=gts", "suppliers?sort=trust", "accounts?benefit=wholesale", "suppliers?view=compare&compare=nosolomerch,tcghaven", "suppliers?compare=nosolomerch,tcghaven", "suppliers?id=nosolomerch&tab=shipping", "suppliers?id=nosolomerch&tab=reviews", "suppliers?id=nosolomerch&tab=prices", "suppliers?id=nosolomerch&tab=account",
  "prices?tab=countries", "prices?tab=editions", "prices?tab=msrp", "prices?tab=official", "prices?tab=history", "calendar?view=list", "calendar?view=timeline",
  "map?tab=forwarders", "reliable?instock=1", "reliable?kind=case&mine=1", "map?country=ES", "feed?tab=channels", "feed?country=SG&when=30", "map?layer=israel", "hunter?mine=1", "hunter?q=NT01+boxes&instock=1", "products?instock=1", "prices?instock=1", "alerts?tab=channels", "alerts?tab=telegram", "alerts?tab=history", "sources?tab=quality", "sources?tab=backlog", "sources?tab=platforms",
  "opportunities?view=check", "opportunities?view=rules", "opportunities?id=offer:turol/nt-01-en/booster_box", "opportunities?view=expired", "agents?tab=history", "agents?tab=coverage", "agents?tab=health", "agents?tab=review", "command?events=price", "opportunities?view=risk", "changes?since=30", "ask?q=cheapest+NT-01+English+case", "ask?q=who+accepts+paypal", "analytics?view=moves", "analytics?view=mine", "collection?view=value", "collection?view=sales", "reports?week=2026-W52", "agents?tab=changes", "agents?tab=settings",
];

const sample = (name: string) => JSON.parse(readFileSync(new URL(`../src/samples/${name}.json`, import.meta.url), "utf8"));
const open = { "access-control-allow-origin": "*" };
/** One pass of the scheduled job, saved from the real one. */
export const pass = sample("live");
/** What the agents publish. Samples, so they are used here and never on the site. */
export const agentFiles: Record<string, unknown> = {
  "opportunities.json": sample("opportunities"), "runs.json": sample("runs"), "changes.json": sample("changes"),
  "trust.json": sample("trust"), "sites.json": sample("sites"), "market.json": sample("market"), "intel.json": sample("intel"), "profiles.json": sample("profiles"), "freshness.json": sample("freshness"), "reports/index.json": { ...sample("report_index"), weekly: [{ week: sample("weekly").week, since: sample("weekly").since, generated_at: sample("weekly").generated_at }] }, [`reports/weekly-${sample("weekly").week}.json`]: sample("weekly"), [`reports/${sample("report").date}.json`]: sample("report"),
};

/** Every test runs on a fixed day with fixed exchange rates and no live readings, and fails on any page error. */
export const test = base.extend<{ page: Page }>({
  page: async ({ page }, use) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    // A missing backend or reading is a normal state: the site looks for one and goes on without it.
    page.on("console", (m) => m.type() === "error" && !/\/api\/|raw\.githubusercontent|api\.github|tcg-ma-orders/.test(m.location().url) && errors.push(m.text()));
    await page.clock.setFixedTime(new Date(NOW));
    await page.context().route("https://api.frankfurter.dev/**", (route) =>
      route.fulfill({
        headers: open,
        json: Object.entries({ USD: 0.25, EUR: 0.2, CAD: 0.4, AUD: 0.5, JPY: 40 }).map(([quote, rate]) => ({ date: "2026-12-23", base: "ILS", quote, rate })),
      }),
    );
    await page.context().route("https://raw.githubusercontent.com/**", (route) => route.fulfill({ status: 404, headers: open, body: "" }));
    await page.context().route("https://tcg-ma-orders.pages.dev/**", (route) => route.fulfill({ headers: open, json: { ready: false, salt: null } }));
    await page.context().route("https://api.github.com/**", (route) => route.fulfill({ status: 404, headers: open, json: {} }));
    await use(page);
    expect(errors).toEqual([]);
  },
});

/** Answers with a pass of the scheduled job. */
export const cloud = (page: Page, over: object = {}) =>
  page.context().route("https://raw.githubusercontent.com/**/live.json", (route) => route.fulfill({ headers: open, json: { ...pass, ran_at: "2026-12-24T08:50:00Z", ...over } }));

/** Answers with what the agents published. */
export const agents = (page: Page, over: Record<string, unknown> = {}) =>
  page.context().route("https://raw.githubusercontent.com/**/live-data/**", (route) => {
    const file = { ...agentFiles, ...over }[route.request().url().split("/live-data/")[1]!];
    return file ? route.fulfill({ headers: open, json: file }) : route.fallback();
  });

/** Stores personal data before the page opens. */
export const remember = (page: Page, data: Record<string, unknown>) =>
  page.addInitScript((all) => {
    for (const [key, value] of Object.entries(all)) if (localStorage.getItem(`nt.${key}`) === null) localStorage.setItem(`nt.${key}`, JSON.stringify(value));
  }, data);

export { expect };

/** On a phone the filters are folded behind a button. */
/** The lists show one line for each store or offer. This opens every line, to look at what is behind it. */
export async function openRows(page: Page): Promise<void> {
  await page.locator(".order").first().waitFor();
  await openFolds(page);
}
export async function openFolds(page: Page): Promise<void> {
  // The rows behind a fold are drawn when it opens, and may hold folds of their own.
  await page.evaluate(async () => {
    for (let closed; (closed = [...document.querySelectorAll<HTMLDetailsElement>(".order > details:not([open]), .orders-rest:not([open])")]).length;) {
      for (const fold of closed) fold.open = true;
      await new Promise((done) => setTimeout(done, 20));
    }
  });
}

export async function openFilters(page: Page): Promise<void> {
  await page.locator("#main h1").waitFor();
  // The heading can stand before the data has come, and the filters are drawn only with the data.
  await page.locator("form[data-filters]").first().waitFor({ state: "attached" });
  const fold = page.locator(".filters-fold");
  if (await fold.isVisible()) await fold.click();
}
