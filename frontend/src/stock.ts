/** Whether a store can sell a set right now, from the listings that were read and when. */
import { products, type Offer, type Product } from "./data";
import type { Lead } from "./offers";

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

const bare = (text: string): string => text.toLowerCase().replace(/[^a-z0-9א-ת]/g, "");
/** The set that is asked for: the one chosen, or the one whose code is typed in the search. */
export function askedSet(params: URLSearchParams): string | null {
  const chosen = params.get("set");
  if (chosen && SETS.has(chosen)) return chosen;
  const words = (params.get("q") ?? "").split(/\s+/).map(bare);
  const named = [...SETS].filter(([, p]) => p.code && words.includes(bare(p.code)));
  // A set and its blisters have one code, and without the word the set is meant.
  const blister = words.some((word) => /^blisters?$|^בליסטר/.test(word));
  return (named.find(([, p]) => (p.kind === "blister") === blister) ?? named[0])?.[0] ?? null;
}
