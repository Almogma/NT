/** Everything that changed, from the published history and from what this browser saw between visits, as one list. */
import type { Change as Published, Importance } from "./agent";
import { changes, previousVisit, type Change as Seen, type ChangeKind } from "./activity";
import { supplierById } from "./data";
import { today } from "./dates";
import { t } from "./i18n";
import type { Icon } from "./icons";
import { deals, isFollowed } from "./mine";
import { research } from "./research";

export const TOPICS = ["new", "cheaper", "dearer", "stock", "closed", "trust", "shipping", "policy", "official", "other"] as const;
export type Topic = (typeof TOPICS)[number];
export const TOPIC_ICON: Record<Topic, Icon> = { new: "sparkle", cheaper: "down", dearer: "up", stock: "box", closed: "cross", trust: "shield", shipping: "plane", policy: "card", official: "tag", other: "note" };

export type News = { at: string; topic: Topic; importance: Importance; mine: boolean; supplier: string | null; product: string | null } & (
  | { published: Published; seen?: never }
  | { seen: Seen; published?: never }
);

const amount = (text: string | null): number => Number((text ?? "").replace(/[^\d.]/g, ""));
const isOpenState = (state: string | null) => state === "preorder" || state === "in_stock";

export function topicOf(c: Published): Topic {
  switch (c.field) {
    case "added":
      return "new";
    case "removed":
      return "closed";
    case "price":
      if (c.record === "msrp") return "official";
      return !c.before || !c.after ? "other" : (c.price?.percent ?? amount(c.after) - amount(c.before)) < 0 ? "cheaper" : "dearer";
    case "state":
      return isOpenState(c.after) ? "stock" : c.after === "sold_out" ? "closed" : "other";
    case "stage":
      return c.after === "active" && c.before !== "pending" ? "stock" : c.after === "active" ? "trust" : "closed";
    case "status":
    case "credibility":
    case "flag":
    case "risks":
      return "trust";
    case "israel":
    case "usa":
    case "arizona":
    case "shipmycards":
    case "origin":
    case "carriers":
    case "shipping_cost":
    case "restrictions":
    case "israel_rate":
      return "shipping";
    case "paypal":
    case "payments":
    case "wholesale_account":
    case "bulk_discount":
    case "minimum_quantity":
    case "minimum_order":
    case "allocation":
    case "preorder":
    case "cancellation":
    case "refund":
    case "deposit":
      return "policy";
    default:
      return c.record === "product" || c.record === "msrp" || c.record === "event" ? "official" : "other";
  }
}
const SEEN: Record<ChangeKind, Topic> = {
  offer_new: "new", offer_opened: "stock", offer_closed: "closed", restock: "stock", price_down: "cheaper", price_up: "dearer",
  supplier_new: "new", product_new: "official", date_changed: "official", event_new: "official",
};
const USUAL: Record<Topic, Importance> = { new: "high", cheaper: "medium", dearer: "medium", stock: "high", closed: "medium", trust: "medium", shipping: "high", policy: "medium", official: "high", other: "low" };

/** What you follow or have an order with matters more. Only this browser knows it. */
export function concernsMe(supplier: string | null, product: string | null): boolean {
  const country = supplier ? supplierById.get(supplier)?.country : null;
  return (supplier !== null && (isFollowed("supplier", supplier) || deals.some((d) => d.supplier === supplier && d.stage !== "delivered")))
    || (product !== null && isFollowed("product", product)) || (country != null && isFollowed("country", country));
}
const raise = (level: Importance): Importance => (level === "high" ? "critical" : level === "medium" ? "high" : level);

function fromSeen(c: Seen): News {
  const [first, second] = c.id.split("~");
  const offer = second !== undefined;
  const supplier = offer || c.kind === "supplier_new" ? first! : null;
  const product = offer ? second : c.kind.startsWith("product") || c.kind === "date_changed" ? first! : null;
  const topic = SEEN[c.kind];
  const mine = concernsMe(supplier, product);
  return { at: c.seenAt, topic, mine, supplier, product: product ?? null, importance: mine ? raise(USUAL[topic]) : USUAL[topic], seen: c };
}

/** Two notes of one change, from the monitoring and from this browser, are told once. */
const sameThing = (c: Seen, p: Published): boolean => {
  const [supplier, product] = c.id.split("~");
  const topic = SEEN[c.kind];
  return topicOf(p) === topic && (product ? p.supplier === supplier && p.product === product : p.supplier === supplier || p.product === supplier)
    && Math.abs(Date.parse(p.at) - Date.parse(c.seenAt)) < 14 * 86_400_000;
};

export function allNews(): News[] {
  const published = research.changes?.items ?? [];
  return [
    ...published.map((p): News => {
      const topic = topicOf(p);
      const mine = !p.rules && (concernsMe(p.supplier, p.product) || (p.record === "opportunity" && isFollowed("opportunity", p.ref)));
      const level = p.importance ?? USUAL[topic];
      return { at: p.at, topic, mine, supplier: p.supplier, product: p.product, importance: mine ? raise(level) : level, published: p };
    }),
    ...changes.filter((c) => !published.some((p) => sameThing(c, p))).map(fromSeen),
  ].toSorted((a, b) => b.at.localeCompare(a.at));
}

export const PERIODS = ["visit", "today", "1", "7", "30"] as const;
export type Period = (typeof PERIODS)[number];
export function startOf(period: Period): string {
  if (period === "visit") return previousVisit() ?? new Date().toISOString();
  if (period === "today") return new Date(`${today()}T00:00:00`).toISOString();
  return new Date(Date.now() - Number(period) * 86_400_000).toISOString();
}
export function newsSince(period: Period | "all"): News[] {
  const start = period === "all" ? "" : startOf(period);
  return allNews().filter((n) => n.at >= start);
}
export const periodName = (period: Period): string => t(`news.period.${period}`);
