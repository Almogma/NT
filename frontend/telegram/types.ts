import type { Least, Rate } from "../src/door";
import type { UsaDuty } from "../src/data";

/** What the monitoring publishes for the bot on the live-data branch. Null means not known, and is never guessed. */
export interface Words {
  en: string;
  he: string;
}
export interface Amount {
  minor: number;
  currency: string;
}
/** A reason or a limitation. The site's own texts put it into words. */
export interface Said {
  id: string;
  value?: number | string | null;
}
export interface Shop {
  /** Null for a seller without a page on the site. */
  id: string | null;
  name: string;
  country: string | null;
  city?: string | null;
  /** Countries. */
  ships_from?: string[] | null;
  wholesale?: boolean | null;
  credibility: number | null;
  rating: number | null;
  reviews: number | null;
  reviews_url?: string | null;
}
export interface Shipping {
  /** "confirmed", "no", "forwarder", or anything else for not confirmed. */
  israel: string | null;
  usa: string | null;
  shipmycards: string | null;
  cost_ils?: number | null;
  /** Whether a forwarder's address in the Netherlands can receive from it. Missing means not known. */
  netherlands?: boolean | null;
  /** What the shop publishes for sending one order. A price that is missing means free. */
  rates?: Rate[] | null;
  /** The smallest order it takes, when it says a figure. */
  minimum?: Least | null;
  /** Who pays the import charges of the USA. Missing when the shop does not say. */
  usa_duty?: UsaDuty | null;
}
export interface Card {
  id: string;
  /** Missing means Naruto. */
  game?: string | null;
  tier: string;
  active: boolean;
  /** Why the monitoring recommends it nowhere: a danger of the shop or a price nobody should believe yet. Missing when nothing holds it. */
  held?: string | null;
  url: string;
  product: { id: string; name: string; name_he?: string | null; code: string | null; language: string; /** False when the shop's page does not name the language. */ language_stated?: boolean; unit: string | null; /** What is inside it, level by level. A case weighs what its boxes weigh. */ holds?: { kind: string; contains: string; quantity: number }[] };
  supplier: Shop | null;
  price: {
    minor: number | null;
    currency: string | null;
    /** "deposit" when the price buys only a place in the queue. */
    kind: string;
    ils: number | null;
    reference: (Amount & { kind: "official" | "calculated" | "estimate"; url: string | null }) | null;
    /** Percent above the reference. */
    premium: number | null;
    previous_minor: number | null;
    change: number | null;
    landed_ils: number | null;
    landed_unknown: string[];
  };
  shipping: Shipping;
  purchase: {
    state: string;
    quantity: number | null;
    max_per_customer: number | null;
    allocation: { level: string; confidence: number | null } | null;
    deposit_minor: number | null;
    deposit_currency: string | null;
    deadline: string | null;
    paypal: boolean | null;
  };
  verification: {
    verified_at: string;
    found_at?: string | null;
    status: string;
    sources: string[];
    score: number | null;
    /** How far a buyer can rely on the offer. See INTELLIGENCE.md. Missing in an older file. */
    grade?: string | null;
    why: Said[];
    but: Said[];
    conflicts?: number;
  };
}
export interface Change {
  field: string;
  before: Amount | string | number | null;
  after: Amount | string | number | null;
}
export interface Event {
  id: string;
  /** One for each offer, so its earlier message can be found again. */
  key: string;
  at: string;
  category: string;
  /** Missing means Naruto. */
  game?: string | null;
  /** Other news of the same shop from the same pass, told under this one. */
  also?: { title: Words; url?: string | null }[] | null;
  /** 1 is the most urgent, 3 the least. */
  priority: number;
  /** May come in quiet hours, when the owner allows it. */
  critical?: boolean;
  /** What else it is about: push, trusted, unverified, sealed_case, wholesale, shipmycards, estimate, test. */
  tags?: string[];
  ref?: string | null;
  previous?: string | null;
  changes?: Change[];
  card?: Card | null;
  supplier?: ListedShop | null;
  title: Words;
  url?: string | null;
}
export interface ListedShop extends Shop {
  id: string;
  israel: string | null;
  usa: string | null;
  shipmycards: string | null;
  url: string | null;
}
export interface ListedProduct {
  id: string;
  name: string;
  code: string | null;
  language: string;
  release_date: string | null;
  official_url: string | null;
}
export interface Cards {
  version: number;
  generated_at: string;
  /** Shekels for one unit of each currency. */
  rates: Record<string, number>;
  cards: Card[];
  suppliers: ListedShop[];
  products: ListedProduct[];
  releases: { title: Words; date: string; url: string }[];
}
export interface Outbox {
  version: number;
  events: Event[];
}
/** The same record as the health page of the site. */
export interface Health {
  worker: { status: "ok" | "late" | "stopped"; last_ok_at: string | null; next_at: string | null; down_since?: string | null };
  /** Without a pass for this long the monitoring counts as stopped. */
  stopped_after_minutes?: number | null;
  /** The end of the last short pass, null until the first. */
  quick_ok_at?: string | null;
  /** When something urgent should be read again, before the next pass. */
  due_at?: string | null;
  queue?: { waiting: number | null; retrying?: number | null; dead?: number | null } | null;
  latency_minutes?: { median: number | null; p90: number | null } | null;
  usage?: { name: string; used: number; limit: number | null; period: string }[] | null;
  incidents?: { at: string; ended_at: string | null; what: Words }[] | null;
  counts?: { stores: number; products: number; sources_ok: number; sources_failing: number; pending_verification: number } | null;
}
