/** Whether a store can sell a set right now, from the listings that were read and when. */
import { offers, productById, products, type Offer, type Product } from "./data";
import { today } from "./dates";
import type { Lead } from "./offers";
import { plain, typedWords } from "./typed";

/** "lapsed" was open when it was last read, but that is too long ago to rely on. "none" does not list Naruto at all. */
export const STOCKS = ["open", "lapsed", "soon", "out", "unknown", "none"] as const;
export type Stock = (typeof STOCKS)[number];

/** Pre-orders sell out within hours, so an open listing counts as open for one day after it was read. */
export const OPEN_FOR_HOURS = 24;

export function stockOf(offer: Pick<Offer, "state" | "checked_at">, now = Date.now()): Stock {
  switch (offer.state) {
    case "preorder": case "in_stock": return now - Date.parse(offer.checked_at) <= OPEN_FOR_HOURS * 3_600_000 ? "open" : "lapsed";
    case "announced": case "interest_list": return "soon";
    case "sold_out": return "out";
    default: return "unknown";
  }
}

export const isReleased = (p: Pick<Product, "release_date">): boolean => p.release_date !== null && p.release_date <= today();
/** What the "In stock" filter shows: on the shelf, or an open pre-order of something that is not out yet. Read within the last day. */
export const inStock = (o: Pick<Offer, "state" | "checked_at" | "product">, now = Date.now()): boolean =>
  stockOf(o, now) === "open" && (o.state === "in_stock" || !isReleased(productById.get(o.product)!));
/** What "In stock" holds, told apart: on the shelf, and pre-orders of what is not out yet. */
export const stockCount = (all: Pick<Offer, "state">[]): { shelf: number; preorder: number } => {
  const preorder = all.filter((o) => o.state === "preorder").length;
  return { shelf: all.length - preorder, preorder };
};
/** Whether a store has it, for news and posts that only name the two. */
export const storeHas = (supplier: string | null | undefined, ids: string[] = [], unit?: string | null): boolean =>
  Boolean(supplier) && offers.some((o) => o.supplier === supplier && (!ids.length || ids.includes(o.product)) && (!unit || o.unit === unit) && inStock(o));

/** The best that any of these listings offers. A store that sells Naruto with no listing read is unknown, never sold out. */
export function bestStock(leads: Lead[], listsNaruto: boolean): Stock {
  const found = new Set(leads.map((l) => stockOf(l.offer)));
  return STOCKS.find((s) => found.has(s)) ?? (listsNaruto ? "unknown" : "none");
}

export const byStock = (a: Lead, b: Lead): number => STOCKS.indexOf(stockOf(a.offer)) - STOCKS.indexOf(stockOf(b.offer));

/** The editions of one set share it. */
export const setOf = (p: Pick<Product, "id">): string => p.id.replace(/-(en|ja|fr)$/, "");
/** One product for each set, to name it by. */
export const SETS = new Map(products.toReversed().map((p) => [setOf(p), p]));

/** The set that is asked for: the one chosen, or the one whose code is typed in the search. */
export function askedSet(params: URLSearchParams): string | null {
  const chosen = params.get("set");
  if (chosen && SETS.has(chosen)) return chosen;
  const words = typedWords(params.get("q"));
  const named = [...SETS].filter(([, p]) => p.code && words.includes(plain(p.code)));
  // A set and its blisters have one code, and without the word the set is meant.
  const blister = words.includes("blister");
  return (named.find(([, p]) => (p.kind === "blister") === blister) ?? named[0])?.[0] ?? null;
}
