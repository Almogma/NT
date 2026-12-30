import { boxesIn, productById, supplierById, type Offer, type Product, type Supplier } from "./data";
import { convert, displayCurrency } from "./money";

export interface Lead {
  offer: Offer;
  product: Product;
  supplier: Supplier;
  /** Price of one box in the display currency, when the unit is a box or a case of known size. */
  perBox: number | null;
  /** Price of the listed unit in the display currency. */
  converted: number | null;
}

export { displayCurrency };

/** Stable across releases of the data, unlike a position in the list. */
export const offerKey = (o: Pick<Offer, "supplier" | "product" | "unit">): string => `${o.supplier}~${o.product}~${o.unit}`;

export const isOpen = (o: Offer): boolean => o.state === "preorder" || o.state === "in_stock";

export function toLead(offer: Offer, currency = displayCurrency()): Lead {
  const product = productById.get(offer.product)!;
  const converted = offer.price && convert(offer.price, currency);
  const boxes = boxesIn(offer.unit, product);
  return {
    offer,
    product,
    supplier: supplierById.get(offer.supplier)!,
    converted,
    perBox: converted !== null && boxes ? converted / boxes : null,
  };
}

/** Cheapest box first, then other priced units, and listings without a price last. */
export function byPrice(a: Lead, b: Lead): number {
  const rank = (l: Lead) => (l.perBox !== null ? 0 : l.converted !== null ? 1 : l.offer.price ? 2 : 3);
  return rank(a) - rank(b) || (a.perBox ?? a.converted ?? 0) - (b.perBox ?? b.converted ?? 0);
}

/** The owner buys mainly English cards, so these stand first. The rest are shown after them, none before another. */
export const englishFirst = (a: Product | undefined, b: Product | undefined): number => Number(b?.language === "en") - Number(a?.language === "en");

/** Offers someone can act on now. */
export const openLeads = (all: Offer[]): Lead[] => all.filter(isOpen).map((o) => toLead(o)).toSorted(byPrice);

/** Two listings compare side by side only when they sell the same thing in the same amount. */
export const comparable = (a: Offer, b: Offer): boolean => a.product === b.product && a.unit === b.unit;

export type Freshness = "fresh" | "aging" | "stale";
/** Listings move fast before a launch, so a price is old after two days and stale after a week. */
export function freshness(checkedAt: string, now = Date.now()): Freshness {
  const hours = (now - Date.parse(checkedAt)) / 3_600_000;
  return hours <= 48 ? "fresh" : hours <= 168 ? "aging" : "stale";
}
