/** Sums over the owner's own orders. A part that is not known is counted apart and named, never taken as zero. */
import { productById, supplierById, type Money } from "../src/data";
import { addDays, daysBetween } from "../src/dates";
import { balance } from "../src/mine";
import { convert, type Rates } from "../src/money";
import { sizeOf } from "../src/msrp";
import { isFirm, reached, type Allocation, type Baseline, type Instalment, type Limits, type Order, type Plan, type Said, type Target } from "./model";

export interface Sum {
  /** Shekels. */
  known: number;
  /** How many amounts could not be added, for want of a price or an exchange rate. */
  unknown: number;
}
const zero = (): Sum => ({ known: 0, unknown: 0 });
export function add(sum: Sum, amount: number | null, currency: string, rates: Rates | null): void {
  const ils = amount === null ? null : convert({ amount, currency }, "ILS", rates);
  if (ils === null) sum.unknown += 1;
  else sum.known += ils;
}

export const active = (o: Order): boolean => !o.cancelled;
/** An order counts as a real commitment once money moved or the supplier confirmed it. Everything before is a possibility. */
export const committed = (o: Order): boolean => active(o) && (balance(o).paid > 0 || reached(o, "ordered"));
export const delivered = (o: Order): boolean => reached(o, "delivered");
const minor = (n: number): number => Math.round(n * 100) / 100;
/** Units that were paid for or promised and are not here, once some of the order has arrived or it is marked delivered. A delivery with no number counts as whole. */
export function undelivered(o: Order): { got: number; of: number } | null {
  const of = o.allocated ?? o.quantity;
  return !active(o) || of === null || o.received === null || o.received >= of ? null : { got: o.received, of };
}
/** Money paid beyond what the order comes to, as after a smaller allocation. Shipping that is not marked as paid may be in it, so that much is not counted. */
export function overpaid(o: Order): Money | null {
  const { due } = balance(o);
  if (!active(o) || due === null) return null;
  const postage = !o.shippingPaid && o.shipping?.currency === o.currency ? o.shipping.amount : 0;
  const amount = minor(-due - postage);
  return amount > 0 ? { amount, currency: o.currency } : null;
}
/** What is still to pay. Nothing on a cancelled order, and null when it is not known. */
export function stillDue(o: Order): number | null {
  const { due } = balance(o);
  return active(o) ? due && Math.max(0, due) : 0;
}
/** Money that is with the supplier and has no goods against it yet. After a cancellation it is all that has not come back. */
export function held(o: Order): Money[] {
  const { paid, total } = balance(o);
  const postage = o.shippingPaid ? o.shipping : null;
  const money = (amount: number, currency = o.currency): Money[] => (minor(amount) > 0 ? [{ amount: minor(amount), currency }] : []);
  if (o.cancelled) return postage && postage.currency === o.currency ? money(paid + postage.amount) : [...money(paid), ...(postage ? [postage] : [])];
  const short = undelivered(o);
  if (delivered(o) && !short) return [overpaid(o)].filter((m) => m !== null);
  const here = o.received ?? 0;
  const units = o.allocated ?? o.quantity;
  const goods = total !== null && units ? paid - (here * total) / units : short ? (paid * (short.of - short.got)) / short.of : paid;
  return [...money(goods), ...(postage && !here ? [postage] : [])];
}
/** What the supplier owes the buyer: all that is left on a cancelled order, or what was paid beyond the order. */
export const owedBack = (o: Order): Money[] => (o.cancelled ? held(o) : [overpaid(o)].filter((m) => m !== null));
/** Records of one purchase: the same store and the same order number. A record without a number stands alone. */
export const purchaseOf = (o: Order): string => (o.number ? `${o.supplier ?? o.supplierName}#${o.number}` : o.id);
export const purchases = (orders: Order[]): Order[][] => [...Map.groupBy(orders, purchaseOf).values()];

