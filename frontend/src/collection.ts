/** What you own, what it cost, what it may be worth and what you sold. Kept in this browser only, like deals. */
import { mainProduct, offers, productById, type Language, type Money } from "./data";
import { today } from "./dates";
import type { Deal } from "./mine";
import { convert } from "./money";
import { isOpen } from "./offers";
import { load, save } from "./store";

export const FORMS = ["sealed", "single", "graded"] as const;
export type Form = (typeof FORMS)[number];
export const CONDITIONS = {
  sealed: ["factory_sealed", "seal_damaged", "box_damaged", "opened"],
  single: ["near_mint", "lightly_played", "moderately_played", "heavily_played", "damaged"],
  graded: [],
} as const satisfies Record<Form, readonly string[]>;
export const GRADERS = ["PSA", "BGS", "CGC"] as const;

/** Where a value comes from. An asking price is what somebody wants, and says little about what buyers pay. */
export const BASES = ["sold", "asking", "own"] as const;
export type Basis = (typeof BASES)[number];
export interface Valuation {
  id: string;
  on: string;
  /** For one unit. */
  amount: number;
  currency: string;
  basis: Basis;
  url: string;
}
export interface Sale {
  id: string;
  on: string;
  quantity: number;
  /** For one unit. */
  price: number;
  currency: string;
  /** For the whole sale, in the same currency. */
  fees: number | null;
  note: string;
}
export interface Holding {
  id: string;
  form: Form;
  product: string;
  /** What a sealed item is: a box, a case, a deck. */
  unit: string;
  /** Name and number of a single card. */
  card: string;
  number: string;
  language: Language;
  promo: boolean;
  condition: string;
  grader: string;
  grade: string;
  cert: string;
  quantity: number;
  /** For one unit. */
  cost: number | null;
  currency: string;
  boughtOn: string;
  supplier: string | null;
  supplierName: string;
  /** The deal it came from. */
  deal: string | null;
  location: string;
  note: string;
  values: Valuation[];
  sales: Sale[];
  createdAt: string;
}

export const holdings = load<Holding[]>("collection", []);
export const newHolding = (over: Partial<Holding> = {}): Holding => ({
  id: crypto.randomUUID(), form: "sealed", product: mainProduct, unit: "booster_box", card: "", number: "", language: "en", promo: false,
  condition: "factory_sealed", grader: "PSA", grade: "", cert: "", quantity: 1, cost: null, currency: "ILS", boughtOn: "", supplier: null, supplierName: "",
  deal: null, location: "", note: "", values: [], sales: [], createdAt: new Date().toISOString(), ...over,
});
export function putHolding(item: Holding): boolean {
  const index = holdings.findIndex((h) => h.id === item.id);
  if (index < 0) holdings.unshift(item);
  else holdings[index] = item;
  return save("collection", holdings);
}
export function removeHolding(id: string): boolean {
  holdings.splice(0, holdings.length, ...holdings.filter((h) => h.id !== id));
  return save("collection", holdings);
}
/** A delivered deal as an item. The amount follows what was allocated, as in the deal's own totals. */
export const fromDeal = (deal: Deal): Holding => newHolding({
  product: deal.product, unit: deal.unit, language: productById.get(deal.product)?.language ?? "en", quantity: deal.allocated ?? deal.quantity ?? 1, cost: deal.unitPrice,
  currency: deal.currency, boughtOn: deal.createdAt.slice(0, 10), supplier: deal.supplier, supplierName: deal.supplierName, deal: deal.id,
});

export const sold = (h: Holding): number => h.sales.reduce((sum, s) => sum + s.quantity, 0);
export const left = (h: Holding): number => Math.max(0, h.quantity - sold(h));

export interface Worth {
  unit: Money;
  basis: Basis;
  on: string;
  url: string;
  /** How many open listings stand behind it, when this site worked it out. */
  listings: number | null;
}
/** One way of finding a value. An authorised price service can be added to the list below. */
export type Appraiser = (h: Holding) => Worth | null;

const recorded: Appraiser = (h) => {
  const last = h.values.toSorted((a, b) => b.on.localeCompare(a.on))[0];
  return last ? { unit: { amount: last.amount, currency: last.currency }, basis: last.basis, on: last.on, url: last.url, listings: null } : null;
};
function middle(all: number[]): number {
  const sorted = all.toSorted((a, b) => a - b);
  const half = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[half]! : (sorted[half - 1]! + sorted[half]!) / 2;
}
/** The middle asking price of the listings open now. Only for an item in the state shops sell it. */
const listed: Appraiser = (h) => {
  if (h.form !== "sealed" || h.condition !== "factory_sealed") return null;
  const open = offers.filter((o) => o.product === h.product && o.unit === h.unit && o.price && isOpen(o));
  const prices = open.map((o) => convert(o.price!, "ILS")).filter((x) => x !== null);
  const on = open.map((o) => o.checked_at.slice(0, 10)).toSorted().at(-1);
  return prices.length && on ? { unit: { amount: middle(prices), currency: "ILS" }, basis: "asking", on, url: "", listings: prices.length } : null;
};
/** The first that knows wins, so what you wrote yourself comes before what this site works out. */
export const APPRAISERS: Appraiser[] = [recorded, listed];
export function worth(h: Holding): Worth | null {
  for (const appraise of APPRAISERS) {
    const found = appraise(h);
    if (found) return found;
  }
  return null;
}

export interface Totals {
  units: number;
  cost: number;
  value: number;
  /** Items still held whose cost, or whose value, is not known. They are left out of the sums. */
  noCost: number;
  noValue: number;
  /** Cost of only those items whose value is known too, so that the two can be compared. */
  comparableCost: number;
  comparableValue: number;
}
export function totals(all: Holding[], currency: string): Totals {
  const sum: Totals = { units: 0, cost: 0, value: 0, noCost: 0, noValue: 0, comparableCost: 0, comparableValue: 0 };
  for (const h of all) {
    const n = left(h);
    if (!n) continue;
    sum.units += n;
    const cost = h.cost === null ? null : convert({ amount: h.cost * n, currency: h.currency }, currency);
    const found = worth(h);
    const value = found && convert({ amount: found.unit.amount * n, currency: found.unit.currency }, currency);
    if (cost === null) sum.noCost += 1;
    else sum.cost += cost;
    if (value === null) sum.noValue += 1;
    else sum.value += value;
    if (cost !== null && value !== null) {
      sum.comparableCost += cost;
      sum.comparableValue += value;
    }
  }
  return sum;
}

/** What a completed sale left after its fees and the cost of what was sold. Null when the cost is not known. */
export function gain(h: Holding, s: Sale, currency: string): number | null {
  const income = convert({ amount: s.price * s.quantity - (s.fees ?? 0), currency: s.currency }, currency);
  const cost = h.cost === null ? null : convert({ amount: h.cost * s.quantity, currency: h.currency }, currency);
  return income === null || cost === null ? null : income - cost;
}

/** One point a day, taken when the collection is opened. Always in shekels, so the line never mixes currencies. */
export interface DayValue {
  on: string;
  value: number;
  cost: number;
}
export const history = (): DayValue[] => load<DayValue[]>("collectionDays", []);
export function rememberToday(now = today()): void {
  if (!holdings.length) return;
  const { value, cost, units, noValue } = totals(holdings, "ILS");
  // A day on which nothing could be valued says nothing, for example before the rates have loaded.
  if (units && !value && noValue) return;
  const before = history().filter((d) => d.on !== now);
  save("collectionDays", [...before, { on: now, value: Math.round(value), cost: Math.round(cost) }]);
}
