/** The Excel file with everything on these screens. It says of each sum what the screens say: what is not known, what is a maximum, and what has to come back. */
import { balance } from "../src/mine";
import { dues, exposure, money, owedBack, progress, stillDue, type Sum } from "./calc";
import type { Cell } from "./sheets";
import { cashOf, he, instalments, orders, plan, productName, quotes, rates, stageName, targets, unitName } from "./state";
import { w } from "./text";

const headings = (en: string[], heb: string[]): string[] => (he() ? heb : en);
const r = (n: number) => Math.round(n * 100) / 100;
const of = (s: Sum): Cell => (s.known || !s.unknown ? r(s.known) : w("unknown"));

export function orderRows(): Cell[][] {
  return [
    headings(["Supplier", "Product", "Unit", "Stage", "Asked", "Allocated", "Received", "Unit price", "Currency", "Total", "Paid", "Still to pay", "To get back", "Allocation", "Refundable", "Expected arrival", "Tracking", "Cancelled", "Refunded", "Why it was refunded"], ["ספק", "מוצר", "יחידה", "שלב", "כמות מבוקשת", "הוקצה", "התקבל", "מחיר ליחידה", "מטבע", "סך הכול", "שולם", "נותר לשלם", "צריך לחזור אליך", "הקצאה", "ניתן להחזר", "הגעה צפויה", "מעקב", "בוטלה", "הוחזר", "סיבת ההחזר"]),
    ...orders().map((o): Cell[] => {
      const b = balance(o);
      return [o.supplierName, productName(o.product), unitName(o.unit), stageName(o.stage), o.quantity, o.allocated, o.received, o.unitPrice, o.currency, b.total ?? w("unknown"), b.paid, stillDue(o) ?? w("unknown"), owedBack(o).map(cashOf).join(" + "), w(`al.${o.allocation}` as "al.null"), o.refundable === null ? w("unknown") : w(o.refundable ? "yes" : "no"), o.arrivesOn, o.tracking, o.cancelled ? w("yes") : "", o.refunded, o.refundFor ? w(`o.refundfor.${o.refundFor}`) : ""];
    }),
  ];
}

export function workbook(): { name: string; rows: Cell[][] }[] {
  const b = money(orders(), instalments(), plan(), rates());
  const sums = [["m.orders", b.orders], ["m.deposits", b.deposits], ["m.due", b.due], ["m.shipping", b.shipping], ["m.planned", b.planned], ["m.refund", b.refund]] as const;
  const unknown = [b.orders, b.shipping, b.planned, b.refund].reduce((n, s) => n + s.unknown, 0);
  return [
    { name: w("o.title"), rows: orderRows() },
    { name: w("pay.title"), rows: [headings(["Date", "Supplier", "Amount", "Currency", "Paid", "Kind"], ["תאריך", "ספק", "סכום", "מטבע", "שולם", "סוג"]), ...dues(orders(), instalments()).map((d): Cell[] => [d.on, d.who, d.amount ?? w("unknown"), d.currency, w(d.paid ? "yes" : "no"), w(d.order ? "kind.orders" : "pay.plan")])] },
    { name: w("t.title"), rows: [[w("t.product"), w("t.unit"), w("t.quantity"), w("t.requested"), w("t.confirmed"), w("t.bought"), w("t.received"), w("t.missing"), w("m.unknown")], ...targets().map((t): Cell[] => { const p = progress(t, orders()); return [productName(t.product), unitName(t.unit), t.quantity, r(p.requested), r(p.confirmed), r(p.bought), r(p.received), r(p.missing), p.uncounted.length]; })] },
    { name: w("p.risk"), rows: [[w("o.supplier"), ...(["m.risk", "m.due", "m.refund", "e.nonref", "e.refunk"] as const).flatMap((k) => [`${w(k)} (ILS)`, `${w(k)}: ${w("m.unknown")}`]), w("e.open")], ...exposure(orders(), rates()).map((e): Cell[] => [e.name, ...[e.atRisk, e.due, e.refund, e.nonRefundable, e.refundUnknown].flatMap((s) => [of(s), s.unknown]), e.open])] },
    {
      name: w("m.budget"),
      rows: [["", "ILS", w("m.unknown")], [w("m.budget"), b.budget === null ? w(plan().budget ? "unknown" : "m.nobudget") : r(b.budget), null], ...sums.map(([k, s]): Cell[] => [w(k), of(s), s.unknown]),
        [b.leftOpen && b.left !== null ? w("m.atmost", { what: w("m.left") }) : w("m.left"), b.left === null ? w("unknown") : r(b.left), unknown]],
    },
    { name: w("q.title"), rows: [[w("pay.on"), w("f.supplier"), w("f.code"), w("f.language"), w("f.unit"), w("f.quantity"), w("f.boxPrice"), w("f.casePrice"), w("f.currency"), w("f.deposit"), w("f.shipping"), w("f.expires")], ...quotes().flatMap((q) => q.lines.map((l): Cell[] => [q.at.slice(0, 10), ...(["supplier", "code", "language", "unit"] as const).map((f) => l[f]?.value ?? ""), ...(["quantity", "boxPrice", "casePrice"] as const).map((f) => (l[f] ? Number(l[f].value) : null)), ...(["currency", "deposit", "shipping", "expires"] as const).map((f) => l[f]?.value ?? "")]))] },
  ];
}
