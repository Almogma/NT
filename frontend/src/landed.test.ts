import { describe, expect, it } from "vitest";
import { addDays, daysBetween, today } from "./dates";
import { disputeWindow, landedCost, type Scenario } from "./landed";
import { convert, parseRates, type Rates } from "./money";

const rates: Rates = { ilsPer: { ILS: 1, EUR: 4, USD: 3 }, date: "2026-12-23", source: "test" };
const scenario: Scenario = {
  lines: [
    { label: "box", quantity: 12, price: { amount: 100, currency: "EUR" } },
    { label: "deck", quantity: 2, price: { amount: 50, currency: "USD" } },
  ],
  shipping: { amount: 25, currency: "EUR" },
  paymentFeePercent: 2,
  conversionFeePercent: 1,
  dutyPercent: 10,
  vatPercent: 18,
};

describe("landed cost", () => {
  it("adds fees on what is paid, and VAT on goods, shipping and duty", () => {
    const cost = landedCost(scenario, rates)!;
    expect(cost.goods).toBe(5100);
    expect(cost.shipping).toBe(100);
    expect(cost.fees).toBeCloseTo(156);
    expect(cost.duty).toBeCloseTo(520);
    expect(cost.vat).toBeCloseTo(1029.6);
    expect(cost.total).toBeCloseTo(6905.6);
    expect(cost.missing).toEqual([]);
  });

  it("names unknown parts instead of counting them as zero", () => {
    const cost = landedCost({ ...scenario, shipping: null, dutyPercent: null }, rates)!;
    expect(cost.duty).toBeNull();
    expect(cost.missing).toEqual(["shipping", "customs duty"]);
  });

  it("treats a stated zero as known", () => {
    expect(landedCost({ ...scenario, dutyPercent: 0 }, rates)!.missing).toEqual([]);
  });

  it("reports shipping as missing when its currency has no rate", () => {
    const cost = landedCost({ ...scenario, shipping: { amount: 1, currency: "THB" } }, rates)!;
    expect(cost.missing).toEqual(["shipping"]);
  });

  it("gives no total without an exchange rate", () => {
    expect(landedCost(scenario, null)).toBeNull();
  });
});

describe("PayPal dispute window", () => {
  it("closes before launch for a payment made on 23 December 2026", () => {
    expect(disputeWindow("2026-12-23", "2027-06-25")).toEqual({ endsOn: "2027-06-21", spareDays: -4 });
  });
});

describe("rates", () => {
  it("inverts the feed, which quotes foreign currency per shekel", () => {
    const parsed = parseRates([
      { date: "2026-12-22", quote: "USD", rate: 0.25 },
      { date: "2026-12-23", quote: "EUR", rate: 0.2 },
    ]);
    expect(parsed.ilsPer).toMatchObject({ ILS: 1, USD: 4, EUR: 5 });
    expect(parsed.date).toBe("2026-12-23");
    expect(convert({ amount: 10, currency: "EUR" }, "USD", parsed)).toBe(12.5);
  });

  it("rejects an empty answer", () => {
    expect(() => parseRates([])).toThrow();
  });
});

describe("dates", () => {
  it("counts across a daylight saving change", () => {
    expect(daysBetween("2027-03-25", "2027-03-27")).toBe(2);
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
  });
  it("uses the local calendar day", () => {
    expect(today(new Date(2026, 11, 23, 0, 30))).toBe("2026-12-23");
  });
});
