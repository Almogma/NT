/**
 * Listings from eBay's official API. Written by backend/ntintel/ebay.py, which only runs with the owner's keys.
 *
 * eBay's license: show them apart from every other shop, never beside a comparison with one, say how old they
 * are, and never show them once they are six hours old. Do not rank them, and do not measure them against a price.
 */
import { AGENT_DATA_URL, fetchFile } from "./agent";
import type { Language } from "./data";
import type { Finding } from "./identity";

export const EBAY_PROBLEMS = ["keys_refused", "not_approved", "limit", "unreachable"] as const;
export const EBAY_MAX_AGE = 6 * 3_600_000;
export interface EbayListing {
  id: string;
  /** Such as "EBAY_DE". */
  site: string;
  /** Written by a seller. Show it as text only. */
  title: string;
  url: string;
  /** As eBay states it, in the main unit: "129.90". */
  price: string;
  currency: string;
  condition: string | null;
  /** Where the goods are. */
  country: string | null;
  /** True when eBay listed it as sent to Israel. Null when that was not asked, never "no". */
  ships_to_israel: boolean | null;
  /** To Israel, in the currency of the price. */
  shipping: string | null;
  product: string | null;
  unit: string | null;
  language: Language | null;
  /** Show each with findingText. */
  warnings: Finding[];
}
export interface Ebay {
  version: 1;
  /** When the listings were read. Null when there are none young enough. */
  read_at: string | null;
  attempted_at: string;
  problem: (typeof EBAY_PROBLEMS)[number] | null;
  items: EbayListing[];
}
export type EbayView =
  | { state: "not_connected" }
  | { state: "problem"; problem: (typeof EBAY_PROBLEMS)[number] | "old" }
  | { state: "shown"; readAt: string; items: EbayListing[]; problem: (typeof EBAY_PROBLEMS)[number] | null };

/** Null when the connector has no keys yet. */
export const fetchEbay = (base = AGENT_DATA_URL) => fetchFile<Ebay>("ebay.json", base);

/** What may be shown now. Ask again when a page stays open, because the listings expire while it does. */
export function ebayView(file: Ebay | null, now = Date.now()): EbayView {
  if (!file) return { state: "not_connected" };
  if (!file.read_at || now - Date.parse(file.read_at) > EBAY_MAX_AGE) return { state: "problem", problem: file.problem ?? "old" };
  return { state: "shown", readAt: file.read_at, items: file.items.filter((i) => i.url.startsWith("https://")), problem: file.problem };
}
