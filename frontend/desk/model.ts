/**
 * What the private desk keeps. These records hold real orders and quotes, so they live only in the owner's private
 * database. This folder is public and has the code, never a record.
 */
import type { Money } from "../src/data";
import { newDeal, STAGES, type Deal, type Stage } from "../src/mine";

/** How sure it is that the goods will come. An advertised stock number is not a confirmed allocation. */
export const ALLOCATIONS = ["physical", "distributor_confirmed", "retailer_confirmed", "expected", "unconfirmed", "interest", "depends"] as const;
export type Allocation = (typeof ALLOCATIONS)[number];
export const isFirm = (a: Allocation | null): boolean => a === "physical" || a === "distributor_confirmed" || a === "retailer_confirmed";

/** What was known about the supplier when the order was made, to see later what changed. */
export interface Said {
  text: string;
  text_he?: string | null;
}
export interface Baseline {
  at: string;
  score: number | null;
  status: string;
  risks: Said[];
  /** Policy wording by topic, with where it was read. */
  terms: Record<string, (Said & { url: string })[]>;
}

/** The site's own order, so its backup file opens here, and what planning needs on top. Fields the site does not know pass through it untouched. */
export interface Order extends Deal {
  allocation: Allocation | null;
  /** null means nobody asked yet. It is never treated as yes. */
  refundable: boolean | null;
  received: number | null;
  /** The day by which the supplier said the allocation would be confirmed. */
  confirmBy: string;
  shipping: Money | null;
  /** The shipping was paid together with the goods, so it is at risk with them. */
  shippingPaid: boolean;
  /** The store's order number. Records of one store with the same number are shown as one order. */
  number: string;
  /** The last day to open a dispute with whoever took the payment. */
  disputeBy: string;
  quote: string | null;
  cancelled: boolean;
  baseline: Baseline | null;
}
export const newOrder = (over: Partial<Order> = {}): Order => ({
  ...newDeal(), allocation: null, refundable: null, received: null, confirmBy: "", shipping: null, shippingPaid: false, number: "", disputeBy: "", quote: null, cancelled: false, baseline: null, ...over,
});

export const reached = (o: Pick<Deal, "stage">, stage: Stage): boolean => STAGES.indexOf(o.stage) >= STAGES.indexOf(stage);

export interface Target {
  id: string;
  product: string;
  unit: string;
  quantity: number;
}
/** Money meant for a supplier that no order covers yet. It is a plan, not a debt. */
export interface Instalment {
  id: string;
  supplier: string | null;
  supplierName: string;
  due: string;
  amount: number;
  currency: string;
  paid: boolean;
}
export interface Plan {
  budget: Money | null;
  /** Highest acceptable percent above the official price. */
  maxPremium: number | null;
  suppliers: string[];
  destinations: string[];
}
export const NO_PLAN: Plan = { budget: null, maxPremium: null, suppliers: [], destinations: [] };

export interface Limits {
  /** Percent of the money at risk held by one supplier or one country. */
  share: number;
  /** Below this many shekels at risk, a high share is not worth an alert. */
  floor: number;
  scoreDrop: number;
  paymentDays: number;
  recheckDays: number;
}
export const LIMITS: Limits = { share: 50, floor: 1000, scoreDrop: 10, paymentDays: 14, recheckDays: 30 };

export interface ScenarioLine {
  id: string;
  supplier: string | null;
  supplierName: string;
  product: string;
  unit: string;
  quantity: number;
  /** For one unit. null while the price is not known. */
  price: number | null;
  currency: string;
  /** Of the store's parcel: to Israel, or to the forwarder's warehouse. Lines from one store that go the same way are one order, and their amounts are added. */
  shipping: Money | null;
  allocation: Allocation | null;
  route: "israel" | "forwarder" | null;
  depositPercent: number | null;
}
export interface SavedScenario {
  id: string;
  name: string;
  /** Built from the orders themselves, so it is weighed against the whole budget: what is left already excludes them. */
  own?: boolean;
  lines: ScenarioLine[];
  /** The owner's own figure for all the forwarder's fees. It replaces the published ones. */
  forwarding: Money | null;
  /** Id of a forwarder from the data. Without one, nothing is known of its fees. */
  forwarder?: string | null;
  plan?: string | null;
  warehouse?: string | null;
  /** Everything at the warehouse leaves as one shipment. */
  combine?: boolean;
  /** The owner's own figure for the taxes on the way: sales tax and import into the warehouse's country. */
  abroad?: Money | null;
  /** From the warehouse to Israel. */
  onward?: Money | null;
  purpose?: "personal" | "resale";
  carrier?: string | null;
  storageDays?: number | null;
  insured?: boolean;
  paymentFeePercent: number | null;
  conversionFeePercent: number | null;
  dutyPercent: number | null;
}

export const QUOTE_FIELDS = [
  "supplier", "product", "language", "code", "unit", "quantity", "boxPrice", "casePrice", "currency", "deposit", "payBy", "shipping", "allocation", "expires",
] as const;
export type QuoteField = (typeof QUOTE_FIELDS)[number];
/** A value read from a quote. `said` is the supplier's own wording, so the owner can check it. */
export interface Read {
  value: string;
  said: string;
  /** The wording was found in the original. Always false for a picture, which code cannot search. */
  found: boolean;
}
export type QuoteLine = Partial<Record<QuoteField, Read>>;
export const CHANNELS = ["email", "discord", "telegram", "facebook", "instagram", "whatsapp", "pdf", "invoice", "screenshot", "spreadsheet", "manual"] as const;
export type Channel = (typeof CHANNELS)[number];
export interface Quote {
  id: string;
  at: string;
  channel: Channel;
  file: string;
  /** The original wording, kept as it came. */
  text: string;
  /** Id of the uploaded original picture or PDF. */
  asset: string | null;
  print: string;
  by: "rules" | "claude" | "owner";
  lines: QuoteLine[];
  state: "waiting" | "approved" | "rejected";
  /** Orders made from it. */
  orders: string[];
}
