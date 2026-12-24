import { expect, it } from "vitest";
import { alreadyKnown, readText } from "./finds";
import { offers } from "./data";

it("reads a price, a product and a unit from pasted text", () => {
  expect(readText("NARUTO NT-01 English booster box €139,90 each, DM me https://www.facebook.com/groups/1/posts/2/")).toEqual({
    url: "https://www.facebook.com/groups/1/posts/2/", price: { amount: 139.9, currency: "EUR" }, products: ["nt-01-en"], unit: "booster_box",
  });
  expect(readText("NT-01 Japanese sealed case, RM 1,850. Limited allocation")).toMatchObject({ price: { amount: 1850, currency: "MYR" }, products: ["nt-01-ja"], unit: "booster_case", kind: "allocation" });
  expect(readText("קופסה של NT01 ב-650 ₪")).toMatchObject({ price: { amount: 650, currency: "ILS" }, products: ["nt-01-en"], unit: "booster_box" });
  expect(readText("בוקס של NT01 ב-650 ₪")).toMatchObject({ price: { amount: 650, currency: "ILS" }, products: ["nt-01-en"], unit: "booster_box" });
  expect(readText("1.299,50 €").price).toEqual({ amount: 1299.5, currency: "EUR" });
});

it("suggests nothing when the text says nothing", () => {
  expect(readText("Anyone going to the demo event on 12 June 2027?")).toEqual({});
});

it("recognises a link that is already in the data", () => {
  expect(alreadyKnown(`${offers[0]!.url}?utm_source=x`)).toBe(true);
  expect(alreadyKnown("https://example.com/new")).toBe(false);
  expect(alreadyKnown("")).toBe(false);
});
