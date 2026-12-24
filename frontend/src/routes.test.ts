import { describe, expect, it } from "vitest";
import { forwarders, suppliers } from "./data";
import { routes as words } from "./messages/routes";
import type { Rates } from "./money";
import { compareRoutes, COST_PARTS, plansOf, routeCost, warehousesOf, type CostPartKey, type Purchase, type Route, type RouteCost, type RouteOptions } from "./routes";

const rates: Rates = { ilsPer: { ILS: 1, EUR: 4, USD: 3 }, date: "2026-12-24", source: "test" };
const usd = (amount: number) => ({ amount, currency: "USD" });
const quote = (amount: number) => ({ price: usd(amount), source: null });
const shop = (id: string, boxes: number, price: number, more: Partial<Purchase> = {}): Purchase => ({
  id, supplier: null, parcels: 1, domesticShipping: quote(10), directShipping: quote(40),
  lines: [{ label: "box", quantity: boxes, price: usd(price), product: "nt-01-en", unit: "booster_box" }],
  ...more,
});
const options: RouteOptions = { purpose: "personal", insured: false, carrier: "dhl", storageDays: 10, paymentFeePercent: 0, conversionFeePercent: 0, dutyPercent: null };
const shipmycards = forwarders.find((f) => f.id === "shipmycards")!;
const direct: Route = { id: "direct", kind: "direct" };
const through = (kind: "forwarder" | "consolidated", more: Partial<Route> = {}): Route =>
  ({ id: kind, kind, forwarder: shipmycards, plan: null, warehouse: "AZ", ...more }) as Route;
const part = (cost: RouteCost, key: CostPartKey) => cost.parts.find((p) => p.key === key)!;
const run = (purchases: Purchase[], route: Route, more: Partial<RouteOptions> = {}) => routeCost(purchases, route, { ...options, ...more }, rates)!;

describe("direct shipping", () => {
  it("adds VAT and clearance to an order under $500, with no duty", () => {
    const cost = run([shop("a", 2, 100)], direct);
    expect(part(cost, "goods").ils).toBe(600);
    expect(part(cost, "international_shipping").ils).toBe(120);
    expect(part(cost, "duty")).toMatchObject({ status: "known", ils: 0 });
    expect(part(cost, "vat").ils).toBeCloseTo(129.6);
    expect(part(cost, "clearance").ils).toBeCloseTo(71.6 + 20.5);
    expect(cost.total).toBeCloseTo(600 + 120 + 129.6 + 92.1);
    expect(cost.complete).toBe(true);
    expect(cost.perBox).toBeCloseTo(cost.total / 2);
    expect(cost.perCase).toBeCloseTo((cost.total / 2) * 12);
  });

  it("frees an order of $75 from tax, and not a cent more", () => {
    expect(part(run([shop("a", 1, 75)], direct), "vat")).toMatchObject({ status: "known", ils: 0 });
    expect(part(run([shop("a", 1, 50)], direct), "clearance")).toMatchObject({ status: "known", ils: 0 });
    expect(part(run([shop("a", 1, 75)], direct), "clearance")).toMatchObject({ status: "assumed", ils: 20.5, reasons: ["fee_unclear"] });
    expect(part(run([shop("a", 1, 75.01)], direct), "vat").ils).toBeGreaterThan(0);
  });

  it("gives goods for resale no exemption", () => {
    const cost = run([shop("a", 1, 75)], direct, { purpose: "resale" });
    expect(part(cost, "vat").ils).toBeGreaterThan(0);
    expect(cost.missing).toEqual(["duty", "vat", "clearance"]);
    expect(cost.warnings).toContain("commercial_rules");
  });

  it("does not guess the duty above $500, and takes the user's own rate", () => {
    expect(part(run([shop("a", 6, 100)], direct), "duty")).toMatchObject({ status: "missing", ils: null, reasons: ["duty_unverified"] });
    expect(part(run([shop("a", 6, 100)], direct, { dutyPercent: 10 }), "duty").ils).toBeCloseTo((1800 + 120) * 0.1);
  });

  it("clears each shop's order by itself", () => {
    const cost = run([shop("a", 1, 70), shop("b", 1, 70)], direct);
    expect(cost.shipments).toBe(2);
    expect(part(cost, "vat").ils).toBe(0);
  });

  it("uses a shop's published rate as an assumption, with its source", () => {
    const seller = suppliers.find((s) => s.shipping.israel_rate)!;
    const found = part(run([shop("a", 1, 100, { supplier: seller.id, directShipping: null })], direct), "international_shipping");
    expect(found.status).toBe("assumed");
    expect(found.sources[0]!.url).toBe(seller.shipping.israel_rate!.source.url);
  });
});

