import { agentFiles, agents, cloud, expect, openRows, remember, test } from "./site";

type Center = { operations: { at: string; state: string }; events: { kind: string; supplier?: string }[]; reviews: { kind: string }[]; counts: { suppliers_verified: number } };
const intel = (): Center => structuredClone(agentFiles["intel.json"]) as Center;

test("the command center shows real counts, and every event says what it rests on", async ({ page }) => {
  const file = intel();
  await agents(page);
  await page.goto("#/command");
  const block = page.locator(".center-block");
  await expect(block.locator(".center-stats .stat").nth(2)).toContainText(String(file.reviews.length));
  // Each number is the length of the list that it opens.
  for (const [i, rows] of [".supplier", ".lead"].entries()) {
    const stat = block.locator(".center-stats .stat").nth(i);
    const count = Number(await stat.locator("strong").innerText());
    expect(count).toBeGreaterThan(0);
    await stat.click();
    await openRows(page);
    await expect(page.locator(`#main ${rows}`)).toHaveCount(count);
    await page.goto("#/command");
  }
  const card = block.locator(".event-card").first();
  await expect(card.locator(".event-next")).not.toBeEmpty();
  await card.locator("summary").click();
  await expect(card.getByRole("link", { name: "Source" })).toHaveAttribute("href", /^https:/);
  await block.getByRole("link", { name: "Risks", exact: true }).click();
  await expect(block.locator(".event-card")).toHaveCount(file.events.filter((e) => e.kind === "risk").length);
  await expect(block.locator(".event-card:not(.event-risk)")).toHaveCount(0);
});

test("an old measurement never says that everything works", async ({ page }) => {
  const file = intel();
  file.operations = { ...file.operations, at: "2026-12-23T09:00:00Z", state: "ok" };
  await agents(page, { "intel.json": file });
  await page.goto("#/command");
  await expect(page.locator(".center-state .verdict")).toHaveText("Out of date");
});

test("a home page from yesterday shows no counts of today, and says how old it is", async ({ page }) => {
  const file = { ...intel(), generated_at: "2026-12-23T09:00:00Z" };
  await cloud(page, { ran_at: "2026-12-23T09:00:00Z" });
  await agents(page, { "intel.json": file });
  await page.goto("#/command");
  await expect(page.locator(".center-block")).toBeVisible();
  await expect(page.locator(".center-stats, .day-counts")).toHaveCount(0);
  await expect(page.locator(".data-notice")).toBeVisible();
});

test("files that cannot be read are said once at the top, and no page breaks", async ({ page }) => {
  await page.context().route("https://raw.githubusercontent.com/**", (route) => route.fulfill({ status: 500, headers: { "access-control-allow-origin": "*" }, body: "" }));
  for (const path of ["command", "opportunities", "suppliers", "prices"]) {
    await page.goto(`#/${path}`);
    await expect(page.locator(".data-notice")).toHaveCount(1);
    await expect(page.locator("#main h1")).toBeVisible();
  }
  await page.goto("#/command");
  await expect(page.locator("#main")).not.toContainText("not been published yet");
});

test("what a damaged browser holds never blanks the site", async ({ page }) => {
  await remember(page, { bookmarks: 5, deals: null, lists: {}, blocked: "x", collections: [null], draft: { lines: 5 }, hotPrefs: [], follows: null, changes: [5], visits: 5, notes: null, collection: [{}], recent: 5 });
  for (const path of ["command", "hunter", "suppliers", "crm", "collection", "calculator", "watchlist", "settings"]) {
    await page.goto(`#/${path}`);
    await expect(page.locator("#main h1")).toBeVisible();
    await expect(page.locator("#main")).not.toContainText("could not be shown");
  }
});

test("without the file the home page stands as before", async ({ page }) => {
  await agents(page, { "intel.json": null });
  await page.goto("#/command");
  await expect(page.locator(".market-block")).toBeVisible();
  await expect(page.locator(".center-block")).toHaveCount(0);
});

test("a decision takes a question off the queue, and can be taken back", async ({ page }) => {
  const all = intel().reviews.length;
  await agents(page);
  await page.goto("#/agents?tab=review");
  const open = page.locator("[data-decide=fine]");
  await expect(open).toHaveCount(all);
  await open.first().click();
  await expect(open).toHaveCount(all - 1);
  await page.reload();
  await expect(open).toHaveCount(all - 1);
  await page.getByText("What you decided").click();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(open).toHaveCount(all);
});

test("a store shows seven scores, and what is not known is not a number", async ({ page }) => {
  await cloud(page);
  await agents(page);
  await page.goto("#/suppliers?id=nosolomerch");
  await expect(page.locator(".dim")).toHaveCount(7);
  await expect(page.locator(".dim-none .dim-score").first()).toHaveText("Not known");
  await expect(page.locator(".risks-verified_complaint li").first()).toBeVisible();
});

test("an offer with a danger sign is kept apart, and says why", async ({ page }) => {
  const file = structuredClone(agentFiles["opportunities.json"]) as { items: { tier: string; grade?: string; grade_because?: string[] }[] };
  file.items.filter((i) => i.tier !== "expired").forEach((i, n) => Object.assign(i, n ? { grade: "standard", grade_because: ["not_attractive"] } : { grade: "high_risk", grade_because: ["preorders_broken"] }));
  await agents(page, { "opportunities.json": file });
  await page.goto("#/opportunities");
  await expect(page.locator("#main .opportunity .tier", { hasText: "Standard listing" }).first()).toBeVisible();
  await expect(page.locator(".group-title").first()).toContainText("Can be ordered now");
  await expect(page.locator(".grade-high_risk")).toHaveCount(0);
  await page.locator(".tabs").getByRole("link", { name: "High risk" }).click();
  await expect(page.locator("#main .opportunity")).toHaveCount(1);
  await expect(page.locator("#main .opportunity .warn")).toContainText("pre-orders");
  await expect(page.locator("#main .opportunity .score-mark")).toHaveCount(0);
});

test("a chart keeps inside its card", async ({ page }) => {
  await cloud(page);
  await agents(page);
  await page.goto("#/analytics?view=moves");
  await expect(page.locator(".insight").first()).toBeVisible();
  expect(await page.locator(".insight").evaluateAll((all) => all.filter((x) => x.scrollWidth > x.clientWidth).length)).toBe(0);
});

test("search opens exactly the offer that was chosen, and moves the reader there", async ({ page }) => {
  await page.goto("#/hunter");
  await page.locator("#main h1").waitFor();
  await page.keyboard.press("/");
  await page.locator("#palette input").fill("NT-01 booster box NoSoloMerch");
  await page.locator('#palette [data-entry^="offer:nosolomerch~"]').first().click();
  await expect(page).toHaveURL(/supplier=nosolomerch/);
  await expect(page.locator("#main .lead")).toHaveCount(1);
  await expect(page.locator("#main h1")).toBeFocused();
});
