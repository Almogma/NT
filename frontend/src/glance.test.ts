import { expect, test } from "vitest";
import { suppliers, type Supplier } from "./data";
import { delivers, deliveryClaims } from "./stores";
import { factsOf, filterSuppliers, reaches } from "./explorer";
import { deliveryNote, proof, scoreProof } from "./views/glance";

const shop = suppliers.find((s) => s.shipping.status === "confirmed")!;
const as = (change: Partial<Supplier["shipping"]>, more: Partial<Supplier> = {}): Supplier => ({ ...shop, ...more, shipping: { ...shop.shipping, ...change } });
const only = (query: string) => filterSuppliers(new URLSearchParams(query));

test("only direct delivery is a yes", () => {
  expect(delivers(as({ status: "confirmed" }), "israel")).toBe("yes");
  expect(delivers(as({ status: "forwarder" }), "israel")).toBe("unknown");
  expect(delivers(as({ status: "international_unconfirmed" }), "israel")).toBe("unknown");
  expect(delivers(as({ status: "no" }), "israel")).toBe("no");
});

test("an American store without a page that says so is not known to deliver there", () => {
  const american = as({ usa: null }, { country: "US" });
  expect(delivers(american, "usa")).toBe("unknown");
  expect(deliveryNote(american, "usa")).toContain("Based in the USA");
  const evidence = [{ url: "https://shop.example/shipping", checked_at: "2026-12-24T07:00:00Z", kind: "retailer_page" as const, text: "No parcels to the USA." }];
  expect(delivers(as({ usa: { answer: "no", evidence } }, { country: "US" }), "usa")).toBe("no");
  expect(String(proof(as({ usa: { answer: "no", evidence } })))).toContain('href="https://shop.example/shipping"');
});

test("every yes and every no in the data has a page behind it", () => {
  for (const s of suppliers) for (const to of ["israel", "usa"] as const)
    if (delivers(s, to) !== "unknown") expect(deliveryClaims(s, to).length, `${s.id} ${to}`).toBeGreaterThan(0);
});

test("the three answers of a filter share out all the stores", () => {
  for (const to of ["israel", "usa"]) {
    const parts = ["1", "no", "unknown"].map((x) => only(`${to}=${x}`).length);
    expect(parts.reduce((a, b) => a + b)).toBe(only("").length);
  }
});

test("sorting by a destination puts yes first and no last", () => {
  const order = ["1", "unknown", "no"];
  for (const to of ["israel", "usa"] as const) {
    const places = only(`sort=${to}`).map((s) => order.indexOf(reaches(factsOf(s), to)));
    expect(places).toEqual(places.toSorted((a, b) => a - b));
  }
});

test("a review page and a finding against the store both stand behind its score", () => {
  const lines = scoreProof(suppliers.find((s) => s.id === "401-games")!);
  expect(lines[0]!.text).toMatch(/^Trustpilot: .* reviews$/);
  expect(lines.some((x) => x.tone === "warn")).toBe(true);
  expect(lines.every((x) => x.source.url.startsWith("https://"))).toBe(true);
});
