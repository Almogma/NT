import { expect, test } from "vitest";

import { formatPrice } from "./money";

test("a price whose sign several currencies share names its currency", () => {
  const price = (amount: number, currency: string) => formatPrice({ amount, currency }).replaceAll(/[\u2068\u2069\u00a0]/g, " ");
  expect(price(4500, "MXN")).toContain("MXN");
  for (const shared of ["USD", "CAD", "HKD", "TWD", "SEK", "NOK", "CNY"]) expect(price(10, shared)).toContain(shared);
  for (const alone of ["EUR", "GBP", "JPY", "ILS", "PLN"]) expect(price(10, alone)).not.toContain(alone);
});
