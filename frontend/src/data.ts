import eventsJson from "../../data/events.json";
import forwardersJson from "../../data/forwarders.json";
import importRulesJson from "../../data/import_rules.json";
import listingsJson from "../../data/listings.json";
import monitoringJson from "../../data/monitoring.json";
import offersJson from "../../data/offers.json";
import productsJson from "../../data/products.json";
import researchBacklogJson from "../../data/research_backlog.json";
import setsJson from "../../data/sets.json";
import suppliersJson from "../../data/suppliers.json";
import watchJson from "../../data/watch.json";
import { followed } from "./followed";
import { game } from "./game";
import { blocked } from "./store";

export type Verification = "unverified" | "corroborated" | "verified";
export type Language = "en" | "ja" | "fr";

export interface Source {
  url: string;
  checked_at: string;
  kind: "official_statement" | "supplier_document" | "retailer_page" | "third_party_report";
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
  barcodes?: Barcode[];
  aliases?: { text: string; source: Source }[];
  /** Where this edition is sold. No countries: the source does not list them. */
  sold_in?: { region: "global" | "japan" | "asia"; countries: string[]; source: Source }[];
}
/** `unit` is what the source sells under it. Shops also print a display's code on one deck. */
export interface Barcode {
  value: string;
  type: "upc" | "ean" | "jan";
  unit: string;
  status: Verification;
  sources: Source[];
}
export interface Claim extends Source {
  text: string;
  text_he?: string | null;
  /** The source's own wording, in its own language. */
  quote?: string | null;
}
/** Null or left out where the page gives no such figure. */
export interface MinimumOrder extends Claim {
  amount?: Money | null;
  boxes?: number | null;
}
export interface Risk extends Claim {
  rule: string;
  severity: number;
  /** The only game whose products it holds for. Left out when it holds for the whole store. */
  game?: string | null;
}
export type SupplierStatus =
  | "verified_supplier"
  | "trusted_candidate"
  | "needs_verification"
  | "high_risk"
  | "blacklisted";
export type LinkKind =
  | "facebook"
  | "instagram"
  | "x"
  | "discord"
  | "telegram"
  | "youtube"
  | "tiktok"
  | "marketplace"
  | "shipping_policy"
  | "refund_policy"
  | "payment_policy"
  | "wholesale"
  | "products";
export type ShippingStatus =
  | "confirmed"
  | "international_unconfirmed"
  | "no"
  | "forwarder"
  | "inquiry"
  | "not_investigated";
export interface Shipping {
  status: ShippingStatus;
  evidence: Claim[];
  carriers: string[];
  cost: Claim | null;
  delivery_time: Claim | null;
  minimum_order: MinimumOrder | null;
  restrictions: Claim | null;
  insurance: Claim | null;
  tracking: Claim | null;
  /** What the shop charges to send one order to Israel. */
  israel_rate?: { price: Money; source: Source } | null;
  /** Prices from the shop's own page, in the order they are tried. */
  rates?: ShippingRate[];
  /** Whether the shop delivers inside the USA. Missing until a page that answers it was read. */
  usa?: { answer: "yes" | "no"; evidence: Claim[]; cost?: Claim | null; delivery_time?: Claim | null } | null;
  /** Who pays the import charges of the USA on what the shop sends there: in its price, or added at checkout. Missing when it does not say. */
  usa_duty?: (Claim & { paid: UsaDuty }) | null;
  /** Whether the shop delivers to EU countries beyond its own. A page may name Europe without saying which countries. */
  europe?: { answer: "yes" | "no"; netherlands?: "yes" | "no" | null; evidence: Claim[]; cost?: Claim | null; delivery_time?: Claim | null } | null;
  /** Both are read from the shop's own words, and never worked out from its answer for the USA. */
  arizona?: DestinationRecord | null;
  shipmycards?: DestinationRecord | null;
  /** Where goods leave from. Empty means not known, and the shop's own country says nothing about it. */
  origins?: Origin[];
  /** Never in the files. The last automatic looks failed, so the answers above must be checked again. */
  reverify?: boolean;
}
export type UsaDuty = "included" | "at_checkout";
/** A published price of sending one order to a country. */
export interface ShippingRate extends Source {
  to: "IL" | "US" | "NL";
  /** Null when it is free. */
  price: Money | null;
  /** The order's value it holds for, both ends included. Null when there is no limit. */
  from: Money | null;
  up_to: Money | null;
  up_to_kg: number | null;
}
export interface DestinationRecord {
  status: "verified" | "policy" | "unsupported" | "restricted" | "inquiry" | "login";
  evidence: Claim[];
  cost?: Claim | null;
  delivery_time?: Claim | null;
}
export interface Origin extends Claim {
  country: string;
  city: string | null;
  /** The goods or orders it is limited to. */
  scope: string | null;
}
export interface Premises extends Claim {
  /** "store" is one that buyers can walk into. */
  use: "registered" | "office" | "store";
  country: string;
  city: string | null;
}
export type PaymentMethod =
  | "paypal"
  | "card"
  | "bank_transfer"
  | "wise"
  | "apple_pay"
  | "google_pay"
  | "klarna"
  | "cash_on_delivery"
  | "crypto"
  | "other";
