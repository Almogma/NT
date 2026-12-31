import { game } from "./game";
import { inOwnersWords } from "./words";
import type { Confidence, Finding } from "./identity";
import type { Grade } from "./intel";
import type { Allocation, AllocationReasonId } from "./allocation";
import type { Language, OfferState, ShippingStatus, Verification } from "./data";

/**
 * The research and monitoring agents: what they found, what they did, and what the owner may tune.
 * Written by backend/ntintel (opportunities.py, history.py, freshness.py, daily.py,
 * runs.py, agent.py).
 */

export const FACTORS = [
  /** Against Bandai's own price, or the estimate where there is none. */
  "price",
  "credibility",
  "shipping",
  "reviews",
  "availability",
  "payment",
  "quantity",
] as const;
export type FactorId = (typeof FACTORS)[number];

/** What an offer must pass before its score can make it hot. All are listed on every offer. */
export const CHECKS = [
  "supplier",
  "credibility",
  "reviews",
  "listing",
  "availability",
  "price",
  "msrp",
  "attractive",
  "israel",
  "risk",
  "recent",
] as const;
export type CheckId = (typeof CHECKS)[number];
export interface HotCheck {
  id: CheckId;
  /** Null when it could not be settled. That is not held against anyone, but the offer is not hot. */
  passed: boolean | null;
  url: string | null;
  at: string | null;
}

/** Any of these sends an opportunity to "needs verification", whatever its price. */
export const VERIFY_GATES = [
  "supplier_unknown",
  "supplier_unrated",
  "supplier_low",
  "supplier_high_risk",
  "sign_waits_for_review",
  "preorders_broken",
  "price_too_low",
  "stock_before_release",
  "stale",
  "state_unknown",
  "listing_unconfirmed",
] as const;
/** These only keep it from being hot. From "msrp_estimated" on only from being super hot. */
export const CAP_GATES = [
  "identity_unverified",
  "no_reviews",
  "few_reviews",
  "weak_reviews",
  "not_orderable",
  "no_price",
  "no_msrp",
  "price_unmeasured",
  "not_attractive",
  "israel_no",
  "israel_unconfirmed",
  "israel_old_proof",
  "risk_unchecked",
  "not_recent",
  "not_comparable",
  "low_coverage",
  "risk_on_record",
  "fulfilment_weak",
  "payment_unprotected",
  "payment_unknown",
  "identity_unchecked",
  "identity_unproven",
  "allocation_low",
  "msrp_estimated",
  "allocation_unproven",
  "small_unit",
  "terms_unread",
] as const;
export type GateId = (typeof VERIFY_GATES)[number] | (typeof CAP_GATES)[number];

/** The best first. "hot_forwarding" is as good as hot, but only through ShipMyCards, the owner's warehouse in the US. */
export const TIERS = ["super_hot", "hot", "hot_forwarding", "interesting", "standard", "needs_verification", "expired"] as const;
export type Tier = (typeof TIERS)[number];
export const HOT_TIERS = ["super_hot", "hot", "hot_forwarding"] as const satisfies readonly Tier[];
export type HotTier = (typeof HOT_TIERS)[number];

