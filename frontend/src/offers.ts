import { boxesIn, productById, supplierById, type Offer, type Product, type Supplier } from "./data";
import { holdOf } from "./held";
import { convert, displayCurrency } from "./money";
import { stockOf } from "./stock";

export interface Lead {
  offer: Offer;
  product: Product;
  supplier: Supplier;
  /** Price of one box in the display currency, when the unit is a box or a case of known size. A deposit is no price of a box. */
  perBox: number | null;
  /** Price of the listed unit in the display currency. */
  converted: number | null;
}

export { displayCurrency };

/** Stable across releases of the data, unlike a position in the list. */
export const offerKey = (o: Pick<Offer, "supplier" | "product" | "unit">): string => `${o.supplier}~${o.product}~${o.unit}`;

/** Open when it was last read, however long ago that was. */
export const wasOpen = (o: Pick<Offer, "state">): boolean => o.state === "preorder" || o.state === "in_stock";
/** Can be ordered now, as far as anyone knows: open, and read within the last day. The one meaning of "open" on every page. */
export const isOpen = (o: Pick<Offer, "state" | "checked_at">): boolean => stockOf(o) === "open";

export function toLead(offer: Offer, currency = displayCurrency()): Lead {
  const product = productById.get(offer.product)!;
  const converted = offer.price && convert(offer.price, currency);
  const boxes = boxesIn(offer.unit, product);
  return {
    offer,
    product,
    supplier: supplierById.get(offer.supplier)!,
    converted,
    perBox: converted !== null && boxes && offer.price_kind !== "deposit" ? converted / boxes : null,
  };
}

/** Price of one piece as the product is sold singly: a box of a set, or the deck or blister itself. Null when a unit's size is not known. */
export function perPiece({ offer, product, perBox, converted }: Lead): number | null {
  if (converted === null || offer.price_kind === "deposit") return null;
  if (product.kind === "booster_pack") return perBox; // A loose pack is not a small box.
  if (offer.unit === product.kind) return converted;
  const pack = product.units.find((u) => u.kind === offer.unit && u.contains === product.kind);
  return pack ? converted / pack.quantity : null;
}
/** The prices of single pieces that can be paid now. Without any, the last one that was read, which is a memory and not an offer. */
export function piecePrices(leads: Lead[]): { now: number[]; last: { lead: Lead; price: number } | null } {
  const priced = leads.flatMap((lead) => { const price = perPiece(lead); return price === null ? [] : [{ lead, price }]; });
  const now = priced.filter((x) => isOpen(x.lead.offer) && !holdOf(x.lead.offer)).map((x) => x.price).toSorted((a, b) => a - b);
  return { now, last: now.length ? null : (priced.toSorted((a, b) => b.lead.offer.checked_at.localeCompare(a.lead.offer.checked_at) || a.price - b.price)[0] ?? null) };
}

/** Cheapest box first, then other priced units, and listings without a price last. */
export function byPrice(a: Lead, b: Lead): number {
  const rank = (l: Lead) => (l.perBox !== null ? 0 : l.converted !== null ? 1 : l.offer.price ? 2 : 3);
  return rank(a) - rank(b) || (a.perBox ?? a.converted ?? 0) - (b.perBox ?? b.converted ?? 0);
}

/** The owner buys mainly English cards, so these stand first. The rest are shown after them, none before another. */
export const englishFirst = (a: Product | undefined, b: Product | undefined): number => Number(b?.language === "en") - Number(a?.language === "en");

/** Offers someone can act on now. Those that the ranking holds back stand last, whatever their price. */
export const openLeads = (all: Offer[]): Lead[] => all.filter(isOpen).map((o) => toLead(o)).toSorted((a, b) => Number(holdOf(a.offer) !== null) - Number(holdOf(b.offer) !== null) || byPrice(a, b));

/** Two listings compare side by side only when they sell the same thing in the same amount. */
export const comparable = (a: Offer, b: Offer): boolean => a.product === b.product && a.unit === b.unit;

export type Freshness = "fresh" | "aging" | "stale";
/** Listings move fast before a launch, so a price is old after two days and stale after a week. */
export function freshness(checkedAt: string, now = Date.now()): Freshness {
  const hours = (now - Date.parse(checkedAt)) / 3_600_000;
  return hours <= 48 ? "fresh" : hours <= 168 ? "aging" : "stale";
}
