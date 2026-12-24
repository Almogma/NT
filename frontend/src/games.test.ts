import { expect, test } from "vitest";
import { forGame, mainProduct, nextSet, offers, productById, products, suppliers, type Claim, type Listing, type Product, type Supplier } from "./data";
import { game, gameHref, games } from "./game";
import { identify, type Rules } from "./identity";
import rules from "../../games/one-piece/data/recognition.json";
import blisters from "./samples/blister_cases.json";
import { storeKey } from "./store";

/** Runs for Naruto and again for One Piece. See the test script in package.json. */
const naruto = game.id === "naruto";

test("each game has its own purchases, and shares what is about stores", () => {
  expect(storeKey("deals")).toBe(naruto ? "nt.deals" : "nt.one-piece.deals");
  for (const key of ["language", "blocked", "bookmarks", "collections"]) expect(storeKey(key)).toBe(`nt.${key}`);
});

test("the switch leads to the same page beside this one", () => {
  const other = games.find((g) => g.id === (naruto ? "one-piece" : "naruto"))!;
  expect(gameHref(other, "prices")).toBe(naruto ? "./one-piece/#/prices" : "../#/prices");
});

test("forms start with a product of this game", () => {
  expect(productById.has(mainProduct)).toBe(true);
  expect(offers.every((o) => productById.has(o.product))).toBe(true);
  expect(products.some((p) => p.id === "nt-01-en")).toBe(naruto);
});

test("the next set is the first English one to come, and the last one when all are out", () => {
  const set = (id: string, release_date: string | null, language = "en", kind = "booster_pack") => ({ id, release_date, language, kind }) as Product;
  const all = [set("old", "2026-01-01"), set("second", "2027-03-05"), set("next", "2027-01-29"), set("japanese", "2027-01-01", "ja"), set("deck", "2027-01-02", "en", "starter_deck"), set("undated", null)];
  expect(nextSet(all, "2026-12-24")).toBe("next");
  expect(nextSet(all, "2028-01-01")).toBe("second");
});

test("a store seen from another game keeps nothing that is about Naruto alone", () => {
  const claim = (text: string) => ({ text, url: "https://example.com/", checked_at: "2026-12-24T00:00:00Z", kind: "retailer_page" }) as Claim;
  const store = { ...suppliers[0]!, status: "verified_supplier", bandai_games: [], claims: [claim("Sells Naruto NT-01"), claim("Ships abroad")], risks: [], terms: [] } as Supplier;
  const plain = forGame(store, "one_piece", undefined, []);
  expect(plain).toMatchObject({ naruto_listed: false, naruto_languages: [], status: "trusted_candidate" });
  expect(plain.claims.map((c) => c.text)).toEqual(["Ships abroad"]);
  const named = forGame(store, "one_piece", { supplier: store.id, distributor: true, languages: ["en"], claims: [claim("Named by Bandai")] } as Listing, []);
  expect(named).toMatchObject({ naruto_listed: true, naruto_languages: ["en"], status: "verified_supplier" });
  expect(named.claims.map((c) => c.text)).toEqual(["Named by Bandai", "Ships abroad"]);
});

test.each(blisters.cases)("a blister is never taken for something else: $title", ({ title, country, product, unit, comparable }) => {
  expect(identify({ title, country }, blisters.products as unknown as Product[], rules as unknown as Rules)).toMatchObject({ product, unit, comparable });
});