/** What speaks for an offer. Only "msrp" reasons are about Bandai's price; the others say "estimate". */
export const REASONS = [
  "below_msrp",
  "at_msrp",
  "near_msrp",
  "below_estimate",
  "at_estimate",
  "near_estimate",
  "price_drop",
  "lowest_credible",
  "credible",
  "good_reviews",
  "ships_to_israel",
  "in_stock",
  "sealed_case",
  "quantity",
  "paypal",
  /** A person put it in the cart, or saw the shipping step, on the shop's own site. */
  "checkout_verified",
  "shipping_verified",
  /** The store or its distributor says so. A stock number never counts. */
  "allocation_confirmed",
  /** From here on: what changed in the store's shipping this week. */
  "ships_israel_new",
  "shipmycards_confirmed",
  "shipping_cheaper",
  "route_new",
] as const;
/** What a buyer must know before paying. */
export const LIMITS = [
  "no_protected_payment",
  "price_too_low",
  /** The value is how many percent it fell. The next three say what ended that doubt. */
  "price_fell_far",
  "fall_cleared_shops",
  "fall_cleared_time",
  "fall_cleared_person",
  "no_reviews",
  /** There are ratings, and all of them of the physical store or of another site. */
  "no_order_reviews",
  "origin_changed",
  "shipping_lost",
  "above_msrp",
  "above_estimate",
  "msrp_unknown",
  "msrp_estimated",
  "price_rise",
  "forwarding_only",
  "shipping_cost_unknown",
  "allocation_terms",
  "allocation_unknown",
  "deposit",
  "deposit_terms",
  "cancellation_terms",
  "refund_unknown",
  "no_paypal",
  "paypal_unknown",
  "limit_per_customer",
  "deadline",
  "sources_disagree",
  "unreachable",
  "checkout_unverified",
  "cart_refused",
  /** The value is the confidence, 0 to 100. */
  "allocation_unconfirmed",
  "stock_before_release",
  "preorders_broken",
  "price_is_deposit",
  /** What does not fit is in `identity.warnings`. */
  "listing_mismatch",
  "listing_unclear",
] as const;
export interface Said<Id extends string> {
  id: Id;
  /** Percent, a score, a count, a deposit in the minor unit, or a date for "deadline". */
  value: number | string | null;
  url: string | null;
}
export interface MeasuredPrice {
  minor: number;
  currency: string;
  /** "calculated" from the official price of another unit. "estimate" is not Bandai's price. */
  kind: "official" | "calculated" | "estimate";
  url: string | null;
}
export interface Prices {
  msrp: MeasuredPrice | null;
  /** The owner's reference, only for as long as Bandai has published no price. */
  estimate: MeasuredPrice | null;
  estimate_premium: number | null;
  multiplier: number | null;
  previous: { minor: number; at: string; percent: number } | null;
  /** The lowest seen so far in the same currency. */
  lowest_minor: number | null;
  /** Open offers of other sellers that are credible enough. */
  comparable: { count: number; lowest_ils: number; median_ils: number; gap: number } | null;
  landed: { goods_ils: number; shipping_ils: number | null; unknown: ("shipping" | "payment_fee" | "taxes")[] } | null;
}

/** Where an opportunity is in its life. Nothing is deleted: a closed one ends up archived, and may come back. */
export const STAGES = ["pending", "active", "unavailable", "expired", "archived"] as const;
export type Stage = (typeof STAGES)[number];
/** Said beside the stage. "unreachable" is about the page, never about the stock. */
export const FLAGS = ["restocked", "updated", "unreachable", "stale", "conflicting"] as const;
export type Flag = (typeof FLAGS)[number];

