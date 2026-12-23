import type { Language, OfferState, ShippingStatus, Verification } from "./data";

/**
 * The research and monitoring agents: what they found, what they did, and what the owner may tune.
 * Written by backend/ntintel (opportunities.py, history.py, freshness.py, daily.py,
 * runs.py, agent.py).
 */

export const FACTORS = [
  "premium",
  "market",
  "credibility",
  "evidence",
  "sealed_case",
  "quantity",
  "allocation",
  "israel",
  "international",
  "forwarder",
  "paypal",
  "deadline",
  "landed",
] as const;
export type FactorId = (typeof FACTORS)[number];

/** Any of these sends an opportunity to "needs verification", whatever its price. */
export const VERIFY_GATES = [
  "supplier_unknown",
  "supplier_unrated",
  "supplier_low",
  "supplier_high_risk",
  "stale",
  "state_unknown",
] as const;
/** These only keep it from being hot. */
export const CAP_GATES = ["no_price", "price_unmeasured", "not_orderable", "low_coverage"] as const;
export type GateId = (typeof VERIFY_GATES)[number] | (typeof CAP_GATES)[number];

export const TIERS = ["super_hot", "hot", "hot_forwarding", "interesting", "standard", "needs_verification", "expired"] as const;
export type Tier = (typeof TIERS)[number];

/** Where an opportunity is in its life. Nothing is deleted: a closed one ends up archived, and may come back. */
export const STAGES = ["pending", "active", "unavailable", "expired", "archived"] as const;
export type Stage = (typeof STAGES)[number];
/** Said beside the stage. "unreachable" is about the page, never about the stock. */
export const FLAGS = ["restocked", "updated", "unreachable", "stale", "conflicting"] as const;
export type Flag = (typeof FLAGS)[number];

/** What every hot offer must pass, whatever its score. Null when it is not known. */
export const CHECKS = ["supplier", "credibility", "reviews", "listing", "availability", "price", "msrp", "attractive", "israel", "risk", "recent"] as const;
export type CheckId = (typeof CHECKS)[number];
export interface Check {
  id: CheckId;
  passed: boolean | null;
  url: string | null;
  at: string | null;
}
export interface Point {
  id: string;
  value: number | string | null;
  url: string | null;
}
export interface Prices {
  msrp: { minor: number; currency: string; kind: "official" | "calculated" | "estimated"; url: string | null } | null;
  multiplier: number | null;
  previous: { minor: number; at: string; percent: number } | null;
  lowest_minor: number | null;
  comparable: { count: number; lowest_ils: number; median_ils: number; gap: number } | null;
  landed: { goods_ils: number; shipping_ils: number | null; unknown: string[] } | null;
}
export interface FactorScore {
  id: FactorId;
  weight: number;
  /** Points out of the weight. Null when it is not known: then it does not count at all. */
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
  quantity: number | null;
  deposit_minor: number | null;
  deposit_currency: string | null;
  /** Percent above Bandai's price. */
  premium: number | null;
  /** Percent from the median asking price of other sellers. */
  market_gap: number | null;
  credibility: number | null;
  ships_to_israel: ShippingStatus;
  paypal: boolean | null;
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
  score: number;
  /** How much of the weight is known, 0 to 100. */
  coverage: number;
  tier: Tier;
  factors: FactorScore[];
  gates: GateId[];
  checks: Check[];
  prices: Prices;
  reviews: { rating: number; count: number; url: string } | null;
  route: "direct" | "us_forwarding" | "none" | "unknown";
  reasons: Point[];
  limits: Point[];
  tier_changed: { at: string; before: Tier; after: Tier; because: string[] } | null;
  /** A price that looks good from a seller who still has to be verified. */
  promising: boolean;
}
export interface Opportunities {
  version: 1;
  generated_at: string;
  /** Hot first, expired last, the higher score first within each. */
  items: Opportunity[];
  counts?: Partial<Record<Tier, number>>;
  /** What keeps offers from being hot, the most common first. */
  blockers?: { gate: string; count: number }[];
}

