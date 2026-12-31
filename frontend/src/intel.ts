/** What the command center shows: the published events, the review queue, the health verdict and the seven scores of each store. */
import { GRADES, type Grade } from "./grades";
import { AGENT_DATA_URL, fetchFile, TIERS, type Change, type Opportunity, type Tier } from "./agent";
import { load, save } from "./store";
import { rerender } from "./view";

type Text = { en: string; he: string };
/** From the best down. "standard" is an ordinary listing. The last two are warnings, and no price outweighs them. */
export { GRADES, type Grade } from "./grades";
export const EVENT_GROUPS = {
  stock: ["restock", "preorder_opened", "new_listing", "sold_out"],
  price: ["price_drop", "price_rise", "official_price"],
  store: ["new_supplier", "credibility", "shipping_policy", "shipping_learned"],
  risk: ["risk"],
  release: ["release"],
} as const;
export type EventGroup = keyof typeof EVENT_GROUPS;
export type EventKind = (typeof EVENT_GROUPS)[EventGroup][number];
export interface IntelEvent {
  id: string;
  kind: EventKind;
  title: Text;
  product?: string;
  unit?: string;
  supplier?: string;
  country?: string;
  detected_at: string;
  /** When its page was last read. */
  verified_at?: string;
  /** What changed, such as "israel" or "usa". */
  field?: Change["field"];
  before?: string;
  after?: string;
  price_minor?: number;
  currency?: string;
  percent?: number;
  grade?: Grade;
  offer?: string;
  confidence: "high" | "medium" | "low";
  evidence: "shop_page" | "official" | "research" | "calculated";
  url: string;
  next: string;
}
/** A question that a person has to answer. Its id stays the same for as long as the question does. */
export interface Review {
  id: string;
  kind: "identity" | "stale" | "conflict" | "risk" | "price" | "promising";
  because: string[];
  supplier?: string;
  offer?: string;
  url: string;
  at?: string;
  severity: number;
}
export type StepState = "ok" | "degraded" | "down" | "unknown";
export interface Operations {
  at: string;
  state: StepState;
  steps: { id: "collecting" | "processing" | "validating" | "delivering"; state: StepState; measures: { id: string; value: number; of?: number; state: StepState }[] }[];
}
export interface AllocationRow {
  offer: string;
  status: "registration_of_interest" | "preorder" | "deposit_reservation" | "supplier_confirmed" | "guaranteed" | "released" | "sold_out" | "announced";
  confidence?: number;
  guaranteed?: string;
  reducible?: string;
  refund_if_cut?: string;
  cancellation?: string;
  deposit?: string;
  release?: string;
  url: string;
  at: string;
  /** The page behind the status, when it is another. */
  proof?: string;
}
export interface Deadline {
  kind: "order" | "release" | "event";
  on: string;
  title: Text;
  offer?: string;
  event?: string;
  product?: string;
  language?: string;
  url: string;
  /** An official page says it. */
  confirmed: boolean;
}
export interface Intel {
  version: 1;
  generated_at: string;
  counts: {
    suppliers: number;
    /** That pass the strict rule of the verified stores page. A file from before 31 December 2026 counts there what `suppliers_credible` counts now. */
    suppliers_verified: number; suppliers_credible?: number;
    /** From here to `in_stock` one rule: read within the day, can be ordered, and not high risk. */
    suppliers_active: number; stores_open?: number; offers_open?: number;
    /** That were open when last read, longer ago. */
    offers_unread?: number; preorders: number; in_stock: number; grades: Partial<Record<Grade, number>>;
    new_suppliers_24h: number; restocks_24h: number; price_drops_24h: number; shipping_changes_24h: number; events_24h: number; risks_waiting: number; reviews_waiting: number;
  };
  operations: Operations;
  events: IntelEvent[];
  reviews: Review[];
  allocations: AllocationRow[];
  deadlines: Deadline[];
}
export const DIMENSIONS = ["business_trust", "payment_safety", "fulfillment_reliability", "allocation_confidence", "pricing_competitiveness", "shipping_suitability", "evidence_completeness"] as const;
export interface Dimension {
  id: (typeof DIMENSIONS)[number];
  /** Missing when nothing is known. It is never guessed. */
  score?: number;
  confidence: number;
  because: string[];
  proof: { url: string; at: string }[];
}
export interface Signal {
  id: string;
  category: "confirmed_fact" | "verified_complaint" | "allegation" | "automated_indicator";
  severity: number;
  text?: string;
  text_he?: string;
  value?: number;
  url?: string;
  at?: string;
  review: boolean;
}
export interface Profile {
  dimensions: Dimension[];
  risks: Signal[];
}
interface Profiles {
  version: 1;
  generated_at: string;
  suppliers: Record<string, Profile>;
}

