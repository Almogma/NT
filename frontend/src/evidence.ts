/** Who read each fact, where, when and how, with every earlier reading. Written by backend/ntintel/evidence.py. */
import { AGENT_DATA_URL, fetchFile, type Bilingual } from "./agent";

export const EVIDENCE_KINDS = ["supplier", "opportunity", "product", "msrp", "event"] as const;
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];
export const EVIDENCE_METHODS = ["monitoring", "research"] as const;
export const CONFIDENCES = ["high", "medium", "low"] as const;
/** Before the "/" in a fact's name. After it: an allocation question, a checkout fact, a payment method, a risk rule, a review platform or a unit. */
export const EVIDENCE_FIELDS = [
  "title", "state", "price", "price_kind", "quantity", "max_per_customer", "deposit", "deadline",
  "wholesale_account", "bulk_discount", "minimum_quantity", "allocation", "allocation_terms", "preorder", "cancellation", "refund",
  "israel", "usa", "arizona", "shipmycards", "origin", "carriers", "shipping_cost", "israel_rate", "delivery_time", "minimum_order", "restrictions", "insurance", "tracking",
  "checkout", "payments", "risks", "reviews", "review_summary",
  "code", "name", "release_date", "packaging", "barcode", "sold_in", "start", "end",
] as const;
export type EvidenceField = (typeof EVIDENCE_FIELDS)[number];

/** What one page said, for as long as it said it. */
export interface Reading {
  /** Null when it was known and is stated no longer. Ids such as "sold_out" and "confirmed", or text. */
  value: string | null;
  /** Only for text that has a Hebrew version. */
  he: string | null;
  /** Set when the value is a price. */
  amount: { minor: number; currency: string } | null;
  url: string | null;
  /** The page's own words, short. Null where there are none or where the site's terms do not allow it. */
  excerpt: string | null;
  first_at: string;
  /** The last time the same was found again. */
  last_at: string;
  /** How many times it was read since evidence is kept. */
  times: number;
  /** "monitoring": a program read the page. "research": the research agent, or a person's research with it. */
  method: (typeof EVIDENCE_METHODS)[number];
  /** For checkout facts. "cart": a person looked at the cart or the shipping step in a browser. */
  seen_in?: "page" | "policy" | "cart" | "store_reply" | null;
  /** The part of the monitoring that read it. */
  connector: string | null;
  /** Ids in runs.json. Null when it was read before runs were kept. */
  run: string | null;
  last_run: string | null;
  confidence: (typeof CONFIDENCES)[number];
  /** Of the value and the wording it was taken from. */
  fingerprint: string;
}
export interface EvidenceRecord {
  version: 1;
  record: EvidenceKind;
  ref: string;
  title: Bilingual;
  url: string;
  supplier: string | null;
  product: string | null;
  unit: string | null;
  updated_at: string;
  /** Each newest first. */
  facts: Record<string, Reading[]>;
}
export interface EvidenceIndex {
  version: 1;
  generated_at: string;
  records: {
    record: EvidenceKind;
    ref: string;
    title: Bilingual;
    facts: number;
    readings: number;
    /** Facts that had more than one value over time. */
    changed: number;
    updated_at: string;
  }[];
}
/** One fact of a record, ready to show. */
export interface FactEvidence {
  field: EvidenceField;
  /** An allocation question ("basis" too), a checkout fact, a payment method, a risk rule, a review platform or a unit. */
  detail: string | null;
  /** Set when a store's terms are about one product only. */
  product: string | null;
  now: Reading;
  /** Newest first, `now` included. */
  readings: Reading[];
  /** Newest first. Empty when the value never changed. */
  steps: Step[];
}
/** A value and the one that replaced it, each with its own evidence. */
export interface Step {
  before: Reading;
  after: Reading;
  /** Only between two prices in one currency. */
  percent: number | null;
}
export interface EvidenceRef {
  record: EvidenceKind;
  ref: string;
}

/** Keep it in step with file_name in backend/ntintel/evidence.py. */
export const evidenceFile = (at: EvidenceRef): string =>
  `evidence/${at.record}/${at.ref.replaceAll(":", "=").replaceAll("/", "~")}.json`;

/** The evidence of one record, or null when none was published. Throws when it cannot be read. */
export function fetchEvidence(at: EvidenceRef, base = AGENT_DATA_URL): Promise<EvidenceRecord | null> {
  if (!EVIDENCE_KINDS.includes(at.record) || !/^[A-Za-z0-9:/_-]{1,200}$/.test(at.ref)) return Promise.resolve(null);
  return fetchFile<EvidenceRecord>(evidenceFile(at), base);
}
export const fetchEvidenceIndex = (base = AGENT_DATA_URL) => fetchFile<EvidenceIndex>("evidence/index.json", base);

/** Neighbours with different values. The same value read in another way is a confirmation and not a change. */
export function stepsOf(readings: Reading[]): Step[] {
  const steps: Step[] = [];
  readings.forEach((before, i) => {
    const after = readings[i - 1];
    if (!after || after.value === before.value) return;
    const [a, b] = [before.amount, after.amount];
    const percent = a && b && a.currency === b.currency ? Math.round((b.minor / a.minor - 1) * 1000) / 10 : null;
    steps.push({ before, after, percent });
  });
  return steps;
}

/** All facts of a record in the order of EVIDENCE_FIELDS, or only those of one field. */
export function evidenceOf(record: EvidenceRecord | null, field?: string): FactEvidence[] {
  if (!record) return [];
  const found: FactEvidence[] = [];
  for (const [name, readings] of Object.entries(record.facts)) {
    const [head = "", detail = null, product = null] = name.split("/");
    const known = EVIDENCE_FIELDS.find((f) => f === head);
    // "paypal" in the list of changes is one of the payment methods here.
    const wanted = !field || field === head || (field === "paypal" && name === "payments/paypal");
    if (known && wanted && readings[0]) found.push({ field: known, detail, product, now: readings[0], readings, steps: stepsOf(readings) });
  }
  return found.sort((a, b) => EVIDENCE_FIELDS.indexOf(a.field) - EVIDENCE_FIELDS.indexOf(b.field) || (a.detail ?? "").localeCompare(b.detail ?? ""));
}

/** Where the evidence of a change, an opportunity, a notification or a personal order is kept, the closest first. */
export function evidenceRefs(of: {
  record?: string | null;
  ref?: string | null;
  opportunity?: string | null;
  supplier?: string | null;
  product?: string | null;
  unit?: string | null;
}): EvidenceRef[] {
  const found: EvidenceRef[] = [];
  const add = (record: EvidenceKind, ref: string | null | undefined) => {
    if (ref && !found.some((r) => r.record === record && r.ref === ref)) found.push({ record, ref });
  };
  const kind = EVIDENCE_KINDS.find((k) => k === of.record);
  if (kind) add(kind, of.ref);
  add("opportunity", of.opportunity);
  if (of.supplier && of.product && of.unit) add("opportunity", `offer:${of.supplier}/${of.product}/${of.unit}`);
  add("supplier", of.supplier);
  add("product", of.product);
  return found;
}
