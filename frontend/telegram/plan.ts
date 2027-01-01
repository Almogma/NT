/** The owner's buying plan: the highest price to the door for a box and for a case, how many, and a budget for all of it.
 * It is kept in the bot's private database and nowhere else, and it is measured against the same price to the door as everything here.
 * It only says what fits. The owner buys, and marks what was bought. */
import { gaps, warned, type DoorWay } from "../src/door";
import { cash, doorOf, sumOf, without } from "./door";
import { isNaruto, orderable, trusted } from "./trust";
import type { Card } from "./types";
import type { Voice } from "./words";

export const UNITS = { b: "booster_box", c: "booster_case" } as const;
export type Short = keyof typeof UNITS;
export const SHORTS = Object.keys(UNITS) as Short[];

/** All sums are in shekels. */
export interface Limit {
  /** To the door, for one. Up to here the price is great. Missing when `max` is the only limit. */
  great?: number;
  /** Up to here it is worth a thought. */
  max: number;
  /** How many the owner wants at least. Null when no number was set. */
  count: number | null;
}
export interface Plan {
  b: Limit | null;
  c: Limit | null;
  budget: number | null;
  /** Otherwise only offers in English are measured. */
  every_language: boolean;
}
export interface Bought {
  id: string;
  unit: Short;
  count: number;
  ils: number;
  at: number;
}
export interface Planned extends Plan {
  bought: Bought[];
}

export const PLAN = "plan";
export const BOUGHT = "plan_bought:";
export const NO_PLAN: Plan = { b: null, c: null, budget: null, every_language: false };
/** More of one thing in one order than this is a question for the shop. */
const MOST = 12;

function parsed<T>(json: string): T | null {
  try {
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}
/** Null when nothing was planned. */
export function planOf(meta: ReadonlyMap<string, string>): Planned | null {
  const plan = parsed<Partial<Plan>>(meta.get(PLAN) ?? "null");
  if (!plan) return null;
  const bought = [...meta].flatMap(([key, value]) => {
    const one = key.startsWith(BOUGHT) ? parsed<Omit<Bought, "id">>(value) : null;
    return one ? [{ ...one, id: key.slice(BOUGHT.length) }] : [];
  });
  return { ...NO_PLAN, ...plan, bought: bought.toSorted((a, b) => a.at - b.at) };
}

const sum = (values: number[]): number => values.reduce((a, b) => a + b, 0);
export const spent = ({ bought }: Planned): number => sum(bought.map((x) => x.ils));
export const countOf = ({ bought }: Planned, unit: Short): number => sum(bought.filter((x) => x.unit === unit).map((x) => x.count));
/** What is left of the budget, or null when none was set. */
export const leftOf = (plan: Planned): number | null => (plan.budget === null ? null : plan.budget - spent(plan));
/** How many are still missing from what the owner wants. */
export const missingOf = (plan: Planned, unit: Short): number => Math.max(0, (plan[unit]?.count ?? 0) - countOf(plan, unit));
/** What the rest of it costs at most at a great price, after so many more of one unit. */
export const restOf = (plan: Planned, unit?: Short, more = 0): number =>
  sum(SHORTS.map((s) => Math.max(0, missingOf(plan, s) - (s === unit ? more : 0)) * (plan[s]?.great ?? plan[s]?.max ?? 0)));
export const shortOf = (card: Card): Short | undefined => SHORTS.find((s) => UNITS[s] === card.product.unit);

/** What the owner calls the price. "edge" is around the highest: still worth seeing, but probably too dear. */
export const BANDS = ["great", "consider", "edge"] as const;
export type Band = (typeof BANDS)[number];
/** How near the highest price counts as around it. */
const AROUND = 0.05;

export type Verdict =
  /** `counted`: whether the plan still wants some. `short`: what would then be missing from the budget for the rest of what is wanted, at great prices. Without it the sum is for one, no number is proposed, and `ceiling` is the most that the budget can pay for. */
  | { is: "fits"; count: number; way: DoorWay; band: Band; counted: boolean; wanted: boolean; ceiling: number | null; short: number }
  /** It fits as far as is known. `room` is what may still be added before it no longer does. */
  | { is: "maybe"; count: number; way: DoorWay; band: Band; counted: boolean; wanted: boolean; ceiling: number | null; short: number; room: number | null; verify: boolean }
  /** `least`: by more than this, because a part of the price is not known. */
  | { is: "dear"; over: number; least: boolean }
  | { is: "budget"; left: number }
  | { is: "unknown"; why: "deposit" | "price" | "door" | "minimum" };

/** Shekels are compared to the cent. */
const within = (amount: number, limit: number): boolean => Math.round(amount * 100) <= Math.round(limit * 100);

/** The highest price for one in this band. Only a plan with two limits has more than the first. */
const topOf = ({ great, max }: Limit, band: Band): number => (band === "great" ? (great ?? max) : max * (band === "consider" ? 1 - AROUND : 1 + AROUND));
const bandOf = (limit: Limit, each: number): Band | null => ((limit.great ?? limit.max) < limit.max ? BANDS : BANDS.slice(0, 1)).find((band) => within(each, topOf(limit, band))) ?? null;

/** The most that the money can pay for. A part that is not known only makes it fewer, so this is never advice. */
function ceilingOf(card: Card, rates: Record<string, number>, left: number, from: number, most: number): number {
  let [low, high] = [from, most];
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    const totals = (doorOf(card, rates, middle)?.ways ?? []).map((w) => w.total);
    if (within(Math.min(...totals), left)) low = middle;
    else high = middle - 1;
  }
  return low;
}

