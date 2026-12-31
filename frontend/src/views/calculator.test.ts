import { expect, it, vi } from "vitest";

const kept = new Map<string, unknown>();
vi.stubGlobal("localStorage", { getItem: (k: string) => (kept.has(k) ? JSON.stringify(kept.get(k)) : null), setItem: () => undefined, removeItem: () => undefined });
vi.stubGlobal("location", { hash: "#/calculator", href: "https://example.org/", search: "", pathname: "/" });
const usd = (amount: number) => ({ amount, currency: "USD" });
const NO_FEES = { paymentFeePercent: 0, conversionFeePercent: 0, dutyPercent: 0 };
kept.set("nt.rates", { ilsPer: { ILS: 1, USD: 3, EUR: 4 }, date: "2026-12-30", source: "test" });
// Drafts and scenarios as they were saved before the VAT rate came from the rule.
kept.set("nt.draft", { lines: [{ label: "x", quantity: 1, price: usd(160) }], shipping: usd(40), ...NO_FEES, vatPercent: 18 });
kept.set("nt.routes", { carrier: "dhl" });
kept.set("nt.scenarios", {
  "Nothing about shipping": { lines: [{ label: "x", quantity: 1, price: usd(40) }], vatPercent: 18 },
  "All of it": { lines: [{ label: "x", quantity: 1, price: usd(60) }], shipping: usd(5), ...NO_FEES, vatPercent: 18 },
});
const { calculatorView } = await import("./calculator");
const { orderCost } = await import("./routes");
const { formatMoney } = await import("../money");
const { blank } = await import("../assumptions");
const page = String(calculatorView.render(new URLSearchParams())).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

it("counts one order as the comparison of routes does, clearance too", () => {
  const cost = orderCost({ ...blank(), lines: [{ label: "x", quantity: 1, price: usd(160) }], shipping: usd(40), ...NO_FEES })!;
  // $200 with shipping: the goods, the shipping, 18% on both, and the clearance that the carrier charges.
  const clearance = cost.parts.find((p) => p.key === "clearance")!.ils!;
  expect(clearance).toBeGreaterThan(0);
  expect(cost).toMatchObject({ complete: true, missing: [] });
  expect(cost.total).toBeCloseTo(600 * 1.18 + clearance);
  expect(page).toContain(formatMoney(cost.total, "ILS"));
});

it("calls a scenario the cheapest only when nothing is missing from it", () => {
  const list = page.slice(page.indexOf("Nothing about shipping"));
  expect(list.match(/Cheapest per unit/g) ?? []).toHaveLength(1);
  expect(list.indexOf("Cheapest per unit")).toBeGreaterThan(list.indexOf("All of it"));
  expect(list.slice(0, list.indexOf("All of it"))).toMatch(/at least/i);
});

it("says the price of one unit as a lower bound beside a total that is one", async () => {
  kept.set("nt.scenarios", { "Two, nothing about shipping": { lines: [{ label: "x", quantity: 2, price: usd(40) }], vatPercent: 18 } });
  const text = String(calculatorView.render(new URLSearchParams())).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  expect(text.slice(text.indexOf("Two, nothing"))).toMatch(/Per unit: At least ₪/);
});