export interface FactorScore {
  id: FactorId;
  weight: number;
  /** Points out of the weight. Null when it is not known, which earns nothing. */
  earned: number | null;
}
export interface Opportunity {
  /** "offer:supplier/product/unit", "post:id" or "post:id/product". */
  id: string;
  origin: "offer" | "post";
  url: string;
  /** Other places that tell of the same offer. */
  also_at: string[];
  /** Null when the seller has no supplier record, such as one on a marketplace. */
  supplier: string | null;
  supplier_name: string;
  country: string | null;
  product: string;
  language: Language;
  unit: string | null;
  state: OfferState;
  price_minor: number | null;
  currency: string | null;
  /** What the price buys. A deposit is never compared with a price. Missing in an older file. */
  price_kind?: "full" | "deposit";
  quantity: number | null;
  deposit_minor: number | null;
  deposit_currency: string | null;
  /** Percent above Bandai's price. */
  premium: number | null;
  /** Percent from the median asking price of other sellers. */
  market_gap: number | null;
  credibility: number | null;
  ships_to_israel: ShippingStatus;
  /** For this very item, which can differ from the rest of the shop. */
  paypal: boolean | null;
  /** Whether a buyer of it can get money back. Null when nobody knows, missing in an older file. */
  protected?: boolean | null;
  deadline: string | null;
  status: Verification;
  discovered_at: string;
  /** When its source was last read. */
  verified_at: string;
  closed_at: string | null;
  /** When it last came back after it had closed. */
  reopened_at: string | null;
  /** Its last change that matters. */
  changed_at: string | null;
  max_per_customer: number | null;
  /** The scheduled job reads its page, and not only the research. */
  monitored: boolean;
  stage: Stage;
  flags: Flag[];
  /** Where two sources disagree. Neither is chosen. */
  conflicts: { field: "price" | "deposit" | "deadline"; values: { value: string; url: string }[] }[];
  /** Its place in the one order of all offers, 1 the first. Missing in an older file. */
  rank?: number | null;
  score: number;
  /** How much of the weight is known, 0 to 100. */
  coverage: number;
  tier: Tier;
  /** The class a buyer reads, and what decided it. Missing in an older file, and once the offer is over. */
  grade?: Grade;
  grade_because?: string[];
  /** Its last change of class, and what caused it: gates, "deadline" or "score". */
  tier_changed: { at: string; before: Tier; after: Tier; because: (GateId | "deadline" | "score")[] } | null;
  /** It needs verification, and its price makes that worth the work. */
  promising: boolean;
  /** All review pages as one, out of 5. The link is the page with the most reviews. */
  reviews: { rating: number; count: number; url: string; at: string; /** Of these, how many can be of orders at the shop itself. */ orders?: number | null } | null;
  route: "direct" | "us_forwarding" | "none" | "unknown";
  /** It reaches the warehouse in the USA, by the owner's rule. Missing in an older file. */
  to_warehouse?: boolean;
  /** How far buying it was seen to work. Null for a post, missing in a file from before the check existed. */
  purchase?: { stage: "listed" | "available" | "checkout" | "shipping"; marks: ("cost_unknown" | "restricted" | "manual")[]; shipping: "verified" | "stated" | "no" | "unknown"; read_at: string | null } | null;
  /** How sure it is that the goods will come, apart from the seller's credibility. Null without a supplier, missing in an older file. */
  allocation?: Pick<Allocation, "kind" | "confidence" | "level"> & { reasons: { id: AllocationReasonId; effect: number; url: string | null; checked_at: string | null }[] } | null;
  /** What the shop's title says is sold. Null where no title was recorded, missing in an older file. */
  identity?: { confidence: Confidence; comparable: boolean; warnings: Finding[] } | null;
  prices: Prices;
  factors: FactorScore[];
  /** Empty in a file from before 24 December 2026. */
  checks: HotCheck[];
  /** What stands between it and being super hot. */
  gates: GateId[];
  reasons: Said<(typeof REASONS)[number]>[];
  limits: Said<(typeof LIMITS)[number]>[];
}
export interface Opportunities {
  version: 1;
  generated_at: string;
  counts: Partial<Record<Tier, number>>;
  /** What keeps open offers from being hot, the most common first. */
  blockers: { gate: GateId; count: number }[];
  /** In the order of `rank`. */
  items: Opportunity[];
}

export const AGENTS = ["monitor", "research"] as const;
export type AgentId = (typeof AGENTS)[number];
export interface AgentInfo {
  id: AgentId;
  paused: boolean;
  every_minutes: number | null;
  /** HH:MM in Israel. */
  daily_at: string | null;
  /** Counted from daily_at. Missing in a file from before 24 December 2026. */
  every_hours?: number | null;
  /** When it is due. GitHub and Claude may start it later. */
  next_run_at: string | null;
}
/** The specialised parts of the two agents. */
export const WORKERS = [
  "discovery",
  "price",
  "availability",
  "trust",
  "reviews",
  "japan",
  "english",
  "social",
  "shipping",
  "official",
  "quality",
  "ranking",
  "reporting",
  "health",
] as const;
export type WorkerId = (typeof WORKERS)[number];
export interface Worker {
  id: WorkerId;
  checked: number;
  /** Checks that succeeded. */
  verified: number;
  new: number;
  updated: number;
  unchanged: number;
  failed: number;
  /** Not due yet, or left for the next run. */
  skipped: number;
  seconds: number | null;
}
export interface AgentRun {
  id: string;
  agent: AgentId;
  started_at: string;
  finished_at: string;
  status: "ok" | "partial" | "failed";
  /** "research": the research agent asked for this pass, to publish what it found. */
  trigger: "schedule" | "manual" | "research";
  sources_checked: number;
  sources_failed: number;
  searches: number;
  new_suppliers: number;
  new_opportunities: number;
  records_updated: number;
  duplicates_prevented: number;
  /** Empty for runs from before they were counted. */
  /** Missing in a copy published before runs listed them. */
  workers?: Worker[];
  /** Research only: whether its changes reached the site. */
  published: boolean | null;
  note: Bilingual | null;
  errors: { source: string; message: string; url: string | null }[];
  url: string | null;
}
export interface Runs {
  version: 1;
  agents: AgentInfo[];
  /** Newest first. */
  runs: AgentRun[];
}

