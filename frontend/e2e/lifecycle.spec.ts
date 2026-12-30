import { agentFiles, agents, expect, remember, test } from "./site";

const opportunities = agentFiles["opportunities.json"] as { items: { id: string; tier: string; product: string }[] };

test("what changed shows the value before and after, and narrows by importance", async ({ page }) => {
  const changes = structuredClone(agentFiles["changes.json"]) as { items: Record<string, unknown>[] };
  changes.items = [
    { ...changes.items[0], id: "a", at: "2026-12-24T08:00:00Z", record: "opportunity", field: "price", before: "EUR 380.00", after: "EUR 360.00", importance: "high", title: { en: "NT-01 case", he: "x" },
      price: { before_minor: 38000, after_minor: 36000, currency: "EUR", percent: -5.3, premium_before: 20, premium_after: 14 } },
    { ...changes.items[0], id: "b", at: "2026-12-24T07:00:00Z", importance: "low", title: { en: "A small thing", he: "x" } },
  ];
  await agents(page, { "changes.json": changes });
  await page.goto("#/changes?since=30");
  const cards = page.locator(".news-card");
  await expect(cards).toHaveCount(2);
  await expect(cards.first()).toContainText("€380");
  await expect(cards.first()).toContainText("€360");
  await expect(cards.first().locator(".move-down")).toContainText("5.3%");
  await expect(cards.first()).toContainText("20% before, 14% now");
  await page.goto("#/changes?since=30&level=high");
  await expect(cards).toHaveCount(1);
  await page.locator("#main [data-layout$=':table']").click();
  await expect(page.locator("#main tbody tr")).toHaveCount(1);
});

test("a failed attempt never looks like a confirmation", async ({ page }) => {
  const file = structuredClone(agentFiles["freshness.json"]) as { records: Record<string, unknown>[] };
  file.records = [{ ...file.records.find((r) => r.record === "supplier"), ref: "nosolomerch", topic: "shipping", status: "unreachable", reason: "unreachable", failures: 3, verified_at: "2026-12-20T09:00:00Z", attempted_at: "2026-12-24T08:00:00Z", next_check_at: "2026-12-25T08:00:00Z" }];
  await agents(page, { "freshness.json": file });
  await page.goto("#/suppliers?id=nosolomerch&tab=evidence");
  const block = page.locator(".freshness");
  await expect(block).toContainText("The last 3 checks failed.");
  await expect(block.locator(".facts > div").first()).toContainText("20 Dec");
  await page.goto("#/agents?tab=coverage");
  await expect(page.locator(".lead-number strong")).toHaveText("0%");
  await expect(page.locator("#main .price-table tbody tr")).toContainText("The last 3 checks failed.");
});

test("sources that disagree are both shown", async ({ page }) => {
  const file = structuredClone(opportunities);
  const id = file.items[2]!.id;
  Object.assign(file.items[2]!, { flags: ["conflicting"], conflicts: [{ field: "price", values: [{ value: "EUR 140.00", url: "https://a.example/" }, { value: "EUR 150.00", url: "https://b.example/" }] }] });
  await agents(page, { "opportunities.json": file });
  await page.goto(`#/opportunities?id=${encodeURIComponent(id)}`);
  const card = page.locator("#main");
  await expect(card.locator(".conflict")).toContainText("€140");
  await expect(card.locator(".conflict")).toContainText("€150");
  await expect(card).toContainText("Sources disagree");
});

test("news about a followed store follows the kinds chosen for it", async ({ page }) => {
  const changes = structuredClone(agentFiles["changes.json"]) as { items: Record<string, unknown>[] };
  changes.items = [{ ...changes.items[0], at: "2026-12-24T08:00:00Z", record: "supplier", ref: "nosolomerch", supplier: "nosolomerch", product: null, field: "refund", importance: "medium", title: { en: "NoSoloMerch", he: "NoSoloMerch" } }];
  await agents(page, { "changes.json": changes });
  await remember(page, { bookmarks: ["nosolomerch"], visits: { previous: "2026-12-23T08:00:00Z", start: "2026-12-24T08:59:00Z", last: "2026-12-24T08:59:00Z" } });
  await page.goto("#/alerts?tab=history");
  await expect(page.locator(".news-card")).toHaveCount(1);
  await expect(page.locator(".bell b")).toHaveText("1");
  await page.goto("#/suppliers?id=nosolomerch");
  await page.getByRole("button", { name: "What to follow" }).click();
  await page.getByLabel("Payment and terms").uncheck();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator(".bell b")).toHaveCount(0);
  await page.goto("#/alerts?tab=history");
  await expect(page.locator(".news-card")).toHaveCount(0);
});

test("the control center lists all fourteen checkers, idle ones too", async ({ page }) => {
  await agents(page);
  await page.goto("#/agents");
  await expect(page.locator(".worker")).toHaveCount(14);
  await expect(page.locator(".worker-idle").first()).toContainText("No recorded work yet");
  await page.goto("#/reports");
  await page.locator(".tabs").getByRole("link", { name: "Weekly" }).click();
  await expect(page.locator("[data-week] h2").first()).toContainText("Week from");
});

test("a copy from before runs listed their workers and changes their method still opens", async ({ page }) => {
  const runs = structuredClone(agentFiles["runs.json"]) as { runs: Record<string, unknown>[] };
  for (const run of runs.runs) delete run.workers;
  const changes = structuredClone(agentFiles["changes.json"]) as { items: Record<string, unknown>[] };
  changes.items = changes.items.map(({ method, evidence, importance, price, before_he, after_he, ...old }) => ({ ...old, at: "2026-12-24T08:00:00Z" }));
  await agents(page, { "runs.json": runs, "changes.json": changes });
  await page.goto("#/agents");
  await expect(page.locator(".workers > li")).toHaveCount(14);
  await page.goto("#/changes?since=30");
  await expect(page.locator(".news-card").first()).toBeVisible();
});

test("a store's page says when it puts goods up, or that it is too early to say", async ({ page }) => {
  const shop = { zone: "Europe/Madrid", days: 7, opened: 2, window: { start: 14, hours: 4, inside: 6 }, openings: [] };
  await agents(page, { "openings.json": { version: 1, needed: 5, shops: { nosolomerch: shop, turol: { ...shop, days: 2, opened: 0, window: null } } } });
  await page.goto("#/suppliers?id=nosolomerch");
  await expect(page.getByText("6 of the 7 days we know")).toBeVisible();
  await page.goto("#/suppliers?id=turol");
  await expect(page.getByText("Days known so far: 2. Days needed: 5.")).toBeVisible();
});
