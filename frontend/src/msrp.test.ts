import { describe, expect, it, vi } from "vitest";
import sample from "./samples/premium_cases.json";
import { productById } from "./data";
import type { Rates } from "./money";
import {
  applyOfficialReadings, badge, BANDS, estimate, estimatedPremium, byPremium, classify, equivalents, market, msrpRecords, msrpSteps, premium, premiumByLanguage, premiumHistory,
  reference, validBands, withinPremium, type MsrpRecord, type OfferLike, type OfficialReading, type Premium, type SellerOffer,
} from "./msrp";

// A fixed catalogue, so that new research cannot fail these tests.
vi.mock("../../data/products.json", async () => ({ default: (await import("./samples/msrp_catalogue.json")).default.products }));
vi.mock("../../data/msrp.json", async () => ({ default: (await import("./samples/msrp_catalogue.json")).default.msrp }));
vi.mock("../../data/estimates.json", async () => ({ default: (await import("./samples/msrp_catalogue.json")).default.estimates }));

const rates: Rates = {
  ilsPer: { ILS: 1, ...Object.fromEntries(Object.entries(sample.rates).map(([code, per]) => [code, 1 / per])) },
  date: "2026-12-23",
  source: "test",
};
const records = sample.records as MsrpRecord[];
const options = { records, rates, bands: BANDS };
const box = productById.get("nt-01-en")!;
const listing = (amount: number, currency = "USD", country: string | null = "US", unit = "booster_box"): OfferLike => ({
  product: "nt-01-en", unit, price: { amount, currency }, country,
});
const measured = (offer: OfferLike, more = {}) => premium(offer, { ...options, ...more }) as Premium;

describe("premium", () => {
  it.each(sample.cases)("$name", (c) => {
    const result = premium(c, options);
    const label = badge(result);
    expect(result.band).toBe(c.band);
    expect([label.key, ..."percent" in label ? [label.percent] : "times" in label ? [label.times] : []].join(" ")).toBe(c.badge);
    if (result.band === "unavailable") {
      expect(c.percent).toBeNull();
      expect(result.reason).toBe(c.reason);
      return;
    }
    expect(result.percent).toBeCloseTo(c.percent!, 3);
    if (c.cross_region !== undefined) expect(result.cross_region).toBe(c.cross_region);
  });

  it("gives the difference in both currencies, and the date of the rate", () => {
    const result = measured(listing(120, "EUR", "ES"));
    expect(result.difference).toEqual({ offer: { amount: 24, currency: "EUR" }, msrp: { amount: 30, currency: "USD" } });
    expect(result.msrp).toEqual({ amount: 96, currency: "EUR" });
    expect(result.multiplier).toBe(1.25);
    expect(result.rate_date).toBe("2026-12-23");
    expect(measured(listing(120)).rate_date).toBeNull();
  });

  it("marks a box price worked out from a pack price, with its packaging evidence", () => {
    const { reference: from } = measured(listing(1440, "USD", "US", "booster_case"));
    expect(from).toMatchObject({ amount: 1440, basis: "calculated", published: { price: { amount: 5, currency: "USD" }, unit: "booster_pack" } });
    expect(from.packaging.map((u) => u.quantity)).toEqual([12, 24]);
    expect(reference(box, "booster_pack", "global", options)!.basis).toBe("published");
  });

  it("can refuse another region's price", () => {
    expect(premium(listing(300, "SGD", "SG"), { ...options, crossRegion: false })).toEqual({ band: "unavailable", reason: "other_region_only" });
  });

  it("flags different tax treatment, and says when it does not know", () => {
    const deck = { product: "st-01-en", unit: "starter_deck", price: { amount: 20, currency: "SGD" }, country: "SG" };
    expect(measured({ ...deck, tax_included: false }).tax_mismatch).toBe(true);
    expect(measured({ ...deck, tax_included: true }).tax_mismatch).toBe(false);
    expect(measured(deck).tax_mismatch).toBeNull();
    const set = { product: "pcc-00-ja", unit: "premium", price: { amount: 1500, currency: "JPY" }, country: "JP", tax_included: false };
    expect(measured(set)).toMatchObject({ tax_mismatch: false, tax_adjusted: true, msrp: { amount: 1500 } });
  });

  it("never measures against a price Bandai has not published", () => {
    for (const product of ["nt-01-en", "nt-01-ja", "st-01-en", "st-01-ja", "limited-set-en"]) {
      const unit = productById.get(product)!.kind;
      const result = premium({ product, unit, price: { amount: 10, currency: "USD" }, country: "US" }, { rates });
      expect(result).toEqual({ band: "unavailable", reason: "msrp_unpublished" });
    }
  });

  it("sorts unverified listings last", () => {
    const all = [premium(listing(1, "THB"), options), premium(listing(300), options), premium(listing(90), options)];
    expect(all.toSorted(byPremium).map((p) => p.band)).toEqual(["below", "very_high", "unavailable"]);
  });
});