export interface Bilingual {
  en: string;
  he: string;
}
export const CHANGE_FIELDS = [
  "added",
  "removed",
  // Suppliers
  "status",
  "credibility",
  "flag", // `after` is a FlagKind of trust.ts
  "website",
  "contact",
  "risks",
  "israel",
  "usa",
  "arizona",
  "shipmycards",
  "origin",
  "carriers",
  "shipping_cost",
  "minimum_order",
  "restrictions",
  "israel_rate",
  "paypal",
  "payments",
  "wholesale_account",
  "bulk_discount",
  "minimum_quantity",
  "allocation",
  "preorder",
  "cancellation",
  "refund",
  "deposit", // of an opportunity too
  // Opportunities, and the price also for Bandai's own
  "state",
  "price",
  "quantity",
  "max_per_customer",
  "deadline",
  "tier",
  "stage",
  // Products, official prices, events and monitored pages
  "code",
  "name",
  "release_date",
  "packaging",
  "tax",
  "start",
  "end",
  "health",
] as const;
export type ChangeField = (typeof CHANGE_FIELDS)[number];
export const IMPORTANCES = ["critical", "high", "medium", "low"] as const;
export type Importance = (typeof IMPORTANCES)[number];
export interface PriceChange {
  before_minor: number;
  after_minor: number;
  currency: string;
  percent: number;
  /** Percent above Bandai's price, before and after. */
  premium_before: number | null;
  premium_after: number | null;
}
export interface Change {
  id: string;
  at: string;
  record: "supplier" | "opportunity" | "product" | "msrp" | "event" | "source";
  ref: string;
  /** "added" and "removed", or what changed. */
  field: ChangeField;
  /** Ids, "yes" and "no", or text. Prices are written out: "EUR 140.00". */
  before: string | null;
  after: string | null;
  /** Only for text that has a Hebrew version. */
  before_he: string | null;
  after_he: string | null;
  title: Bilingual;
  /** The page that says so. */
  url: string;
  supplier: string | null;
  product: string | null;
  /** Missing in a copy published before changes said how they were found, which a browser may still hold. */
  method?: "monitoring" | "research" | "calculation";
  /** Only our own rules or weights changed, and nothing at the shop. */
  rules?: boolean;
  evidence: Verification | null;
  /** What it means to anyone. Raise it for records the user follows. */
  importance: Importance;
  /** Set when a shop changed its asking price. A move of the exchange rate is never listed. */
  price: PriceChange | null;
  /** Of a change of tier: gates, "deadline" or "score". */
  because?: string[];
}
export interface Changes {
  version: 1;
  /** Newest first. */
  items: Change[];
}

export const REPORT_SECTIONS = [
  "top",
  "new_suppliers",
  "verified_suppliers",
  "preorders",
  "cases",
  "products",
  "price_drops",
  "price_rises",
  "restocks",
  "expired",
  "updated",
  "recheck",
  "credibility",
  "israel",
  "policies",
  "official",
  "deadlines",
  "issues",
] as const;
export type ReportSection = (typeof REPORT_SECTIONS)[number];
export interface ReportItem {
  title: Bilingual;
  url: string;
  /** Null when the item is about something new or something that is still true. */
  change: Pick<Change, "field" | "before" | "after" | "before_he" | "after_he" | "price"> | null;
  importance: Importance | null;
  supplier: string | null;
  product: string | null;
  opportunity: string | null;
}
export interface Report {
  version: 1;
  date: string;
  since: string;
  generated_at: string;
  runs: { monitor: number; research: number; failed: number };
  sections: Record<ReportSection, ReportItem[]>;
  /** The checks of the day before, which is over. Empty before they were counted. */
  coverage: Partial<Record<Topic, CheckCount>>;
}
/** Prices are what sellers ask, never what buyers paid. */
export interface Market {
  listings: number;
  orderable: number;
  average_premium: number | null;
  /** How many listings that average rests on. */
  measured: number;
}
export interface Weekly {
  version: 1;
  /** Such as "2026-W52". */
  week: string;
  since: string;
  generated_at: string;
  runs: Report["runs"];
  markets: Record<"en" | "ja", Market>;
  /** Countries and their listings open for orders, the most first. */
  countries: [string, number][];
  opened: number;
  restocked: number;
  closed: number;
  price_moves: ReportItem[];
  new_suppliers: ReportItem[];
  credibility: ReportItem[];
  launches: { title: Bilingual; url: string; date: string; product: string }[];
  /** How many days the coverage rests on. */
  days_measured: number;
  /** Percent of the due checks that succeeded. Null when none was due. */
  coverage: Record<Topic, number | null>;
}

