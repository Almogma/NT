import { expect, test } from "vitest";

import { offers, products, type Product } from "./data";
import { deals, isCredible, nextSets, quotes, within } from "./market";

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