/** What one purchase comes to. Each sum is null when a part of it is not known, or when its parts are in different currencies. */
export interface Totals {
  goods: Money | null;
  shipping: Money | null;
  total: Money | null;
  paid: Money | null;
}
export function totals(purchase: Order[]): Totals {
  const live = purchase.filter(active);
  const sumOf = (of: (o: Order) => Money | null): Money | null => {
    const list = live.map(of);
    const currency = list[0]?.currency;
    return !currency || list.some((m) => m?.currency !== currency) ? null : { currency, amount: list.reduce((n, m) => n + m!.amount, 0) };
  };
  const goods = sumOf((o) => { const { total } = balance(o); return total === null ? null : { amount: total, currency: o.currency }; });
  const shipping = sumOf((o) => o.shipping);
  return {
    goods, shipping,
    total: goods && shipping && goods.currency === shipping.currency ? { currency: goods.currency, amount: goods.amount + shipping.amount } : null,
    paid: sumOf((o) => (o.shippingPaid && o.shipping && o.shipping.currency !== o.currency ? null : { currency: o.currency, amount: balance(o).paid + (o.shippingPaid ? (o.shipping?.amount ?? 0) : 0) })),
  };
}
/** Everything written down about a purchase, newest first. A line that several of its records share is shown once. */
export const logOf = (purchase: Order[]): Order["log"] =>
  [...new Map(purchase.flatMap((o) => o.log).map((l) => [l.text, l])).values()].toSorted((a, b) => b.at.localeCompare(a.at));
/** The supplier confirmed a number, or the order stands at a stage that only comes after that. An allocation known to be soft wins over both. */
export function confirmedUnits(o: Order): number | null {
  if (o.allocation && !isFirm(o.allocation) && !reached(o, "shipped")) return 0;
  if (reached(o, "allocation_confirmed") || isFirm(o.allocation)) return o.allocated ?? o.quantity;
  return 0;
}

// ---------- Targets ----------

export interface Progress {
  target: Target;
  requested: number;
  confirmed: number;
  bought: number;
  received: number;
  /** Still without a confirmed allocation. */
  missing: number;
  /** Orders whose size cannot be turned into the target's unit, or that have no quantity. */
  uncounted: Order[];
  /** False when a case or box size rests on one source only. */
  sizeSure: boolean;
}

/** How many of one unit there are in another, or null when the packaging is not published. */
export function ratio(productId: string, from: string, to: string): { times: number; sure: boolean } | null {
  if (from === to) return { times: 1, sure: true };
  const product = productById.get(productId);
  const a = product && sizeOf(from, product);
  const b = product && sizeOf(to, product);
  return a && b ? { times: a.count / b.count, sure: a.confirmed && b.confirmed } : null;
}

export function progress(target: Target, orders: Order[]): Progress {
  const p: Progress = { target, requested: 0, confirmed: 0, bought: 0, received: 0, missing: target.quantity, uncounted: [], sizeSure: true };
  for (const o of orders) {
    if (!active(o) || o.product !== target.product || !reached(o, "allocation_requested")) continue;
    const size = ratio(o.product, o.unit, target.unit);
    const got = confirmedUnits(o);
    if (!size || o.quantity === null) {
      p.uncounted.push(o);
      continue;
    }
    p.sizeSure &&= size.sure;
    p.requested += o.quantity * size.times;
    p.confirmed += (got ?? 0) * size.times;
    if (reached(o, "fully_paid")) p.bought += (o.allocated ?? o.quantity) * size.times;
    p.received += (o.received ?? (delivered(o) ? (o.allocated ?? o.quantity) : 0)) * size.times;
  }
  p.missing = Math.max(0, target.quantity - p.confirmed);
  return p;
}

// ---------- Budget ----------

export interface Budget {
  /** Orders that count as commitments, goods only. */
  orders: Sum;
  paid: Sum;
  deposits: Sum;
  due: Sum;
  shipping: Sum;
  /** Planned payments no order covers yet. */
  planned: Sum;
  /** Paid on orders that were cancelled, or beyond what an order comes to, and not back yet. */
  refund: Sum;
  /** Orders still being discussed. Shown beside the rest and never added to it. */
  possible: Sum;
  budget: number | null;
  left: number | null;
  /** An amount is not known, so less than `left` may be left. */
  leftOpen: boolean;
}
export function money(orders: Order[], instalments: Instalment[], plan: Plan, rates: Rates | null): Budget {
  const b: Budget = { orders: zero(), paid: zero(), deposits: zero(), due: zero(), shipping: zero(), planned: zero(), refund: zero(), possible: zero(), budget: plan.budget && convert(plan.budget, "ILS", rates), left: null, leftOpen: false };
  for (const o of orders.filter((x) => x.cancelled)) for (const m of held(o)) {
    add(b.paid, m.amount, m.currency, rates);
    add(b.refund, m.amount, m.currency, rates);
  }
  for (const o of orders.filter(active)) {
    const { total, paid, due } = balance(o);
    if (!committed(o)) {
      add(b.possible, total, o.currency, rates);
      continue;
    }
    add(b.orders, total, o.currency, rates);
    add(b.paid, paid, o.currency, rates);
    if (o.deposit) add(b.deposits, o.deposit, o.currency, rates);
    add(b.due, due === null ? null : Math.max(0, due), o.currency, rates);
    const over = overpaid(o);
    if (over) add(b.refund, over.amount, over.currency, rates);
    if (o.shipping) add(b.shipping, o.shipping.amount, o.shipping.currency, rates);
    else b.shipping.unknown += 1;
  }
  for (const i of instalments) add(b.planned, i.amount, i.currency, rates);
  if (b.budget !== null) b.left = b.budget - b.orders.known - b.shipping.known - b.planned.known - b.refund.known;
  b.leftOpen = [b.orders, b.shipping, b.planned, b.refund].some((s) => s.unknown > 0);
  return b;
}

