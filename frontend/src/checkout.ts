/**
 * How far a purchase is known to be possible, from a listing that exists to a shipping step that was seen.
 * No program opens a cart: a "cart" reading comes from a person. The twin of backend/ntintel/checkout.py;
 * both must give the answers in samples/checkout_cases.json.
 */
import checkoutsJson from "../../data/checkouts.json";
import { accountOf } from "./accounts";
import { offers, supplierById, type Claim, type Money, type Offer, type Supplier } from "./data";
import { offerKey, wasOpen } from "./offers";

export const FACTS = [
  "add_to_cart",
  "preorder_open",
  "max_quantity",
  "sealed_case",
  "login_required",
  "ships_to_israel",
  "ships_to_us",
  "shipping_options",
  "shipping_cost",
  "handling_fees",
  "discounts",
  "payment_options",
  "total",
  "item_price",
] as const;
export type FactName = (typeof FACTS)[number];
export const STAGES = ["listed", "available", "checkout", "shipping"] as const;
export type Stage = (typeof STAGES)[number];
export type Mark = "cost_unknown" | "restricted" | "manual";
export type ShippingState = "verified" | "stated" | "no" | "unknown";
export type Method = "page" | "policy" | "cart" | "store_reply";
export type Reason = "barred" | "sign_in" | "by_hand" | "unreachable" | "not_shown";

export interface CheckoutFact {
  fact: FactName;
  answer: "yes" | "no" | null;
  quantity: number | null;
  price: Money | null;
  method: Method | null;
  reason: Reason | null;
  source: Claim;
}
export interface Checkout {
  supplier: string;
  product: string;
  unit: string;
  facts: CheckoutFact[];
}
/** A fact as a page shows it. `old`: it was true once and no longer counts. `never`: nobody looked. */
export interface FactView extends Omit<CheckoutFact, "reason" | "source"> {
  reason: Reason | "never" | null;
  source: Claim | null;
  old: boolean;
}
export interface Purchase {
  /** Each stage includes the ones before it. */
  stage: Stage;
  marks: Mark[];
  shipping: ShippingState;
  /** The newest reading of the cart, whether it still counts or not. */
  readAt: string | null;
  /** Every fact, in the order of FACTS. */
  facts: FactView[];
}

const DAY = 86_400_000;
const LISTING = 7 * DAY;
const CART = 7 * DAY;
const POLICY = 30 * DAY;
const WAREHOUSE = "US";

export const checkouts = checkoutsJson as Checkout[];
const byOffer = new Map(checkouts.map((c) => [offerKey(c), c]));

const age = (iso: string, now: number): number => now - Date.parse(iso);
const counts = (f: { answer: string | null; method: Method | null; source: Claim | null }, now: number): boolean =>
  f.answer !== null && f.source !== null && age(f.source.checked_at, now) <= (f.method === "cart" || f.method === "page" ? CART : POLICY);

/** What the shop's own shipping pages said about Israel, if that was read recently. */
function policy(supplier: Supplier | undefined, now: number): "yes" | "no" | null {
  const { evidence = [], status } = supplier?.shipping ?? {};
  if (!evidence.some((c) => age(c.checked_at, now) <= POLICY)) return null;
  return status === "confirmed" ? "yes" : status === "no" ? "no" : null;
}

