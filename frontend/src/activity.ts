/** Finds what changed in the data between two visits by comparing it with a snapshot kept in this browser. */
import { events, offers, products, suppliers, type OfferState } from "./data";
import { offerKey } from "./offers";
import { blocked, load, save } from "./store";

export type ChangeKind =
  | "offer_new" | "offer_opened" | "offer_closed" | "restock" | "price_down" | "price_up"
  | "supplier_new" | "product_new" | "date_changed" | "event_new";

export interface Change {
  kind: ChangeKind;
  /** An offer key, or the id of a supplier, product or event. */
  id: string;
  seenAt: string;
  before?: string | number;
  after?: string | number;
  currency?: string;
}

export interface Snapshot {
  offers: Record<string, [OfferState, number | null, string | null]>;
  suppliers: string[];
  products: Record<string, string | null>;
  events: string[];
}

export const snapshot = (): Snapshot => ({
  offers: Object.fromEntries(offers.map((o) => [offerKey(o), [o.state, o.price?.amount ?? null, o.price?.currency ?? null]])),
  suppliers: suppliers.map((s) => s.id),
  products: Object.fromEntries(products.map((p) => [p.id, p.release_date])),
  events: events.map((e) => e.id),
});

const open = (state: OfferState) => state === "preorder" || state === "in_stock";

export function diff(before: Snapshot, after: Snapshot, seenAt: string): Change[] {
  const changes: Change[] = [];
  const add = (kind: ChangeKind, id: string, more: Partial<Change> = {}) => changes.push({ kind, id, seenAt, ...more });
  for (const [id, [state, price, currency]] of Object.entries(after.offers)) {
    const old = before.offers[id];
    if (!old) {
      add("offer_new", id);
      continue;
    }
    const [oldState, oldPrice, oldCurrency] = old;
    if (open(state) && !open(oldState)) add(oldState === "sold_out" && state === "in_stock" ? "restock" : "offer_opened", id);
    if (!open(state) && open(oldState)) add("offer_closed", id);
    // An amount in another currency is not a price change that can be measured.
    if (price !== null && oldPrice !== null && currency !== null && currency === oldCurrency && price !== oldPrice)
      add(price < oldPrice ? "price_down" : "price_up", id, { before: oldPrice, after: price, currency });
  }
  for (const id of after.suppliers) if (!before.suppliers.includes(id)) add("supplier_new", id);
  for (const [id, date] of Object.entries(after.products)) {
    if (!(id in before.products)) add("product_new", id);
    else if (before.products[id] !== date) add("date_changed", id, { before: before.products[id] ?? "", after: date ?? "" });
  }
  for (const id of after.events) if (!before.events.includes(id)) add("event_new", id);
  return changes;
}

const VISIT_GAP = 30 * 60_000;
const KEEP = 300;

interface Visits {
  /** When the visit before this one ended. Null on the first visit. */
  previous: string | null;
  start: string;
  last: string;
}

let visits = load<Visits | null>("visits", null);
export let changes = load<Change[]>("changes", []);

/** Call once when the page opens, and again whenever fresh readings arrive. */
export function record(now = new Date()): void {
  const at = now.toISOString();
  if (!visits) visits = { previous: null, start: at, last: at };
  else if (now.getTime() - Date.parse(visits.last) > VISIT_GAP) visits = { previous: visits.last, start: at, last: at };
  else visits = { ...visits, last: at };
  save("visits", visits);

  const before = load<Snapshot | null>("snapshot", null);
  const after = snapshot();
  if (before) {
    // A blocked store's offers are kept as they were, so they are not news when the store is let back in.
    for (const [key, offer] of Object.entries(before.offers)) if (blocked.has(key.split("~")[0]!)) after.offers[key] = offer;
    const found = diff(before, after, at);
    if (found.length) {
      changes = [...found, ...changes].slice(0, KEEP);
      save("changes", changes);
    }
  }
  save("snapshot", after);
}

export const previousVisit = (): string | null => visits?.previous ?? null;
export const sinceLastVisit = (): Change[] => changes.filter((c) => visits !== null && c.seenAt >= visits.start);
