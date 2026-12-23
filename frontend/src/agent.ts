import type { Language, OfferState, ShippingStatus, Verification } from "./data";

/**
 * The research and monitoring agents: what they found, what they did, and what the owner may tune.
 * Written by backend/ntintel (opportunities.py, daily.py, runs.py, agent.py).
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

export const TIERS = ["hot", "good", "watch", "needs_verification", "expired"] as const;
export type Tier = (typeof TIERS)[number];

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
  score: number;
  /** How much of the weight is known, 0 to 100. */
  coverage: number;
  tier: Tier;
  factors: FactorScore[];
  gates: GateId[];
}
export interface Opportunities {
  version: 1;
  generated_at: string;
  /** Hot first, expired last, the higher score first within each. */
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
  /** When it is due. GitHub and Claude may start it later. */
  next_run_at: string | null;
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
export interface Change {
  id: string;
  at: string;
  record: "supplier" | "opportunity" | "product";
  ref: string;
  /** "added" and "removed", or what changed. */
  field: "added" | "removed" | "status" | "israel" | "paypal" | "payments" | "credibility" | "state" | "price" | "tier";
  /** Ids, except for prices, which are written out: "EUR 140.00". */
  before: string | null;
  after: string | null;
  title: Bilingual;
  /** Empty for a removed record. */
  url: string;
  supplier: string | null;
  product: string | null;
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
  "restocks",
  "expired",
  "credibility",
  "israel",
  "policies",
  "official",
  "deadlines",
] as const;
export type ReportSection = (typeof REPORT_SECTIONS)[number];
export interface ReportItem {
  title: Bilingual;
  url: string;
  /** Null when the item is about something new or something that is still true. */
  change: Pick<Change, "field" | "before" | "after"> | null;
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
}
export interface ReportIndex {
  version: 1;
  /** Newest first. */
  reports: { date: string; since: string; generated_at: string; counts: Record<ReportSection, number> }[];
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
  check("countries", settings.countries.every((code) => /^[A-Z]{2}$/.test(code)));
  check("languages", settings.languages.every((code) => /^[a-z]{2}$/.test(code)));
  check("keywords", settings.keywords.length > 0 && settings.keywords.every((w) => w.length >= 2 && w.length <= 120));
  check("sources", settings.sources.every((kind) => SOURCE_KINDS.includes(kind)));
  return [...new Set(problems)];
}
