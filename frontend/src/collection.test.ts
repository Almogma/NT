import { beforeEach, expect, it, vi } from "vitest";
import { gain, left, newHolding, totals, worth, type Holding } from "./collection";
import { offers } from "./data";
import { isOpen } from "./offers";

const kept = new Map<string, string>();
beforeEach(() => {
  kept.clear();
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
});
const shekels = (over: Partial<Holding> = {}) => newHolding({ currency: "ILS", unit: "nothing sells this", ...over });
const value = (amount: number, on: string, basis: "sold" | "asking" | "own" = "sold") => ({ id: on, on, amount, currency: "ILS", basis, url: "" });
const sale = (quantity: number, price: number, fees: number | null = null) => ({ id: "s", on: "2026-12-20", quantity, price, currency: "ILS", fees, note: "" });

it("takes the latest price written down, and says what kind it is", () => {
  const item = shekels({ values: [value(100, "2026-12-01"), value(140, "2026-12-20", "asking"), value(90, "2026-11-01")] });
  expect(worth(item)).toMatchObject({ unit: { amount: 140 }, basis: "asking", listings: null });
});

it("never values a single, a graded or an opened item by sealed listings", () => {
  const listed = offers.find((o) => o.price && isOpen(o) && o.unit === "booster_box")!;
  const same = { product: listed.product, unit: listed.unit };
  expect(worth(newHolding({ ...same, condition: "opened" }))).toBeNull();
  expect(worth(newHolding({ ...same, form: "single" }))).toBeNull();
  expect(worth(newHolding({ ...same, form: "graded" }))).toBeNull();
});

it("leaves unknown costs and values out of the sums and counts them", () => {
  const all = [
    shekels({ quantity: 3, cost: 100, values: [value(150, "2026-12-20")], sales: [sale(1, 200)] }),
    shekels({ quantity: 1, cost: 50 }),
    shekels({ quantity: 2, values: [value(10, "2026-12-20")] }),
  ];
  expect(totals(all, "ILS")).toEqual({ units: 5, cost: 250, value: 320, noCost: 1, noValue: 1, comparableCost: 200, comparableValue: 300 });
});

it("counts fees and cost in what a sale left, and never goes below zero units", () => {
  const item = shekels({ quantity: 2, cost: 100, sales: [sale(2, 180, 30)] });
  expect(gain(item, item.sales[0]!, "ILS")).toBe(130);
  expect(gain(shekels({ cost: null }), sale(1, 100), "ILS")).toBeNull();
  expect(left(item)).toBe(0);
  expect(left(shekels({ quantity: 1, sales: [sale(4, 1)] }))).toBe(0);
});
