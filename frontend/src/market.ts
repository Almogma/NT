/** What the market asks today for sealed boxes and cases. */
import rules from "../../data/intelligence.json";
import { offers, products, type Offer, type OfferState, type Product } from "./data";
import { credibilityOf, RULES, unprotected } from "./credibility";
import { factsOf, reaches, type Facts } from "./explorer";
import { checkOffer } from "./identity";
import { median } from "./insights";
import { englishFirst, toLead, type Lead } from "./offers";
import type { Opening, Window } from "./marketfile";
import { estimateOf, known, offerPremium, type Result } from "./premiums";
import { research } from "./research";
import { setOf, stockOf } from "./stock";

export const SEALED = ["booster_box", "booster_case"] as const;
export type Sealed = (typeof SEALED)[number];
const isSealed = (unit: string): unit is Sealed => (SEALED as readonly string[]).includes(unit);

/** Whether its price is one of this package. Not a deposit, and not of something else as far as the title says. The backend's rule is in market.py. */
export const comparable = (o: Offer): boolean => o.price_kind !== "deposit" && checkOffer(o)?.comparable !== false;

export const isCredible = (supplier: string): boolean => (credibilityOf(supplier).score ?? -1) >= RULES.bands.credible;

/** Its price is too low to be believed until a person looks, as the ranking says, or as the reference says before the ranking is read. */
export function doubted(o: Offer): boolean {
  const gap = gapOf(offerPremium(o));
  const ranked = research.opportunities?.items.find((i) => i.id === `offer:${o.supplier}/${o.product}/${o.unit}`);
  return ranked ? ranked.gates.includes("price_too_low") : gap !== null && gap <= rules.grades.far_below;
}
const sound = (o: Offer): boolean => comparable(o) && !doubted(o);

/** Within the window, for sealed boxes and cases only. */
export const within = <T extends { at: string; unit: string }>(items: T[], window: Window, now = Date.now()): T[] => {
  const days = { day: 1, week: 7, month: 30, quarter: 90 }[window];
  return items.filter((i) => isSealed(i.unit) && now - Date.parse(i.at) <= days * 86_400_000);
};
const OPEN: OfferState[] = ["preorder", "in_stock"];
export const opened = (o: Pick<Opening, "after">): boolean => OPEN.includes(o.after);

/** Fewer listings than this say little about what is usual. */
export const COMPARE = 3;

export interface Quote {
  product: Product;
  unit: Sealed;
  /** Listings that can be ordered, and those of them with a price that can be compared and converted. */
  open: number;
  priced: number;
  soon: number;
  out: number;
  /** Per unit, in the display currency, over listings that can be ordered. */
  middle: number | null;
  /** The cheapest at a store that is rated credible or better. */
  best: Lead | null;
  /** The middle distance from the reference, in percent. */
  over: number | null;
  /** The listings with such a distance. */
  measured: number;
  /** Whether every one of those distances is from Bandai's own price. */
  official: boolean;
}

export const gapOf = (r: Result): number | null => (known(r) ? r.percent : (estimateOf(r)?.percent ?? null));

function quote(product: Product, unit: Sealed, listed: Offer[]): Quote {
  const stocks = listed.map((o) => stockOf(o));
  const open = listed.filter((o) => stockOf(o) === "open");
  const alike = open.filter(sound);
  const leads = alike.map((o) => toLead(o)).filter((l) => l.converted !== null).toSorted((a, b) => a.converted! - b.converted!);
  const measured = alike.map(offerPremium).filter((r) => gapOf(r) !== null);
  return {
    product, unit, open: open.length, priced: leads.length, soon: stocks.filter((s) => s === "soon").length, out: stocks.filter((s) => s === "out").length,
    middle: median(leads.map((l) => l.converted!)), best: leads.find((l) => isCredible(l.offer.supplier)) ?? null,
    over: median(measured.map((r) => gapOf(r)!)), measured: measured.length, official: measured.length > 0 && measured.every(known),
  };
}
/** One line for each set, edition and unit that some store lists, those with the most open listings first. */
export function quotes(all: Offer[] = offers): Quote[] {
  const sealed = all.filter((o) => isSealed(o.unit));
  return products.flatMap((p) => SEALED.map((unit) => quote(p, unit, sealed.filter((o) => o.product === p.id && o.unit === unit))))
    .filter((q) => q.open + q.soon + q.out > 0)
    .toSorted((a, b) => b.open - a.open || b.out - a.out);
}

