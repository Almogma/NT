import { agentFiles, agents, expect, test } from "./site";

const NEW = ["command", "opportunities", "opportunities?view=check", "opportunities?view=expired", "reports", "agents", "agents?tab=history", "agents?tab=changes", "agents?tab=settings"];
const opportunities = agentFiles["opportunities.json"] as { items: { id: string; tier: string; gates: string[]; factors: { id: string; weight: number; earned: number | null }[] }[] };
const runs = agentFiles["runs.json"] as { runs: Record<string, unknown>[] };

for (const language of ["en", "he"]) {
  test(`shows what the agents published without overflow or raw codes, in ${language}`, async ({ page }) => {
    await agents(page);
    await page.addInitScript((l) => localStorage.setItem("nt.language", JSON.stringify(l)), language);
    for (const path of NEW) {
      await page.goto(`#/${path}`);
      await expect(page.locator("#main h1")).toBeVisible();
      await expect(page.locator("#main")).not.toContainText(/not_investigated|international_unconfirmed|supplier_un|needs_verification|undefined|NaN|→/);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
    }
  });
}

test("keeps unverified leads apart from verified opportunities, and explains both", async ({ page }) => {
  const [first, ...rest] = structuredClone(opportunities.items);
  const leads = rest.filter((item) => item.tier === "needs_verification" || item.tier === "expired");
  await agents(page, { "opportunities.json": { ...opportunities, items: [{ ...first, tier: "hot", gates: [] }, ...leads] } });
  await page.goto("#/opportunities");
  await expect(page.locator(".opportunity")).toHaveCount(1);
  await expect(page.locator(".opportunity")).toContainText("Why it is here");
  await page.locator(".opportunity summary").first().click();
  await expect(page.locator(".factors li").first()).toBeVisible();
  await page.getByRole("link", { name: "Needs verification" }).first().click();
  await expect(page.locator(".notice")).toContainText("not confirmed offers");
  await expect(page.locator(".opportunity")).toHaveCount(rest.filter((i) => i.tier === "needs_verification").length);
  await expect(page.locator(".opportunity .warn").first()).toBeVisible();
});

test("opens one opportunity from a report", async ({ page }) => {
  const [day] = Object.keys(agentFiles).filter((name) => /^reports\/\d/.test(name));
  const report = agentFiles[day!] as { sections: Record<string, { opportunity: string | null }[]> };
  const listed = Object.values(report.sections).flat().map((entry) => entry.opportunity);
  const item = opportunities.items.find((i) => listed.includes(i.id))!;
  await agents(page);
  await page.goto(`#/opportunities?id=${encodeURIComponent(item.id)}`);
  await expect(page.locator(".found-one .opportunity")).toHaveCount(1);
  await page.goto("#/reports");
  await page.getByRole("link", { name: "Score and reasons" }).last().click();
  await expect(page.locator(".found-one .opportunity, .notice").first()).toBeVisible();
  await page.goto("#/opportunities?id=offer%3Agone%2Fnt-01-en%2Fbooster_box");
  await expect(page.locator(".notice")).toContainText("left the ranking");
});

test("says there is nothing yet instead of showing samples", async ({ page }) => {
  for (const [path, text] of [["opportunities", "not published a ranking"], ["reports", "No report yet"], ["agents", "No run has been recorded"]]) {
    await page.goto(`#/${path}`);
    await expect(page.locator(".empty")).toContainText(text!);
  }
});

test("shows real runs with their failures, and never calls a stopped agent running", async ({ page }) => {
  const failed = { ...runs.runs[0], id: "x", status: "failed", errors: [{ source: "Bandai news", message: "HTTP 503", url: null }] };
  await agents(page, { "runs.json": { ...runs, runs: [{ ...failed, started_at: "2026-12-24T08:50:00Z", finished_at: "2026-12-24T08:51:00Z" }] } });
  await page.goto("#/agents");
  await expect(page.locator(".agent").first()).toContainText("The last run failed");
  await expect(page.locator(".agent").last()).toContainText("Has not run yet");
  await page.goto("#/agents?tab=history");
  await page.locator(".run-errors summary").click();
  await expect(page.locator(".run-errors")).toContainText("HTTP 503");
});

test("tries out weights, refuses mistakes and hands over the settings file", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => undefined);
  await agents(page);
  await page.goto("#/agents?tab=settings");
  const copy = page.locator("[data-copy-settings]");
  await expect(copy).toBeDisabled();
  await page.locator('[name="weight.quantity"]').fill("90");
  await expect(page.locator("[data-preview]")).toContainText("was");
  await expect(copy).toBeEnabled();
  await page.locator('[name="weight.quantity"]').fill("900");
  await expect(page.locator("[data-apply]")).toContainText("Please correct");
  await expect(copy).toBeDisabled();
  await page.locator('[name="weight.quantity"]').fill("90");
  await page.reload();
  await expect(page.locator('[name="weight.quantity"]')).toHaveValue("90");
  await page.locator("[data-discard]").click();
  await expect(page.locator('[name="weight.quantity"]')).toHaveValue("5");
});
