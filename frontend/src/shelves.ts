/** The groups a hot section is made of. Only offers whose seller and listing were checked can enter one. */
import type { Opportunity } from "./agent";
import { offers, type Offer } from "./data";
import { tooOld } from "./freshness";
import { reached } from "./hotprefs";
import { live } from "./live";
import { isFollowed } from "./mine";
import { isOpen, offerKey } from "./offers";
import { research } from "./research";

const DROP = -5;
/** The seller and the listing were checked well enough to compare it with the hot ones. */
export const checked = (i: Opportunity): boolean => i.tier !== "needs_verification" && i.tier !== "expired";
let listed: Map<string, Offer> | null = null;
/** The reading of what it offers. Every page counts the listings of the site, so these come first once the live readings are in. Until then the newer one does. */
export function readingOf(i: Pick<Opportunity, "supplier" | "product" | "unit" | "state" | "verified_at" | "origin">): Pick<Offer, "state" | "checked_at"> {
  listed ??= new Map(offers.map((o) => [offerKey(o), o]));
  const listing = i.origin === "offer" && i.supplier && i.unit ? listed.get(offerKey({ supplier: i.supplier, product: i.product, unit: i.unit })) : undefined;
  return listing && (live.connected || Date.parse(listing.checked_at) > Date.parse(i.verified_at)) ? listing : { state: i.state, checked_at: i.verified_at };
}
const orderable = (i: Opportunity): boolean => isOpen(readingOf(i));
/** What was new when the ranking was made says nothing once the ranking is old. */
export const flagsNow = (i: Pick<Opportunity, "flags">): Opportunity["flags"] => (research.opportunities && tooOld(research.opportunities.generated_at) ? [] : i.flags);
/** The order the agents published, which every page keeps. A file without ranks is itself in that order. */
export const published = <T extends Pick<Opportunity, "rank">>(items: T[]): T[] => (items.every((i) => i.rank === undefined) ? [...items] : items.toSorted((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9)));

export const SHELVES = ["drops", "restocks", "cases", "preorders", "targets", "saved", "promising"] as const;
export type Shelf = (typeof SHELVES)[number];
export const onShelf: Record<Shelf, (i: Opportunity) => boolean> = {
  drops: (i) => checked(i) && i.prices.previous !== null && i.prices.previous.percent <= DROP,
  restocks: (i) => checked(i) && orderable(i) && i.flags.includes("restocked"),
  cases: (i) => checked(i) && orderable(i) && i.unit === "booster_case",
  preorders: (i) => checked(i) && ["preorder", "interest_list", "announced"].includes(i.state),
  targets: (i) => i.tier !== "expired" && reached(i) !== null,
  saved: (i) => isFollowed("opportunity", i.id),
  promising: (i) => i.promising,
};
