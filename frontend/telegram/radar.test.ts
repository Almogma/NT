import { expect, it } from "vitest";
import { exampleEvent } from "./examples";
import { extraOffers, opening } from "./radar";

const now = Date.parse("2026-12-26T08:00:00Z");
const event = { ...exampleEvent("restock", new Date(now)), game: "one-piece" };

it("only promotes an observed closed-to-open transition, after activation and while fresh", () => {
  expect(opening(event, now, now)).toBe("restock");
  expect(opening(event, now + 1, now)).toBeNull();
  expect(opening(event, now, now + 16 * 60_000)).toBeNull();
  expect(opening({ ...event, changes: [] }, now, now)).toBeNull();
  expect(opening({ ...event, changes: [{ field: "state", before: "preorder", after: "in_stock" }] }, now, now)).toBeNull();
  const preorder = { ...exampleEvent("new_preorder", new Date(now)), changes: [{ field: "state", before: "sold_out", after: "preorder" }] };
  expect(opening(preorder, now, now)).toBe("new_preorder");
});

it("a later closing cancels a One Piece opening and pushed blisters stay in the main queue", () => {
  const later = { ...event, tags: ["push"], at: new Date(now + 1000).toISOString(), changes: [] };
  const closed = { ...later, card: { ...event.card!, active: false } };
  expect(extraOffers([closed, event], now, now + 2000)).toEqual([]);
  expect(extraOffers([later, event], now, now + 2000)).toHaveLength(1); // a new price is no closing
  expect(extraOffers([{ ...event, tags: ["push"] }], now, now)).toHaveLength(1);
  const card = { ...event.card!, game: "one-piece", product: { ...event.card!.product, unit: "blister" } };
  expect(extraOffers([{ ...event, card, tags: ["push"] }], now, now)).toEqual([]);
});
