/**
 * How sure it is that a store will really get, and hand over, what it sells ahead of release.
 *
 * This is not the credibility of the store: an honest store can lose its allocation. The twin of
 * backend/ntintel/allocation.py, tested against the same samples/allocation_cases.json. Only this side knows your own
 * orders, which never leave your private data. A stock number on a page is not evidence of an allocation.
 */
import allocationsJson from "../../data/allocations.json";
import { isRecent, recordOf, RULES, type CredibilityRecord, type ReviewTheme } from "./credibility";
import { productById, supplierById, type Claim, type Offer, type Risk, type Supplier } from "./data";
import { today } from "./dates";
import { game } from "./game";

export type AllocationClass =
  | "in_hand"
  | "distributor_confirmed"
  | "retailer_confirmed"
  | "expected"
  | "depends_on_distributor"
  | "unconfirmed"
  | "interest_list";
export type AllocationLevel = "high" | "medium" | "low" | "unknown";
export interface AllocationAnswer<Value extends string = string> {
  value: Value;
  source: Claim;
}
/** Null: the store does not say, or nobody has read it. */
export interface AllocationAnswers {
  guaranteed: AllocationAnswer<"yes" | "no"> | null;
  /** May the store cut what you asked for? */
  reducible: AllocationAnswer<"yes" | "no"> | null;
  refund_if_cut: AllocationAnswer<"full" | "less_fees" | "none"> | null;
  cancellation: AllocationAnswer<"free" | "until_cutoff" | "fee" | "no"> | null;
  /** if_cut: returned only when the store cannot supply. */
  deposit: AllocationAnswer<"refundable" | "if_cut" | "no"> | null;
}
export type AllocationQuestion = keyof AllocationAnswers;
export const ALLOCATION_QUESTIONS = ["guaranteed", "reducible", "refund_if_cut", "cancellation", "deposit"] as const satisfies readonly AllocationQuestion[];
export interface AllocationTerms extends AllocationAnswers {
  supplier: string;
  products: string[] | null;
  basis: AllocationAnswer<Exclude<AllocationClass, "in_hand" | "interest_list">> | null;
}
export type AllocationReasonId =
  | AllocationClass
  | "not_stated"
  | "stock_before_release"
  | "reducible"
  | "past_kept"
  | "past_broken"
  | "own_kept"
  | "own_cut"
  | "own_broken"
  | "high_risk";
export interface AllocationReason {
  id: AllocationReasonId;
  /** Points. The first reason is the starting value of the class. */
  effect: number;
  source: Claim | null;
}
/** What reviewers say about earlier pre-orders and allocations. */
export interface Experience extends ReviewTheme {
  url: string;
  platform: string;
  checked_at: string;
}
/** Your settled orders with one supplier, in units. Null while it is not known. */
export interface OwnRecord {
  orders: number;
  asked: number;
  allocated: number | null;
  delivered: number | null;
}
export interface Allocation {
  kind: AllocationClass;
  /** Null when nothing is known. Show it as unknown, never as zero. */
  confidence: number | null;
  level: AllocationLevel;
  reasons: AllocationReason[];
  answers: AllocationAnswers;
  experiences: Experience[];
}

const LIMITS = RULES.allocation;
export const allocationTerms = allocationsJson as AllocationTerms[];
const PROVEN = new Set<AllocationClass>(["in_hand", "distributor_confirmed", "retailer_confirmed"]);
const NO_ANSWERS: AllocationAnswers = { guaranteed: null, reducible: null, refund_if_cut: null, cancellation: null, deposit: null };

/** What the store says of this product, or else of everything it sells ahead of release. */
export function termsOf(supplier: string, product: string): AllocationTerms | null {
  const own = allocationTerms.filter((r) => r.supplier === supplier);
  return own.find((r) => r.products?.includes(product)) ?? own.find((r) => r.products === null) ?? null;
}

export function allocationOf(offer: Pick<Offer, "supplier" | "product" | "state">, own: OwnRecord | null = null, day = today()): Allocation {
  return assessAllocation(
    offer.state,
    productById.get(offer.product)?.release_date ?? null,
    termsOf(offer.supplier, offer.product),
    supplierById.get(offer.supplier) ?? null,
    recordOf.get(offer.supplier) ?? null,
    day,
    own,
  );
}

