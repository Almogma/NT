/** What one unit costs by the time it is at the door in Israel, on the ways that can really be used: straight from the store, through ShipMyCards and through Redbox.
 * The sums are those of ways.ts. The site and the Telegram bot both show what comes out of here, so they always agree. */
import forwardersJson from "../../data/forwarders.json";
import type { Forwarder, Money, ShippingRate, Source } from "./data";
import type { Rates } from "./exchange";
import { ways, type CostPart, type CostPartKey, type ProductFacts, type Route, type RouteCost, type RouteOptions, type ShopFacts } from "./ways";

export const WAYS = ["direct", "shipmycards", "redbox_us", "redbox_eu"] as const;
export type Way = (typeof WAYS)[number];

/** A price of the shop for one order. The bot's copy leaves out the page it is on, and what has no value. */
export type Rate = Pick<ShippingRate, "to"> & Partial<ShippingRate>;

export interface DoorOffer {
  price: Money;
  /** A deposit is not what the goods cost, so nothing can be worked out from it. */
  deposit: boolean;
  unit: string | null;
  /** How many units in one order. One when left out. */
  units?: number;
  product: ProductFacts;
  shop: Omit<ShopFacts, "rates"> & {
    rates?: readonly Rate[];
    /** Whether it delivers to a forwarder's address in the USA, and in the Netherlands. Null when nobody knows. */
    america: boolean | null;
    netherlands: boolean | null;
  };
}

export interface DoorWay {
  way: Way;
  /** In shekels. The real cost is higher while something is missing. */
  total: number;
  /** What the total leaves out. A tax that is too low only because of another missing part is not named again. */
  missing: CostPartKey[];
  /** Every part that costs something. */
  parts: CostPart[];
  /** Pages behind the shipping price. */
  sources: Source[];
}
export interface Door {
  /** The best way first. Empty when none is known. */
  ways: DoorWay[];
  /** Whether every way was ruled out, or else some are only not known. */
  closed: boolean;
  /** ShipMyCards does not publish its postage. Below this many shekels it would be the cheapest. Null when it would not be, or when it cannot be told. */
  postage_below: number | null;
}

const forwarders = forwardersJson as Forwarder[];
const find = (id: string): Forwarder => forwarders.find((f) => f.id === id)!;
const [SHIPMYCARDS, REDBOX] = [find("shipmycards"), find("redbox-parcel")];
const ROUTES: Record<Way, Route> = {
  direct: { id: "direct", kind: "direct" },
  // Arizona is its main address, with the lower fees.
  shipmycards: { id: "shipmycards", kind: "forwarder", forwarder: SHIPMYCARDS, plan: null, warehouse: "AZ" },
  redbox_us: { id: "redbox_us", kind: "forwarder", forwarder: REDBOX, plan: null, warehouse: "US" },
  redbox_eu: { id: "redbox_eu", kind: "forwarder", forwarder: REDBOX, plan: null, warehouse: "NL" },
};
/** Fees of the buyer's own card or bank. They are the same on every way, and are named once beside the sum. */
const OWN_FEES: readonly CostPartKey[] = ["payment_fee", "conversion_fee"];
/** Which company brings it is seldom known, so clearance is counted by DHL's price list, the one that is published. */
const OPTIONS: RouteOptions = { purpose: "personal", insured: false, carrier: "dhl", storageDays: 0, paymentFeePercent: null, conversionFeePercent: null, dutyPercent: null };

function summed(way: Way, cost: RouteCost): DoorWay {
  const missing = cost.parts.filter((p) => p.status === "missing" && !OWN_FEES.includes(p.key) && !p.reasons.includes("base_incomplete"));
  const parts = cost.parts.filter((p) => p.ils && !OWN_FEES.includes(p.key));
  return { way, total: cost.total, missing: missing.map((p) => p.key), parts, sources: cost.parts.find((p) => p.key === "international_shipping")!.sources };
}

/** Whether a forwarder's American address can receive from the shop. The owner's rule: a shop that ships to the USA ships there, and what it says of forwarders comes first. */
export const reachesAmerica = (forwarder: boolean | null, usa: boolean | null, country: string | null): boolean | null => forwarder ?? usa ?? (country === "US" ? true : null);

export const NOTES = ["postage", "insurance", "salestax", "note"] as const;
/** What has to be said beside the sums. */
export function notesOf({ ways: found, postage_below }: Door, country: string | null): (typeof NOTES)[number][] {
  const says = { postage: postage_below !== null, insurance: found.some((w) => w.way.startsWith("redbox")), salestax: country === "US" && found.some((w) => w.way !== "direct"), note: found.length > 0 };
  return NOTES.filter((n) => says[n]);
}

/** Null when there is no price to start from, or no exchange rate for it. */
export function toDoor({ price, deposit, unit, units = 1, product, shop }: DoorOffer, rates: Rates | null): Door | null {
  if (deposit) return null;
  const { routeCost } = ways({ shop: () => ({ ...shop, rates: (shop.rates ?? []).map((r) => ({ url: "", checked_at: "", kind: "retailer_page", price: null, from: null, up_to: null, up_to_kg: null, ...r })) }), product: () => product });
  const israel = shop.israel === "confirmed" ? true : shop.israel === "no" || shop.israel === "forwarder" ? false : null;
  const reach: Record<Way, boolean | null> = { direct: israel, shipmycards: shop.america, redbox_us: shop.america, redbox_eu: shop.netherlands };
  // Goods that are in Israel already do not go abroad first.
  const open = WAYS.filter((w) => reach[w] && (shop.country !== "IL" || w === "direct"));
  const purchase = { id: "door", supplier: "door", lines: [{ label: "", quantity: units, price, product: "door", unit }], parcels: 1, domesticShipping: null, directShipping: null };
  const costs = open.map((w) => routeCost([purchase], ROUTES[w], OPTIONS, rates));
  if (!routeCost([purchase], ROUTES.direct, OPTIONS, rates)) return null;
  // A gap makes a sum look low, so a way with fewer gaps comes first.
  const found = open.map((w, i) => summed(w, costs[i]!)).toSorted((a, b) => a.missing.length - b.missing.length || a.total - b.total);
  return { ways: found, closed: WAYS.every((w) => reach[w] === false), postage_below: postageBelow(found) };
}

function postageBelow([best, ...others]: DoorWay[]): number | null {
  const cards = others.find((w) => w.way === "shipmycards");
  if (!best || !cards) return null;
  // Only when postage is all that sets them apart. Any other gap has to be the same on both.
  const rest = cards.missing.filter((k) => k !== "international_shipping");
  if (rest.length === cards.missing.length || rest.join() !== best.missing.join()) return null;
  const vat = cards.parts.some((p) => p.key === "vat");
  const room = (best.total - cards.total) / (vat ? 1.18 : 1);
  return room > 0 ? room : null;
}
