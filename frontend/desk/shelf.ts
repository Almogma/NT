/** The owner's own side of the supplier list: collections, notes, accounts and history with each store. Sums and joins only, no screen. */
import { accountOf } from "../src/accounts";
import { RULES } from "../src/credibility";
import { offers, suppliers, type Supplier } from "../src/data";
import { wasOpen as isOpen } from "../src/offers"; // This page reads no live file, so its readings are always older.
import type { Rates } from "../src/money";
import { accepts, destinationsOf } from "../src/destinations";
import { committed, type Scores } from "./calc";
import type { Order } from "./model";
import { above } from "./scenario";
import type { Data, Row } from "./vault";

/** As the site keeps it. `changedAt` is `updatedAt` there: the page's own store puts its writing time under that name. */
export interface Collection {
  id: string;
  name: string;
  stores: string[];
  createdAt: string;
  changedAt: string;
  /** Kept after it was deleted, so that an older file cannot bring it back. */
  deleted: boolean;
}
export interface Note {
  text: string;
  /** Wordings that already came from the site, so the same file does not bring them twice. */
  seen: string[];
  /** Date of the last site file that changed this note. */
  from: string;
}
export interface SavedView {
  id: string;
  name: string;
  by: string;
  to: string;
  q: string;
}

// ---------- Records ----------

