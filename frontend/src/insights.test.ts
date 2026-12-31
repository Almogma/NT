import { expect, it } from "vitest";
import type { Change } from "./agent";
import { days, median, money, myNumbers, payments, sumsOf } from "./insights";
import { newDeal, type Deal } from "./mine";

const change = (over: Partial<Change>): Change => ({ id: "x", at: "2026-12-22T10:00:00Z", record: "opportunity", ref: "r", field: "added", before: null, after: null, before_he: null, after_he: null, title: { en: "", he: "" }, url: "", supplier: null, product: null, evidence: null, importance: "low", price: null, ...over });
const deal = (over: Partial<Deal>): Deal => ({ ...newDeal(), ...over });

it("finds the middle, and none of nothing", () => {
  expect(median([9, 1, 5])).toBe(5);
  expect(median([1, 3])).toBe(2);
  expect(median([])).toBeNull();
});

it("keeps quiet days, and starts where the record starts", () => {
  const all = days([change({}), change({ at: "2026-12-24T01:00:00Z", field: "state", before: "sold_out", after: "in_stock" })], "2026-12-24");
  expect(all.map((d) => [d.on, d.opportunities, d.restocks])).toEqual([["2026-12-22", 1, 0], ["2026-12-23", 0, 0], ["2026-12-24", 0, 1]]);
  expect(days([], "2026-12-24")).toEqual([]);
});

it("calls a pre-order opening after an announcement new, not a restock", () => {
  expect(days([change({ field: "state", before: "announced", after: "preorder" })], "2026-12-22")[0]!.restocks).toBe(0);
  expect(days([change({ field: "state", before: "sold_out", after: "preorder" })], "2026-12-22")[0]!.restocks).toBe(0);
  expect(days([change({ field: "state", before: "preorder", after: "announced" })], "2026-12-22")[0]!.closed).toBe(1);
});

it("reads answers and allocations from the deals", () => {
  const found = myNumbers([deal({ stage: "discovered", quantity: 9 }), deal({ stage: "contacted", quantity: 5 }), deal({ stage: "allocation_confirmed", quantity: 4, allocated: 3 })]);
  expect(found).toMatchObject({ asked: 2, answered: 1, requested: 9, confirmed: 3, pending: 5, short: 1 });
});

it("never adds currencies together, and counts only confirmed deals as committed", () => {
  const all = [deal({ stage: "deposit_paid", quantity: 2, unitPrice: 100, deposit: 50, currency: "EUR" }), deal({ stage: "deposit_paid", quantity: 1, unitPrice: 30000, currency: "JPY" }), deal({ stage: "negotiating", quantity: 5, unitPrice: 999, currency: "EUR" }), deal({ stage: "allocation_confirmed", currency: "USD" })];
  expect(money(all)).toEqual({ rows: [{ currency: "EUR", total: 200, paid: 50, due: 150, deposits: 50 }, { currency: "JPY", total: 30000, paid: 0, due: 30000, deposits: 0 }], unpriced: 1 });
  expect(payments([deal({ currency: "EUR", payments: [{ id: "a", due: "2027-02-01", amount: 10, paid: false }, { id: "b", due: "2027-01-01", amount: 7, paid: false }, { id: "c", due: "2027-01-05", amount: 9, paid: true }] })])).toEqual([{ month: "2027-01", currency: "EUR", amount: 7 }, { month: "2027-02", currency: "EUR", amount: 10 }]);
});

it("counts a store as waiting until it answers", () => {
  const found = myNumbers([deal({ stage: "contacted" }), deal({ stage: "awaiting_response" }), deal({ stage: "quote_received" }), deal({ stage: "ordered" })]);
  expect([found.asked, found.answered, found.waiting.length]).toEqual([4, 2, 2]);
});

it("never takes one store's overpayment off what is owed to another", () => {
  const all = [deal({ quantity: 1, unitPrice: 100 }), deal({ quantity: 1, unitPrice: null }), deal({ quantity: 1, unitPrice: 100, paid: 400 })];
  expect(sumsOf(all)).toEqual([{ currency: all[0]!.currency, total: 200, paid: 400, due: 100, over: 300 }]);
});
