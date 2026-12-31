/**
 * How far the evidence supports a supplier, from 0 to 100. It is never a guarantee.
 *
 * The twin of backend/ntintel/credibility.py, which explains the method. Both are tested against
 * samples/credibility_cases.json and read data/scoring.json, so the report and the daily agent cannot disagree.
 */
import credibilityJson from "../../data/credibility.json";
import rulesJson from "../../data/scoring.json";
import { supplierById, type Claim, type Offer, type Risk, type Supplier } from "./data";
import { today } from "./dates";
import { game } from "./game";
import { load, save } from "./store";

export type ReviewTopic = "delivery" | "undelivered" | "international" | "packaging" | "sealed" | "preorder" | "allocation" | "refund" | "cancellation" | "authenticity" | "price" | "service";
export interface ReviewTheme {
  topic: ReviewTopic;
  direction: "positive" | "negative";
  reports: "one" | "several";
  /** True when buyers write about card games, at least in part. False: only about other goods. Null when the page does not say. */
  cards?: boolean | null;
  /** The month it was last reported, such as "2026-09". */
  latest?: string | null;
  text: string;
  text_he: string;
}
/** What a review page showed at one moment. */
export interface ReviewReading {
  as_of: string;
  checked_at: string;
  rating: number;
  count: number;
  recent_count?: number | null;
  one_star_percent?: number | null;
}
export interface ReviewProfile {
  platform: string;
  url: string;
  rating: number;
  scale: 5 | 10 | 100;
  count: number;
  recent_count?: number | null;
  one_star_percent?: number | null;
  invited?: boolean | null;
  /** What the rating is of. Left out: Google rates the physical store, any other page the orders. */
  basis?: "own_orders" | "physical_store" | "other_channel" | "unsourced" | null;
  replies_percent?: number | null;
  /** When the page looked like this. A stored copy can be older than the check. */
  as_of: string;
  checked_at: string;
  themes: ReviewTheme[];
  /** Earlier readings, oldest first. */
  history?: ReviewReading[];
  caution?: { en: string; he: string } | null;
}
export interface Finding extends Claim {
  topic: "registration" | "legal_notice" | "address" | "premises" | "domain" | "trading" | "bandai_history" | "fulfilment" | "community" | "fraud_report";
  direction: "supports" | "against" | "neutral";
  since?: string | null;
}
export interface CredibilityRecord {
  supplier: string;
  checked_at: string;
  reviews: ReviewProfile[];
  findings: Finding[];
  risks: Risk[];
  searched: { place: string; result: "nothing" | "barred"; checked_at: string }[];
}

export type CategoryName = keyof typeof rulesJson.weights;
export type Weights = Record<CategoryName, number>;
export type Band = keyof typeof rulesJson.bands | "unrated";
export interface Category {
  value: number | null;
  confidence: number;
}
export interface Assessment {
  /** Null when there is too little evidence. Never show it as zero. */
  score: number | null;
  coverage: number;
  band: Band;
  penalty: number;
  categories: Record<CategoryName, Category>;
  /** False when nobody has researched this supplier yet. */
  checked: boolean;
}

export const RULES = rulesJson;
export const CATEGORIES = Object.keys(rulesJson.weights) as CategoryName[];
export const BANDS = Object.keys(rulesJson.bands) as Exclude<Band, "unrated">[];
export const records = credibilityJson as CredibilityRecord[];
export const recordOf = new Map(records.map((r) => [r.supplier, r]));

const PROTECTION: Record<string, number> = { paypal: 1, card: 0.8, klarna: 0.8, apple_pay: 0.8, google_pay: 0.8, cash_on_delivery: 0.6, wise: 0, bank_transfer: 0, crypto: 0, irreversible: 0 };
const DELIVERS = new Set<string>(["delivery", "undelivered", "international", "packaging", "sealed", "preorder", "allocation", "refund", "cancellation", "authenticity"]);
/** Closest to what is bought here, so they count double. */
const PROMISED = new Set<string>(["preorder", "allocation"]);
const UNKNOWN: Category = { value: null, confidence: 0 };

export const isIndependent = (c: { kind: Claim["kind"] }): boolean => c.kind === "official_statement" || c.kind === "third_party_report";
const namedByBandai = (s: Supplier): boolean => s.status === "verified_supplier";

