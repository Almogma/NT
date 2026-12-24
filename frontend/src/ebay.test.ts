import { afterEach, expect, test, vi } from "vitest";
import { EBAY_MAX_AGE, EBAY_PROBLEMS, ebayView, fetchEbay, type Ebay, type EbayListing } from "./ebay";
import { messages } from "./messages";

const at = "2026-12-24T10:00:00Z";
const now = Date.parse(at);
const item = { id: "1", url: "https://www.ebay.com/itm/1" } as EbayListing;
const file: Ebay = { version: 1, read_at: at, attempted_at: at, problem: null, items: [item] };

test("listings are hidden once they are six hours old, whatever the file says", () => {
  expect(ebayView(file, now + EBAY_MAX_AGE)).toMatchObject({ state: "shown", readAt: at, items: [item] });
  expect(ebayView(file, now + EBAY_MAX_AGE + 1)).toEqual({ state: "problem", problem: "old" });
});

test("a missing connection is not shown as an empty result", () => {
  expect(ebayView(null)).toEqual({ state: "not_connected" });
  expect(ebayView({ ...file, read_at: null, items: [], problem: "not_approved" }, now)).toEqual({ state: "problem", problem: "not_approved" });
});

test("an unsafe address is left out", () => {
  expect(ebayView({ ...file, items: [{ ...item, url: "javascript:alert(1)" }] }, now)).toMatchObject({ items: [] });
});

test("every problem has a text", () => {
  expect([...EBAY_PROBLEMS, "old"].filter((p) => !(`ebay.problem.${p}` in messages))).toEqual([]);
});

afterEach(() => vi.unstubAllGlobals());

test("the listings are read from the release, and none means not connected", async () => {
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ body: JSON.stringify(file) })));
  expect(await fetchEbay()).toEqual(file);
  vi.stubGlobal("fetch", async () => new Response("{}", { status: 404 }));
  expect(await fetchEbay()).toBeNull();
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ body: "" })));
  expect(await fetchEbay()).toBeNull();
});