// ---------- Payments by month ----------

export interface Due {
  on: string;
  amount: number | null;
  currency: string;
  who: string;
  order: string | null;
  instalment: string | null;
  payment: string | null;
  paid: boolean;
}
export interface Month {
  month: string;
  dues: Due[];
  open: Sum;
  paid: Sum;
}
export function dues(orders: Order[], instalments: Instalment[]): Due[] {
  return [
    ...orders.filter(active).flatMap((o) => o.payments.map((p): Due => ({ on: p.due, amount: p.amount, currency: o.currency, who: o.supplierName, order: o.id, instalment: null, payment: p.id, paid: p.paid }))),
    ...instalments.map((i): Due => ({ on: i.due, amount: i.amount, currency: i.currency, who: i.supplierName, order: null, instalment: i.id, payment: null, paid: i.paid })),
  ].toSorted((a, b) => a.on.localeCompare(b.on));
}
/** Every month from this one to the last date, so an empty month shows as empty. */
export function timeline(orders: Order[], instalments: Instalment[], from: string, until: string, rates: Rates | null): Month[] {
  const all = dues(orders, instalments).filter((d) => d.on);
  const last = [until, ...all.map((d) => d.on)].toSorted().at(-1)!.slice(0, 7);
  const months: Month[] = [];
  let at = [from, ...all.map((d) => d.on)].toSorted()[0]!.slice(0, 7);
  for (; at <= last && months.length < 60; at = addDays(`${at}-28`, 4).slice(0, 7)) {
    const here = all.filter((d) => d.on.startsWith(at));
    const month: Month = { month: at, dues: here, open: zero(), paid: zero() };
    for (const d of here) add(d.paid ? month.paid : month.open, d.amount, d.currency, rates);
    months.push(month);
  }
  return months;
}
/** What is owed on an order and has no payment date yet. */
export function unscheduled(o: Order): number | null {
  const { due } = balance(o);
  if (due === null) return null;
  return Math.max(0, due - o.payments.reduce((sum, p) => sum + (p.paid || !p.due ? 0 : (p.amount ?? 0)), 0));
}

// ---------- Exposure ----------

