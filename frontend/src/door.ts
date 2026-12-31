/** What one unit costs by the time it is at the door in Israel, on the ways that can really be used: straight from the store, through ShipMyCards and through Redbox.
 * The sums are those of ways.ts. The site and the Telegram bot both show what comes out of here, so they always agree. */
import forwardersJson from "../../data/forwarders.json";
import type { Forwarder, MinimumOrder, Money, ShippingRate, Source } from "./data";
import { exchange, type Rates } from "./exchange";
import { boxesIn } from "./units";
import { gapsIn, vatPercent, ways, type CostPart, type CostPartKey, type ProductFacts, type Route, type RouteCost, type RouteOptions, type ShopFacts, type Warning } from "./ways";

export const WAYS = ["direct", "shipmycards", "redbox_us", "redbox_eu"] as const;
export type Way = (typeof WAYS)[number];

/** A price of the shop for one order. The bot's copy leaves out the page it is on, and what has no value. */
export type Rate = Pick<ShippingRate, "to"> & Partial<ShippingRate>;

export type Least = Pick<MinimumOrder, "amount" | "boxes">;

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
    /** The smallest order it takes. */
    minimum?: Least | null;
  };
}

export interface DoorWay {
  way: Way;
  /** In shekels. The real cost is higher while something is missing. */
  total: number;
  /** What the total leaves out. */
  missing: CostPartKey[];
  /** Every part that costs something. */
  parts: CostPart[];
  /** Pages behind the shipping price. */
  sources: Source[];
  /** What can stop or change the order although it is in no sum. */
  warnings: Warning[];
}
export interface Door {
  /** The best way first. Empty when none is known. */
  ways: DoorWay[];
  /** Whether every way was ruled out, or else some are only not known. */
  closed: boolean;
  /** ShipMyCards does not publish its postage. Below this many shekels it would be the cheapest. Null when it would not be, or when it cannot be told. */
  postage_below: number | null;
  /** The store's smallest order, when this one is below it. Then no way is open. */
  least: Least | null;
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
  const missing = gapsIn(cost.parts).filter((p) => !OWN_FEES.includes(p.key));
  const parts = cost.parts.filter((p) => p.ils && !OWN_FEES.includes(p.key));
  return { way, total: cost.total, missing: missing.map((p) => p.key), parts, sources: cost.parts.find((p) => p.key === "international_shipping")!.sources, warnings: cost.warnings };
}
/** A gap makes a sum look low, and a forwarder that does not say it sends to Israel is a gap too. */
export const gaps = (w: Pick<DoorWay, "missing" | "warnings">): number => w.missing.length + Number(w.warnings.includes("israel_unconfirmed"));
/** The best sum first: the fewest gaps, then the lowest. What has no sum goes last. */
export const byDoor = (a: Pick<DoorWay, "missing" | "warnings" | "total"> | null, b: Pick<DoorWay, "missing" | "warnings" | "total"> | null): number =>
  a && b ? gaps(a) - gaps(b) || Number(a.warnings.includes("israel_unconfirmed")) - Number(b.warnings.includes("israel_unconfirmed")) || a.total - b.total : Number(!a) - Number(!b);

function below(least: Least | null | undefined, { price, unit, product }: DoorOffer, units: number, rates: Rates | null): boolean {
  if (least?.boxes && (unit === null ? 0 : (boxesIn(unit, product) ?? 0)) * units < least.boxes) return true;
  if (!least?.amount) return false;
  const worth = exchange(price, least.amount.currency, rates);
  return worth === null || Math.round(worth * units * 100) < Math.round(least.amount.amount * 100);
}

/** Whether a forwarder's American address can receive from the shop. The owner's rule: a shop that ships to the USA ships there, and what it says of forwarders comes first. */
export const reachesAmerica = (forwarder: boolean | null, usa: boolean | null, country: string | null): boolean | null => forwarder ?? usa ?? (country === "US" ? true : null);

/** Those that belong in the one line beside the sum. */
export const WARNED = ["israel_unconfirmed", "commercial_rules"] as const;
export const warned = (w: DoorWay): (typeof WARNED)[number][] => WARNED.filter((x) => w.warnings.includes(x));

export const NOTES = ["postage", "insurance", "together", "note"] as const;
/** What has to be said beside the sums. */
export function notesOf({ ways: found, postage_below }: Door, country: string | null): (typeof NOTES)[number][] {
  const says = { postage: postage_below !== null, insurance: found.some((w) => w.way.startsWith("redbox")), together: country !== "IL" && found.some((w) => !w.missing.includes("duty")), note: found.length > 0 };
  return NOTES.filter((n) => says[n]);
}

/** Null when there is no price to start from, or no exchange rate for it. */
export function toDoor(offer: DoorOffer, rates: Rates | null): Door | null {
  const { price, deposit, unit, units = 1, product, shop } = offer;
  if (deposit) return null;
  const { routeCost } = ways({ shop: () => ({ ...shop, rates: (shop.rates ?? []).map((r) => ({ url: "", checked_at: "", kind: "retailer_page", price: null, from: null, up_to: null, up_to_kg: null, ...r })) }), product: () => product });
  const israel = shop.israel === "confirmed" ? true : shop.israel === "no" || shop.israel === "forwarder" ? false : null;
  const reach: Record<Way, boolean | null> = { direct: israel, shipmycards: shop.america, redbox_us: shop.america, redbox_eu: shop.netherlands };
  // Goods that are in Israel already do not go abroad first.
  const open = WAYS.filter((w) => reach[w] && (shop.country !== "IL" || w === "direct"));
  const purchase = { id: "door", supplier: "door", lines: [{ label: "", quantity: units, price, product: "door", unit }], parcels: 1, domesticShipping: null, directShipping: null };
  const costs = open.map((w) => routeCost([purchase], ROUTES[w], OPTIONS, rates));
  if (!routeCost([purchase], ROUTES.direct, OPTIONS, rates)) return null;
  if (below(shop.minimum, offer, units, rates)) return { ways: [], closed: false, postage_below: null, least: shop.minimum! };
  const found = open.map((w, i) => summed(w, costs[i]!)).toSorted(byDoor);
  return { ways: found, closed: WAYS.every((w) => reach[w] === false), postage_below: postageBelow(found), least: null };
}

function postageBelow([best, ...others]: DoorWay[]): number | null {
  const cards = others.find((w) => w.way === "shipmycards");
  if (!best || !cards) return null;
  // Only when postage is all that sets them apart. Any other gap has to be the same on both.
  const rest = cards.missing.filter((k) => k !== "international_shipping");
  if (rest.length === cards.missing.length || rest.join() !== best.missing.join()) return null;
  const vat = cards.parts.some((p) => p.key === "vat");
  const room = (best.total - cards.total) / (vat ? 1 + vatPercent() / 100 : 1);
  return room > 0 ? room : null;
}