export function purchaseOf(offer: Offer, supplier: Supplier | undefined, record: Checkout | undefined, now = Date.now()): Omit<Purchase, "facts"> {
  const known = new Map((record?.facts ?? []).filter((f) => counts(f, now)).map((f) => [f.fact, f]));
  const answered = (name: FactName, answer: string, method?: Method): boolean => {
    const f = known.get(name);
    return f?.answer === answer && (!method || f.method === method);
  };
  const seenAt = Date.parse(offer.checked_at);
  // A newer look at the listing outweighs an older "no" from the cart, and the other way round.
  const closed = (["add_to_cart", "preorder_open"] as const).some((n) => answered(n, "no") && Date.parse(known.get(n)!.source.checked_at) >= seenAt);
  const available = wasOpen(offer) && now - seenAt <= LISTING && !closed;
  const checked = available && answered("add_to_cart", "yes", "cart");

  // A US shop may also send to the warehouse there.
  const routes: FactName[] = supplier?.country === WAREHOUSE ? ["ships_to_israel", "ships_to_us"] : ["ships_to_israel"];
  const israel = known.get("ships_to_israel")?.answer ?? policy(supplier, now);
  const seen = routes.some((r) => answered(r, "yes", "cart"));
  const shipping: ShippingState = seen ? "verified" : israel === "yes" || routes.some((r) => answered(r, "yes")) ? "stated" : israel === "no" ? "no" : "unknown";

  const marks: Mark[] = [];
  if ((shipping === "verified" || shipping === "stated") && !known.get("shipping_cost")?.price && !supplier?.shipping.israel_rate) marks.push("cost_unknown");
  if (offer.max_per_customer || answered("max_quantity", "yes")) marks.push("restricted");
  if (available && !(checked && seen)) marks.push("manual");
  const carts = (record?.facts ?? []).filter((f) => f.method === "cart").map((f) => f.source.checked_at);
  return {
    stage: !available ? "listed" : !checked ? "available" : seen ? "shipping" : "checkout",
    marks,
    shipping,
    readAt: carts.toSorted((a, b) => Date.parse(b) - Date.parse(a))[0] ?? null,
  };
}

const known = (fact: FactName, answer: "yes" | "no", method: Method, source: Claim, more: Partial<CheckoutFact> = {}): CheckoutFact => ({ fact, answer, quantity: null, price: null, method, reason: null, source, ...more });

/** What other records already say about a fact that no checkout reading covers. Only facts with a source of their own. */
function elsewhere(fact: FactName, offer: Offer, supplier: Supplier | undefined): CheckoutFact | null {
  const listing: Claim = { url: offer.url, checked_at: offer.checked_at, kind: "retailer_page", text: "", text_he: null, quote: null };
  const { shipping, payments = [] } = supplier ?? {};
  switch (fact) {
    case "preorder_open":
      return wasOpen(offer) || offer.state === "sold_out" ? known(fact, wasOpen(offer) ? "yes" : "no", "page", listing) : null;
    case "max_quantity":
      return offer.max_per_customer ? known(fact, "yes", "page", listing, { quantity: offer.max_per_customer }) : null;
    case "sealed_case": {
      const listed = offers.find((o) => o.supplier === offer.supplier && o.product === offer.product && o.unit === "booster_case");
      return listed ? known(fact, wasOpen(listed) ? "yes" : "no", "page", { ...listing, url: listed.url, checked_at: listed.checked_at }) : null;
    }
    case "login_required": {
      const access = accountOf(offer.supplier);
      return access && access.to_buy !== "unknown" ? known(fact, access.to_buy === "required" ? "yes" : "no", "policy", access.evidence[0]!) : null;
    }
    case "ships_to_israel": {
      const proof = shipping?.evidence.at(-1);
      return proof && (shipping?.status === "confirmed" || shipping?.status === "no") ? known(fact, shipping.status === "no" ? "no" : "yes", "policy", proof) : null;
    }
    case "shipping_cost":
      return shipping?.israel_rate ? known(fact, "yes", "policy", { ...listing, ...shipping.israel_rate.source }, { price: shipping.israel_rate.price }) : null;
    case "payment_options":
      return payments[0] ? known(fact, "yes", "policy", payments[0].evidence) : null;
    default:
      return null;
  }
}

export function checkoutOf(offer: Offer, now = Date.now()): Purchase {
  const supplier = supplierById.get(offer.supplier);
  const record = byOffer.get(offerKey(offer));
  const facts = FACTS.map((fact): FactView => {
    const read = record?.facts.find((f) => f.fact === fact);
    const other = elsewhere(fact, offer, supplier);
    // An unknown is worth less than what another record knows, and so is a reading that got old.
    const best = read && (counts(read, now) || !other) ? read : other;
    if (!best) return { fact, answer: null, quantity: null, price: null, method: null, reason: "never", source: null, old: false };
    return { ...best, quantity: best.quantity ?? null, price: best.price ?? null, reason: best.reason ?? null, old: best.answer !== null && !counts(best, now) };
  });
  return { ...purchaseOf(offer, supplier, record, now), facts };
}
