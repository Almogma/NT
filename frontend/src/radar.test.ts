import { expect, it } from "vitest";
import type { CloudOffer } from "./cloud";
import type { Offer, OfferState } from "./data";
import type { SourceHealth } from "./live";
import { issue, movements, pageKey, productPages } from "./radar";

const now = Date.parse("2027-08-01T13:00:00Z");
const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
const ref = { supplier: "shop", unit: "booster_box", product: "nt-01-en" };
const offer: Offer = {
  ...ref, url: "https://example.org/box", price: { amount: 99, currency: "EUR" }, quantity: null,
  max_per_customer: null, state: "in_stock", checked_at: ago(2), status: "unverified", note: null,
};
const watch = {
  offer: ref, url: offer.url, allowed: true, connector: "product_page", status_reliable: true,
  id: "shop", name: "Shop", kind: "retailer", every_minutes: 30, terms_url: offer.url,
  terms_checked_at: ago(60), terms_note: "",
} as const;
const source: SourceHealth = {
  watch: watch.id, health: "ok", last_checked_at: ago(2), last_error: null, failures: 0,
};
const reading: CloudOffer = { ...ref, checked_at: ago(2), price_minor: 9900, currency: "EUR", state: "in_stock" };

it("scopes direct monitoring to the right public page and unit", () => {
  expect(productPages([{ ...watch, allowed: false }, { ...watch, publish: false }]).size).toBe(0);
  const pages = productPages([watch]);
  expect(pages.get(pageKey(offer))).toEqual(watch);
  expect(pages.has(pageKey({ ...offer, unit: "booster_case" }))).toBe(false);
  expect(pages.has(pageKey({ ...offer, url: offer.url + "2" }))).toBe(false);
});

it("requires a current trusted check and an actual matching reading", () => {
  expect(issue(offer, watch, source, reading, true, now)).toBeNull();
  expect(issue(offer, watch, source, undefined, true, now)).toBe("mismatch");
  expect(issue(offer, watch, source, { ...reading, state: "sold_out" }, true, now)).toBe("mismatch");
  expect(issue(offer, watch, source, { ...reading, price_minor: 9000 }, true, now)).toBe("mismatch");
  expect(issue(offer, watch, source, reading, false, now)).toBe("offline");
  expect(issue(offer, watch, { ...source, health: "failing" }, reading, true, now)).toBe("failed");
  expect(issue(offer, { ...watch, status_reliable: false }, source, reading, true, now)).toBe("priceOnly");
  expect(issue(offer, watch, source, reading, true, now + 3_600_000)).toBe("stale");
  expect(issue(offer, watch, source, reading, true, now - 3_600_000)).toBe("stale");
});

const point = (minutes: number, state: OfferState, amount = 99, currency = "EUR") =>
  ({ at: ago(minutes), state, price: { amount, currency } });

it("keeps a recent return when the same item subsequently gets cheaper", () => {
  const points = [point(50, "sold_out"), point(30, "in_stock", 105), point(20, "in_stock")];
  expect(movements(offer, points, now)).toEqual({
    restock: ago(30), drop: { at: ago(20), previous: { amount: 105, currency: "EUR" } },
  });
});

it("does not revive old returns, call preorders restocks or compare unrelated currencies", () => {
  expect(movements(offer, [point(2000, "sold_out"), point(1500, "in_stock")], now).restock).toBeNull();
  expect(movements(offer, [point(7, "preorder"), point(5, "in_stock")], now).restock).toBeNull();
  expect(movements(offer, [point(7, "in_stock", 120, "JPY"), point(5, "in_stock")], now).drop).toBeNull();
  expect(movements(offer, [point(7, "in_stock", 120), point(6, "in_stock", 90), point(5, "in_stock")], now).drop).toBeNull();
});