export const collectionsIn = (settings: Row[]): Collection[] =>
  settings.filter((r) => r.id.startsWith("col.")).map((r) => ({ id: r.id.slice(4), name: String(r.data.name ?? ""), stores: strings(r.data.stores), createdAt: String(r.data.createdAt ?? ""), changedAt: String(r.data.changedAt ?? ""), deleted: r.data.deleted === true }))
    .toSorted((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
export const notesIn = (settings: Row[]): Map<string, Note> =>
  new Map(settings.filter((r) => r.id.startsWith("note.")).map((r) => [r.id.slice(5), { text: String(r.data.text ?? ""), seen: strings(r.data.seen), from: String(r.data.from ?? "") }]));
export const viewsIn = (settings: Row[]): SavedView[] =>
  settings.filter((r) => r.id.startsWith("view.")).map((r) => ({ id: r.id.slice(5), name: String(r.data.name ?? ""), by: String(r.data.by ?? ""), to: String(r.data.to ?? ""), q: String(r.data.q ?? "") })).toSorted((a, b) => a.name.localeCompare(b.name));
const strings = (x: unknown): string[] => (Array.isArray(x) ? x.filter((s): s is string => typeof s === "string") : []);

// ---------- To and from the site's backup file ----------

const ID = /^[\w-]{1,80}$/;
/** What the site's file says, without anything that does not look like a collection. */
export function readCollections(value: unknown): Collection[] {
  return (Array.isArray(value) ? (value as Data[]) : []).flatMap((c) => {
    if (!c || typeof c !== "object" || typeof c.id !== "string" || !ID.test(c.id)) return [];
    const deleted = c.deleted === true;
    if (!deleted && (typeof c.name !== "string" || !c.name.trim())) return [];
    const createdAt = String(c.createdAt ?? "");
    return [{ id: c.id, name: String(c.name ?? "").slice(0, 80), stores: [...new Set(strings(c.stores).filter((s) => ID.test(s)))], createdAt, changedAt: String(c.updatedAt ?? ""), deleted }];
  });
}
/** The later change wins. A file that does not say when it changed can add stores and never take any away. */
export function joinCollection(mine: Collection | null, theirs: Collection): Collection {
  if (!mine) return { ...theirs, changedAt: theirs.changedAt || theirs.createdAt };
  if (theirs.changedAt) return theirs.changedAt > mine.changedAt ? theirs : mine;
  return mine.deleted || theirs.deleted ? mine : { ...mine, stores: [...new Set([...mine.stores, ...theirs.stores])] };
}
export const forSite = (all: Collection[]): object[] =>
  all.map(({ changedAt, deleted, ...c }) => ({ ...c, ...(deleted && { name: "", stores: [] }), updatedAt: changedAt, ...(deleted && { deleted }) }));

/** Nothing written on either side is lost: a note changed in both places holds both wordings. */
export function joinNote(mine: Note | null, theirs: string, exportedAt: string): Note {
  const said = theirs.trim();
  if (!mine) return { text: said, seen: [said], from: exportedAt };
  if (!said || said === mine.text || mine.seen.includes(said)) return mine;
  const seen = [...mine.seen, said].slice(-20);
  const untouched = mine.text === "" ? mine.seen.length === 0 : mine.seen.includes(mine.text);
  if (untouched && exportedAt >= mine.from) return { text: said, seen, from: exportedAt };
  if (mine.text.includes(said)) return { ...mine, seen };
  return { text: said.includes(mine.text) ? said : `${mine.text}\n\n${said}`, seen, from: exportedAt > mine.from ? exportedAt : mine.from };
}

// ---------- What the owner has with a store ----------

/** States of the store accounts screen in which an account exists. */
const EXISTS = new Set(["created", "email", "sms", "active", "expired", "failed", "restricted"]);
export const ACCOUNT_STATES = ["not_required", "available", "awaiting_approval", "created", "email", "sms", "manual", "active", "expired", "failed", "restricted"] as const;
export type AccountState = (typeof ACCOUNT_STATES)[number];

export interface Relation {
  account: AccountState | null;
  hasAccount: boolean;
  /** The store says an account is needed to buy. */
  required: boolean;
  /** Money was paid, or the supplier confirmed an allocation. */
  bought: number;
  talking: number;
  /** What the store itself answered the owner by email. Never public. */
  answered: boolean | null;
}
export function relation(id: string, orders: Order[], accounts: Row[], replies: Row[]): Relation {
  const state = accounts.find((r) => r.id === id)?.data.status;
  const account = ACCOUNT_STATES.find((s) => s === state) ?? null;
  const mine = orders.filter((o) => o.supplier === id && !o.cancelled);
  const bought = mine.filter(committed).length;
  const answer = replies.find((r) => r.id === id)?.data.ships_to_israel;
  return {
    account, hasAccount: account !== null && EXISTS.has(account), required: accountOf(id)?.to_buy === "required",
    bought, talking: mine.filter((o) => !committed(o) && !["discovered", "verified"].includes(o.stage)).length,
    answered: typeof answer === "boolean" ? answer : null,
  };
}

// ---------- Finding ----------

export const GROUPS = ["saved", "account", "bought", "talking", "note"] as const;
export const REACH = ["israel", "usa", "both", "ask"] as const;
export interface Shelf {
  collections: Collection[];
  notes: Map<string, Note>;
  saved: string[];
  relation(id: string): Relation;
}
/** By the site's own rule: a store that ships to the USA counts as shipping to ShipMyCards unless it refuses forwarders, and an old answer is not a yes. */
export function publicly(s: Supplier, to: "israel" | "shipmycards"): "yes" | "no" | "unknown" | "reverify" {
  const a = destinationsOf(s)[to];
  return accepts(a) ? "yes" : a.status === "unsupported" || a.status === "restricted" ? "no" : a.status === "reverify" ? "reverify" : "unknown";
}
/** An answer the store gave the owner counts here, and only here. */
export const reaches = (s: Supplier, to: "israel" | "shipmycards", r: Relation): ReturnType<typeof publicly> => (to === "israel" && r.answered !== null ? (r.answered ? "yes" : "no") : publicly(s, to));

export function find(shelf: Shelf, { by, to, q }: Pick<SavedView, "by" | "to" | "q">, words: (s: Supplier) => string): Supplier[] {
  const inside = by.startsWith("col.") ? new Set(shelf.collections.find((c) => c.id === by.slice(4) && !c.deleted)?.stores) : null;
  const parts = q.toLowerCase().split(/\s+/).filter(Boolean);
  return suppliers.filter((s) => {
    const r = shelf.relation(s.id);
    const note = shelf.notes.get(s.id)?.text ?? "";
    if (inside && !inside.has(s.id)) return false;
    if (by === "saved" && !shelf.saved.includes(s.id)) return false;
    if (by === "account" && !r.hasAccount) return false;
    if (by === "bought" && !r.bought) return false;
    if (by === "talking" && !r.talking) return false;
    if (by === "note" && !note) return false;
    const [israel, usa] = [reaches(s, "israel", r), reaches(s, "shipmycards", r)];
    if (to === "israel" && israel !== "yes") return false;
    if (to === "usa" && usa !== "yes") return false;
    if (to === "both" && (israel !== "yes" || usa !== "yes")) return false;
    if (to === "ask" && (israel === "yes" || israel === "no")) return false;
    const text = `${words(s)} ${note}`.toLowerCase();
    return parts.every((p) => text.includes(p));
  }).toSorted((a, b) => a.name.localeCompare(b.name));
}

// ---------- Collections to start from ----------

export const IDEAS = ["israel", "usa", "japan", "malaysia", "cases", "premium", "contact", "accounts"] as const;
export type Idea = (typeof IDEAS)[number];
const wholesale = (s: Supplier): boolean => s.wholesale === true || s.kind === "wholesaler" || s.kind === "distributor";
/** The stores that fit an idea by what is known today. Null means it starts empty, because only the owner can say. */
export function storesFor(idea: Idea, shelf: Shelf, scores: Scores, rates: Rates | null, blocked: string[]): string[] | null {
  if (idea === "contact") return null;
  const near = new Set(offers.filter((o) => {
    if (!isOpen(o) || !o.price || (o.price_kind ?? "full") !== "full") return false;
    const a = above({ product: o.product, unit: o.unit, price: o.price.amount, currency: o.price.currency, supplier: o.supplier }, rates);
    return a !== null && a.percent <= 25;
  }).map((o) => o.supplier));
  const fits: Record<Exclude<Idea, "contact">, (s: Supplier) => boolean> = {
    israel: (s) => reaches(s, "israel", shelf.relation(s.id)) === "yes" && (scores(s.id).score ?? 0) >= RULES.bands.credible,
    usa: (s) => publicly(s, "shipmycards") === "yes",
    japan: (s) => s.country === "JP" && wholesale(s),
    malaysia: (s) => s.country === "MY",
    cases: (s) => s.sells_cases === true && (s.naruto_languages.includes("en") || offers.some((o) => o.supplier === s.id && o.product.endsWith("-en"))),
    premium: (s) => near.has(s.id),
    accounts: (s) => shelf.relation(s.id).hasAccount,
  };
  if (idea === "accounts") return suppliers.filter(fits.accounts).map((s) => s.id);
  return suppliers.filter((s) => s.status !== "high_risk" && s.status !== "blacklisted" && !blocked.includes(s.id) && fits[idea](s)).map((s) => s.id);
}
