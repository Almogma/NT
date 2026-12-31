/** R3-1 and R3-3: what the ranking holds back is recommended by no page, and a deposit is no price. */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import cards from "../../backend/ntintel/cards.py?raw";
import { answer } from "./answers";
import { productCard } from "./cards";
import { boxesIn, offers, productById, supplierById, type Offer } from "./data";
import { factsOf } from "./explorer";
import { HOLDS, holdOf, priceNotes } from "./held";
import { openLeads, toLead } from "./offers";
import { pool } from "./plans";
import { research } from "./research";
import { cheapestBox } from "./stores";
import { quotes } from "./market";
import { mapView as map } from "./views/map";
import { pricesView as prices } from "./views/prices";

const PRODUCT = "nt-01-en";
let kept: Offer[] = [];
beforeEach(() => {
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => undefined });
  vi.stubGlobal("location", { hash: "" });
  kept = [...offers];
});
afterEach(() => {
  offers.splice(0, offers.length, ...kept);
  research.opportunities = null;
});

const gated = (o: Offer, ...gates: string[]): void => {
  research.opportunities = { items: offers.map((x) => ({ id: `offer:${x.supplier}/${x.product}/${x.unit}`, gates: x === o ? gates : [], stage: "active", grade_because: [], factors: [], checks: [] })) } as unknown as typeof research.opportunities;
};
/** Three open boxes in shekels, the first the cheapest. */
function boxes(...more: Partial<Offer>[]): Offer[] {
  const shops = [...new Set(kept.map((o) => o.supplier))].filter((id) => supplierById.get(id)?.country).slice(0, 3);
  const base = kept.find((o) => o.product === PRODUCT && o.unit === "booster_box")!;
  const made = shops.map((supplier, i): Offer => ({ ...base, supplier, state: "preorder", price_kind: "full", quantity: null, max_per_customer: null, checked_at: new Date().toISOString(), price: { amount: [70, 700, 710][i]!, currency: "ILS" }, ...more[i] }) as Offer);
  offers.splice(0, offers.length, ...made);
  return made;
}
const name = (o: Offer): string => supplierById.get(o.supplier)!.name;
const said = (question: string): { say: string; facts: { title: string; detail: string }[]; gap: string | null } => answer(question) as never;

it("knows the same reasons as the backend and the bot", () => {
  const python = /^HOLDS = \(([^)]*)\)/m.exec(cards)![1]!;
  expect([...python.matchAll(/"(\w+)"/g)].map((m) => m[1])).toEqual([...HOLDS]);
});

for (const gate of HOLDS)
  it(`recommends no offer held for ${gate}`, () => {
    const [held, next] = boxes() as [Offer, Offer, Offer];
    gated(held, gate);
    expect(holdOf(held)).toBe(gate);
    expect(openLeads(offers).at(-1)!.offer).toBe(held);
    for (const question of ["cheapest NT-01 english box", "הכי זול NT-01 באנגלית בוקס"]) {
      const { say, facts, gap } = said(question);
      expect(say, question).toContain(name(next));
      expect(say, question).not.toContain(name(held));
      expect(facts.some((f) => f.title.includes(name(held)))).toBe(false);
      expect(gap).toMatch(/held back|מוקפאת/);
    }
    expect(said("lowest price to my door for an NT-01 english box").say).not.toContain(name(held));
    expect(pool(PRODUCT, 0, true, true).out.find((x) => x.key.startsWith(held.supplier))?.why).toMatch(/held|high_risk/);
    expect(cheapestBox(supplierById.get(held.supplier)!)).toBeNull();
    expect(quotes().find((q) => q.product.id === PRODUCT)?.best?.offer).not.toBe(held);
    const page = String(prices.render(new URLSearchParams({ product: PRODUCT, only: "open" })));
    expect(/class="stats">.*?<\/small>/s.exec(page)![0]).toContain(name(next));
    expect(page).toContain("price-note");
    expect(String(productCard(productById.get(PRODUCT)!))).not.toMatch(/₪\s?70\b/);
    expect(factsOf(supplierById.get(held.supplier)!).landed).toBeNull();
  });

it("says why when every open offer is held back", () => {
  const [held] = boxes() as [Offer];
  offers.splice(1);
  gated(held, "price_too_low");
  const { say, facts } = said("cheapest NT-01 english box");
  expect(say).toMatch(/held back/);
  expect(facts[0]!.detail).toMatch(/Doubtful price/);
});

it("never takes a deposit for the price of a box", () => {
  const [deposit, next] = boxes({ price_kind: "deposit" }) as [Offer, Offer];
  gated(deposit);
  expect(boxesIn(deposit.unit, productById.get(PRODUCT)!)).toBe(1);
  expect(toLead(deposit).perBox).toBeNull();
  expect(String(priceNotes(deposit))).toContain("Deposit only");
  const page = String(prices.render(new URLSearchParams({ product: PRODUCT, only: "open" })));
  expect(/class="stats">.*?<\/small>/s.exec(page)![0]).toContain(name(next));
  expect(String(map.render(new URLSearchParams()))).not.toMatch(/₪\s?70\b/);
  expect(String(productCard(productById.get(PRODUCT)!))).not.toMatch(/₪\s?70\b/);
});
