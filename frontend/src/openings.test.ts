import { expect, test } from "vitest";
import { hoursFor, openingHours, type ShopHours } from "./openings";

const shop = (over: Partial<ShopHours> = {}): ShopHours => ({ zone: "America/New_York", days: 6, opened: 1, window: { start: 22, hours: 4, inside: 6 }, openings: [], ...over });
const winter = Date.parse("2026-12-30T11:20:00Z");

test("a store's hours are told on the reader's clock, in summer and in winter", () => {
  expect(hoursFor(shop(), winter, "Asia/Jerusalem")).toEqual({ from: "05:00", to: "09:00" });
  // Late March: America has moved its clock already, and Israel has not.
  expect(hoursFor(shop(), Date.parse("2027-03-20T11:20:00Z"), "Asia/Jerusalem")).toEqual({ from: "04:00", to: "08:00" });
  expect(hoursFor(shop({ window: null }), winter)).toBeNull();
});

test("a store says how much is missing before it says hours", () => {
  const told = (over: Partial<ShopHours>) => String(openingHours({ version: 1, needed: 5, shops: { x: shop(over) } }, "x"));
  expect(told({})).toContain("6 of the 6 days");
  expect(told({ window: null, days: 3 })).toContain("Days known so far: 3. Days needed: 5");
  expect(told({ window: null })).toContain("No hours stand out");
  expect(openingHours(null, "x")).toBe(false);
  expect(openingHours({ version: 1, needed: 5, shops: {} }, "x")).toBe(false);
});
