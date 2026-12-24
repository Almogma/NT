import { expect, test } from "vitest";
import { checkoutOf, checkouts, FACTS, purchaseOf, type Checkout, type CheckoutFact } from "./checkout";
import { offers, type Offer, type Supplier } from "./data";
import { messages } from "./messages";
import { offerKey } from "./offers";
import sample from "./samples/checkout_cases.json";

const NOW = Date.parse(sample.now);
const ago = (days: number) => new Date(NOW - days * 86_400_000).toISOString();
const source = (days: number) => ({ url: "https://shop.example/", checked_at: ago(days), kind: "retailer_page" as const, text: "Israel", text_he: "ישראל", quote: null });

test.each(sample.cases)("$name", ({ offer: o, supplier: s, facts, expected }) => {
  const offer = { supplier: "shop", product: "nt-01-en", unit: "booster_box", state: o.state, max_per_customer: o.max_per_customer, checked_at: ago(o.days) } as Offer;
  const price = { amount: 9, currency: "EUR" };
  const supplier = {
    country: s.country,
    shipping: { status: s.status, evidence: s.status === "not_investigated" ? [] : [source(s.days)], israel_rate: s.israel_rate ? { price, source: source(1) } : null },
  } as unknown as Supplier;
  const record = { ...offer, facts: facts.map((f: { days: number; price?: boolean }) => ({ ...f, price: f.price ? price : null, source: source(f.days) }) as unknown as CheckoutFact) } as Checkout;
  const { read_days, ...rest } = expected as typeof expected & { read_days: number | null };
  expect(purchaseOf(offer, supplier, record, NOW)).toEqual({ ...rest, readAt: read_days === null ? null : ago(read_days) });
});

test("every fact is told for every offer, and an unknown one says why", () => {
  for (const offer of offers) {
    const { facts } = checkoutOf(offer);
    expect(facts.map((f) => f.fact)).toEqual([...FACTS]);
    for (const f of facts) {
      expect(f.answer === null).toBe(f.reason !== null);
      expect(f.source === null).toBe(f.reason === "never");
    }
  }
});

test("every reading belongs to an offer", () => {
  const keys = new Set(offers.map(offerKey));
  expect(checkouts.filter((c) => !keys.has(offerKey(c)))).toEqual([]);
});

test("every word a page may need has a text", () => {
  for (const fact of FACTS) expect(messages).toHaveProperty([`co.fact.${fact}`]);
});
