/** How each supplier's score changed, and what a person should look at. Written by backend/ntintel/trust.py. */
import { STORES_DATA_URL, fetchFile } from "./agent";
import type { Band } from "./credibility";

export interface TrustReason {
  kind: "first" | "reviews" | "finding" | "finding_gone" | "risk" | "risk_gone" | "part" | "time" | "method";
  /** The topic, rule or part of the score. */
  name: string | null;
  before: string | null;
  after: string | null;
  url: string | null;
}
export interface TrustEntry {
  at: string;
  /** Null when there was too little evidence. Never show it as zero. */
  score: number | null;
  coverage: number;
  band: Band;
  reasons: TrustReason[];
}
/** A prompt to check something. It is not a verdict. */
export interface TrustFlag {
  kind: "rating_drop" | "one_star_rise" | "reviews_removed" | "review_burst" | "complaints" | "score_drop";
  name: string | null;
  before: string | null;
  after: string | null;
  since: string | null;
  url: string | null;
}
export interface Trust {
  version: 1;
  generated_at: string;
  /** Entries come newest first. */
  suppliers: Record<string, { entries: TrustEntry[]; flags: TrustFlag[] }>;
}

export const fetchTrust = (base = STORES_DATA_URL) => fetchFile<Trust>("trust.json", base);
