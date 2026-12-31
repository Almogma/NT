import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import type { AxeResults } from "axe-core";
import { agents, expect, test } from "./site";

const axe = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const PAGES = [
  "command", "reliable", "ask", "radar", "feed", "changes", "opportunities", "hunter?state=all", "reports", "products", "products?id=nt-01-en", "calendar", "prices", "analytics", "suppliers",
  "suppliers?id=nosolomerch", "verified", "ebay", "accounts", "map", "calculator", "calculator?view=routes", "watchlist", "crm", "collection", "agents", "agents?tab=coverage", "agents?tab=review", "sources", "sources?tab=evidence", "alerts", "settings",
];

test.use({ bypassCSP: true });
for (const [language, theme] of [["en", "dark"], ["he", "light"]] as const) {
  test(`every page follows the accessibility rules, ${language} and ${theme}`, async ({ page }) => {
    test.slow();
    await agents(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript(([l, c]) => {
      localStorage.setItem("nt.language", JSON.stringify(l));
      localStorage.setItem("nt.theme", JSON.stringify(c));
    }, [language, theme] as const);
    const found: string[] = [];
    for (const name of PAGES) {
      // The old heading stands until the next page has loaded, so it is marked and the wait is for a new one.
      await page.evaluate(() => document.querySelector("#main h1")?.setAttribute("data-old", ""));
      await page.goto(`#/${name}`);
      await expect(page.locator("#main h1:not([data-old])")).toBeVisible();
      await page.waitForLoadState("networkidle");
      await page.evaluate(axe);
      const result = await page.evaluate(() => (globalThis as unknown as { axe: { run: (root: Document, options: { runOnly: string[] }) => Promise<AxeResults> } }).axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] }));
      found.push(...result.violations.map((v) => `${name}: ${v.id}, ${v.nodes[0]!.target.join(" ")}`));
    }
    expect(found).toEqual([]);
  });
}