export interface Exposure {
  key: string;
  name: string;
  country: string | null;
  orders: Order[];
  /** Paid and not received. */
  atRisk: Sum;
  deposits: Sum;
  due: Sum;
  /** Paid, and the terms say it does not come back. */
  nonRefundable: Sum;
  /** Paid, and nobody checked whether it comes back. */
  refundUnknown: Sum;
  /** Of the money at risk, what a cancelled order or a payment that was too large should bring back. */
  refund: Sum;
  /** Paid in full before delivery. */
  prepaid: number;
  open: number;
  units: { product: string; unit: string; quantity: number }[];
  /** Orders with money in them and no firm allocation. */
  soft: number;
  /** Percent of all the money at risk. */
  share: number;
}
export function exposure(orders: Order[], rates: Rates | null, by: "supplier" | "country" = "supplier"): Exposure[] {
  const all = new Map<string, Exposure>();
  for (const o of orders) {
    const money = held(o);
    const over = overpaid(o);
    const done = delivered(o) && !undelivered(o);
    if (o.cancelled ? !money.length : !committed(o) || (done && !over)) continue;
    const supplier = o.supplier ? supplierById.get(o.supplier) : undefined;
    const country = supplier?.country ?? null;
    const key = by === "country" ? (country ?? "") : (o.supplier ?? `own:${o.supplierName.trim().toLowerCase()}`);
    const e = all.get(key) ?? { key, name: by === "country" ? key : (supplier?.name ?? o.supplierName), country, orders: [], atRisk: zero(), deposits: zero(), due: zero(), nonRefundable: zero(), refundUnknown: zero(), refund: zero(), prepaid: 0, open: 0, units: [], soft: 0, share: 0 };
    all.set(key, e);
    const { total, paid, due } = balance(o);
    e.orders.push(o);
    for (const m of money) {
      add(e.atRisk, m.amount, m.currency, rates);
      if (o.cancelled) add(e.refund, m.amount, m.currency, rates);
    }
    if (over) add(e.refund, over.amount, over.currency, rates);
    // The terms of the order say nothing about money that was paid beyond it.
    for (const [i, m] of money.entries()) {
      const rest = minor(m.amount - (over && !i ? over.amount : 0));
      if (rest > 0 && o.refundable !== true) add(o.refundable === false ? e.nonRefundable : e.refundUnknown, rest, m.currency, rates);
    }
    if (o.cancelled || done) continue;
    e.open += 1;
    if (o.deposit) add(e.deposits, o.deposit, o.currency, rates);
    add(e.due, due === null ? null : Math.max(0, due), o.currency, rates);
    if (total !== null && paid > 0 && paid >= total) e.prepaid += 1;
    if (!confirmedUnits(o)) e.soft += 1;
    const quantity = (o.allocated ?? o.quantity ?? 0) - (o.received ?? 0);
    const same = e.units.find((u) => u.product === o.product && u.unit === o.unit);
    if (same) same.quantity += quantity;
    else if (quantity > 0) e.units.push({ product: o.product, unit: o.unit, quantity });
  }
  const list = [...all.values()];
  const total = list.reduce((sum, e) => sum + e.atRisk.known, 0);
  for (const e of list) e.share = total > 0 ? (100 * e.atRisk.known) / total : 0;
  return list.toSorted((a, b) => b.atRisk.known - a.atRisk.known || b.due.known - a.due.known);
}

// ---------- What the supplier looks like today, and what changed ----------

/** Policies that decide whether the money comes back or the goods arrive. */
export const WATCHED_TERMS = ["deposit", "cancellation", "refund", "allocation", "preorder"] as const;
export type Scores = (supplier: string) => { score: number | null; risks: Said[] };

export function baselineOf(supplierId: string, scores: Scores, at: string): Baseline | null {
  const s = supplierById.get(supplierId);
  if (!s) return null;
  const terms: Baseline["terms"] = {};
  for (const term of s.terms) if ((WATCHED_TERMS as readonly string[]).includes(term.topic)) (terms[term.topic] ??= []).push({ text: term.text, text_he: term.text_he ?? null, url: term.url });
  return { at, status: s.status, terms, ...scores(supplierId) };
}

export type AlertKind = "payment_overdue" | "payment_recheck" | "score_drop" | "status_worse" | "new_risk" | "policy_changed" | "late" | "dispute" | "short" | "undelivered" | "refund_due" | "overpaid" | "confirm_missed" | "share_supplier" | "share_country";
export interface Alert {
  id: string;
  kind: AlertKind;
  level: "act" | "look";
  order: string | null;
  supplier: string | null;
  name: string;
  /** Numbers and dates for the sentence. */
  facts: Record<string, string | number>;
  /** Before and now, in the source's words. */
  before: Said[];
  now: Said[];
  links: string[];
}
const BAD = ["high_risk", "blacklisted"];
/** Days before the dispute window closes. Enough to write to the store first and wait for an answer. */
const DISPUTE_DAYS = 30;