export const TOPICS = ["listing", "shipping", "payments", "reviews", "contact", "product", "msrp", "event", "channel"] as const;
export type Topic = (typeof TOPICS)[number];
export const FRESHNESS = ["fresh", "expiring", "stale", "unreachable", "manual", "archived"] as const;
export interface CheckCount {
  total: number;
  /** Tried today. */
  checked: number;
  /** Tried today and read well. */
  verified: number;
  failed: number;
  /** Due, and not tried yet today. */
  pending: number;
  /** Only a person can read these. */
  manual: number;
  /** Its site bars programs. Missing in an older file. */
  unauthorized?: number;
}
export interface FreshRecord {
  record: "opportunity" | "supplier" | "product" | "msrp" | "event" | "channel";
  ref: string;
  /** A supplier has one row for each of shipping, payments, reviews and contact. */
  topic: Topic;
  title: Bilingual;
  url: string;
  discovered_at: string | null;
  attempted_at: string | null;
  /** The last good reading. Null when it was never looked into. */
  verified_at: string | null;
  changed_at: string | null;
  next_check_at: string;
  /** In a row. A failure never changes what is known. */
  failures: number;
  status: (typeof FRESHNESS)[number];
  /** "unreachable", "barred", "unclear", or what the monitoring wrote. */
  reason: string | null;
  by: "monitor" | "research" | "manual";
}
interface CheckDay {
  date: string;
  topics: Record<Topic, CheckCount>;
}
export interface Freshness {
  version: 1;
  generated_at: string;
  records: FreshRecord[];
  today: CheckDay;
  /** Earlier days, newest first. */
  days: CheckDay[];
}
export interface ReportIndex {
  version: 1;
  /** Newest first. */
  reports: { date: string; since: string; generated_at: string; counts: Record<ReportSection, number> }[];
  weekly: Pick<Weekly, "week" | "since" | "generated_at">[];
}

// ---------- Reading ----------

const REPOSITORY = "Almogma/NT";
const LIVE_DATA = `https://raw.githubusercontent.com/${REPOSITORY}/live-data/`;
/** What the agents publish about this game. Null while none works on it. */
export const AGENT_DATA_URL = game.live === null ? null : LIVE_DATA + game.live;
/** What they publish about the stores themselves, which is the same for every game. */
export const STORES_DATA_URL = LIVE_DATA;

/** The latest published file, or null when there is none yet. Throws when it cannot be read. */
/** The lists that the pages walk through. A file without one of them was damaged on the way, and counts as unread. */
const LISTS: Record<string, string[]> = {
  "opportunities.json": ["items"], "runs.json": ["agents", "runs"], "changes.json": ["items"], "reports/index.json": ["reports", "weekly"], "freshness.json": ["records", "days"],
  "intel.json": ["events", "reviews", "allocations", "deadlines"], "market.json": ["groups", "moves", "openings", "deals", "series"],
};
export async function fetchFile<T extends { version: 1 }>(name: string, base: string | null): Promise<T | null> {
  if (base === null) return null;
  const response = await fetch(base + name, { cache: "no-cache", signal: AbortSignal.timeout(30_000) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`${name} answered ${response.status}`);
  const file = JSON.parse(inOwnersWords(await response.text())) as T;
  if (file.version !== 1) throw new Error(`${name} has a newer format than this page`);
  if (LISTS[name]?.some((key) => !Array.isArray((file as Record<string, unknown>)[key]))) throw new Error(`${name} is damaged`);
  return file;
}
const NO_PRICES: Prices = {
  msrp: null, estimate: null, estimate_premium: null, multiplier: null, previous: null, lowest_minor: null, comparable: null, landed: null,
};
/** A file from before 24 December 2026 knew other classes and weights. */
export function upgradeOpportunities(file: Opportunities): Opportunities {
  const names: Record<string, Tier> = { good: "interesting", watch: "standard" };
  const items = file.items.map((item) => item.checks ? item : {
    ...item, tier: names[item.tier] ?? item.tier, gates: item.gates.filter((g) => ([...VERIFY_GATES, ...CAP_GATES] as string[]).includes(g)),
    factors: [], checks: [], reasons: [], limits: [], prices: NO_PRICES, reviews: null, route: "unknown" as const, promising: false, tier_changed: null,
  });
  return { ...file, items, counts: file.counts ?? {}, blockers: file.blockers ?? [] };
}
export const fetchOpportunities = async (base = AGENT_DATA_URL): Promise<Opportunities | null> => {
  const file = await fetchFile<Opportunities>("opportunities.json", base);
  return file && upgradeOpportunities(file);
};
export const fetchRuns = (base = AGENT_DATA_URL) => fetchFile<Runs>("runs.json", base);
export const fetchChanges = (base = AGENT_DATA_URL) => fetchFile<Changes>("changes.json", base);
export const fetchReportIndex = (base = AGENT_DATA_URL) => fetchFile<ReportIndex>("reports/index.json", base);
export function fetchReport(date: string, base = AGENT_DATA_URL): Promise<Report | null> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return Promise.resolve(null);
  return fetchFile<Report>(`reports/${date}.json`, base);
}
export const fetchFreshness = (base = AGENT_DATA_URL) => fetchFile<Freshness>("freshness.json", base);
export function fetchWeekly(week: string, base = AGENT_DATA_URL): Promise<Weekly | null> {
  if (!/^\d{4}-W\d{2}$/.test(week)) return Promise.resolve(null);
  return fetchFile<Weekly>(`reports/weekly-${week}.json`, base);
}

