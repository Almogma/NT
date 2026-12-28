import { expect, it } from "vitest";
import type { OfferState } from "./data";
import { stockWindows } from "./stockWindows";

const points = (...states: OfferState[]) => states.map((state, i) => ({
  at: new Date(i * 300_000).toISOString(), state, price: null,
}));

it("keeps a restock open through price updates and excludes the unfinished period", () => {
  const rows = points("sold_out", "in_stock", "in_stock", "sold_out", "in_stock", "sold_out", "in_stock");
  expect(stockWindows(rows, 2_000_000)).toEqual([10, 5]);
  expect(stockWindows(rows, 700_000)).toEqual([]);
});

it("never infers a sellout interval from a first sighting, preorder or missing state", () => {
  const rows = points("in_stock", "sold_out", "preorder", "in_stock", "sold_out", "in_stock", "unknown", "sold_out");
  expect(stockWindows(rows, 3_000_000)).toEqual([]);
});
