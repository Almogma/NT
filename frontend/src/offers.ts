import { boxesIn, productById, supplierById, type Offer, type Product, type Supplier } from "./data";
import { convert } from "./money";
import { load } from "./store";

export interface Lead {
  offer: Offer;
  product: Product;
  supplier: Supplier;
  /** Price of one box in the display currency, when the unit is a box or a case. */
  perBox: number | null;
  /** Price of the listed unit in the display currency. */
  converted: number | null;
}

export const displayCurrency = (): string => load("currency", "ILS");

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

/** Offers someone can act on now, cheapest box first and unpriced last. */
export function openLeads(all: Offer[]): Lead[] {
  return all
    .filter((o) => o.state === "preorder" || o.state === "in_stock")
    .map((o) => toLead(o))
    .toSorted((a, b) => (a.perBox ?? Infinity) - (b.perBox ?? Infinity));
}
