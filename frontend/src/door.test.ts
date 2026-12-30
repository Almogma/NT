import { describe, expect, it } from "vitest";
import { toDoor, type DoorOffer } from "./door";
import type { Rates } from "./exchange";

const rates: Rates = { ilsPer: { ILS: 1, EUR: 4, USD: 3 }, date: "2026-12-30", source: "test" };
const from = { url: "https://shop.example/shipping", checked_at: "2026-12-30T10:00:00Z", kind: "retailer_page" as const };
const free = (to: "US" | "NL" | "IL", over: number, currency = "USD") => ({ ...from, to, price: null, from: { amount: over, currency }, up_to: null, up_to_kg: null });
const flat = (to: "US" | "NL" | "IL", amount: number, currency = "EUR") => ({ ...from, to, price: { amount, currency }, from: null, up_to: null, up_to_kg: null });
const box = { language: "en" as const, units: [{ kind: "booster_box", contains: "booster_pack", quantity: 24 }, { kind: "booster_case", contains: "booster_box", quantity: 12 }] };
const blister = { language: "fr" as const, units: [{ kind: "blister_case", contains: "blister", quantity: 24 }] };
const offer = (more: Partial<DoorOffer>, shop: Partial<DoorOffer["shop"]> = {}): DoorOffer => ({
  price: { amount: 180, currency: "EUR" }, deposit: false, unit: "blister_case", product: blister, ...more,
  shop: { country: "FR", israel: "no", america: null, netherlands: true, rates: [flat("NL", 10)], ...shop },
});

describe("the price to the door", () => {
  it("adds shipping, Redbox's price by weight, VAT and state fees", () => {
    const door = toDoor(offer({}), rates)!;
    expect(door.ways.map((w) => w.way)).toEqual(["redbox_eu"]);
    // 1.1 kg from Europe to the door is $26.40.
    const before = 720 + 40 + 26.4 * 3;
    expect(door.ways[0]!.total).toBeCloseTo(before * 1.18 + 21);
    expect(door.ways[0]!.missing).toEqual([]);
  });

  it("names a shipping price nobody published, and never counts it as nothing", () => {
    const [way] = toDoor(offer({}, { rates: [] }), rates)!.ways;
    expect(way!.missing).toEqual(["domestic_shipping"]);
  });

  it("goes only where the store delivers", () => {
    expect(toDoor(offer({}, { netherlands: false, america: false }), rates)).toMatchObject({ ways: [], closed: true });
    expect(toDoor(offer({}, { netherlands: null, america: false }), rates)).toMatchObject({ ways: [], closed: false });
  });

  it("puts a complete way before one with gaps, and says when ShipMyCards would win", () => {
    const door = toDoor(offer({ price: { amount: 100, currency: "USD" }, unit: "booster_box", product: box }, { country: "US", america: true, netherlands: false, rates: [free("US", 75)] }), rates)!;
    expect(door.ways.map((w) => w.way)).toEqual(["redbox_us", "shipmycards"]);
    expect(door.ways[1]!.missing).toEqual(["international_shipping"]);
    const [redbox, cards] = door.ways;
    expect(door.postage_below).toBeCloseTo((redbox!.total - cards!.total) / 1.18);
  });

  it("chooses direct shipping when it is cheaper", () => {
    const shop = { israel: "confirmed" as const, rates: [flat("NL", 10), flat("IL", 12)] };
    expect(toDoor(offer({}, shop), rates)!.ways[0]!.way).toBe("direct");
  });

  it("takes no import tax on goods bought in Israel", () => {
    const door = toDoor(offer({ price: { amount: 500, currency: "ILS" }, unit: "booster_box", product: box }, { country: "IL", israel: "confirmed", netherlands: null, rates: [flat("IL", 35, "ILS")] }), rates)!;
    expect(door.ways[0]).toMatchObject({ way: "direct", total: 535, missing: [] });
  });

  it("says that the duty above $500 is not known", () => {
    const door = toDoor(offer({ price: { amount: 2000, currency: "EUR" }, unit: "booster_case", product: box }), rates)!;
    expect(door.ways[0]!.missing).toEqual(["duty"]);
  });

  it("has no price for goods that Redbox does not carry or nobody weighed", () => {
    expect(toDoor(offer({ unit: "premium" }), rates)!.ways[0]!.missing).toEqual(["international_shipping"]);
    const heavy = { language: "en" as const, units: [{ kind: "pallet", contains: "booster_case", quantity: 3 }] };
    expect(toDoor(offer({ unit: "pallet", product: heavy }), rates)!.ways[0]!.missing).toEqual(["international_shipping"]);
  });

  it("does not work with a deposit or an unknown currency", () => {
    expect(toDoor(offer({ deposit: true }), rates)).toBeNull();
    expect(toDoor(offer({ price: { amount: 5, currency: "XYZ" } }), rates)).toBeNull();
  });
});