/** A high price is not a sign of dishonesty, so price rules never lower credibility. */
export const openRisks = (s: Supplier, record?: CredibilityRecord): Risk[] =>
  [...s.risks, ...(record?.risks ?? [])].filter((r) => !rulesJson.price_rules.includes(r.rule));

/** The page that says a buyer of this game can only pay in ways that never bring the money back. Methods nobody read say nothing. */
export const unprotected = (s: Supplier, record = recordOf.get(s.id), here = game.id): Risk | null =>
  openRisks(s, record).find((r) => r.rule === "irreversible_payment_only" && (!r.game || r.game === here)) ?? null;

/** How this game's cards can be paid for at the shop, or this very offer. Empty: nobody has read it. */
export function waysToPay(s: Supplier, record = recordOf.get(s.id), offer?: Pick<Offer, "payments" | "state">, here = game.id): Set<string> {
  if (offer?.payments) return new Set(offer.payments);
  const ways = new Set<string>(s.payments.filter((p) => p.preorders !== false || offer?.state === "in_stock").map((p) => p.method));
  if (s.accepts_paypal && !s.payments.some((p) => p.method === "paypal")) ways.add("paypal");
  return unprotected(s, record, here) ? new Set([...[...ways].filter((way) => !PROTECTION[way]), "irreversible"]) : ways;
}
/** Null when it is not known. */
export function takesPaypal(s: Supplier, record = recordOf.get(s.id), offer?: Pick<Offer, "payments" | "state">, here = game.id): boolean | null {
  const ways = waysToPay(s, record, offer, here);
  if (ways.has("paypal")) return true;
  return s.accepts_paypal === null && !ways.has("irreversible") && !offer?.payments ? null : false;
}

export function assess(s: Supplier, record: CredibilityRecord | undefined, day: string, weights: Weights = rulesJson.weights): Assessment {
  const categories: Record<CategoryName, Category> = {
    identity: identity(s, record),
    reviews: reviews(record, day),
    history: history(s, record, day),
    fulfilment: fulfilment(record, day),
    payment: payment(s),
    policies: policies(s),
    contact: contact(s),
  };
  let [total, known, earned] = [0, 0, 0];
  for (const name of CATEGORIES) {
    const { value, confidence } = categories[name];
    total += weights[name];
    if (value === null) continue;
    known += weights[name] * confidence;
    earned += weights[name] * confidence * value;
  }
  const coverage = total ? Math.floor((100 * known) / total + 0.5) : 0;
  const risks = openRisks(s, record);
  const penalties: Record<string, number> = rulesJson.penalty;
  const penalty = Math.min(risks.reduce((sum, r) => sum + penalties[r.severity]!, 0), rulesJson.max_penalty);
  const rest = { coverage, penalty, categories, checked: record !== undefined };

  // A domain date alone says nothing about who runs the store.
  const independent = namedByBandai(s) || Boolean(record?.reviews.length) || (record?.findings ?? []).some((f) => isIndependent(f) && f.topic !== "domain");
  if (!known || coverage < rulesJson.min_coverage || !independent) return { score: null, band: "unrated", ...rest };
  let score = Math.max(0, Math.floor((100 * earned) / known + 0.5) - penalty);
  if (risks.some((r) => r.severity >= rulesJson.severe_from)) score = Math.min(score, rulesJson.severe_cap);
  if (coverage < rulesJson.high_min_coverage) score = Math.min(score, rulesJson.bands.high - 1); // the top class needs most of the picture
  if (fewReviews(record, day)) score = Math.min(score, rulesJson.bands.credible - 1); // papers in order do not show that buyers were served
  if (manyUnhappy(record, day)) score = Math.min(score, rulesJson.unhappy_cap); // a store is not reliable when so many buyers gave it one star
  return { score, band: BANDS.find((b) => score >= rulesJson.bands[b])!, ...rest };
}

export const basisOf = (r: ReviewProfile): keyof typeof rulesJson.review_basis => r.basis ?? (r.platform === "google" ? "physical_store" : "own_orders");
/** What a page showed long ago says less about the shop of today, and in the end nothing. */
function ageWeight(r: ReviewProfile, day: string): number {
  const months = (Date.parse(day) - Date.parse(new Date(r.as_of).toISOString().slice(0, 10))) / 86_400_000 / 30.4375;
  return months <= rulesJson.review_months.half ? 1 : months <= rulesJson.review_months.none ? 0.5 : 0;
}
/** The pages that say something: with a source, and not from years ago. */
export const counted = (record: CredibilityRecord | undefined, day = today()): ReviewProfile[] =>
  (record?.reviews ?? []).filter((r) => rulesJson.review_basis[basisOf(r)] && ageWeight(r, day));
