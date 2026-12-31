/** Which stores may be shown as verified, and the checks behind it. Written by backend/ntintel/sites.py. */
import { STORES_DATA_URL, fetchFile } from "./agent";

/** Unknown never counts as passed. */
export type SiteResult = "passed" | "failed" | "unknown";

/** Everything a store must pass, and `EXTRAS`. */
export const CONDITIONS = ["score", "register", "reviews", "risks", "consumer", "site"] as const;
/** As binding as the others. They are a list of their own because an older copy of the site has no words for them. */
export const EXTRAS = ["fulfilment", "terms", "contact"] as const;
export type ConditionId = (typeof CONDITIONS)[number] | (typeof EXTRAS)[number];

/** The safety checks behind the condition "site". */
export const SITE_CHECKS = [
  "phishing_lists",
  "https_certificate",
  "domain_age",
  "lookalike",
  "official_address",
  "scam_reports",
  "payment",
] as const;
export type SiteCheckId = (typeof SITE_CHECKS)[number];

export interface SiteCheck {
  id: SiteCheckId;
  /** Failed is a suspicion with its source, not a verdict. */
  result: SiteResult;
  text: string;
  text_he: string;
  url: string | null;
  checked_at: string;
}
export interface SiteRecord {
  url: string | null;
  /** When the website itself was last checked. Null when it never was. */
  checked_at: string | null;
  /** True only when every condition passed. */
  listed: boolean;
  result: "passed" | "failed" | "incomplete";
  conditions: { id: ConditionId; result: SiteResult }[];
  /** Missing in an older file. */
  extra?: { id: (typeof EXTRAS)[number]; result: SiteResult }[];
  checks: SiteCheck[];
}
export interface Sites {
  version: 1;
  generated_at: string;
  suppliers: Record<string, SiteRecord>;
}

/** Older than this, the file says nothing: the monitoring stopped, and a site may have changed since. */
const MAX_AGE = 3 * 86_400_000;

export const fetchSites = (base = STORES_DATA_URL) => fetchFile<Sites>("sites.json", base);

/** The only question the verified page should ask. False whenever something is missing or old. */
export function isListed(sites: Sites | null | undefined, supplier: string, now = Date.now()): boolean {
  if (!sites || !(now - Date.parse(sites.generated_at) <= MAX_AGE)) return false;
  return sites.suppliers[supplier]?.listed === true;
}
