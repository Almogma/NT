import { game } from "./game";
import { inOwnersWords } from "./words";
import type { OfficialReading } from "./msrp";
import type { Claim, Language, OfferState, Shipping, ShippingStatus, Verification } from "./data";

/** What the scheduled monitoring last published. Written by backend/ntintel/cloud.py. */
export interface Live {
  version: 1;
  ran_at: string;
  every_minutes: number;
  sources: CloudSource[];
  offers: CloudOffer[];
  history: CloudHistory[];
  /** Newest first. */
  feed: CloudItem[];
  channels: CloudChannel[];
  problems: CloudProblem[];
  /** Prices read on Bandai's own product lists. */
  msrp: OfficialReading[];
  /** Shipping read after data/suppliers.json was written. */
  shipping: LaidShipping[];
  health?: CloudHealth | null;
}
/** One supplier's newest reading. Null: what the site already has stands. See backend/ntintel/shipping.py. */
export interface LaidShipping {
  supplier: string;
  israel: { status: ShippingStatus; evidence: Claim[] } | null;
  usa: Shipping["usa"] | null;
  /** The last looks failed, so what was known has to be checked again. It is not a no. */
  reverify: boolean;
}
/** What only the monitoring itself can measure. Null, or missing, for what it does not measure. */
export interface CloudHealth {
  queue?: { waiting: number; retrying: number; dead: number; oldest_at: string | null } | null;
  delivery?: { channel: ChannelName; sent_24h: number; failed_24h: number; last_error: string | null }[] | null;
  usage?: { name: string; used: number; limit: number | null; period: string }[] | null;
  /** Newest first. */
  incidents?: { at: string; ended_at: string | null; what: { en: string; he: string } }[] | null;
}
export interface CloudSource {
  watch: string;
  name: string;
  kind: "official_site" | "retailer" | "news_site";
  url: string;
  /** How often it should be read. */
  every_minutes: number;
  /** How often it really was read of late. Missing when that was not measured. */
  measured_minutes?: number;
  health: "ok" | "failing" | "waiting";
  last_checked_at: string | null;
  last_error: string | null;
  failures: number;
  next_run_at: string | null;
}
export interface CloudOffer {
  supplier: string;
  product: string;
  unit: string;
  state: OfferState;
  price_minor: number | null;
  currency: string | null;
  checked_at: string;
}
export interface CloudHistory {
  supplier: string;
  product: string;
  unit: string;
  /** Oldest first, one for each change. The first is the reading in the researched dataset. */
  points: { at: string; state: OfferState; price_minor: number | null; currency: string | null }[];
}
export const ITEM_KINDS = [
  "preorder_open",
  "restock",
  "sold_out",
  "price_down",
  "price_up",
  "new_listing",
  "new_product",
  "official_update",
  "deadline",
  "new_supplier",
  "ships_israel_new",
  "shipmycards_confirmed",
  "shipping_cheaper",
  "route_new",
  "origin_changed",
  "shipping_lost",
  "msrp_published",
  "msrp_changed",
  "social_post",
  "source_problem",
  "opportunity",
  "good_price",
  "case_offer",
  "box_offer",
  "opportunity_lost",
  "daily_report",
  "record_changed",
  "health",
] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];
/** What the ranking knows about an offer, for the owner's rules. Missing where it was not asked, and in older copies. */
export interface Ranked {
  tier?: string | null;
  credibility?: number | null;
  reviews?: number | null;
  /** Out of 5. */
  rating?: number | null;
  ships_to_israel?: string | null;
  paypal?: boolean | null;
  quantity?: number | null;
}
export interface CloudItem extends Ranked {
  id: string;
  kind: ItemKind;
  title: { en: string; he: string };
  url: string;
  /** The watch that found it, or "dataset" for research and dates. */
  source: string;
  status: Verification;
  /** 1 is the most urgent, 3 the least. */
  priority: 1 | 2 | 3;
  found_at: string;
  product: string | null;
  supplier: string | null;
  unit: string | null;
  language: Language | null;
  country: string | null;
  codes: string[];
  state: OfferState | null;
  price_minor: number | null;
  previous_price_minor: number | null;
  currency: string | null;
  /** Set on deadlines, as YYYY-MM-DD. */
  due: string | null;
  /** Percent above Bandai's price. On msrp_ items: that of the cheapest open listing. */
  premium: number | null;
  previous_premium: number | null;
/** The supplier sells wholesale. */
  wholesale: boolean;
}

export const CHANNELS = ["telegram", "discord", "email", "web_push"] as const;
export type ChannelName = (typeof CHANNELS)[number];
export interface CloudChannel {
  channel: ChannelName;
  /** Its secrets are present. Whether it works shows in the other fields. */
  configured: boolean;
  last_sent_at: string | null;
  last_test_at: string | null;
  last_error: string | null;
}
export interface CloudProblem {
  kind: "stale_price" | "price_differs" | "page_gone" | "event_passed" | "shipping_differs" | "shipping_page_changed";
  /** "supplier/product/unit", or the id of a watch or an event. */
  record: string;
  url: string;
  since: string;
}

const REPOSITORY = "Almogma/NT";
/** Null while nobody monitors this game. */
export const LIVE_URL = game.live === null ? null : `https://raw.githubusercontent.com/${REPOSITORY}/live-data/${game.live}live.json`;
/** Where the owner adds the secrets each channel needs. */
export const SECRETS_URL = `https://github.com/${REPOSITORY}/settings/secrets/actions`;
/** Where the owner runs a check now, or sends a test to every channel. */
export const WORKFLOW_URL = `https://github.com/${REPOSITORY}/actions/workflows/monitor.yml`;

/** The latest published pass, or null when there is none yet. Throws when it cannot be read. */
export async function fetchLive(url = LIVE_URL): Promise<Live | null> {
  if (url === null) return null;
  const response = await fetch(url, { cache: "no-cache", signal: AbortSignal.timeout(30_000) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Live data answered ${response.status}`);
  const live = JSON.parse(inOwnersWords(await response.text())) as Live;
  if (live.version !== 1) throw new Error("Live data has a newer format than this page");
  if (![live.sources, live.offers, live.history, live.feed, live.channels, live.problems].every(Array.isArray)) throw new Error("Live data is damaged");
  live.msrp ??= []; // Absent from files published before official prices were followed.
  live.shipping ??= []; // And from those before shipping was read every day.
  return live;
}

/**
 * Whether the monitoring really runs, judged only by the age of its last pass.
 * GitHub often starts scheduled jobs late, so one missed turn is not yet a stop.
 */
export function pulse(live: Pick<Live, "ran_at" | "every_minutes">, now = Date.now()): "running" | "late" | "stopped" {
  const turns = (now - Date.parse(live.ran_at)) / 60_000 / live.every_minutes;
  return turns <= 3 ? "running" : turns <= 12 ? "late" : "stopped";
}