export const fetchIntel = (base = AGENT_DATA_URL) => fetchFile<Intel>("intel.json", base);

/** Without what comes from stores the reader blocked. */
export function withoutBlocked(file: Intel, blocked: ReadonlySet<string>): Intel {
  const keep = (x: { supplier?: string; offer?: string }): boolean => !blocked.has(x.supplier ?? x.offer?.replace(/^offer:/, "").split("/")[0] ?? "");
  return { ...file, events: file.events.filter(keep), reviews: file.reviews.filter(keep), allocations: file.allocations.filter(keep), deadlines: file.deadlines.filter(keep) };
}

export const groupOf = (kind: EventKind): EventGroup => (Object.keys(EVENT_GROUPS) as EventGroup[]).find((g) => (EVENT_GROUPS[g] as readonly string[]).includes(kind)) ?? "store";
/** A day of events, with those that ask for an action first. Listing every quiet change would bury the few that matter. */
const URGENT: Partial<Record<EventKind, number>> = { restock: 0, preorder_opened: 0, official_price: 0, price_drop: 1, risk: 1, release: 1, shipping_policy: 2, new_listing: 3, price_rise: 3 };
export function ordered(events: IntelEvent[]): IntelEvent[] {
  const day = (e: IntelEvent) => e.detected_at.slice(0, 10);
  return events.toSorted((a, b) => day(b).localeCompare(day(a)) || (URGENT[a.kind] ?? 4) - (URGENT[b.kind] ?? 4) || b.detected_at.localeCompare(a.detected_at));
}

/** The class a buyer reads. A file from before grades existed has only the older class. */
export const gradeOf = (i: Pick<Opportunity, "grade" | "tier">): Grade | Tier => i.grade ?? i.tier;
const RANK: readonly string[] = [...GRADES, ...TIERS];
export const byGrade = (a: Opportunity, b: Opportunity): number => RANK.indexOf(gradeOf(a)) - RANK.indexOf(gradeOf(b));

/** What the reader decided about a question. It stays in this browser, and is never published. */
export type Verdict = "fine" | "problem";
export const verdicts = (): Record<string, { verdict: Verdict; at: string }> => load("reviewed", {});
export function decide(id: string, verdict: Verdict | null): boolean {
  const { [id]: _, ...rest } = verdicts();
  return save("reviewed", verdict ? { ...rest, [id]: { verdict, at: new Date().toISOString() } } : rest);
}
export function openReviews(file: Intel): Review[] {
  const done = verdicts();
  return file.reviews.filter((r) => !(r.id in done));
}

/** Large, so it is read only when a page that shows it opens. */
export const profiles = { file: null as Profiles | null, state: "waiting" as "waiting" | "ready" | "none" | "failed" };
let readAt = 0;
export function needProfiles(root: HTMLElement): void {
  if (Date.now() - readAt < 5 * 60_000) return;
  readAt = Date.now();
  void fetchFile<Profiles>("profiles.json", AGENT_DATA_URL).then(
    (file) => {
      if (file) profiles.file = file;
      profiles.state = profiles.file ? "ready" : "none";
    },
    () => {
      readAt = 0;
      if (!profiles.file) profiles.state = "failed";
    },
  ).then(() => {
    if (root.isConnected && !document.querySelector("dialog[open]") && !document.activeElement?.closest("main input, main textarea, main select")) rerender();
  });
}

/** A verdict from an old pass says nothing about now, so it turns into "not measured". */
const TOO_OLD = 3 * 3_600_000;
export const verdictOf = (file: Intel, now = Date.now()): StepState => (now - Date.parse(file.operations.at) > TOO_OLD ? "unknown" : file.operations.state);
