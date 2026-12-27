import { expect, test } from "vitest";
import { matches } from "./explorer";
import { offers, products, type Offer } from "./data";
import { toLead } from "./offers";
import { inStock } from "./stock";
import { leadTyped, plain, typedWords } from "./typed";
import { matchOffers } from "./views/hunter";

test("a set and a kind of goods are found however they are spelled", () => {
  for (const text of ["NT01 boxes", "nt-01 box", "Nt 1 בוקס", "NT–01 בוקסים", "nt 01 display"]) expect(typedWords(text), text).toEqual(["nt01", "box"]);
  expect(typedWords("boxes and cases")).toEqual(["box", "case"]);
  expect(plain("PokeBox, tokyo 12")).toBe("pokebox, tokyo 12");
});

test("a search for boxes of a set finds each of its boxes, sold out ones too, and nothing else", () => {
  const found = matchOffers(new URLSearchParams({ q: "NT01 boxes" }));
  const boxes = offers.filter((o) => o.product.startsWith("nt-01") && ["booster_box", "display"].includes(o.unit));
  expect(found.map((l) => l.offer).toSorted(byId)).toEqual(boxes.toSorted(byId));
  expect(found.some((l) => l.offer.state === "sold_out")).toBe(true);
  expect(matchOffers(new URLSearchParams({ q: "בוקס nt-01" }))).toHaveLength(boxes.length);
});
const byId = (a: Offer, b: Offer): number => a.url.localeCompare(b.url) || a.supplier.localeCompare(b.supplier) || a.product.localeCompare(b.product) || a.unit.localeCompare(b.unit);

test("a listing is also found by its language, its store and the store's country", () => {
  const lead = toLead(offers.find((o) => o.product === "nt-01-en" && o.unit === "booster_box")!);
  expect(leadTyped(lead, typedWords(`${lead.supplier.name} english בוקס`))).toBe(true);
  expect(leadTyped(lead, typedWords("יפנית"))).toBe(false);
  expect(leadTyped(lead, typedWords("case"))).toBe(false);
});

test("in stock means read within a day, and a pre-order counts only for what is not out yet", () => {
  const now = Date.now();
  const offer = (state: Offer["state"], hours = 1, product = "nt-01-en") => ({ state, product, checked_at: new Date(now - hours * 3_600_000).toISOString() });
  expect(inStock(offer("in_stock"), now)).toBe(true);
  expect(inStock(offer("preorder"), now)).toBe(new Date(now).toISOString().slice(0, 10) < products.find((p) => p.id === "nt-01-en")!.release_date!);
  for (const o of [offer("in_stock", 25), offer("sold_out"), offer("announced"), offer("interest_list"), offer("unknown")]) expect(inStock(o, now)).toBe(false);
});

test("the stores page finds who lists the boxes of a set and judges the stock by those boxes", () => {
  const found = matches(new URLSearchParams({ q: "NT01 boxes" }));
  expect(found.length).toBeGreaterThan(0);
  for (const f of found) if (!plain(f.s.name).includes("box")) expect(f.leads.length, f.s.id).toBeGreaterThan(0);
  for (const f of found) for (const l of f.leads) expect([l.product.code, l.offer.unit.includes("case")]).toEqual(["NT-01", false]);
});