/** Null when the plan says nothing of such an offer, or when it cannot be ordered anyway. */
export function judge(card: Card, plan: Planned | null | undefined, rates: Record<string, number>, now: number): Verdict | null {
  const unit = shortOf(card);
  const limit = unit && plan?.[unit];
  if (!plan || !limit || !isNaruto(card) || !orderable(card, now) || !(plan.every_language || card.product.language === "en")) return null;
  const left = leftOf(plan);
  if (left !== null && left <= 0) return { is: "budget", left: 0 };
  const { price, purchase } = card;
  if (price.kind === "deposit") return { is: "unknown", why: "deposit" };
  const goods = price.minor !== null && price.currency ? (price.ils ?? (price.minor / (price.currency === "JPY" || price.currency === "KRW" ? 1 : 100)) * (price.currency === "ILS" ? 1 : (rates[price.currency] ?? NaN))) : NaN;
  if (!(goods > 0)) return { is: "unknown", why: "price" };
  // What was wanted at least is no cap: when it was bought, offers are measured like those without a number.
  const wanted = missingOf(plan, unit);
  const counted = wanted > 0;
  const afford = left === null ? Infinity : Math.floor((left + 0.005) / goods);
  // What one order may hold, of the shop and of the money.
  const most = Math.min(purchase.max_per_customer ?? Infinity, purchase.quantity ?? Infinity, afford);
  // Nothing on the way makes the goods cheaper, so these need no sums to the door for every count.
  const dear = !bandOf(limit, goods);
  if (afford < 1 && !dear) return { is: "budget", left: left! };
  // With a number in the plan: from the most down. Without one the price is that of one, or of the smallest order that the shop takes.
  const counts = counted && !dear ? Array.from({ length: Math.min(wanted, most, MOST) }, (_, i, n = Math.min(wanted, most, MOST)) => n - i) : Array.from({ length: Math.max(1, Math.min(most, MOST)) }, (_, i) => i + 1);

  let over = Infinity;
  let least = false;
  let overBudget = false;
  let minimum = false;
  let sure: Extract<Verdict, { is: "fits" }> | null = null;
  let maybe: Extract<Verdict, { is: "maybe" }> | null = null;
  const better = (band: Band, short: number, than: { band: Band; short: number } | null): boolean =>
    !than || BANDS.indexOf(band) < BANDS.indexOf(than.band) || (band === than.band && Math.round(short * 100) < Math.round(than.short * 100));
  const shortage = (count: number, total: number): number => (left === null ? 0 : Math.max(0, restOf(plan, unit, count) - (left - total)));
  // The best band, in it what leaves enough for the rest of the plan, and then the most. A few together share the shipping, so one may be too dear where two are not.
  for (const count of counts) {
    const door = doorOf(card, rates, count);
    minimum ||= Boolean(door?.least);
    for (const way of door?.ways ?? []) {
      const each = way.total / count;
      const band = bandOf(limit, each);
      const short = shortage(count, way.total);
      if (!band) { if (each - limit.max < over) [over, least] = [each - limit.max, gaps(way) > 0]; }
      else if (left !== null && !within(way.total, left)) overBudget = true;
      else if (!gaps(way) && trusted(card)) { if (better(band, short, sure)) sure = { is: "fits", count, way, band, counted, wanted: limit.count !== null, ceiling: null, short }; }
      else if (better(band, short, maybe)) maybe = { is: "maybe", count, way, band, counted, wanted: limit.count !== null, ceiling: null, short, room: way.missing.length ? Math.min(topOf(limit, band) * count, left === null ? Infinity : short ? left : left - restOf(plan, unit, count)) - way.total : null, verify: !trusted(card) };
    }
    if ((sure?.band === "great" && !sure.short) || ((!counted || dear) && !door?.least)) break;
  }
  if (dear) return Number.isFinite(over) ? { is: "dear", over, least } : { is: "dear", over: goods - limit.max, least: true };
  const found = sure ?? maybe;
  if (found && !counted && left !== null) return { ...found, ceiling: ceilingOf(card, rates, left, found.count, most) };
  return found ?? (overBudget ? { is: "budget", left: left! } : Number.isFinite(over) ? { is: "dear", over, least } : { is: "unknown", why: minimum ? "minimum" : "door" });
}

