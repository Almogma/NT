/** Whether a store delivers to each place the owner can receive at, as far as its own pages say. */
import scoring from "../../data/scoring.json";
import type { Claim, DestinationRecord, Shipping, Supplier } from "./data";
import { daysBetween, today } from "./dates";
import { shippingStatus } from "./stores";

export const PLACES = ["israel", "usa", "europe", "arizona", "shipmycards"] as const;
export type Place = (typeof PLACES)[number];

/** "verified" is the checkout itself, "policy" is what a page says. "unknown" is never a no. */
export const PLACE_STATUSES = ["verified", "policy", "restricted", "inquiry", "login", "unsupported", "reverify", "unknown"] as const;
export type PlaceStatus = (typeof PLACE_STATUSES)[number];

/** An answer that nobody confirmed for this many days has to be checked again. The agents use the same number. */
export const REVERIFY_AFTER_DAYS = scoring.recheck_days.background;

export interface PlaceAnswer {
  status: PlaceStatus;
  /** What it was before it grew old, only with "reverify". */
  before: PlaceStatus | null;
  evidence: Claim[];
  /** When it was last read, or null when it never was. */
  checkedAt: string | null;
  cost: Claim | null;
  deliveryTime: Claim | null;
  /** The answer follows from the one about the USA. No page names this address itself. */
  fromUsa?: true;
  /** Only for Europe: whether the Netherlands is among the countries, or null when the page does not say. */
  netherlands?: "yes" | "no" | null;
}

const NOT_READ: PlaceAnswer = { status: "unknown", before: null, evidence: [], checkedAt: null, cost: null, deliveryTime: null };

/** A Shopify store publishes the countries that its checkout accepts. */
const fromCheckout = (evidence: Claim[]): boolean => evidence.some((c) => c.url.endsWith("/meta.json"));

function answer(status: PlaceStatus, evidence: Claim[], now: string, extra: Pick<PlaceAnswer, "cost" | "deliveryTime">, failed = false): PlaceAnswer {
  const checkedAt = evidence.map((c) => c.checked_at).toSorted().at(-1) ?? null;
  const old = status !== "unknown" && checkedAt !== null && (daysBetween(checkedAt, now) > REVERIFY_AFTER_DAYS || failed);
  return { status: old ? "reverify" : status, before: old ? status : null, evidence, checkedAt, ...extra };
}

function toIsrael(s: Supplier, now: string): PlaceAnswer {
  const { evidence, cost, delivery_time: deliveryTime } = s.shipping;
  const yes = fromCheckout(evidence) ? "verified" : "policy";
  const status = ({ confirmed: yes, no: "unsupported", forwarder: "unsupported", inquiry: "inquiry", international_unconfirmed: "unknown", not_investigated: "unknown" } as const)[shippingStatus(s)];
  return answer(status, evidence, now, { cost, deliveryTime }, s.shipping.reverify);
}

function delivery(said: Shipping["usa"], now: string, failed?: boolean): PlaceAnswer {
  if (!said) return NOT_READ;
  const status = said.answer === "no" ? "unsupported" : fromCheckout(said.evidence) ? "verified" : "policy";
  return answer(status, said.evidence, now, { cost: said.cost ?? null, deliveryTime: said.delivery_time ?? null }, failed);
}
/** The monitoring does not read this answer, so its failed looks say nothing about it. */
const toEurope = ({ shipping: { europe } }: Supplier, now: string): PlaceAnswer => (europe ? { ...delivery(europe, now), netherlands: europe.netherlands ?? null } : NOT_READ);

const recorded = (place: DestinationRecord | null | undefined, now: string): PlaceAnswer =>
  place ? answer(place.status, place.evidence, now, { cost: place.cost ?? null, deliveryTime: place.delivery_time ?? null }) : NOT_READ;

/**
 * ShipMyCards receives at an American address, so the owner counts a store that ships to the USA as one that ships there.
 * What a store says about the address itself, such as refusing forwarding companies, comes first.
 */
function americanAddress(place: DestinationRecord | null | undefined, usa: PlaceAnswer, now: string): PlaceAnswer {
  const own = recorded(place, now);
  if (own.status !== "unknown" || usa.status === "unknown") return own;
  return { ...usa, status: usa.status === "verified" ? "policy" : usa.status, before: usa.before === "verified" ? "policy" : usa.before, fromUsa: true };
}

export function destinationsOf(s: Supplier, now = today()): Record<Place, PlaceAnswer> {
  const usa = delivery(s.shipping.usa, now, s.shipping.reverify);
  return { israel: toIsrael(s, now), usa, europe: toEurope(s, now), arizona: americanAddress(s.shipping.arizona, usa, now), shipmycards: americanAddress(s.shipping.shipmycards, usa, now) };
}

/** Only these two are a yes. An old yes has to be checked again before it counts. */
export const accepts = (a: PlaceAnswer): boolean => a.status === "verified" || a.status === "policy";
