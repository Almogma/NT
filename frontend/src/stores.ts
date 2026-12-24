/** What a store's record says about it at a glance. */
import { recordOf, type ReviewProfile } from "./credibility";
import { offers, type Claim, type ShippingStatus, type Supplier } from "./data";
import type { Tone } from "./signs";
import { toLead } from "./offers";

export const reachesIsrael = (s: Supplier): boolean =>
  s.ships_to_israel === true || s.shipping.status === "confirmed" || s.shipping.status === "forwarder";
/** Older records only say yes or no. */
export const shippingStatus = (s: Supplier): ShippingStatus =>
  s.shipping.status !== "not_investigated" ? s.shipping.status : s.ships_to_israel === true ? "confirmed" : s.ships_to_israel === false ? "no" : "not_investigated";
export const shippingTone = (status: ShippingStatus): Tone => (status === "confirmed" || status === "forwarder" ? "yes" : status === "no" ? "no" : "maybe");

export const DESTINATIONS = ["israel", "usa"] as const;
export type Destination = (typeof DESTINATIONS)[number];
export type Answer = "yes" | "no" | "unknown";
/** Only direct delivery is a yes. A warehouse that forwards parcels, or a store that merely says it ships abroad, is not. */
export function delivers(s: Supplier, to: Destination): Answer {
  if (to === "usa") return s.shipping.usa?.answer ?? "unknown";
  const status = shippingStatus(s);
  return status === "confirmed" ? "yes" : status === "no" ? "no" : "unknown";
}
export const deliveryClaims = (s: Supplier, to: Destination): Claim[] => (to === "usa" ? (s.shipping.usa?.evidence ?? []) : s.shipping.evidence);

export const takesPaypal = (s: Supplier): boolean | null => (s.payments.some((p) => p.method === "paypal") ? true : s.accepts_paypal);

export function cheapestBox(s: Supplier): number | null {
  const boxes = offers.filter((o) => o.supplier === s.id).map((o) => toLead(o).perBox).filter((x) => x !== null);
  return boxes.length ? Math.min(...boxes) : null;
}

/** The review page with the most reviews says the most. */
export const mainReview = (supplierId: string): ReviewProfile | undefined => recordOf.get(supplierId)?.reviews.toSorted((a, b) => b.count - a.count)[0];
/** Any scale, as stars out of five. */
export const outOfFive = (r: Pick<ReviewProfile, "rating" | "scale">): number => Math.round((r.rating / r.scale) * 50) / 10;

/** When anything about the store was last read. */
export const storeChecked = (s: Supplier): string | null =>
  [s.verified_at, recordOf.get(s.id)?.checked_at, ...offers.filter((o) => o.supplier === s.id).map((o) => o.checked_at)].filter((x) => x != null).toSorted().at(-1) ?? null;
