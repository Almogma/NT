import { expect, it } from "vitest";
import { suppliers, type Claim, type Shipping, type Supplier } from "./data";
import { accepts, destinationsOf, REVERIFY_AFTER_DAYS } from "./destinations";

const NOW = "2026-12-24";
const claim = (url: string, checked_at = "2026-12-24T07:00:00Z"): Claim => ({ url, checked_at, kind: "retailer_page", text: "text" });
const page = claim("https://shop.example/shipping");
const checkout = claim("https://shop.example/meta.json");
const shop = (shipping: Partial<Shipping>): Supplier => ({
  ...suppliers[0]!, ships_to_israel: null, country: "US",
  shipping: { ...suppliers[0]!.shipping, status: "not_investigated", evidence: [], usa: null, arizona: null, shipmycards: null, ...shipping },
});

it("tells what the checkout accepts from what a page says", () => {
  expect(destinationsOf(shop({ status: "confirmed", evidence: [page, checkout] }), NOW).israel.status).toBe("verified");
  expect(destinationsOf(shop({ status: "confirmed", evidence: [page] }), NOW).israel.status).toBe("policy");
  expect(destinationsOf(shop({ usa: { answer: "yes", evidence: [checkout] } }), NOW).usa.status).toBe("verified");
  expect(destinationsOf(shop({ usa: { answer: "no", evidence: [checkout] } }), NOW).usa.status).toBe("unsupported");
});

it("says apart whether Europe includes the Netherlands", () => {
  const europe = (said: Partial<NonNullable<Shipping["europe"]>>) => destinationsOf(shop({ europe: { answer: "yes", evidence: [page], ...said } }), NOW).europe;
  expect([europe({ netherlands: "yes" }).status, europe({ netherlands: "yes" }).netherlands]).toEqual(["policy", "yes"]);
  expect(europe({}).netherlands).toBeNull();
  expect(europe({ answer: "no" }).status).toBe("unsupported");
  // Nothing about Europe says anything about the other places.
  expect(destinationsOf(shop({ europe: { answer: "yes", evidence: [checkout] } }), NOW).israel.status).toBe("unknown");
});

it("does not take a missing answer, or a store that ships worldwide, as a no", () => {
  expect(destinationsOf(shop({ status: "international_unconfirmed", evidence: [page] }), NOW).israel.status).toBe("unknown");
  for (const a of Object.values(destinationsOf(shop({}), NOW))) expect(a.status).toBe("unknown");
});

it("counts a store that ships to the USA as shipping to ShipMyCards, unless the store refuses", () => {
  const [yes, no] = (["yes", "no"] as const).map((answer) => destinationsOf(shop({ usa: { answer, evidence: [checkout] } }), NOW));
  // The checkout was tried for the USA, not for this address, so the answer is never called verified.
  expect([yes!.arizona, yes!.shipmycards].map((a) => [a.status, a.fromUsa])).toEqual([["policy", true], ["policy", true]]);
  expect([no!.shipmycards.status, no!.shipmycards.fromUsa]).toEqual(["unsupported", true]);
  const refused = destinationsOf(shop({ usa: { answer: "yes", evidence: [checkout] }, shipmycards: { status: "unsupported", evidence: [page] } }), NOW).shipmycards;
  expect([refused.status, refused.fromUsa, accepts(refused)]).toEqual(["unsupported", undefined, false]);
  expect(destinationsOf(shop({}), NOW).shipmycards.status).toBe("unknown");
});

it("asks to check an old answer again, and remembers what it was", () => {
  const read = (day: string) => destinationsOf(shop({ shipmycards: { status: "policy", evidence: [claim(page.url, `${day}T07:00:00Z`)] } }), NOW).shipmycards;
  expect(REVERIFY_AFTER_DAYS).toBe(30);
  expect(read("2026-11-24")).toMatchObject({ status: "policy", before: null });
  expect(read("2026-11-23")).toMatchObject({ status: "reverify", before: "policy", checkedAt: "2026-11-23T07:00:00Z" });
  expect(accepts(read("2026-11-23"))).toBe(false);
});