export const AGENTS = ["monitor", "research"] as const;
export type AgentId = (typeof AGENTS)[number];
export interface AgentInfo {
  id: AgentId;
  paused: boolean;
  every_minutes: number | null;
  /** HH:MM in Israel. */
  daily_at: string | null;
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

interface Bilingual {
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
  evidence: Verification | null;
  /** What it means to anyone. Raise it for records the user follows. */
  importance: Importance;
  /** Set when a shop changed its asking price. A move of the exchange rate is never listed. */
  price: PriceChange | null;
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
export const AGENT_DATA_URL = `https://raw.githubusercontent.com/${REPOSITORY}/live-data/`;

/** The latest published file, or null when there is none yet. Throws when it cannot be read. */
export async function fetchFile<T extends { version: 1 }>(name: string, base: string): Promise<T | null> {
  const response = await fetch(base + name, { cache: "no-cache", signal: AbortSignal.timeout(10_000) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`${name} answered ${response.status}`);
  const file = (await response.json()) as T;
  if (file.version !== 1) throw new Error(`${name} has a newer format than this page`);
  return file;
}
export const fetchOpportunities = (base = AGENT_DATA_URL) => fetchFile<Opportunities>("opportunities.json", base);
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
  const turn = (agent.every_minutes ?? 1440) * 60_000;
  const turns = (now - Date.parse(last.started_at)) / turn;
  // GitHub often starts a job late, so a half-hourly turn or two may be missing.
  const [late, stopped] = agent.every_minutes ? [3, 12] : [1.15, 2.5];
  if (turns > stopped) return "stopped";
  if (turns > late) return "late";
  return mine[0]!.status === "failed" ? "failing" : "running";
}

// ---------- Scoring ----------

/** Half up, as in Python's twin of this function. */
const round = (value: number) => Math.floor(value + 0.5);

/** Score and coverage with other weights, so they can be tried out before they are saved. */
export function total(factors: FactorScore[], weights: Record<FactorId, number>): { score: number; coverage: number } {
  let known = 0;
  let earned = 0;
  let everything = 0;
  for (const factor of factors) {
    const weight = weights[factor.id];
    everything += weight;
    if (factor.earned === null || !factor.weight) continue;
    known += weight;
    earned += (weight * factor.earned) / factor.weight;
  }
  return {
    score: known ? round((100 * earned) / known) : 0,
    coverage: everything ? round((100 * known) / everything) : 0,
  };
}

/** What speaks for an opportunity, the heaviest first. */
export function reasons(item: Pick<Opportunity, "factors">): FactorId[] {
  return item.factors
    .filter((f) => f.earned && f.earned >= 0.7 * f.weight)
    .sort((a, b) => (b.earned ?? 0) - (a.earned ?? 0))
    .map((f) => f.id);
}

// ---------- Settings: data/agent.json ----------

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
  research: { paused: boolean; daily_at: string };
  report: { daily_at: string; send: boolean };
  weights: Record<FactorId, number>;
  thresholds: { hot: number; good: number; min_credibility: number; min_coverage: number; stale_days: number };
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
export const SETTINGS_EDIT_URL = `https://github.com/${REPOSITORY}/edit/claude/project-thread-d43y0l/data/agent.json`;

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
  check("report.daily_at", clock(settings.report.daily_at));
  for (const id of FACTORS) check(`weights.${id}`, percent(settings.weights[id]));
  check("weights", FACTORS.some((id) => settings.weights[id] > 0));
  const { stale_days, ...limits } = settings.thresholds;
  for (const [name, value] of Object.entries(limits)) check(`thresholds.${name}`, percent(value));
  check("thresholds.good", limits.good <= limits.hot);
  check("thresholds.stale_days", Number.isInteger(stale_days) && stale_days >= 1 && stale_days <= 60);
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