/** How many reviews can be of orders at the shop itself. */
export const orderReviews = (record?: CredibilityRecord, day = today()): number =>
  counted(record, day).filter((r) => basisOf(r) === "own_orders").reduce((n, r) => n + r.count, 0);
export const fewReviews = (record?: CredibilityRecord, day = today()): boolean => orderReviews(record, day) < rulesJson.credible_min_reviews;

/**
 * One star reviews out of all reviews. A page that does not show its share counts with the most that
 * its average leaves room for, so that a share which nobody read never helps a shop.
 * Google ratings are mostly about the physical store, so they may not hide the other pages, once
 * those hold enough reviews to go by.
 */
export function manyUnhappy(record?: CredibilityRecord, day = today()): boolean {
  const pages = counted(record, day);
  const elsewhere = pages.filter((r) => r.platform !== "google");
  const enough = elsewhere.reduce((n, r) => n + r.count, 0) >= rulesJson.unhappy_least;
  const all = enough ? elsewhere : pages;
  const count = all.reduce((n, r) => n + r.count, 0);
  return count > 0 && all.reduce((n, r) => n + r.count * oneStarAtMost(r), 0) >= rulesJson.unhappy_percent * count;
}

function oneStarAtMost(r: ReviewProfile): number {
  if (r.one_star_percent != null) return r.one_star_percent;
  const missing = r.count * (r.scale - r.rating) / (r.scale - (r.scale === 5 ? 1 : 0));
  return r.count ? 100 * Math.floor(missing + 1e-9) / r.count : 0;
}

function identity(s: Supplier, record?: CredibilityRecord): Category {
  const findings = record?.findings ?? [];
  const supported = new Set(findings.filter((f) => f.direction === "supports").map((f) => f.topic));
  if (namedByBandai(s) || supported.has("registration")) return { value: 1, confidence: 1 };
  const value = Math.min(1, (supported.has("legal_notice") ? 0.6 : 0) + (supported.has("premises") ? 0.4 : 0) + (supported.has("address") ? 0.2 : 0));
  if (value) return { value, confidence: 0.6 };
  const doubt = openRisks(s, record).some((r) => r.rule === "no_legal_identity")
    || findings.some((f) => (f.topic === "registration" || f.topic === "legal_notice") && f.direction === "against");
  return doubt ? { value: 0, confidence: 0.6 } : UNKNOWN;
}

function reviews(record: CredibilityRecord | undefined, day: string): Category {
  let [count, total, known] = [0, 0, 0];
  for (const r of counted(record, day)) {
    // Invited customers are more often happy ones, so their reviews carry half the weight.
    let weight = Math.min(r.count, 500) * (r.invited ? 0.5 : 1) * ageWeight(r, day);
    count += weight;
    // A rating of a place or of another site yields to one of orders at the shop itself.
    weight *= rulesJson.review_basis[basisOf(r)];
    const lowest = r.scale === 5 ? 1 : 0;
    total += weight * Math.max(0, (r.rating - lowest) / (r.scale - lowest));
    known += weight;
  }
  return known ? { value: total / known, confidence: count / (count + 20) } : UNKNOWN;
}

function history(s: Supplier, record: CredibilityRecord | undefined, day: string): Category {
  const dated = (topic: string) => (record?.findings ?? []).flatMap((f) => (f.topic === topic && f.since ? [{ since: f.since, own: !isIndependent(f) }] : []));
  const domain = dated("domain").map((f) => f.since).toSorted();
  // What a shop says of its own age counts only as far as its address is old too.
  const trading = dated("trading").filter((f) => !f.own || domain.length).map((f) => (f.own && f.since < domain[0]! ? domain[0]! : f.since));
  const earliest = [...trading, ...domain].toSorted()[0];
  let [value, confidence] = [0, 0];
  if (earliest) {
    const years = (Date.parse(day) - Date.parse(earliest)) / 86_400_000 / 365.25;
    confidence = trading.length ? 0.7 : 0.5;
    value = confidence * Math.min(1, Math.max(0, years) / rulesJson.full_history_years);
  }
  if (s.bandai_games.length || record?.findings.some((f) => f.topic === "bandai_history" && f.direction === "supports")) {
    value += 0.3;
    confidence += 0.3;
  }
  return confidence ? { value: value / confidence, confidence } : UNKNOWN;
}

