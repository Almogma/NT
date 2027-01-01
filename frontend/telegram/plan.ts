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
  /** To the door, for one. */
  max: number;
  /** Null when only the budget limits it. */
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
export const shortOf = (card: Card): Short | undefined => SHORTS.find((s) => UNITS[s] === card.product.unit);

export type Verdict =
  /** `bounded`: whether the plan says how many, by a count or by a budget. */
  | { is: "fits"; count: number; way: DoorWay; bounded: boolean }
  /** It fits as far as is known. `room` is what may still be added before it no longer does. */
  | { is: "maybe"; count: number; way: DoorWay; room: number | null; verify: boolean }
  /** `least`: by more than this, because a part of the price is not known. */
  | { is: "dear"; over: number; least: boolean }
  | { is: "budget"; left: number }
  | { is: "done" }
  | { is: "unknown"; why: "deposit" | "price" | "door" | "minimum" };

/** Shekels are compared to the cent. */
const within = (amount: number, limit: number): boolean => Math.round(amount * 100) <= Math.round(limit * 100);

/** Null when the plan says nothing of such an offer, or when it cannot be ordered anyway. */
export function judge(card: Card, plan: Planned | null | undefined, rates: Record<string, number>, now: number): Verdict | null {
  const unit = shortOf(card);
  const limit = unit && plan?.[unit];
  if (!plan || !limit || !isNaruto(card) || !orderable(card, now) || !(plan.every_language || card.product.language === "en")) return null;
  const wanted = limit.count === null ? MOST : limit.count - countOf(plan, unit);
  const left = leftOf(plan);
  if (wanted <= 0) return { is: "done" };
  if (left !== null && left <= 0) return { is: "budget", left: 0 };
  const { price, purchase } = card;
  if (price.kind === "deposit") return { is: "unknown", why: "deposit" };
  const goods = price.minor !== null && price.currency ? (price.ils ?? (price.minor / (price.currency === "JPY" || price.currency === "KRW" ? 1 : 100)) * (price.currency === "ILS" ? 1 : (rates[price.currency] ?? NaN))) : NaN;
  if (!(goods > 0)) return { is: "unknown", why: "price" };
  // Nothing on the way makes the goods cheaper, so these need no sums to the door for every count.
  const dear = !within(goods, limit.max);
  const most = dear ? 1 : Math.min(wanted, purchase.max_per_customer ?? MOST, purchase.quantity ?? MOST, MOST, left === null ? MOST : Math.floor((left + 0.005) / goods));
  if (most < 1) return { is: "budget", left: left! };

  let over = Infinity;
  let least = false;
  let overBudget = false;
  let minimum = false;
  let maybe: Extract<Verdict, { is: "maybe" }> | null = null;
  // The most that fits. A few together share the shipping, so one may be too dear where two are not.
  for (let count = most; count >= 1; count--) {
    const door = doorOf(card, rates, count);
    minimum ||= Boolean(door?.least);
    for (const way of door?.ways ?? []) {
      const each = way.total / count;
      if (!within(each, limit.max)) { if (each - limit.max < over) [over, least] = [each - limit.max, gaps(way) > 0]; }
      else if (left !== null && !within(way.total, left)) overBudget = true;
      else if (!gaps(way) && trusted(card)) return { is: "fits", count, way, bounded: limit.count !== null || left !== null };
      else maybe ??= { is: "maybe", count, way, room: way.missing.length ? Math.min(limit.max * count, left ?? Infinity) - way.total : null, verify: !trusted(card) };
    }
  }
  if (dear) return Number.isFinite(over) ? { is: "dear", over, least } : { is: "dear", over: goods - limit.max, least: true };
  return maybe ?? (overBudget ? { is: "budget", left: left! } : Number.isFinite(over) ? { is: "dear", over, least } : { is: "unknown", why: minimum ? "minimum" : "door" });
}

const ICONS: Record<Verdict["is"], string> = { fits: "✅", maybe: "🟡", dear: "⛔", budget: "⛔", done: "⛔", unknown: "❔" };
const counted = (verdict: Verdict): string => (verdict.is === "fits" ? (verdict.bounded ? "plan.fits" : "plan.fits.any") : `plan.${verdict.is}`);

/** One line for a message about the offer. */
export function planLine(v: Voice, verdict: Verdict | null): string | null {
  if (!verdict) return null;
  const say = (key: string, values = {}): string => v.site(key, values)!;
  const head = `${ICONS[verdict.is]} <b>${say(counted(verdict), { n: "count" in verdict ? verdict.count : 0 })}</b>`;
  switch (verdict.is) {
    case "fits": case "maybe": {
      const { way, count } = verdict;
      const notes = [
        verdict.is === "maybe" && way.missing.length > 0 && (verdict.room === null ? null : say("plan.room", { price: cash(v, Math.floor(verdict.room)), parts: without(v, way) })),
        // A way that does not say whether it sends to Israel, and an order so large that customs may call it a business. For one, the line of the door says the latter.
        ...warned(way).filter((x) => x !== "commercial_rules" || count > 1).map((x) => say(`door.warn.${x}`)),
        verdict.is === "maybe" && verdict.verify && say("plan.verify"),
      ].filter(Boolean);
      return `${head} · ${say(count > 1 ? "plan.sum" : "plan.sum.one", { price: sumOf(v, way), n: count })}${notes.map((x) => `. ${x}`).join("")}`;
    }
    case "dear": return `${head} (${say(verdict.least ? "plan.over.least" : "plan.over", { price: cash(v, Math.ceil(verdict.over)) })})`;
    case "budget": return `${head} (${say("plan.left", { price: cash(v, Math.floor(verdict.left)) })})`;
    case "done": return head;
    case "unknown": return `${head}: ${say(`plan.why.${verdict.why}`)}`;
  }
}
/** The verdict alone, for a list of updates. */
export const planMark = (v: Voice, verdict: Verdict | null): string | null => (verdict ? `${ICONS[verdict.is]} ${v.site(`${counted(verdict)}.short`, { n: "count" in verdict ? verdict.count : 0 })}` : null);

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
/** "/plan box <price> <count> case <price> <count> budget <sum>", in Hebrew or English, in any order. Null for anything that is not clear, and then nothing changes. */
export function readPlan(text: string, before: Plan): Written | null {
  const words = text.toLowerCase().replace(/₪|ש["״'׳]*ח/g, " ").replace(/(\d),(?=\d{3}(?!\d))/g, "$1").replace(/[,;:=]/g, " ").split(/\s+/).filter((w) => w && !FILLERS.has(w));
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
      const max = number(1, 1_000_000);
      const count = max === null ? undefined : number(1, 999, true);
      if (max === undefined || bad(max) || bad(count)) return null;
      found.plan[name] = max === null ? null : { max, count: count === undefined ? (before[name]?.count ?? null) : count };
    }
  }
  return found;
}
