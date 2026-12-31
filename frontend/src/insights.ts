/** The numbers behind the analytics page. Each says what it rests on, and an unknown is never counted as a zero. */
import type { Change } from "./agent";
import { offers, productById, supplierById, suppliers, type Language, type Offer, type Supplier } from "./data";
import { shippingStatus } from "./stores";
import { addDays, daysBetween } from "./dates";
import { credibilityOf, type Band } from "./credibility";
import { balance, type Balance, STAGES, type Deal } from "./mine";
import { convert } from "./money";
import { isOpen } from "./offers";

export function median(all: number[]): number | null {
  if (!all.length) return null;
  const sorted = all.toSorted((a, b) => a - b);
  const half = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[half]! : (sorted[half - 1]! + sorted[half]!) / 2;
}

export interface CountryRow {
  country: string;
  stores: number;
  israel: number;
}
export function byCountry(all: Supplier[] = suppliers): CountryRow[] {
  const groups = Object.groupBy(all.filter((s) => s.country !== null), (s) => s.country!);
  return Object.entries(groups).map(([country, here]) => ({ country, stores: here!.length, israel: here!.filter((s) => shippingStatus(s) === "confirmed").length })).toSorted((a, b) => b.stores - a.stores || b.israel - a.israel);
}

export const byBand = (): Map<Band, number> => {
  const count = new Map<Band, number>();
  for (const s of suppliers) {
    const { band } = credibilityOf(s.id);
    count.set(band, (count.get(band) ?? 0) + 1);
  }
  return count;
};

export interface Availability {
  language: Language;
  open: number;
  /** Listings with a known state that cannot be ordered now. */
  closed: number;
  shops: number;
  cases: number;
}
export const availability = (language: Language): Availability => {
  const here = offers.filter((o) => productById.get(o.product)?.language === language);
  const open = here.filter(isOpen);
  return { language, open: open.length, closed: here.length - open.length, shops: new Set(open.map((o) => o.supplier)).size, cases: open.filter((o) => o.unit === "booster_case").length };
};

/** The middle asking price of one unit in every country that lists it. */
export function pricesByCountry(product: string, unit: string, currency: string, wanted: (o: Offer) => boolean = isOpen): { country: string; middle: number; listings: number }[] {
  const found = new Map<string, number[]>();
  for (const o of offers) {
    const country = supplierById.get(o.supplier)?.country;
    const price = o.product === product && o.unit === unit && o.price && wanted(o) ? convert(o.price, currency) : null;
    if (country && price !== null) found.set(country, [...(found.get(country) ?? []), price]);
  }
  return [...found].map(([country, all]) => ({ country, middle: median(all)!, listings: all.length })).toSorted((a, b) => a.middle - b.middle);
}

export interface Day {
  on: string;
  stores: number;
  opportunities: number;
  restocks: number;
  closed: number;
  drops: number;
  rises: number;
}
const OPEN = ["preorder", "in_stock"];
/** One row for every day since the log began, quiet days included, at most `most`. */
export function days(changes: Change[], today: string, most = 14): Day[] {
  if (!changes.length) return [];
  const first = changes.reduce((least, c) => (c.at < least ? c.at : least), changes[0]!.at).slice(0, 10);
  const length = Math.min(most, daysBetween(first, today) + 1);
  return Array.from({ length: Math.max(length, 0) }, (_, i): Day => {
    const on = addDays(today, i + 1 - length);
    const here = changes.filter((c) => c.at.slice(0, 10) === on);
    const states = here.filter((c) => c.record === "opportunity" && c.field === "state");
    const added = (record: Change["record"]) => here.filter((c) => c.record === record && c.field === "added").length;
    return {
      on, stores: added("supplier"), opportunities: added("opportunity"),
      restocks: states.filter((c) => c.before === "sold_out" && c.after === "in_stock").length,
      closed: states.filter((c) => OPEN.includes(c.before ?? "") && !OPEN.includes(c.after ?? "")).length,
      drops: here.filter((c) => c.price && c.price.percent < 0).length, rises: here.filter((c) => c.price && c.price.percent > 0).length,
    };
  });
}

const reached = (d: Deal, stage: Deal["stage"]): boolean => STAGES.indexOf(d.stage) >= STAGES.indexOf(stage);
export interface MyNumbers {
  asked: number;
  /** Suppliers who got a message, and those whose deal moved on after it. */
  answered: number;
  waiting: Deal[];
  /** Units asked for, over deals that have a quantity. */
  requested: number;
  confirmed: number;
  pending: number;
  /** What was asked for and not given, once an answer is known. */
  short: number;
}
export function myNumbers(all: Deal[]): MyNumbers {
  const asked = all.filter((d) => reached(d, "contacted"));
  const units = all.filter((d) => reached(d, "contacted") && d.quantity !== null);
  const known = units.filter((d) => d.allocated !== null);
  const sum = (list: Deal[], of: (d: Deal) => number) => list.reduce((n, d) => n + of(d), 0);
  return {
    asked: asked.length, answered: asked.filter((d) => reached(d, "quote_received")).length, waiting: asked.filter((d) => !reached(d, "quote_received")),
    requested: sum(units, (d) => d.quantity!), confirmed: sum(known, (d) => d.allocated!), pending: sum(units.filter((d) => d.allocated === null), (d) => d.quantity!),
    short: sum(known, (d) => Math.max(0, d.quantity! - d.allocated!)),
  };
}

export interface Money {
  currency: string;
  total: number;
  paid: number;
  due: number;
  deposits: number;
}
/** By currency. What one store owes back is never taken off what is owed to another. */
export function sumsOf(all: Deal[]): { currency: string; total: number; paid: number; due: number; over: number }[] {
  return [...Map.groupBy(all, (d) => d.currency)].map(([currency, group]) => {
    const sum = (of: (b: Balance) => number) => group.reduce((n, d) => n + of(balance(d)), 0);
    return { currency, total: sum((b) => b.total ?? 0), paid: sum((b) => b.paid), due: sum((b) => Math.max(0, b.due ?? 0)), over: sum((b) => Math.max(0, -(b.due ?? 0))) };
  });
}
/** Confirmed deals only. Currencies are never added together, and deals without a price are counted apart. */
export function money(all: Deal[]): { rows: Money[]; unpriced: number } {
  const rows = new Map<string, Money>();
  let unpriced = 0;
  for (const d of all) {
    if (!reached(d, "allocation_confirmed")) continue;
    const b = balance(d);
    if (b.total === null) unpriced += 1;
    const row = rows.get(d.currency) ?? { currency: d.currency, total: 0, paid: 0, due: 0, deposits: 0 };
    rows.set(d.currency, { ...row, total: row.total + (b.total ?? 0), paid: row.paid + b.paid, due: row.due + Math.max(0, b.due ?? 0), deposits: row.deposits + (d.deposit ?? 0) });
  }
  return { rows: [...rows.values()].filter((r) => r.total || r.paid), unpriced };
}
/** Payments still to make, by month, nearest first. */
export function payments(all: Deal[]): { month: string; currency: string; amount: number }[] {
  const sums = new Map<string, number>();
  for (const d of all) for (const p of d.payments) if (!p.paid && p.due && p.amount) {
    const key = `${p.due.slice(0, 7)} ${d.currency}`;
    sums.set(key, (sums.get(key) ?? 0) + p.amount);
  }
  return [...sums].toSorted(([a], [b]) => a.localeCompare(b)).map(([key, amount]) => ({ month: key.slice(0, 7), currency: key.slice(8), amount }));
}