describe("bands", () => {
  it("follow the owner's own edges", () => {
    const own = { at: 2, edges: [10, 20, 30, 40] as [number, number, number, number] };
    expect([-3, -2, 2, 10, 15, 41].map((p) => classify(p, own))).toEqual(["below", "at", "at", "light", "medium", "extreme"]);
    expect(classify(null)).toBe("unavailable");
  });
  it("must rise", () => {
    expect(validBands(BANDS)).toBe(true);
    expect(validBands({ at: 0.5, edges: [50, 25, 100, 200] })).toBe(false);
    expect(validBands({ at: 30, edges: [25, 50, 100, 200] })).toBe(false);
  });
});

it("limits: 0 means at MSRP or below, and an unknown premium never passes", () => {
  expect([withinPremium(24.9, 25, 0.5), withinPremium(25, 25, 0.5), withinPremium(0.4, 0, 0.5), withinPremium(0, -0.5, 0.5), withinPremium(null, 999, 0.5)])
    .toEqual([true, false, true, false, false]);
});

it("splits a case into boxes and packs only when the packaging is confirmed", () => {
  expect(equivalents(box, "booster_case", { amount: 1440, currency: "EUR" })).toEqual({
    per_pack: { amount: 5, currency: "EUR" }, per_box: { amount: 120, currency: "EUR" }, per_case: { amount: 1440, currency: "EUR" },
  });
  expect(equivalents(productById.get("nt-01-ja")!, "booster_box", { amount: 9000, currency: "JPY" })).toEqual({
    per_pack: null, per_box: { amount: 9000, currency: "JPY" }, per_case: null,
  });
});

describe("history", () => {
  const points = [
    { at: "2026-12-03T00:00:00Z", price_minor: null, currency: null },
    { at: "2026-12-01T00:00:00Z", price_minor: 18000, currency: "USD" },
    { at: "2026-12-04T00:00:00Z", price_minor: 9600, currency: "EUR" },
  ];
  it("weighs each price by how long it stood, and leaves gaps empty", () => {
    const history = premiumHistory(points, { amount: 120, currency: "USD" }, { until: "2026-12-05T00:00:00Z", table: rates });
    expect(history.points.map((p) => p.percent)).toEqual([50, null, 0]);
    expect(history).toMatchObject({ currency: "USD", msrp: 120, lowest: 120, highest: 180, average: 160 });
    expect(history.average_percent).toBeCloseTo(33.3333, 3);
  });
  it("still shows prices without an official one", () => {
    const history = premiumHistory(points, null, { table: rates });
    expect(history).toMatchObject({ msrp: null, average_percent: null, highest: 180 });
  });
});

describe("market", () => {
  const seller = (name: string, offer: OfferLike): SellerOffer => ({ ...offer, seller: name });
  const all = [
    seller("a", listing(150)),
    seller("a", listing(1440, "USD", "US", "booster_case")),
    seller("b", listing(192, "EUR", "ES")),
    seller("c", { ...listing(1), price: null }),
  ];
  it("counts each seller once, at its cheapest", () => {
    const now = market(all, box, "booster_box", "USD", options);
    expect(now).toMatchObject({ sellers: 2, average: 180, average_percent: 50 });
    expect([now.lowest!.offer.seller, now.highest!.offer.seller]).toEqual(["a", "b"]);
    expect(now.by_country).toEqual([
      { country: "US", sellers: 1, average: 120, average_percent: 0 },
      { country: "ES", sellers: 1, average: 240, average_percent: 100 },
    ]);
  });
  it("keeps the editions apart", () => {
    const ja = { product: "nt-01-ja", unit: "booster_pack", price: { amount: 330, currency: "JPY" }, country: "JP" };
    expect(premiumByLanguage([...all, ja], options)).toEqual({ en: { listings: 3, average_percent: (25 + 0 + 100) / 3 }, ja: { listings: 1, average_percent: 50 } });
  });
});