/** Whether an agent really runs, judged only by the age of its last run. */
export function agentHealth(
  agent: AgentInfo,
  runs: AgentRun[],
  now = Date.now(),
): "paused" | "never" | "manual" | "running" | "failing" | "late" | "stopped" {
  if (agent.paused) return "paused";
  const mine = runs.filter((run) => run.agent === agent.id);
  if (!mine.length) return "never";
  // A run started by hand says nothing about the schedule, so only planned runs count for it.
  const last = mine.find((run) => run.trigger === "schedule");
  if (!last) return mine[0]!.status === "failed" ? "failing" : "manual";
  const turn = (agent.every_minutes ?? (agent.every_hours ?? 24) * 60) * 60_000;
  const turns = (now - Date.parse(last.started_at)) / turn;
  // GitHub often starts a job late, so a half-hourly turn or two may be missing.
  const [late, stopped] = agent.every_minutes ? [3, 12] : [1 + 3 / (agent.every_hours ?? 24), 2.5];
  if (turns > stopped) return "stopped";
  if (turns > late) return "late";
  return mine[0]!.status === "failed" ? "failing" : "running";
}

/** How the runs ended, and how much of what they set out to read was read. A run that missed one page is not a broken one. */
export function runTally(runs: AgentRun[]): { all: number; whole: number; partial: number; failed: number; read: number | null } {
  const of = (status: AgentRun["status"]) => runs.filter((r) => r.status === status).length;
  const [tried, missed] = [runs.reduce((n, r) => n + r.sources_checked, 0), runs.reduce((n, r) => n + r.sources_failed, 0)];
  return { all: runs.length, whole: of("ok"), partial: of("partial"), failed: of("failed"), read: tried ? Math.round((100 * Math.max(0, tried - missed)) / tried) : null };
}

// ---------- Scoring ----------

/** Half up, as in Python's twin of this function. */
const round = (value: number) => Math.floor(value + 0.5);

/**
 * Score and coverage with other weights, so they can be tried out before they are saved. What is not
 * known earns nothing. Only the quantity, which exists only for goods in hand, is worth points on top.
 */
export function total(factors: FactorScore[], weights: Record<FactorId, number>): { score: number; coverage: number } {
  let known = 0;
  let earned = 0;
  let everything = 0;
  let extra = 0;
  for (const factor of factors) {
    const weight = weights[factor.id];
    everything += weight;
    if (factor.id === "quantity") extra += weight;
    if (factor.earned === null || !factor.weight) continue;
    known += weight;
    earned += (weight * factor.earned) / factor.weight;
  }
  const scale = everything - extra || everything;
  return {
    score: scale ? Math.min(100, round((100 * earned) / scale)) : 0,
    coverage: everything ? round((100 * known) / everything) : 0,
  };
}

// ---------- Settings: data/agent.json ----------

export const INTERVALS = ["critical", "high", "preorder", "standard", "official"] as const;
export type IntervalId = (typeof INTERVALS)[number];

