/** Whether the owner can order at a store the minute it opens, and what is still missing. Rules only, no screen. */
import { accountOf } from "../src/accounts";
import { unprotected } from "../src/credibility";
import { offers, type Offer, type PaymentMethod, type Supplier } from "../src/data";
import { accepts, destinationsOf } from "../src/destinations";
import { wasOpen as isOpen } from "../src/offers"; // This page reads no live file, so its readings are always older.
import { reaches, type Relation } from "./shelf";
import type { Data, Row } from "./vault";

export const LOWEST_SCORE = 70;
/** The ids of the saved addresses, as the store accounts screen keeps them. The first that works is the one to use. */
export const ADDRESSES = ["israel", "us", "redbox-us", "redbox-eu"] as const;
export type AddressId = (typeof ADDRESSES)[number];
/** What a parcel cannot be sent without. */
const NEEDED = ["name", "line1", "city", "zip", "country", "phone"];
export const isFull = (a: Data | undefined): boolean => a !== undefined && NEEDED.every((f) => String(a[f] ?? "").trim() !== "");

/** The ways to pay that the owner says work for them. Nothing here is a number or a password. */
export const WAYS = ["paypal", "card", "apple_pay", "google_pay", "klarna", "bank_transfer", "wise", "crypto"] as const satisfies readonly PaymentMethod[];
export type Way = (typeof WAYS)[number];
export type Answer = "yes" | "no" | "";
export type Wallet = Partial<Record<Way, Answer>>;
/** Money sent this way does not come back through the payment company. */
const NO_PROTECTION = new Set<PaymentMethod>(["bank_transfer", "wise", "crypto"]);

/** What the owner saw or decided at one store. Empty is "not looked at". */
export interface Marks {
  /** The checkout went on without an account. */
  guest: Answer;
  /** The checkout showed a way to pay that the owner uses. */
  pay: Answer;
  /** The store's terms and checkout accept a forwarder's address, and a bill to an address in Israel. */
  forwarder: Answer;
  /** "in" and "out" win over the rule for which stores are listed. */
  list: "in" | "out" | "";
  /** The day of the last look. */
  on: string;
}
export const NO_MARKS: Marks = { guest: "", pay: "", forwarder: "", list: "", on: "" };
const answer = (x: unknown): Answer => (x === "yes" || x === "no" ? x : "");
export const marksIn = (settings: Row[]): Map<string, Marks> =>
  new Map(settings.filter((r) => r.id.startsWith("ready.")).map((r) => [r.id.slice(6), { guest: answer(r.data.guest), pay: answer(r.data.pay), forwarder: answer(r.data.forwarder), list: r.data.list === "in" || r.data.list === "out" ? r.data.list : "", on: String(r.data.on ?? "") }]));
export const walletIn = (settings: Row[]): Wallet => {
  const kept = settings.find((r) => r.id === "wallet")?.data ?? {};
  return Object.fromEntries(WAYS.map((k) => [k, answer(kept[k])]));
};

export type State = "ready" | "missing" | "unknown";
export interface Check {
  state: State;
  /** Which sentence says why. */
  why: string;
}
export interface Readiness {
  id: string;
  address: Check & { use: AddressId | null };
  account: Check;
  pay: Check & { ways: PaymentMethod[] };
  /** The worst of the three. */
  state: State;
  /** Offers that could be ordered when the store was last read. */
  open: Offer[];
}