describe("a forwarder", () => {
  it("charges ShipMyCards' published fees by the parcel, box and shipment", () => {
    const cost = run([shop("a", 2, 100)], through("forwarder"));
    expect(part(cost, "forwarding").ils).toBeCloseTo((2 + 2 * 5 + 3) * 3);
    expect(part(cost, "forwarding").reasons).toEqual(["fee_unclear"]);
    expect(part(cost, "forwarding").sources.length).toBe(2);
    expect(cost.warnings).toContain("israel_unconfirmed");
  });

  it("charges a case by the case", () => {
    const cases = shop("a", 1, 100, { lines: [{ label: "case", quantity: 1, price: usd(1200), product: "nt-01-en", unit: "booster_case" }] });
    const cost = run([cases], through("forwarder"));
    expect(part(cost, "forwarding")).toMatchObject({ status: "known", ils: (2 + 20 + 3) * 3 });
    expect(cost.boxes).toBe(12);
  });

  it("reports postage as missing and marks every amount built on it as too low", () => {
    const cost = run([shop("a", 2, 100)], through("forwarder"), { paymentFeePercent: 3 });
    expect(part(cost, "international_shipping")).toMatchObject({ status: "missing", ils: null });
    expect(part(cost, "vat")).toMatchObject({ status: "missing" });
    expect(part(cost, "vat").reasons).toContain("base_incomplete");
    expect(part(cost, "payment_fee").status).toBe("missing");
    expect(cost.complete).toBe(false);
  });

  it("says what is missing when an item has no published fee", () => {
    const deck = shop("a", 1, 20, { lines: [{ label: "deck", quantity: 1, price: usd(20), product: "st-01-en", unit: "starter_deck" }] });
    const cost = run([deck], through("forwarder"));
    expect(part(cost, "forwarding")).toMatchObject({ status: "missing", ils: 15 });
    expect(cost.perBox).toBeNull();
  });

  it("insures by each started $100, up to the limit", () => {
    expect(part(run([shop("a", 1, 101)], through("forwarder"), { insured: true }), "insurance").ils).toBeCloseTo(2 * 1.5 * 3);
    const over = run([shop("a", 60, 100)], through("forwarder"), { insured: true });
    expect(part(over, "insurance").ils).toBeCloseTo(50 * 1.5 * 3);
    expect(over.warnings).toContain("insurance_over_limit");
  });

  it("does not price storage beyond the free days", () => {
    expect(part(run([shop("a", 1, 100)], through("forwarder")), "warehouse")).toMatchObject({ status: "known", ils: 0 });
    expect(part(run([shop("a", 1, 100)], through("forwarder"), { storageDays: null }), "warehouse").status).toBe("assumed");
    expect(part(run([shop("a", 1, 100)], through("forwarder"), { storageDays: 91 }), "warehouse").status).toBe("missing");
  });

  it("offers the plans and warehouses its fees depend on", () => {
    expect(warehousesOf(shipmycards)).toEqual(["AZ", "OR"]);
    expect(plansOf(forwarders.find((f) => f.id === "shipito")!)).toEqual(["free", "premium"]);
  });
});

describe("consolidation", () => {
  const two = [shop("a", 1, 70), shop("b", 1, 70)];

  it("does not treat an unpublished fee as free", () => {
    expect(part(run(two, through("consolidated")), "consolidation")).toMatchObject({ status: "missing", reasons: ["not_published"] });
  });

  it("charges Planet Express's plan by the shipment and the package", () => {
    const planet = forwarders.find((f) => f.id === "planet-express")!;
    const cost = run(two, through("consolidated", { forwarder: planet, plan: "premium", warehouse: null } as Partial<Route>));
    expect(part(cost, "consolidation").ils).toBeCloseTo((5 + 2 * 2) * 3);
    expect(part(cost, "warehouse").ils).toBeCloseTo(10 * 3);
  });

  it("loses the exemption that two small shipments would have", () => {
    const overrides = { international_shipping: usd(50), consolidation: usd(0) };
    const apart = run(two, through("forwarder", { overrides }));
    const together = run(two, through("consolidated", { overrides }));
    expect(part(apart, "vat").ils).toBe(0);
    expect(part(together, "vat").ils).toBeCloseTo((140 + 20 + 50) * 3 * 0.18);
  });
});

describe("the user's own amounts", () => {
  it("replace a part, feed the taxes, and keep the supplier's quotation", () => {
    const cost = run([shop("a", 2, 100)], { ...direct, overrides: { international_shipping: usd(20) } });
    expect(part(cost, "international_shipping")).toMatchObject({ status: "known", ils: 60, original: { ils: 120 } });
    expect(part(cost, "vat").ils).toBeCloseTo((600 + 60) * 0.18);
  });

  it("can fill every gap", () => {
    const cost = run([shop("a", 2, 100)], through("forwarder", { overrides: { international_shipping: usd(30) } }));
    expect(cost.missing).toEqual([]);
    expect(cost.assumed).toEqual(["forwarding"]);
  });
});

describe("a comparison", () => {
  it("never calls a route with gaps the cheapest", () => {
    const found = compareRoutes([shop("a", 2, 100)], [direct, through("forwarder")], options, rates)!;
    expect(found.routes[1]!.total).toBeLessThan(found.routes[0]!.total);
    expect(found.cheapest!.route.id).toBe("direct");
  });

  it("needs an exchange rate and something to buy", () => {
    expect(routeCost([shop("a", 1, 100)], direct, options, null)).toBeNull();
    expect(routeCost([], direct, options, rates)).toBeNull();
  });

  it("returns every part, each with words in both languages", () => {
    const cost = run([shop("a", 1, 100)], direct);
    expect(cost.parts.map((p) => p.key)).toEqual([...COST_PARTS]);
    for (const p of cost.parts) for (const key of [`route.part.${p.key}`, ...p.reasons.map((r) => `route.reason.${r}`)]) expect(words).toHaveProperty([key]);
  });
});
