import { expect, test, vi } from "vitest";
import { offers, suppliers } from "./data";
import { factsOf } from "./explorer";
import { deals } from "./market";
import { toLead, type Lead } from "./offers";
import { byStock } from "./stock";
import { byTrust } from "./views/hunter";

vi.setSystemTime(new Date("2026-12-24T09:00:00Z"));
/** Once another language has come, no English card follows. */
const inOrder = (leads: Lead[]) => {
  const english = leads.map((l) => l.product.language === "en");
  expect(english).toEqual(english.toSorted((a, b) => Number(b) - Number(a)));
};

test("English cards stand first among what can be ordered, in a store and among the best prices", () => {
  inOrder(offers.map((o) => toLead(o)).toSorted(byTrust));
  for (const s of suppliers) inOrder([...factsOf(s).leads]);
  const all = deals();
  for (const reach of new Set(all.map((d) => d.reach))) inOrder(all.filter((d) => d.reach === reach).map((d) => d.lead));
});

test("a store's lowest price stays the lowest, whatever its language", () => {
  for (const { low, leads } of suppliers.map(factsOf)) {
    const same = leads.filter((l) => low && l.perBox !== null && low.perBox !== null && byStock(l, low) === 0);
    for (const l of same) expect(l.perBox!).toBeGreaterThanOrEqual(low!.perBox!);
  }
});
