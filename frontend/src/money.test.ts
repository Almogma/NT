import { expect, test } from "vitest";

import naruto from "../../data/offers.json";
import onePiece from "../../games/one-piece/data/offers.json";
import { formatPrice, priceText, RATED, setOverride, showPrice } from "./money";

test("a price whose sign several currencies share names its currency", () => {
  const price = (amount: number, currency: string) => formatPrice({ amount, currency }).replaceAll(/[\u2068\u2069\u00a0]/g, " ");
  expect(price(4500, "MXN")).toContain("MXN");
  for (const shared of ["USD", "CAD", "HKD", "TWD", "SEK", "NOK", "CNY"]) expect(price(10, shared)).toContain(shared);
  for (const alone of ["EUR", "GBP", "JPY", "ILS", "PLN"]) expect(price(10, alone)).not.toContain(alone);
});

test("a rate is asked for every currency that a store asks in", () => {
  const asked = [...naruto, ...onePiece].flatMap((o) => (o.price ? [o.price.currency] : []));
  expect([...new Set(asked)].filter((c) => !RATED.includes(c))).toEqual([]);
});

const plainly = (text: unknown) => String(text).replaceAll(/[\u2068\u2069\u00a0]/g, " ").replaceAll(/<[^>]+>/g, "").replaceAll(/\s+/g, " ").trim();

test("a price is in shekels, with what the shop asks in brackets", () => {
  setOverride("PLN", 0.8);
  const asked = { amount: 840, currency: "PLN" };
  expect(plainly(priceText(asked))).toMatch(/₪\s?672 \(\s?(zł|PLN)\s?840\s?\)/);
  expect(plainly(showPrice(asked))).toBe(plainly(priceText(asked)));
  setOverride("PLN", null);
});

test("a price stands alone when it needs no rate, or when there is none", () => {
  expect(plainly(priceText({ amount: 600, currency: "ILS" }))).not.toContain("(");
  const unknown = priceText({ amount: 840, currency: "PLN" });
  expect(unknown).toBe(formatPrice({ amount: 840, currency: "PLN" }));
});
