import { expect, test } from "vitest";
import sample from "./samples/sites.json";
import { messages } from "./messages";
import { CONDITIONS, EXTRAS, isListed, SITE_CHECKS, type Sites } from "./sites";

const sites = sample as Sites;
const then = Date.parse(sites.generated_at);

test("every condition, check and result has a text in both languages", () => {
  const keys = [
    ...CONDITIONS.map((k) => `listing.${k}`),
    ...EXTRAS.map((k) => `listing.${k}`),
    ...SITE_CHECKS.map((k) => `sitecheck.${k}`),
    ...["passed", "failed", "unknown"].map((k) => `siteresult.${k}`),
  ];
  expect(keys.filter((key) => !(key in messages))).toEqual([]);
});

test("the published file has the shape the page expects", () => {
  for (const site of Object.values(sites.suppliers)) {
    expect(site.conditions.map((c) => c.id)).toEqual([...CONDITIONS]);
    expect(site.checks.every((c) => SITE_CHECKS.includes(c.id) && c.text && c.text_he)).toBe(true);
    expect(site.listed).toBe([...site.conditions, ...site.extra!].every((c) => c.result === "passed"));
  }
});

test("a store is listed only by a recent file that says so", () => {
  expect(isListed(sites, "jumpichiban", then)).toBe(true);
  expect(isListed(sites, "nin-nin-game", then)).toBe(false);
  expect(isListed(sites, "no-such-store", then)).toBe(false);
  expect(isListed(null, "jumpichiban", then)).toBe(false);
  expect(isListed(sites, "jumpichiban", then + 4 * 86_400_000)).toBe(false);
});
