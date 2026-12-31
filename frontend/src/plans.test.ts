import { expect, it, vi } from "vitest";
import { mainProduct, offers, supplierById } from "./data";

vi.mock("./money", async (real) => ({ ...(await real<typeof import("./money")>()), rates: () => ({ ilsPer: { ILS: 1, USD: 3, EUR: 4, PLN: 0.8, CAD: 2.4, HKD: 0.4, MYR: 0.7, MXN: 0.2, GBP: 5, JPY: 0.02 }, date: "2026-12-30", source: "test" }) }));
const { pool } = await import("./plans");

it("never plans an order that is smaller than the store takes", () => {
  vi.setSystemTime(Math.max(...offers.map((o) => Date.parse(o.checked_at))));
  const all = () => pool(mainProduct, 0, true, true);
  const [first] = all().in;
  if (!first) throw new Error("no open offer to plan with");
  const { shipping } = supplierById.get(first.supplier)!;
  const before = shipping.minimum_order;
  const least = (boxes: number) => (shipping.minimum_order = { url: "https://example.org/", checked_at: "2026-12-30T00:00:00Z", kind: "retailer_page", text: "", boxes } as typeof before);
  const mine = () => all().in.find((c) => c.id === first.id);

  least(first.boxes * 2);
  if (first.most >= 2) {
    expect(mine()!.cost(1)).toBeNull();
    expect(mine()!.cost(2)).not.toBeNull();
  }
  least(100_000);
  expect(mine()).toBeUndefined();
  expect(all().out).toContainEqual({ key: first.id, why: "minimum" });
  shipping.minimum_order = before;
  vi.useRealTimers();
});