export const SOURCE_KINDS = [
  "supplier_site",
  "distributor",
  "marketplace",
  "facebook",
  "instagram",
  "discord",
  "telegram",
  "reddit",
  "x",
  "official_site",
] as const;
export interface AgentSettings {
  version: 1;
  monitor: { paused: boolean };
  /** Times are HH:MM in Israel. */
  research: { paused: boolean; daily_at: string; every_hours: 6 | 8 | 12 | 24 };
  report: { daily_at: string; send: boolean };
  weights: Record<FactorId, number>;
  thresholds: {
    super_hot: number;
    hot: number;
    interesting: number;
    min_credibility: number;
    min_reviews: number;
    /** Out of 5. */
    min_rating: number;
    /** Percent above the official price that still counts as attractive. */
    max_premium: number;
    /** The best class an offer can reach while it is measured against an estimate. */
    estimate_allows: "interesting" | "hot" | "super_hot";
    max_age_hours: number;
    min_coverage: number;
    stale_days: number;
  };
  alerts: {
    cooldown_hours: number;
    /** Who sends to Telegram: the monitoring, or the bot's own Worker. */
    telegram: "github" | "worker";
  };
  /** Targets, in minutes between two readings of a page. */
  intervals: Record<IntervalId, number>;
  /** Hours until a record of each kind should be checked again. */
  freshness: Record<Topic, number>;
  countries: string[];
  languages: string[];
  keywords: string[];
  sources: (typeof SOURCE_KINDS)[number][];
}

/** Where the owner runs either agent now, and pauses or resumes the monitoring. */
export const MONITOR_URL = `https://github.com/${REPOSITORY}/actions/workflows/monitor.yml`;
/** Where the owner runs, pauses or reschedules the daily research. */
export const RESEARCH_URL = "https://claude.ai/code/scheduled";
/** Where the owner pastes the text of `settingsText`. */
export const SETTINGS_EDIT_URL = `https://github.com/${REPOSITORY}/edit/claude/project-thread-d43y0l/${game.data}/agent.json`;

export const settingsText = (settings: AgentSettings) => `${JSON.stringify(settings, null, 2)}\n`;

/** The settings that would be refused, as paths such as "weights.market". Empty when all is well. */
export function settingsProblems(settings: AgentSettings): string[] {
  const problems: string[] = [];
  const check = (path: string, fine: boolean) => {
    if (!fine) problems.push(path);
  };
  const percent = (value: number) => Number.isInteger(value) && value >= 0 && value <= 100;
  const clock = (value: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
  check("research.daily_at", clock(settings.research.daily_at));
  check("research.every_hours", [6, 8, 12, 24].includes(settings.research.every_hours));
  check("report.daily_at", clock(settings.report.daily_at));
  for (const id of FACTORS) check(`weights.${id}`, percent(settings.weights[id]));
  check("weights", FACTORS.some((id) => settings.weights[id] > 0));
  const limits = settings.thresholds;
  for (const id of ["super_hot", "hot", "interesting", "min_credibility", "min_coverage"] as const) check(`thresholds.${id}`, percent(limits[id]));
  check("thresholds.interesting", limits.interesting <= limits.hot);
  check("thresholds.hot", limits.hot <= limits.super_hot);
  const whole = (value: number, least: number, most: number) => Number.isInteger(value) && value >= least && value <= most;
  check("thresholds.min_reviews", whole(limits.min_reviews, 1, 10_000));
  check("thresholds.min_rating", limits.min_rating >= 1 && limits.min_rating <= 5);
  check("thresholds.max_premium", whole(limits.max_premium, -90, 500));
  check("thresholds.max_age_hours", whole(limits.max_age_hours, 1, 720));
  check("thresholds.stale_days", whole(limits.stale_days, 1, 60));
  check("alerts.cooldown_hours", whole(settings.alerts.cooldown_hours, 1, 720));
  for (const id of INTERVALS) check(`intervals.${id}`, whole(settings.intervals[id], 5, 1440));
  for (const topic of TOPICS) {
    const hours = settings.freshness[topic];
    check(`freshness.${topic}`, Number.isInteger(hours) && hours >= 1 && hours <= 8760);
  }
  check("countries", settings.countries.every((code) => /^[A-Z]{2}$/.test(code)));
  check("languages", settings.languages.every((code) => /^[a-z]{2}$/.test(code)));
  check("keywords", settings.keywords.length > 0 && settings.keywords.every((w) => w.length >= 2 && w.length <= 120));
  check("sources", settings.sources.every((kind) => SOURCE_KINDS.includes(kind)));
  return [...new Set(problems)];
}
