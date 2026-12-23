import eventsJson from "../../data/events.json";
import monitoringJson from "../../data/monitoring.json";
import offersJson from "../../data/offers.json";
import productsJson from "../../data/products.json";
import suppliersJson from "../../data/suppliers.json";

export type Verification = "unverified" | "corroborated" | "verified";
export type Language = "en" | "ja";

export interface Source {
  url: string;
  checked_at: string;
  kind: "official_statement" | "supplier_document" | "retailer_page";
}
export interface Money {
  amount: number;
  currency: string;
}
export interface Unit {
  kind: string;
  contains: string;
  quantity: number;
  status: Verification;
  sources: Source[];
}
export interface Product {
  id: string;
  code: string | null;
  language: Language;
  kind: string;
  name: string;
  name_ja: string | null;
  release_date: string | null;
  msrp: Money | null;
  status: Verification;
  official_url: string | null;
  contents: { text: string; status: Verification; source: Source }[];
  units: Unit[];
  note: string | null;
  sources: Source[];
}
export interface Claim extends Source {
  text: string;
}
export interface Risk extends Claim {
  rule: string;
  severity: number;
}
export type SupplierStatus =
  | "verified_supplier"
  | "trusted_candidate"
  | "needs_verification"
  | "high_risk"
  | "blacklisted";
export interface Supplier {
  id: string;
  name: string;
  country: string | null;
  region: string | null;
  kind: "distributor" | "wholesaler" | "retailer" | "marketplace_seller";
  website: string | null;
  status: SupplierStatus;
  naruto_listed: boolean;
  ships_to_israel: boolean | null;
  accepts_paypal: boolean | null;
  wholesale: boolean | null;
  requires_tcg_plus: boolean | null;
  contacts: { channel: "email" | "phone" | "whatsapp"; value: string; source: Source }[];
  claims: Claim[];
  risks: Risk[];
}
export type OfferState = "announced" | "interest_list" | "preorder" | "in_stock" | "sold_out" | "unknown";
export interface Offer {
  supplier: string;
  product: string;
  unit: string;
  price: Money | null;
  state: OfferState;
  quantity: number | null;
  max_per_customer: number | null;
  note: string | null;
  url: string;
  checked_at: string;
  status: Verification;
}
export interface CalendarEvent {
  id: string;
  title: string;
  start: string;
  end: string | null;
  kind: "release" | "sale" | "deadline" | "event";
  language: Language;
  status: Verification;
  note: string | null;
  source: Source;
}
export interface MonitoringSource {
  id: string;
  name: string;
  kind: string;
  method: string;
  feasibility: "ready" | "permission" | "paid" | "manual";
  limits: string;
  ai_allowed: "yes" | "no" | "per_source" | "unchecked";
  terms_url: string | null;
  phase: number;
  needs_from_you: string | null;
  state: "not_connected" | "connected";
}

// The backend validates these files in CI (`python -m ntintel.dataset`).
export const products = productsJson as Product[];
export const suppliers = suppliersJson as Supplier[];
export const offers = offersJson as Offer[];
export const events = (eventsJson as CalendarEvent[]).toSorted((a, b) => a.start.localeCompare(b.start));
export const monitoring = monitoringJson as MonitoringSource[];

export const productById = new Map(products.map((p) => [p.id, p]));
export const supplierById = new Map(suppliers.map((s) => [s.id, s]));

export const lastChecked = [
  ...offers.map((o) => o.checked_at),
  ...suppliers.flatMap((s) => s.claims.map((c) => c.checked_at)),
]
  .toSorted()
  .at(-1)!;

/** How many boxes a unit holds, or null when it is not a whole number of boxes. */
export function boxesIn(unit: string, product: Product): number | null {
  if (unit === "booster_box") return 1;
  if (unit === "booster_case") return product.units.find((u) => u.kind === unit)?.quantity ?? null;
  return null;
}