export interface Deal {
  lead: Lead;
  facts: Facts;
  measured: Result;
  gap: number | null;
  /** From the middle of what all stores ask for the same thing. Null with fewer than three to compare. */
  market: number | null;
  reach: "israel" | "shipmycards" | "no" | "unknown";
}
export const reachOf = (f: Facts): Deal["reach"] =>
  reaches(f, "israel") === "1" ? "israel" : reaches(f, "shipmycards") === "1" ? "shipmycards" : reaches(f, "israel") === "no" && reaches(f, "shipmycards") === "no" ? "no" : "unknown";
const REACH: Deal["reach"][] = ["israel", "shipmycards", "unknown", "no"];


/** Boxes and cases that can be ordered now from a credible store. Those that reach the owner come first, then the best price against the reference. */
export function deals(): Deal[] {
  const middle = new Map(quotes().map((q) => [`${q.product.id}~${q.unit}`, q.priced >= COMPARE ? q.middle : null]));
  return offers.filter((o) => isSealed(o.unit) && o.price && stockOf(o) === "open" && isCredible(o.supplier) && sound(o)).map((o): Deal => {
    const lead = toLead(o);
    const facts = factsOf(lead.supplier);
    const measured = offerPremium(o);
    const usual = middle.get(`${o.product}~${o.unit}`);
    return { lead, facts, measured, gap: gapOf(measured), market: usual && lead.converted !== null ? (lead.converted / usual - 1) * 100 : null, reach: reachOf(facts) };
  }).toSorted((a, b) => REACH.indexOf(a.reach) - REACH.indexOf(b.reach) || englishFirst(a.lead.product, b.lead.product) || (a.gap ?? a.market ?? Infinity) - (b.gap ?? b.market ?? Infinity));
}

export interface NextSet {
  id: string;
  /** English first where there is one. */
  editions: Product[];
  date: string | null;
}
/** Sets that are still to come, nearest first. Those without a date come last. Accessories and blisters are no sets. */
export function nextSets(today: string, all: Product[] = products): NextSet[] {
  const ahead = all.filter((p) => p.kind !== "accessory" && p.kind !== "blister" && (p.release_date === null || p.release_date >= today));
  return [...Map.groupBy(ahead, setOf)].map(([id, editions]) => ({
    id, editions: editions.toSorted((a, b) => a.language.localeCompare(b.language)), date: editions.map((p) => p.release_date).filter((d) => d !== null).toSorted()[0] ?? null,
  })).toSorted((a, b) => (a.date ?? "9").localeCompare(b.date ?? "9") || Number(b.id.length < a.id.length) - Number(a.id.length < b.id.length));
}

const STOCK_ORDER = ["open", "lapsed", "soon", "unknown", "out", "none"];
/** Rated credible or better, and known to sell this game. Those that can sell now and reach the owner come first. */
export const reliableStores = (all: Facts[]): Facts[] =>
  all.filter((f) => isCredible(f.s.id) && !unprotected(f.s) && (f.s.naruto_listed || f.leads.length > 0))
    .toSorted((a, b) => STOCK_ORDER.indexOf(a.stock) - STOCK_ORDER.indexOf(b.stock) || REACH.indexOf(reachOf(a)) - REACH.indexOf(reachOf(b)) || b.trust.score! - a.trust.score! || b.trust.coverage - a.trust.coverage);