export type TermTopic =
  | "wholesale_account"
  | "bulk_discount"
  | "minimum_quantity"
  | "allocation"
  | "deposit"
  | "preorder"
  | "cancellation"
  | "refund";
export interface Term extends Claim {
  topic: TermTopic;
}
export type BandaiGame = "one_piece" | "dragon_ball" | "digimon" | "gundam" | "union_arena" | "other";
export interface Supplier {
  id: string;
  name: string;
  country: string | null;
  region: string | null;
  kind: "distributor" | "wholesaler" | "retailer" | "marketplace_seller";
  website: string | null;
  status: SupplierStatus;
  /** Sells the game this site is showing. Its name in the files is from when Naruto was the only one. */
  naruto_listed: boolean;
  ships_to_israel: boolean | null;
  accepts_paypal: boolean | null;
  wholesale: boolean | null;
  requires_tcg_plus: boolean | null;
  contacts: { channel: "email" | "phone" | "whatsapp" | "form" | "line" | "wechat"; value: string; source: Source }[];
  claims: Claim[];
  risks: Risk[];
  city: string | null;
  premises?: Premises[];
  bandai_games: BandaiGame[];
  /** Editions of the game this site is showing. */
  naruto_languages: Language[];
  sells_cases: boolean | null;
  links: { kind: LinkKind; url: string }[];
  shipping: Shipping;
  /** `preorders` is false when the shop says it does not take it for pre-orders. */
  payments: { method: PaymentMethod; evidence: Claim; preorders?: boolean }[];
  terms: Term[];
  discovered_at: string | null;
  verified_at: string | null;
}
/** A published charge of a forwarder. */
export interface ForwarderFee extends Claim {
  kind_of_fee: "incoming" | "outgoing" | "consolidation" | "membership" | "insurance" | "storage";
  basis: "parcel" | "shipment" | "booster_box" | "booster_case" | "month" | "per_100_usd" | "days";
  /** Null for storage, where only the free days are given. */
  amount: Money | null;
  /** Null when every plan, or every warehouse, charges it. */
  plan: string | null;
  warehouse: string | null;
  free_days: number | null;
  /** The most that insurance covers, in dollars. */
  up_to: number | null;
  /** The page does not say plainly that the fee applies, or that it is fixed. */
  unclear: boolean;
}
/** What a forwarder charges from one warehouse to the door in Israel, by weight. */
export interface Postage extends Claim {
  warehouse: string;
  currency: string;
  /** Cubic centimetres that count as one kilogram. */
  volume_divisor: number;
  /** Lightest first. Within a step every 100 grams less than its top cost `per_100g` less. */
  steps: { up_to_kg: number; amount: number; per_100g: number }[];
}
/** What one unit weighs, as a shop states it. */
export interface Parcel extends Claim {
  id: string;
  unit: string;
  /** Null when the language does not matter. */
  language: Language | null;
  kg: number;
  /** Length, width and height. */
  cm: [number, number, number] | null;
}
/** An Israeli import threshold, tax or clearance fee. */
export interface ImportRule extends Claim {
  id: string;
  topic: "vat_exempt" | "duty_exempt" | "vat" | "resale" | "commercial" | "clearance" | "one_shipment" | "quantity";
  percent: number | null;
  fee: Money | null;
  over_usd: number | null;
  up_to_usd: number | null;
  /** "cif" adds shipping and insurance to the goods. */
  measured_on: "goods" | "cif";
  carrier: string | null;
  /** The source leaves room for the other reading of `measured_on`. */
  unclear?: boolean;
  /** The first and the last day it holds. */
  valid_from?: string | null;
  valid_to?: string | null;
  /** Parcels of one supplier that arrive this close together are taxed as one. */
  hours?: number | null;
}
/** A service that receives parcels abroad and sends them on. */
export interface Forwarder {
  id: string;
  name: string;
  website: string;
  warehouses: string[];
  ships_to_israel: boolean | null;
  evidence: Claim[];
  fees: Claim[];
  tariff?: ForwarderFee[];
  postage?: Postage[];
  restrictions: Claim[];
  verified_at: string;
}
/** A store that still needs research before it may join the suppliers. */
export interface BacklogEntry {
  id: string;
  name: string;
  country: string | null;
  website: string | null;
  reason: string;
  reason_he: string;
  next_step: string;
  next_step_he: string;
  found_at: string;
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
  /** As the shop prints it. */
  title?: string | null;
  /** What `price` buys. Left out for a full price. */
  price_kind?: "full" | "deposit";
  /** False when the store's page does not say which language it sells. Left out when it does. */
  language_stated?: boolean;
  /** False when it does not say what the price buys, one item or a display. */
  unit_stated?: boolean;
  /** The only ways to pay for this very item. Left out: as in the shop. */
  payments?: string[] | null;
}
export interface CalendarEvent {
  id: string;
  title: string;
  start: string;
  end: string | null;
  kind: "release" | "sale" | "deadline" | "event";
  language: "en" | "ja";
  status: Verification;
  note: string | null;
  source: Source;
  /** The hours, only where the source gives them, and the time zone it gives them in. */
  opens_at?: string | null;
  closes_at?: string | null;
  time_zone?: string | null;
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

/** One page the worker reads, or one it may not read, with the reason. */
export interface Watch {
  id: string;
  name: string;
  kind: "official_site" | "retailer" | "news_site";
  url: string;
  every_minutes: number;
  terms_url: string;
  terms_checked_at: string;
  terms_note: string;
  allowed: boolean;
}

// The backend validates these files in CI (`python -m ntintel.dataset`).
export const products = productsJson as Product[];
export const productById = new Map(products.map((p) => [p.id, p]));
/** What a store says about one game other than Naruto, whose own facts are in suppliers.json. */
export interface Listing {
  supplier: string;
  /** Bandai names it as a distributor of this game. */
  distributor: boolean;
  languages: Language[];
  claims: Claim[];
}
const NARUTO_ONLY = /naruto|ナルト|火影|\bnt-?\d/i;
/** The same store as seen from another game: what it says about Naruto alone gives way to what it says about this game. */
export function forGame(s: Supplier, bandaiGame: string | null, listing: Listing | undefined, sold: Offer[]): Supplier {
  const about = <T extends Claim>(claims: T[]): T[] => claims.filter((c) => !NARUTO_ONLY.test(c.text));
  return {
    ...s,
    naruto_listed: listing !== undefined || sold.length > 0 || (s.bandai_games as string[]).includes(bandaiGame ?? ""),
    naruto_languages: [...new Set([...(listing?.languages ?? []), ...sold.map((o) => productById.get(o.product)!.language)])],
    // Bandai confirms a distributor for one game at a time.
    status: s.status === "verified_supplier" && !listing?.distributor ? "trusted_candidate" : s.status,
    claims: [...(listing?.claims ?? []), ...about(s.claims)],
    risks: about(s.risks),
    terms: about(s.terms),
  };
}
export interface SetProfile {
  products: string[];
  about: { en: string; he: string };
  /** As printed: "126+1" are 126 cards and one DON!! card. */
  cards: string | null;
  leaders: number | null;
  /** The new Leader cards that the page names. */
  leader_names: string[];
  /** The edition that the numbers are of. */
  counted_in: Language;
  /** An official picture, chosen by the owner, from the game's public/sets. A cut out one is a package or a figure on a clear ground. */
  picture: { file: string; source: string; cut_out: boolean } | null;
  source: Source;
}
const sets = setsJson as SetProfile[];
/** What the set is about and its picture, the same for all its editions. */
export const setOfProduct = new Map(sets.flatMap((s) => s.products.map((id) => [id, s] as const)));
export const hasPictures = sets.some((s) => s.picture);
export const forwarders = forwardersJson as Forwarder[];
export const importRules = importRulesJson as ImportRule[];
export const researchBacklog = researchBacklogJson as BacklogEntry[];
const allOffers = offersJson as Offer[];
const listings = new Map((listingsJson as Listing[]).map((l) => [l.supplier, l]));
export const suppliers = (suppliersJson as Supplier[]).map((s) => (game.id !== "naruto" ? forGame(s, game.bandai_game, listings.get(s.id), allOffers.filter((o) => o.supplier === s.id)) : s));
export const offers = allOffers.filter((o) => !blocked.has(o.supplier));
export const events = (eventsJson as CalendarEvent[]).toSorted((a, b) => a.start.localeCompare(b.start));
export const monitoring = monitoringJson as MonitoringSource[];

export const watch: Watch[] = [...(watchJson as Watch[]), ...followed(watchJson as Watch[], allOffers)];

/** The product that forms, links and texts start with: the one named for the game, or the next booster set to come. */
export function nextSet(all: Product[], now = new Date().toISOString().slice(0, 10)): string {
  const sets = all.filter((p) => p.kind === "booster_pack" && p.release_date !== null).toSorted((a, b) => a.release_date!.localeCompare(b.release_date!) || a.language.localeCompare(b.language));
  return (sets.find((p) => p.language === "en" && p.release_date! >= now) ?? sets.findLast((p) => p.language === "en") ?? all[0]!).id;
}
export const mainProduct: string = game.main_product ?? nextSet(products);
/** The editions that forms and filters offer: English and Japanese, and any other that the game's products have. */
export const EDITIONS: Language[] = (["en", "ja", "fr"] as const).filter((l) => l === "en" || l === "ja" || products.some((p) => p.language === l));
/** Every store except those the user blocked. A blocked one still has its own page. */
export const shownSuppliers = suppliers.filter((s) => !blocked.has(s.id));
export const supplierById = new Map(suppliers.map((s) => [s.id, s]));

export const lastChecked = [
  ...offers.map((o) => o.checked_at),
  ...suppliers.flatMap((s) => s.claims.map((c) => c.checked_at)),
]
  .toSorted()
  .at(-1)!;

export { boxesIn } from "./units";

/** What a product is sold in: a set of packs also comes by the box and by the case. */
export function unitsOf(product: Product): string[] {
  return [...new Set([...(product.kind === "booster_pack" ? ["booster_box", "booster_case"] : []), ...product.units.map((u) => u.kind), product.kind])];
}
