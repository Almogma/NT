/** Everything personal: what you follow, your purchases and your alert rules. Kept in this browser only. */
import { joined, type Collection } from "./collections";
import { mainProduct } from "./data";
import { damageOf, Damaged, usable } from "./shapes";
import { bookmarks, load, save, toggleBookmark } from "./store";

export type Followed = "product" | "supplier" | "country" | "channel" | "opportunity";
const follows = load<Record<Exclude<Followed, "supplier">, string[]>>("follows", { product: [], country: [], channel: [], opportunity: [] });

/** Suppliers were saved before anything else could be followed, so they keep their own key. */
export const followed = (kind: Followed): string[] => (kind === "supplier" ? [...bookmarks] : (follows[kind] ?? []));
export const isFollowed = (kind: Followed, id: string): boolean => followed(kind).includes(id);

export function toggleFollow(kind: Followed, id: string): boolean {
  if (kind === "supplier") return toggleBookmark(id);
  const now = followed(kind);
  follows[kind] = now.includes(id) ? now.filter((x) => x !== id) : [...now, id];
  return save("follows", follows);
}

export const followsOffer = (o: { supplier: string; product: string }, country: string | null): boolean =>
  isFollowed("supplier", o.supplier) || isFollowed("product", o.product) || (country !== null && isFollowed("country", country));

/** In this order, because later steps imply earlier ones. An order that was placed is not yet a confirmed allocation. */
export const STAGES = [
  "discovered", "verified", "contacted", "awaiting_response", "quote_received", "negotiating", "allocation_requested",
  "ready_for_review", "ordered", "allocation_confirmed", "deposit_paid", "fully_paid", "shipped", "delivered",
] as const;
export type Stage = (typeof STAGES)[number];

export interface Payment {
  id: string;
  due: string;
  amount: number | null;
  paid: boolean;
}

export interface Deal {
  id: string;
  /** An id from the database, or null for a supplier only you know. */
  supplier: string | null;
  supplierName: string;
  contact: string;
  product: string;
  unit: string;
  quantity: number | null;
  allocated: number | null;
  unitPrice: number | null;
  currency: string;
  deposit: number | null;
  paid: number | null;
  refunded: number | null;
  /** Why the money came back. "goodwill": the store gave it although nothing was wrong with the sum, so the order costs that much less. "owed": it was the buyer's. Missing in older records, and then the same as "owed". */
  refundFor?: RefundFor | null;
  payments: Payment[];
  carrier: string;
  tracking: string;
  arrivesOn: string;
  followUpOn: string;
  stage: Stage;
  log: { at: string; text: string }[];
  createdAt: string;
  updatedAt: string;
}

export const REFUND_FOR = ["owed", "goodwill"] as const;
export type RefundFor = (typeof REFUND_FOR)[number];

/** Deals saved before a field existed get its empty value. */
export const deals = load<Deal[]>("deals", []).map((d): Deal => ({ ...d, payments: d.payments ?? [], arrivesOn: d.arrivesOn ?? "" }));

export function newDeal(over: Partial<Deal> = {}): Deal {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(), supplier: null, supplierName: "", contact: "", product: mainProduct, unit: "booster_box",
    quantity: null, allocated: null, unitPrice: null, currency: "EUR", deposit: null, paid: null, refunded: null, payments: [],
    carrier: "", tracking: "", arrivesOn: "", followUpOn: "", stage: "discovered", log: [], createdAt: now, updatedAt: now, ...over,
  };
}

export function putDeal(deal: Deal): boolean {
  deal.updatedAt = new Date().toISOString();
  const index = deals.findIndex((d) => d.id === deal.id);
  if (index < 0) deals.unshift(deal);
  else deals[index] = deal;
  return save("deals", deals);
}

export function removeDeal(id: string): boolean {
  deals.splice(0, deals.length, ...deals.filter((d) => d.id !== id));
  return save("deals", deals);
}

export interface Balance {
  total: number | null;
  /** What was paid, after refunds. */
  paid: number;
  due: number | null;
}
/** The amount follows what was allocated once that is known, since shops often allocate less than asked. */
export function balance(deal: Deal): Balance {
  const units = deal.allocated ?? deal.quantity;
  const gift = deal.refundFor === "goodwill" ? (deal.refunded ?? 0) : 0;
  const total = units !== null && deal.unitPrice !== null ? Math.max(0, units * deal.unitPrice - gift) : null;
  const planned = deal.payments.reduce((sum, p) => sum + (p.paid ? (p.amount ?? 0) : 0), 0);
  const paid = planned + (deal.deposit ?? 0) + (deal.paid ?? 0) - (deal.refunded ?? 0);
  return { total, paid, due: total === null ? null : total - paid };
}

const PREFIX = "nt.";
/** Exchange rates are public and reload by themselves, so a backup leaves them out. The push key belongs to one device. */
const NOT_BACKED_UP = /^nt\.([a-z-]+\.)?(rates|snapshot|webPushLine)$/;

/** One file for every game, whichever of them it is saved from. */
export function backup(): string {
  const data: Record<string, unknown> = {};
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(PREFIX) || NOT_BACKED_UP.test(key)) continue;
    const name = key.slice(PREFIX.length);
    try {
      // What is damaged would make the whole file one that cannot be restored.
      const value = usable(name, JSON.parse(localStorage.getItem(key)!));
      if (value !== undefined) data[name] = value;
    } catch {
      continue;
    }
  }
  return JSON.stringify({ app: "nt-command-center", version: 1, exported_at: new Date().toISOString(), data }, null, 2);
}

/** Replaces what is stored with the backup. Throws when the file is not one of ours or is damaged, before anything changes. */
export function restore(text: string): void {
  const file = JSON.parse(text) as { app?: string; data?: Record<string, unknown> };
  if (file?.app !== "nt-command-center" || typeof file.data !== "object" || file.data === null) throw new Error("Not a backup file");
  const damaged = Object.entries(file.data).flatMap(([key, value]) => damageOf(key, value) ?? []);
  if (damaged.length) throw new Damaged(damaged);
  // The names in the file already say which game a record belongs to.
  const before = Object.keys(file.data).map((key) => [PREFIX + key, localStorage.getItem(PREFIX + key)] as const);
  try {
    for (const [key, value] of Object.entries(file.data)) localStorage.setItem(PREFIX + key, JSON.stringify(key === "collections" ? joined(load<Collection[]>(key, []), value as Collection[]) : value));
  } catch (error) {
    // No room for all of it. Half a backup would mix two states.
    for (const [key, value] of before) value === null ? localStorage.removeItem(key) : localStorage.setItem(key, value);
    throw error;
  }
}

/** What a store gave you of what you asked for, in the orders it has answered. Null without any. */
export function ownRecord(supplier: string | null): { orders: number; asked: number; allocated: number | null; delivered: number | null } | null {
  const settled = deals.filter((d) => supplier !== null && d.supplier === supplier && d.quantity !== null && d.allocated !== null);
  if (!settled.length) return null;
  const sum = (all: Deal[]) => all.reduce((n, d) => n + d.allocated!, 0);
  const done = settled.every((d) => d.stage === "delivered");
  return { orders: settled.length, asked: settled.reduce((n, d) => n + d.quantity!, 0), allocated: sum(settled), delivered: done ? sum(settled) : null };
}
