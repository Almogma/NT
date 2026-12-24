/** Every dated thing in one list: announced dates, closing offers and the user's own reminders. */
import { events, type Verification, type Language } from "./data";
import { pick, t, tr } from "./i18n";
import { deals } from "./mine";
import { allPosts } from "./finds";
import { formatMoney } from "./money";

export type DateKind = "release" | "sale" | "deadline" | "event" | "reminder";
export interface Dated {
  id: string;
  title: string;
  start: string;
  end: string | null;
  kind: DateKind;
  /** The product's language. Null for a reminder. */
  language: Language | null;
  status: Verification | null;
  /** Who set the date, which matters more than how many repeat it. */
  origin: "official" | "retailer" | "personal";
  note: string | null;
  source: { url: string; checked_at: string } | null;
  hash: string | null;
}

export function agenda(): Dated[] {
  return [
    ...events.map((e): Dated => ({
      ...e, title: tr(e.title), note: e.note && tr(e.note), origin: e.source.kind === "official_statement" ? "official" : "retailer", hash: null,
    })),
    ...allPosts().filter((p) => p.deadline).map((p): Dated => ({
      id: `post-${p.id}`, title: pick(p.summary), start: p.deadline!, end: null, kind: "deadline",
      language: p.products.some((id) => id.endsWith("-ja")) ? "ja" : "en",
      status: p.status, origin: p.id.startsWith("mine-") ? "personal" : p.status === "verified" ? "official" : "retailer", note: null, source: p.url ? p : null, hash: "#/feed",
    })),
    ...deals.filter((d) => d.followUpOn && d.stage !== "delivered").map((d): Dated => ({
      id: `deal-${d.id}`, title: t("command.next.followup", { name: d.supplierName }), start: d.followUpOn, end: null, kind: "reminder",
      language: null, status: null, origin: "personal", note: null, source: null, hash: `#/crm?id=${d.id}`,
    })),
    ...deals.flatMap((d) => d.payments.filter((p) => p.due && !p.paid).map((p): Dated => ({
      id: `pay-${p.id}`, title: t("agenda.payment", { amount: p.amount === null ? "" : formatMoney(p.amount, d.currency), name: d.supplierName }), start: p.due, end: null, kind: "deadline",
      language: null, status: null, origin: "personal", note: null, source: null, hash: `#/crm?id=${d.id}`,
    }))),
    ...deals.filter((d) => d.arrivesOn && d.stage !== "delivered").map((d): Dated => ({
      id: `arrive-${d.id}`, title: t("agenda.arrival", { name: d.supplierName }), start: d.arrivesOn, end: null, kind: "reminder",
      language: null, status: null, origin: "personal", note: null, source: null, hash: `#/crm?id=${d.id}`,
    })),
  ].toSorted((a, b) => a.start.localeCompare(b.start));
}

