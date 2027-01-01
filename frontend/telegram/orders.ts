/** Reminders on the owner's own orders: the allocation, the payment for shipping, and the last day to dispute the payment.
 * The orders stay in their own database, behind the password (ORDERS.md). They are read from there, and only marks are kept here. */
import { hash } from "./render";

const DAY = 86_400_000;
const utc = (day: string): number => Date.parse(`${day}T00:00:00Z`);
/** The site's own in src/dates.ts bring all its texts along, which would make the bot seven times heavier. */
const daysBetween = (from: string, to: string): number => Math.round((utc(to) - utc(from)) / DAY);
const addDays = (day: string, n: number): string => new Date(utc(day) + n * DAY).toISOString().slice(0, 10);

/** The fields of a `KeptOrder` that matter here. */
export interface Ordered {
  id: string;
  supplier: string | null;
  supplierName: string;
  number: string | null;
  title: { en: string; he: string };
  unit: string;
  quantity: number | null;
  allocated: number | null;
  allocation: string | null;
  paid: number | null;
  refunded: number | null;
  stage: string;
  shipping: { amount: number; currency: string } | null;
  shippingPaid: boolean | null;
  disputeBy: string | null;
  cancelled: boolean | null;
  release: string | null;
}
export const KINDS = { a: "allocation", s: "shipping", d: "dispute" } as const;
export type Kind = keyof typeof KINDS;
/** What was told last, and whether the owner said that it is settled. */
interface Note {
  last?: string;
  done?: boolean;
}
export interface Purchase {
  /** Short, for a button. */
  key: string;
  name: string;
  number: string;
  rows: Ordered[];
  firm: boolean;
  paidShipping: boolean;
  /** Null until the shop named the price. */
  shipping: { amount: number; currency: string } | null;
  release: string | null;
  /** The earliest, where the rows differ. Null when no money is at risk. */
  disputeBy: string | null;
  over: boolean;
  notes: Record<Kind, Note>;
}

export const noteKey = (key: string, kind: Kind | "seen"): string => `order:${key}:${kind}`;
type Meta = ReadonlyMap<string, string>;
function noteOf(meta: Meta, key: string, kind: Kind): Note {
  try {
    return (JSON.parse(meta.get(noteKey(key, kind)) ?? "{}") as Note | null) ?? {};
  } catch {
    return {};
  }
}
const FIRM = new Set(["physical", "distributor_confirmed", "retailer_confirmed"]);
const SENT = new Set(["shipped", "delivered"]);
const isDay = (day: string | null | undefined): day is string => /^\d{4}-\d\d-\d\d$/.test(day ?? "");
const first = (days: (string | null)[]): string | null => days.filter(isDay).toSorted()[0] ?? null;
const atRisk = (o: Ordered): boolean => o.stage !== "delivered" && (o.paid ?? 0) > (o.refunded ?? 0);

/** Records of one shop with the same number are one order. */
export function purchases(rows: Ordered[], meta: Meta): Purchase[] {
  const groups = Map.groupBy(rows, (o) => (o.number ? `${o.supplier ?? o.supplierName}:${o.number}` : o.id));
  return [...groups].map(([id, all]) => {
    const key = hash(id);
    const notes = { a: noteOf(meta, key, "a"), s: noteOf(meta, key, "s"), d: noteOf(meta, key, "d") };
    const live = all.filter((o) => !o.cancelled && o.allocated !== 0 && o.stage !== "delivered");
    const costs = live.flatMap((o) => (o.shipping && o.shipping.amount > 0 ? [o.shipping] : []));
    return {
      key, name: all[0]!.supplierName, number: all[0]!.number ?? "", rows: all, notes,
      firm: notes.a.done === true || live.every((o) => o.allocated !== null || FIRM.has(o.allocation ?? "") || SENT.has(o.stage)),
      // What was sent already is not asked about.
      paidShipping: notes.s.done === true || live.every((o) => o.shippingPaid || SENT.has(o.stage)),
      shipping: costs.length && costs.every((c) => c.currency === costs[0]!.currency) ? { amount: costs.reduce((sum, c) => sum + c.amount, 0), currency: costs[0]!.currency } : null,
      release: first(live.map((o) => o.release)),
      disputeBy: first(all.filter(atRisk).map((o) => o.disputeBy)),
      over: notes.d.done === true || !(live.length || all.some(atRisk)),
    };
  });
}

/** Days before the day itself. The first leaves time to write to the shop and wait for an answer. */
const BEFORE = { a: [60, 30, 14, 7], d: [30, 14, 7, 3, 1, 0] } as const;
/** Days between reminders to pay for shipping, once its price is known, and to ask for the price before that. */
const EVERY = { pay: 3, ask: 7 } as const;

export const waits = (p: Purchase, kind: Kind): boolean => {
  if (p.over) return false;
  if (kind === "a") return !p.firm;
  if (kind === "s") return !p.paidShipping && (p.firm || p.shipping !== null);
  return p.disputeBy !== null;
};
const target = (p: Purchase, kind: "a" | "d"): string | null => (kind === "a" ? p.release : p.disputeBy);

/** The day of the next reminder, today when it is due now, or null. A day that was missed is made up for once. */
export function nextDay(p: Purchase, kind: Kind, today: string): string | null {
  if (!waits(p, kind)) return null;
  const { last } = p.notes[kind];
  if (kind === "s") {
    const next = last ? addDays(last, p.shipping ? EVERY.pay : EVERY.ask) : today;
    return next > today ? next : today;
  }
  const end = target(p, kind);
  if (!end || end < today) return null;
  const days = BEFORE[kind].map((n) => addDays(end, -n));
  const passed = days.findLast((d) => d <= today);
  return passed && !(last && last >= passed) ? today : (days.find((d) => d > today) ?? null);
}
export const daysTo = (p: Purchase, kind: "a" | "d", today: string): number => daysBetween(today, target(p, kind)!);
/** The goods come out so late that they will hardly arrive while the payment can still be disputed. */
export const tooLate = (p: Purchase): boolean => p.disputeBy !== null && p.release !== null && daysBetween(p.release, p.disputeBy) < 14;
