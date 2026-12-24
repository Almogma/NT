import { expect, it, test, vi } from "vitest";
import type { Offer, Product } from "./data";
import { checkOffer, findingText, identify, packaging, validBarcode, type ListingText } from "./identity";
import { messages } from "./messages";
import { premium, estimatedPremium } from "./msrp";
import sample from "./samples/identity_cases.json";

// A fixed catalogue, so that new research cannot fail these tests.
vi.mock("../../data/products.json", async () => ({ default: (await import("./samples/identity_cases.json")).default.products }));

const catalogue = sample.products as Product[];
const told = (found: { id: string; value: string | null }[]) => found.map((f) => f.id + (f.value ? `:${f.value}` : ""));

test.each(sample.cases)("$name", ({ listing, expected }) => {
  const found = identify(listing as ListingText);
  expect({ ...found, reasons: told(found.reasons), warnings: told(found.warnings) }).toEqual(expected);
});

it("has a sentence in both languages for every finding", () => {
  for (const { listing } of sample.cases) {
    const found = identify(listing as ListingText);
    for (const finding of [...found.reasons, ...found.warnings]) {
      expect(messages).toHaveProperty([`identity.${finding.id}`]);
      expect(findingText(finding)).not.toMatch(/[{}]|undefined/);
    }
  }
  expect(findingText({ id: "packaging_mismatch", value: "10/12" })).toContain("10");
});

const offer = (over: Partial<Offer>): Offer => ({
  supplier: "shop", product: "nt-01-en", unit: "booster_box", price: { amount: 100, currency: "USD" }, state: "preorder", quantity: null,
  max_per_customer: null, note: null, url: "https://shop.example/x", checked_at: "2026-12-24T06:00:00Z", status: "unverified", ...over,
});
it("checks a shop's title against the record", () => {
  expect(checkOffer(offer({}))).toBeNull();
  expect(checkOffer(offer({ title: "NARUTO CG NT-01 ENTER: NARUTO UZUMAKI BOOSTER" }))).toMatchObject({ confidence: "certain", comparable: true });
  const wrong = checkOffer(offer({ title: "Naruto Card Game NT-01 Booster Box Japanese" }))!;
  expect([told(wrong.warnings), wrong.comparable]).toEqual([["product_mismatch:nt-01-ja"], false]);
});

it("lists the packages, with null where no source states the size", () => {
  const sizes = (id: string) => packaging(catalogue.find((p) => p.id === id)!).map((u) => [u.kind, u.packed?.quantity ?? null]);
  expect(sizes("nt-01-ja")).toEqual([["booster_pack", null], ["booster_box", 24], ["booster_case", 12]]);
  expect(sizes("st-02-ja")).toEqual([["starter_deck", null], ["starter_display", null], ["starter_case", null]]);
  expect(sizes("pcc-00-en")).toEqual([["premium", null]]);
});

it("checks the last digit of a barcode", () => {
  expect(["810233920491", "4582770182514", "810233920490", "123"].map(validBarcode)).toEqual([true, true, false, false]);
});

it.each(["deposit", "interest"] as const)("never measures a price of the kind %s", (price_kind) => {
  const listing = { product: "nt-01-en", unit: "booster_box", price: { amount: 100, currency: "USD" }, country: "US", price_kind };
  expect(premium(listing)).toEqual({ band: "unavailable", reason: "not_full_price" });
  expect(estimatedPremium(listing)).toBeNull();
});
