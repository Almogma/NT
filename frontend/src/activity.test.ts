import { expect, it } from "vitest";
import { diff, type Snapshot } from "./activity";
import type { OfferState } from "./data";

const snapshot = (state: OfferState): Snapshot => ({
  offers: { box: [state, 140, "EUR"] },
  products: {},
  suppliers: [],
  events: [],
});

it("distinguishes a reopened preorder from a restock across visits", () => {
  const sold = snapshot("sold_out");
  const preorder = snapshot("preorder");
  const stock = snapshot("in_stock");
  const at = "2027-06-25T12:00:00Z";
  expect(diff(sold, preorder, at).map((c) => c.kind)).toEqual(["offer_opened"]);
  expect(diff(sold, stock, at).map((c) => c.kind)).toEqual(["restock"]);
  expect(diff(preorder, stock, at)).toEqual([]);
});
