import { readFileSync } from "node:fs";
import { expect, test as base, type Page } from "@playwright/test";

export const NOW = "2026-12-24T09:00:00Z";
export const PAGES = ["command", "hunter", "feed", "calendar", "map", "products", "prices", "calculator", "suppliers", "crm", "watchlist", "alerts", "sources", "settings"];
/** Pages one step further in. */
export const INNER = [
  "products?id=nt-01-en", "products?id=pcc-00-ja", "products?view=compare", "products?view=timeline", "suppliers?id=nosolomerch", "suppliers?report=jumpichiban", "suppliers?report=gts", "suppliers?sort=trust", "suppliers?compare=nosolomerch,tcghaven",
  "prices?tab=countries", "prices?tab=editions", "prices?tab=msrp", "prices?tab=official", "prices?tab=history", "calendar?view=list", "calendar?view=timeline",
  "map?tab=forwarders", "map?country=ES", "feed?tab=channels", "feed?country=SG&when=30", "map?layer=israel", "hunter?mine=1", "alerts?tab=channels", "alerts?tab=history", "sources?tab=quality", "sources?tab=backlog", "sources?tab=platforms",
];

const open = { "access-control-allow-origin": "*" };
/** One pass of the scheduled job, saved from the real one. */
export const pass = JSON.parse(readFileSync(new URL("../src/samples/live.json", import.meta.url), "utf8"));

/** Every test runs on a fixed day with fixed exchange rates and no live readings, and fails on any page error. */
export const test = base.extend<{ page: Page }>({
  page: async ({ page }, use) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    // A missing backend or reading is a normal state: the site looks for one and goes on without it.
    page.on("console", (m) => m.type() === "error" && !/\/api\/|raw\.githubusercontent/.test(m.location().url) && errors.push(m.text()));
    await page.clock.setFixedTime(new Date(NOW));
    await page.context().route("https://api.frankfurter.dev/**", (route) =>
      route.fulfill({
        headers: open,
        json: Object.entries({ USD: 0.25, EUR: 0.2, CAD: 0.4, AUD: 0.5, JPY: 40 }).map(([quote, rate]) => ({ date: "2026-12-23", base: "ILS", quote, rate })),
      }),
    );
    await page.context().route("https://raw.githubusercontent.com/**", (route) => route.fulfill({ status: 404, headers: open, body: "" }));
    await use(page);
    expect(errors).toEqual([]);
  },
});

/** Answers with a pass of the scheduled job. */
export const cloud = (page: Page, over: object = {}) =>
  page.context().route("https://raw.githubusercontent.com/**", (route) => route.fulfill({ headers: open, json: { ...pass, ran_at: "2026-12-24T08:50:00Z", ...over } }));

/** Stores personal data before the page opens. */
export const remember = (page: Page, data: Record<string, unknown>) =>
  page.addInitScript((all) => {
    for (const [key, value] of Object.entries(all)) if (localStorage.getItem(`nt.${key}`) === null) localStorage.setItem(`nt.${key}`, JSON.stringify(value));
  }, data);

export { expect };