const ICONS: Record<Verdict["is"], string> = { fits: "✅", maybe: "🟡", dear: "🔴", budget: "⛔", unknown: "❔" };
const iconOf = (verdict: Verdict): string => ("band" in verdict && verdict.band === "edge" ? "🟠" : verdict.is === "fits" && verdict.band === "consider" ? "🤔" : ICONS[verdict.is]);
/** Around the highest price the answer is the same whether a part is missing or not, and it names no number. */
const wordOf = (verdict: Verdict): string => ("band" in verdict ? (verdict.band === "edge" ? "plan.edge" : `plan.${verdict.is}.${verdict.band}${verdict.counted ? "" : ".any"}`) : `plan.${verdict.is}`);

/** One line for a message about the offer. */
export function planLine(v: Voice, verdict: Verdict | null): string | null {
  if (!verdict) return null;
  const say = (key: string, values = {}): string => v.site(key, values)!;
  const head = `${iconOf(verdict)} <b>${say(wordOf(verdict), { n: "count" in verdict ? verdict.count : 0 })}</b>`;
  switch (verdict.is) {
    case "fits": case "maybe": {
      const { way, count } = verdict;
      const notes = [
        verdict.ceiling !== null && verdict.band !== "edge" && say("plan.ceiling", { n: verdict.ceiling }),
        verdict.is === "maybe" && way.missing.length > 0 && (verdict.room === null ? null : say(`plan.room.${verdict.band}`, { price: cash(v, Math.floor(verdict.room)), parts: without(v, way) })),
        !verdict.counted && verdict.wanted && say("plan.enough"),
        verdict.short >= 1 && say(way.missing.length ? "plan.short.least" : "plan.short", { price: cash(v, Math.ceil(verdict.short)) }),
        // A way that does not say whether it sends to Israel, and an order so large that customs may call it a business. For one, the line of the door says the latter.
        ...warned(way).filter((x) => x !== "commercial_rules" || count > 1).map((x) => say(`door.warn.${x}`)),
        verdict.is === "maybe" && verdict.verify && say("plan.verify"),
      ].filter(Boolean);
      return `${head} · ${say(count > 1 ? "plan.sum" : "plan.sum.one", { price: sumOf(v, way), n: count })}${notes.map((x) => `. ${x}`).join("")}`;
    }
    case "dear": return `${head} (${say(verdict.least ? "plan.over.least" : "plan.over", { price: cash(v, Math.ceil(verdict.over)) })})`;
    case "budget": return `${head} (${say("plan.left", { price: cash(v, Math.floor(verdict.left)) })})`;
    case "unknown": return `${head}: ${say(`plan.why.${verdict.why}`)}`;
  }
}
/** The verdict alone, for a list of updates. */
export const planMark = (v: Voice, verdict: Verdict | null): string | null => (verdict ? `${iconOf(verdict)} ${v.site("band" in verdict ? wordOf(verdict) : `${wordOf(verdict)}.short`, { n: "count" in verdict ? verdict.count : 0 })}` : null);