function fulfilment(record: CredibilityRecord | undefined, day: string): Category {
  let [good, bad] = [0, 0];
  for (const theme of (record?.reviews ?? []).flatMap((r) => r.themes)) {
    if (!DELIVERS.has(theme.topic)) continue;
    const weight = (theme.reports === "several" ? 3 : 1) * (PROMISED.has(theme.topic) ? 2 : 1) * (isRecent(theme, day) ? 1 : 0.5);
    if (theme.direction === "positive") good += weight;
    else bad += weight;
  }
  for (const f of record?.findings ?? []) {
    if (f.topic !== "fulfilment" || !isIndependent(f)) continue;
    if (f.direction === "supports") good += 2;
    if (f.direction === "against") bad += 2;
  }
  const total = good + bad;
  return total ? { value: good / total, confidence: total / (total + 6) } : UNKNOWN;
}

export function isRecent(theme: Pick<ReviewTheme, "latest">, day: string): boolean {
  if (!theme.latest) return false;
  const months = (iso: string) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7));
  return months(day) - months(theme.latest) <= rulesJson.recent_months;
}

function payment(s: Supplier): Category {
  const methods = [...s.payments.map((p) => p.method as string), ...(s.accepts_paypal ? ["paypal"] : [])].filter((m) => m in PROTECTION);
  return methods.length ? { value: Math.max(...methods.map((m) => PROTECTION[m]!)), confidence: 1 } : UNKNOWN;
}

/** Whether the rules are published. Harsh rules are counted as risks instead. */
function policies(s: Supplier): Category {
  const refund = s.terms.some((x) => x.topic === "refund") || s.links.some((l) => l.kind === "refund_policy");
  const found = Number(refund) + Number(s.terms.some((x) => x.topic === "cancellation"));
  return found ? { value: 1, confidence: found / 2 } : UNKNOWN;
}

function contact(s: Supplier): Category {
  const direct = new Set(s.contacts.map((c) => c.channel).filter((c) => c !== "form"));
  if (!s.contacts.length) return UNKNOWN;
  return { value: direct.size >= 2 ? 1 : direct.size ? 0.7 : 0.4, confidence: 1 };
}

const isWeights = (w: unknown): w is Weights =>
  typeof w === "object" && w !== null && CATEGORIES.every((c) => Number.isFinite((w as Weights)[c]) && (w as Weights)[c] >= 0) && CATEGORIES.some((c) => (w as Weights)[c] > 0);

/** The reader's own weights, or the default ones. */
export function weights(): Weights {
  const own = load<unknown>("credibilityWeights", null);
  return isWeights(own) ? own : rulesJson.weights;
}
export const saveWeights = (next: Weights): boolean => isWeights(next) && save("credibilityWeights", next);

export const credibilityOf = (supplierId: string): Assessment =>
  assess(supplierById.get(supplierId)!, recordOf.get(supplierId), today(), weights());

export type Question = "allocation" | "company" | "protection" | "cancel" | "refund" | "israel" | "sealed" | "delay" | "references";
/** What the evidence leaves open, so what to ask before paying. */
export function questions(s: Supplier, record?: CredibilityRecord): Question[] {
  const known = (topic: string) => record?.findings.some((f) => f.topic === topic && f.direction === "supports");
  const complaints = (record?.reviews ?? []).flatMap((r) => r.themes).filter((x) => x.direction === "negative").map((x) => x.topic);
  const term = (topic: string) => s.terms.some((x) => x.topic === topic);
  const asked: [Question, boolean][] = [
    ["allocation", true],
    ["company", !namedByBandai(s) && !known("registration")],
    ["protection", ![...waysToPay(s, record)].some((way) => (PROTECTION[way] ?? 0) >= 0.8)],
    ["cancel", !term("cancellation") || complaints.includes("cancellation")],
    ["refund", !term("refund") || complaints.includes("refund")],
    ["israel", s.shipping.status !== "confirmed"],
    ["sealed", s.sells_cases !== true || complaints.includes("sealed")],
    ["delay", complaints.some((topic) => topic === "preorder" || topic === "delivery" || topic === "undelivered")],
    ["references", !record?.reviews.length],
  ];
  return asked.filter(([, ask]) => ask).map(([name]) => name);
}
