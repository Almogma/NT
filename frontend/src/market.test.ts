import { expect, test } from "vitest";

import { offers, products, type Product } from "./data";
import { holdOf } from "./held";
import { deals, isCredible, nextSets, quotes, within } from "./market";
import { research } from "./research";

const at = "2026-12-24T09:00:00Z";
const p = (id: string, release_date: string | null, kind = "booster_pack") => ({ ...products[0]!, id, release_date, kind, language: id.endsWith("ja") ? "ja" : "en" }) as Product;

test("the next sets come by date, both editions together, without what is out or is no set", () => {
  const sets = nextSets("2027-01-01", [p("op-20-en", null), p("eb-07-en", "2027-07-23"), p("op-19-ja", "2027-02-27"), p("op-19-en", "2027-03-05"), p("op-18-en", "2026-11-01"), p("mat-en", "2027-02-01", "accessory")]);
  expect(sets.map((s) => [s.id, s.editions.map((e) => e.language).join(), s.date])).toEqual([["op-19", "en,ja", "2027-02-27"], ["eb-07", "en", "2027-07-23"], ["op-20", "en", null]]);
});

test("the usual price is the middle of the listings that can be ordered, and a sold out one does not count", () => {
  const box = offers.find((o) => o.unit === "booster_box" && o.price)!;
  const one = (amount: number, state = "preorder") => ({ ...box, price: { amount, currency: "ILS" }, state, checked_at: new Date().toISOString() }) as typeof box;
  const [q] = quotes([one(100), one(300), one(900), one(5, "sold_out")]);
  expect(q).toMatchObject({ open: 3, priced: 3, out: 1, middle: 300 });
  expect(quotes([{ ...one(100), checked_at: "2020-01-01T00:00:00Z" }])).toEqual([]);
  if (q!.best) expect(isCredible(q!.best.offer.supplier)).toBe(true);
});

test("a deposit, or a price of something else, is no part of the usual price", () => {
  const box = offers.find((o) => o.unit === "booster_box" && o.price)!;
  const one = (amount: number, more = {}) => ({ ...box, title: undefined, price: { amount, currency: "ILS" }, state: "preorder", checked_at: new Date().toISOString(), ...more }) as typeof box;
  const alike = [one(500), one(520)];
  const [q] = quotes([...alike, one(20, { price_kind: "deposit" }), one(5000, { title: "Naruto Card Game NT-01 Booster Case" }), one(90, { unit_stated: false })]);
  expect(q).toMatchObject({ open: 5, priced: 2, middle: 510 });
  expect(q!.measured).toBeLessThanOrEqual(2);
  for (const d of deals()) expect(d.lead.offer.price_kind).not.toBe("deposit");
});

test("a window keeps boxes and cases that moved inside it", () => {
  const items = [{ at, unit: "booster_box" }, { at: "2026-12-20T09:00:00Z", unit: "booster_case" }, { at, unit: "starter_deck" }];
  expect(within(items, "day", Date.parse(at)).length).toBe(1);
  expect(within(items, "week", Date.parse(at)).length).toBe(2);
});

test("a price that waits for a person is no deal, no best price and no part of what is usual", () => {
  const boxes = offers.filter((o) => o.unit === "booster_box" && o.price && isCredible(o.supplier));
  for (const o of boxes) Object.assign(o, { state: "preorder", checked_at: new Date().toISOString() });
  const cheap = deals()[0]!.lead.offer;
  const before = cheap.price;
  cheap.price = { amount: 500, currency: "ILS" };
  const mine = () => deals().some((d) => d.lead.offer === cheap);
  const quoted = () => quotes().find((q) => q.product.id === cheap.product && q.unit === cheap.unit);
  const priced = quoted()?.priced ?? 0;
  const id = `offer:${cheap.supplier}/${cheap.product}/${cheap.unit}`;
  const say = (...gates: string[]) => { research.opportunities = { items: [{ id, gates }] } as unknown as typeof research.opportunities; };
  try {
    say("israel_no");
    expect(mine()).toBe(true);
    say("price_too_low");
    expect(mine()).toBe(false);
    expect(quoted()?.best?.offer).not.toBe(cheap);
    expect(quoted()?.priced ?? 0).toBe(priced - 1);
  } finally {
    research.opportunities = null;
    cheap.price = before;
  }
  // Before the ranking is read, the reference decides.
  const measured = deals().find((d) => d.gap !== null)!.lead.offer;
  const was = measured.price!;
  measured.price = { ...was, amount: was.amount / 20 };
  expect(holdOf(measured)).toBe("price_too_low");
  expect(deals().some((d) => d.lead.offer === measured)).toBe(false);
  measured.price = was;
});