function address(s: Supplier, r: Relation, saved: Row[], marks: Marks): Readiness["address"] {
  const places = destinationsOf(s);
  // What a store says about forwarders holds for each of them, in Europe too. An answer that only follows from the one about the USA says nothing about that.
  const said = places.shipmycards;
  const refusesForwarders = marks.forwarder === "no" || (!said.fromUsa && ["unsupported", "restricted"].includes(said.before ?? said.status));
  const america = accepts(said) && !refusesForwarders;
  const europe = accepts(places.europe) && !refusesForwarders && places.europe.netherlands !== "no";
  const fits: Record<AddressId, boolean> = { israel: reaches(s, "israel", r) === "yes", us: america, "redbox-us": america, "redbox-eu": europe };
  const possible = ADDRESSES.filter((a) => fits[a]);
  const use = possible.find((a) => isFull(saved.find((x) => x.id === a)?.data)) ?? null;
  if (!possible.length && refusesForwarders) return { state: "missing", why: "address.refuses", use: null };
  if (!possible.length) return { state: "unknown", why: "address.where", use: null };
  if (!use) return { state: "missing", why: "address.save", use: possible[0]! };
  // Sending to the country is not yet accepting a forwarder. Someone has to read the terms first.
  if (use !== "israel" && marks.forwarder !== "yes") return { state: "unknown", why: "address.terms", use };
  // Some pages say "Europe" and name no countries. The checkout is what decides.
  if (use === "redbox-eu" && places.europe.netherlands !== "yes") return { state: "unknown", why: "address.netherlands", use };
  return { state: "ready", why: "address.ok", use };
}
function account(id: string, r: Relation, marks: Marks, onAccount: unknown): Check {
  const known = accountOf(id);
  if (r.account === "active" || r.account === "created") return onAccount ? { state: "ready", why: "account.ok" } : { state: "missing", why: "account.address" };
  if (r.hasAccount) return { state: "missing", why: "account.fix" };
  if (known?.audience === "business") return { state: "missing", why: "account.business" };
  // The owner was at the checkout, so what they saw comes before what a page says.
  if (marks.guest === "yes") return { state: "ready", why: "account.seen" };
  if (marks.guest === "no" || known?.to_buy === "required") return { state: "missing", why: "account.open" };
  if (known?.to_buy === "optional") return { state: "ready", why: "account.guest" };
  return { state: "unknown", why: "account.unknown" };
}
function pay(s: Supplier, marks: Marks, wallet: Wallet): Readiness["pay"] {
  const said = s.payments.map((p) => p.method);
  const takes: PaymentMethod[] = s.accepts_paypal && !said.includes("paypal") ? ["paypal", ...said] : said;
  const usable = WAYS.filter((k) => takes.includes(k));
  const mine = usable.filter((k) => wallet[k] === "yes");
  const safe = mine.filter((k) => !NO_PROTECTION.has(k));
  if (marks.pay === "no") return { state: "missing", why: "pay.refused", ways: takes };
  if (marks.pay === "yes") return { state: "ready", why: "pay.seen", ways: safe.length ? safe : mine };
  if (safe.length && !unprotected(s)) return { state: "ready", why: "pay.ok", ways: safe };
  if (!takes.length) return { state: "unknown", why: "pay.unknown", ways: [] };
  if (usable.some((k) => !wallet[k])) return { state: "unknown", why: "pay.wallet", ways: usable.filter((k) => !wallet[k]) };
  return { state: "missing", why: mine.length ? "pay.unsafe" : "pay.none", ways: mine.length ? mine : takes };
}
const WORST: State[] = ["missing", "unknown", "ready"];

export interface Records {
  settings: Row[];
  accounts: Row[];
  addresses: Row[];
  relation(id: string): Relation;
}
export function readiness(s: Supplier, all: Records, marks = marksIn(all.settings).get(s.id) ?? NO_MARKS, wallet = walletIn(all.settings)): Readiness {
  const r = all.relation(s.id);
  const checks = { address: address(s, r, all.addresses, marks), account: account(s.id, r, marks, all.accounts.find((x) => x.id === s.id)?.data.destination), pay: pay(s, marks, wallet) };
  return { id: s.id, ...checks, state: WORST.find((x) => Object.values(checks).some((c) => c.state === x))!, open: offers.filter((o) => o.supplier === s.id && isOpen(o)) };
}

/** Stores worth being ready for: reliable, sell the cards, and send to somewhere the owner can receive. The owner can add and take out. */
export function important(suppliers: Supplier[], all: Records, score: (id: string) => number | null): Supplier[] {
  const marks = marksIn(all.settings);
  const sells = new Set(offers.map((o) => o.supplier));
  return suppliers.filter((s) => {
    const mark = marks.get(s.id)?.list;
    if (mark) return mark === "in";
    if (s.status === "high_risk" || s.status === "blacklisted" || s.kind === "distributor" || s.kind === "wholesaler") return false;
    if ((score(s.id) ?? 0) < LOWEST_SCORE || !(s.naruto_listed || sells.has(s.id))) return false;
    const r = all.relation(s.id);
    return accountOf(s.id)?.audience !== "business" && address(s, r, all.addresses, NO_MARKS).use !== null;
  });
}
/** Open now first, then what is missing, then what is not known. Among equals the better score. */
export const inOrder = (list: Readiness[], score: (id: string) => number | null): Readiness[] =>
  list.toSorted((a, b) => Number(b.open.length > 0) - Number(a.open.length > 0) || WORST.indexOf(a.state) - WORST.indexOf(b.state) || (score(b.id) ?? 0) - (score(a.id) ?? 0) || a.id.localeCompare(b.id));
