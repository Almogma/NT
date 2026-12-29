import { expect, test } from "vitest";
import type { Offer, Watch } from "./data";
import { followed } from "./followed";

const page = { id: "shop-a", name: "A (NT-01 box)", kind: "retailer", connector: "product_page", url: "https://a.example/box", allowed: true, status_reliable: true, offer: { supplier: "a", product: "nt-01-en", unit: "booster_box" } } as unknown as Watch;
const offer = (product: string, url: string, supplier = "a"): Offer => ({ supplier, product, unit: "starter_deck", url }) as Offer;

test("what else a shop sells is read like its first page", () => {
  const added = followed([page], [offer("st-01-en", "https://a.example/deck"), offer("nt-01-en", page.url), offer("st-01-en", "https://b.example/deck", "b")]);
  expect(added).toMatchObject([{ id: "auto-a-st-01-en-starter-deck", name: "A (ST-01-EN)", url: "https://a.example/deck", status_reliable: true }]);
});

test("a shop that may not be read, and a page of several products, are left out", () => {
  expect(followed([{ ...page, allowed: false }], [offer("st-01-en", "https://a.example/deck")])).toEqual([]);
  expect(followed([page], [offer("st-01-en", "https://a.example/all"), offer("st-02-en", "https://a.example/all")])).toEqual([]);
});