describe("a new official price", () => {
  const reading = (minor: number, day: string, unit: string | null = "booster_pack"): OfficialReading => ({
    product: "nt-01-en", region: "global", unit, amount_minor: minor, currency: "USD", tax_included: null,
    url: "https://www.naruto-cardgame.com/en/products/boosters/nt01.php", first_seen_at: `${day}T00:00:00Z`, checked_at: `${day}T00:00:00Z`,
  });
  it("replaces coming soon, keeps the old price, and answers for a past date", () => {
    const own = structuredClone(msrpRecords);
    applyOfficialReadings([reading(499, "2027-02-01", null)], own);
    expect(reference(box, "booster_box", "global", { records: own })).toBeNull();
    applyOfficialReadings([reading(499, "2027-02-01")], own);
    expect(own).toHaveLength(msrpRecords.length);
    expect(reference(box, "booster_box", "global", { records: own })).toMatchObject({ amount: 119.76, basis: "calculated" });
    applyOfficialReadings([reading(599, "2027-03-01"), reading(499, "2027-02-15")], own);
    const at = (day: string) => reference(box, "booster_pack", "global", { records: own, at: `${day}T12:00:00Z` })?.amount ?? null;
    expect([at("2027-01-01"), at("2027-02-10"), at("2027-03-02")]).toEqual([null, 4.99, 5.99]);
  });

  const past = (minor: number, day: string) => ({ ...reading(minor, day) });
  it("keeps prices replaced while the page was closed, and gives the same result when applied again", () => {
    const own = structuredClone(msrpRecords);
    const latest = { ...reading(600, "2027-04-01"), history: [past(500, "2027-02-01"), past(550, "2027-03-01")] };
    applyOfficialReadings([latest], own);
    const once = structuredClone(own);
    applyOfficialReadings([latest], own);
    expect(own).toEqual(once);
    expect(msrpSteps(box, "booster_box", "global", own).map((s) => [s.from?.slice(0, 10) ?? null, s.reference.amount])).toEqual([
      [null, 120], ["2027-03-01", 132], ["2027-04-01", 144],
    ]);
  });

  it("measures each moment against the price in force", () => {
    const own = structuredClone(msrpRecords);
    applyOfficialReadings([{ ...reading(600, "2027-04-01"), history: [past(500, "2027-02-01")] }], own);
    const asked = [{ at: "2027-01-01T00:00:00Z", price_minor: 18000, currency: "USD" }];
    const history = premiumHistory(asked, msrpSteps(box, "booster_box", "global", own), { table: rates, until: "2027-06-30T00:00:00Z" });
    expect(history.points.map((p) => [p.at.slice(0, 10), p.amount, p.percent])).toEqual([["2027-01-01", 180, 50], ["2027-04-01", 180, 25]]);
    expect(history.average_percent).toBeCloseTo(37.5, 6);
    expect(history).toMatchObject({ msrp: 144, average: 180, msrp_line: [{ from: null, amount: 120 }, { from: "2027-04-01T00:00:00Z", amount: 144 }] });
  });
});

describe("the estimate that stands in for a missing official price", () => {
  it.each([
    ["nt-01-en", "booster_pack", 4.82], ["nt-01-en", "booster_box", 115.64], ["nt-01-en", "booster_case", 1387.73],
    ["nt-01-ja", "booster_pack", 228], ["st-02-en", "starter_deck", 13.79], ["st-01-ja", "starter_deck", 1139],
    ["nt-01-ja", "booster_box", null], ["st-01-en", "starter_display", null], ["dp-01-en", "double_pack", null], ["pcc-00-en", "premium", null],
  ])("%s %s", (product, unit, amount) => {
    expect(estimate(productById.get(product)!, unit)?.amount ?? null).toBe(amount);
  });

  it("measures a listing without touching the official premium", () => {
    const now = { rates, bands: BANDS };
    const over = estimatedPremium(listing(231.28), now)!;
    expect(over).toMatchObject({ band: "high", percent: 100, estimate: { kind: "estimate" }, difference: { offer: { amount: 115.64, currency: "USD" } } });
    expect(over).not.toHaveProperty("msrp");
    expect(over).not.toHaveProperty("reference");
    expect(badge(over)).toEqual({ key: "above", percent: 100 });
    expect(premium(listing(231.28), now)).toEqual({ band: "unavailable", reason: "msrp_unpublished" });
  });

  it("ends when Bandai publishes a price", () => {
    expect(estimate(box, "booster_box", records)).toBeNull();
    expect(estimatedPremium(listing(120), options)).toBeNull();
  });
});