export function assessAllocation(
  state: Offer["state"],
  releasedOn: string | null,
  terms: AllocationTerms | null,
  supplier: Pick<Supplier, "status" | "risks"> | null,
  record: Pick<CredibilityRecord, "reviews" | "risks"> | null,
  day: string,
  own: OwnRecord | null = null,
): Allocation {
  const early = state === "in_stock" && (releasedOn === null || releasedOn > day);
  const inHand = state === "in_stock" && !early;
  const basis = terms?.basis ?? null;
  const kind: AllocationClass = inHand ? "in_hand" : state === "interest_list" ? "interest_list" : (basis?.value ?? "unconfirmed");
  const stated = kind === basis?.value && !inHand;
  let known = stated || kind === "in_hand" || kind === "interest_list";
  const reasons: AllocationReason[] = [{ id: known ? kind : "not_stated", effect: LIMITS.base[kind], source: stated ? basis!.source : null }];
  if (early) reasons.push({ id: "stock_before_release", effect: 0, source: null });

  if (kind !== "in_hand") {
    const more = [
      ...(terms?.reducible?.value === "yes" ? [{ id: "reducible" as const, effect: LIMITS.reducible, source: terms.reducible.source }] : []),
      ...past(supplier, record, day),
      ...yours(own),
    ];
    known ||= more.length > 0;
    reasons.push(...more);
  }
  const { guaranteed, reducible, refund_if_cut, cancellation, deposit } = terms ?? NO_ANSWERS;
  const rest = { kind, reasons, answers: { guaranteed, reducible, refund_if_cut, cancellation, deposit }, experiences: experiencesOf(record) };
  if (!known) return { confidence: null, level: "unknown", ...rest };

  let value = reasons.reduce((sum, r) => sum + r.effect, 0);
  if (!PROVEN.has(kind)) value = Math.min(value, LIMITS.unproven_cap);
  if ((supplier?.status === "high_risk" || supplier?.status === "blacklisted") && value > LIMITS.high_risk_cap) {
    reasons.push({ id: "high_risk", effect: LIMITS.high_risk_cap - value, source: null });
    value = LIMITS.high_risk_cap;
  }
  value = Math.max(0, Math.min(value, LIMITS.max));
  const level = (["high", "medium", "low"] as const).find((l) => value >= LIMITS.levels[l])!;
  return { confidence: value, level, ...rest };
}

const ORDERED_AHEAD = ["preorder", "allocation"];
const isAbout = (theme: ReviewTheme): boolean => ORDERED_AHEAD.includes(theme.topic) && theme.cards !== false;

const experiencesOf = (record: Pick<CredibilityRecord, "reviews"> | null): Experience[] =>
  (record?.reviews ?? []).flatMap((r) => r.themes.filter(isAbout).map((theme) => ({ ...theme, url: r.url, platform: r.platform, checked_at: r.checked_at })));

/** Reports of other goods do not count, and old ones count half. */
function past(supplier: Pick<Supplier, "risks"> | null, record: Pick<CredibilityRecord, "reviews" | "risks"> | null, day: string): AllocationReason[] {
  const found: { kept?: AllocationReason; broken?: AllocationReason } = {};
  const keep = (name: "kept" | "broken", reports: "one" | "several", recent: boolean, source: Claim) => {
    const effect = recent ? LIMITS[name][reports] : Math.trunc(LIMITS[name][reports] / 2);
    if (!found[name] || Math.abs(effect) > Math.abs(found[name].effect)) found[name] = { id: `past_${name}`, effect, source };
  };
  for (const e of experiencesOf(record)) {
    const source: Claim = { url: e.url, checked_at: e.checked_at, kind: "third_party_report", text: e.text, text_he: e.text_he };
    keep(e.direction === "positive" ? "kept" : "broken", e.reports, isRecent(e, day), source);
  }
  for (const risk of [...(supplier?.risks ?? []), ...(record?.risks ?? [])]) {
    if (!LIMITS.broken_risks.includes(risk.rule) || (risk.game && risk.game !== game.id)) continue;
    const said = reported(risk, record, day);
    if (said) keep("broken", ...said, risk);
  }
  return [found.kept, found.broken].filter((r) => r !== undefined);
}

/** By how many buyers, and whether lately, as the reviews behind the risk tell it. Null when they are all of other goods. */
function reported(risk: Risk, record: Pick<CredibilityRecord, "reviews"> | null, day: string): ["one" | "several", boolean] | null {
  const about = risk.rule === "refund_not_paid" ? ["refund"] : [...ORDERED_AHEAD, "cancellation"];
  const themes = (record?.reviews ?? []).flatMap((r) => r.themes).filter((x) => x.direction === "negative" && about.includes(x.topic));
  const mine = themes.filter((x) => x.cards !== false);
  if (themes.length && !mine.length) return null;
  const several = !mine.length || mine.some((x) => x.reports === "several");
  return [several && risk.severity >= LIMITS.several_from ? "several" : "one", !mine.length || mine.some((x) => isRecent(x, day))];
}

/** What was delivered counts. Until it is due, what was allocated does. */
function yours(own: OwnRecord | null): AllocationReason[] {
  const got = own?.delivered ?? own?.allocated ?? null;
  if (!own || got === null || !own.orders || own.asked <= 0) return [];
  const share = got / own.asked;
  const name = share >= LIMITS.own_kept_from ? "kept" : share >= LIMITS.own_cut_from ? "cut" : "broken";
  return [{ id: `own_${name}`, effect: LIMITS.own[name], source: null }];
}