/** Reasons to check something. None of them says that a supplier is dishonest. */
export function alerts(orders: Order[], limits: Limits, scores: Scores, rates: Rates | null, today: string): Alert[] {
  const out: Alert[] = [];
  const push = (o: Order | null, kind: AlertKind, level: Alert["level"], over: Partial<Alert> = {}) =>
    out.push({ id: `${kind}:${over.id ?? o?.id}`, kind, level, order: o?.id ?? null, supplier: o?.supplier ?? null, name: o?.supplierName ?? "", facts: {}, before: [], now: [], links: [], ...over, ...(over.id && { id: `${kind}:${over.id}` }) });
  const told = new Set<string>();
  for (const o of orders) {
    if (o.cancelled) for (const m of held(o).slice(0, 1)) push(o, "refund_due", "act", { facts: { amount: m.amount, currency: m.currency } });
    const over = overpaid(o);
    if (over) push(o, "overpaid", "act", { facts: { amount: over.amount, currency: over.currency } });
    const short = delivered(o) && undelivered(o);
    if (short) push(o, "undelivered", "act", { facts: { got: short.got, asked: short.of } });
    if (!active(o) || delivered(o)) continue;
    // What is true of the whole purchase is said once, not for each thing in it.
    const first = !told.has(purchaseOf(o));
    told.add(purchaseOf(o));
    const supplier = o.supplier ? supplierById.get(o.supplier) : undefined;
    for (const p of o.payments.filter((p) => !p.paid && p.due)) {
      const days = daysBetween(today, p.due);
      const facts = { on: p.due, amount: p.amount ?? "", currency: o.currency };
      if (days < 0) push(o, "payment_overdue", "act", { id: p.id, facts });
      else if (days <= limits.paymentDays && supplier) {
        const checked = supplier.verified_at?.slice(0, 10) ?? "";
        if (!checked || daysBetween(checked, today) > limits.recheckDays) push(o, "payment_recheck", "look", { id: p.id, facts: { ...facts, checked } });
      }
    }
    if (o.arrivesOn && o.arrivesOn < today) push(o, "late", "act", { facts: { on: o.arrivesOn, days: daysBetween(o.arrivesOn, today) } });
    const left = o.disputeBy ? daysBetween(today, o.disputeBy) : -1;
    if (first && left >= 0 && left <= DISPUTE_DAYS) push(o, "dispute", "act", { facts: { on: o.disputeBy } });
    if (o.allocated !== null && o.quantity !== null && o.allocated < o.quantity) push(o, "short", "look", { facts: { got: o.allocated, asked: o.quantity } });
    if (o.confirmBy && o.confirmBy < today && !confirmedUnits(o)) push(o, "confirm_missed", "act", { facts: { on: o.confirmBy } });
    if (!first || !committed(o) || !o.baseline || !supplier) continue;
    const was = o.baseline;
    const is = baselineOf(supplier.id, scores, today)!;
    if (was.score !== null && is.score !== null && was.score - is.score >= limits.scoreDrop) push(o, "score_drop", "act", { facts: { before: was.score, now: is.score, on: was.at.slice(0, 10) } });
    if (BAD.includes(is.status) && !BAD.includes(was.status)) push(o, "status_worse", "act", { facts: { status: is.status } });
    const fresh = is.risks.filter((r) => !was.risks.some((x) => x.text === r.text));
    if (fresh.length) push(o, "new_risk", "act", { now: fresh });
    for (const topic of new Set([...Object.keys(was.terms), ...Object.keys(is.terms)])) {
      const [before, now] = [was.terms[topic] ?? [], is.terms[topic] ?? []];
      const words = (t: typeof before) => t.map((x) => x.text).toSorted().join("\n");
      if (words(before) !== words(now)) push(o, "policy_changed", "act", { id: `${o.id}:${topic}`, facts: { topic }, before, now, links: [...new Set([...now, ...before].map((x) => x.url))] });
    }
  }
  for (const by of ["supplier", "country"] as const) {
    const all = exposure(orders, rates, by);
    const total = all.reduce((sum, e) => sum + e.atRisk.known, 0);
    if (total < limits.floor) continue;
    for (const e of all) if (e.share >= limits.share && e.key) push(null, by === "supplier" ? "share_supplier" : "share_country", "look", { id: e.key, supplier: by === "supplier" && !e.key.startsWith("own:") ? e.key : null, name: e.name, facts: { share: Math.round(e.share), amount: Math.round(e.atRisk.known) } });
  }
  return out.toSorted((a, b) => (a.level === b.level ? 0 : a.level === "act" ? -1 : 1));
}

export const amount = (m: Money | null, rates: Rates | null): number | null => m && convert(m, "ILS", rates);
export const firmness = (a: Allocation | null): "firm" | "soft" | "unknown" => (a === null ? "unknown" : isFirm(a) ? "firm" : "soft");