// ---------- What the owner writes ----------

const NAMES = new Map<string, Short | "budget" | "bought">(Object.entries({
  box: "b", boxes: "b", בוקס: "b", בוקסים: "b", case: "c", cases: "c", קייס: "c", קייסים: "c", budget: "budget", תקציב: "budget", bought: "bought", קניתי: "bought",
} as const));
const FILLERS = new Set(["עד", "יחידות", "שקל", "שקלים", "max", "up", "to", "ils", "nis"]);
const NONE = new Set(["ללא", "בלי", "none", "off", "-"]);

export interface Written {
  plan: Partial<Plan>;
  bought: Omit<Bought, "id" | "at">[];
}
/** A price is the highest, or a range from the highest great one to the highest worth a thought.
 * "/plan box <price> <count> case <price> <count> budget <sum>", in Hebrew or English, in any order. Null for anything that is not clear, and then nothing changes. */
export function readPlan(text: string, before: Plan): Written | null {
  const words = text.toLowerCase().replace(/₪|ש["״'׳]*ח/g, " ").replace(/(\d),(?=\d{3}(?!\d))/g, "$1").replace(/(\d)\s*[-–]\s*(?=\d)/g, "$1-").replace(/[,;:=]/g, " ").split(/\s+/).filter((w) => w && !FILLERS.has(w));
  const found: Written = { plan: {}, bought: [] };
  const number = (least: number, most: number, whole = false): number | null | undefined => {
    const word = words[0];
    if (word === undefined || NAMES.has(word)) return undefined;
    words.shift();
    if (NONE.has(word)) return null;
    const n = /^\d+(\.\d+)?$/.test(word) ? Number(word) : NaN;
    return n >= least && n <= most && (!whole || Number.isInteger(n)) ? n : NaN;
  };
  const bad = (n: number | null | undefined): boolean => Number.isNaN(n);
  if (!words.length) return null;
  while (words.length) {
    const name = NAMES.get(words.shift()!);
    if (!name) return null;
    if (name === "budget") {
      const sum = number(1, 10_000_000);
      if (sum === undefined || bad(sum)) return null;
      found.plan.budget = sum;
    } else if (name === "bought") {
      const unit = NAMES.get(words.shift() ?? "");
      const [count, ils] = [number(1, 999, true), number(0, 10_000_000)];
      if ((unit !== "b" && unit !== "c") || !count || ils === undefined || ils === null || bad(ils)) return null;
      found.bought.push({ unit, count, ils });
    } else {
      // "100-200": great up to the first, worth a thought up to the second.
      const [, first, second] = /^(\d+)-(\d+)$/.exec(words[0] ?? "") ?? [];
      if (second) words[0] = second;
      const max = number(1, 1_000_000);
      if (first && !(Number(first) >= 1 && Number(first) < max!)) return null;
      const count = max === null ? undefined : number(1, 999, true);
      if (max === undefined || bad(max) || bad(count)) return null;
      found.plan[name] = max === null ? null : { ...(first && { great: Number(first) }), max, count: count === undefined ? (before[name]?.count ?? null) : count };
    }
  }
  return found;
}

/** A great price, or one that may be. A case is seldom surer than that, because no duty rate for cards was verified. */
export const great = (verdict: Verdict | null): boolean => verdict !== null && "band" in verdict && verdict.band === "great";
