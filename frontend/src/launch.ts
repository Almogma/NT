/** What the launch page works out: the dates that matter for one release, and how ready you are for it. */
import { events, offers, products, supplierById, type CalendarEvent, type Offer, type Product, type Supplier } from "./data";
import { addDays, daysBetween, today } from "./dates";
import { credibilityOf } from "./credibility";
import { deals, isFollowed } from "./mine";
import { officialPrices } from "./msrp";
import { isOpen } from "./offers";
import { reachesIsrael } from "./stores";
import { load, save } from "./store";

export interface Release {
  event: CalendarEvent;
  products: Product[];
}
/** The releases ahead that have products in the database, the nearest first. The last one stays when all are out. */
export function releases(now = today()): Release[] {
  const all = events
    .filter((e) => e.kind === "release")
    .toSorted((a, b) => a.start.localeCompare(b.start))
    .map((event) => ({ event, products: products.filter((p) => p.release_date === event.start && p.language === event.language) }))
    .filter((r) => r.products.length > 0);
  const ahead = all.filter((r) => r.event.start >= now);
  return ahead.length ? ahead : all.slice(-1);
}

/** A window opens and closes at an hour when the source gives one. Otherwise only the day is known. */
export type Phase = "before" | "open" | "closed";
export interface Timing {
  phase: Phase;
  /** What comes next: the opening, or the closing of a window that is open. */
  next: "opens" | "closes" | null;
  /** The exact moment of it. Null when only the day is known. */
  at: string | null;
  /** The day of it, for the reader. */
  day: string | null;
}
export function timing(e: Pick<CalendarEvent, "kind" | "start" | "end" | "opens_at" | "closes_at">, now = Date.now()): Timing {
  const day = today(new Date(now));
  const deadline = e.kind === "deadline";
  const opened = deadline || (e.opens_at ? now >= Date.parse(e.opens_at) : day >= e.start);
  const closes = e.end ?? e.start;
  const over = e.closes_at ? now >= Date.parse(e.closes_at) : day > closes;
  if (over) return { phase: "closed", next: null, at: null, day: null };
  if (!opened) return { phase: "before", next: "opens", at: e.opens_at ?? null, day: e.start };
  return { phase: "open", next: "closes", at: e.closes_at ?? null, day: closes };
}

/** Sales and order deadlines still to come before a release, in its language. */
export const windowsOf = (release: CalendarEvent, now = Date.now()): CalendarEvent[] =>
  events
    .filter((e) => (e.kind === "sale" || e.kind === "deadline") && e.language === release.language && e.start <= release.start && timing(e, now).phase !== "closed")
    .toSorted((a, b) => (timing(a, now).day ?? "").localeCompare(timing(b, now).day ?? ""));

/** What is still to come in one language, the nearest first. */
export const ahead = (language: CalendarEvent["language"], now = today()): CalendarEvent[] =>
  events.filter((e) => e.language === language && e.kind !== "event" && (e.end ?? e.start) >= now).toSorted((a, b) => (a.start < now ? a.end! : a.start).localeCompare(b.start < now ? b.end! : b.start));

/** Days, hours, minutes and seconds until a moment. */
export function left(at: string, now = Date.now()): [number, number, number, number] {
  const seconds = Math.max(0, Math.floor((Date.parse(at) - now) / 1000));
  return [Math.floor(seconds / 86_400), Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60];
}

/** Countries on one clock. A shop in any other country gets no local time, because its state decides it. */
const CLOCKS: Record<string, string> = {
  JP: "Asia/Tokyo", HK: "Asia/Hong_Kong", SG: "Asia/Singapore", TW: "Asia/Taipei", KR: "Asia/Seoul", TH: "Asia/Bangkok", PH: "Asia/Manila", MY: "Asia/Kuala_Lumpur", IL: "Asia/Jerusalem",
  GB: "Europe/London", IE: "Europe/Dublin", DE: "Europe/Berlin", FR: "Europe/Paris", IT: "Europe/Rome", NL: "Europe/Amsterdam", BE: "Europe/Brussels", AT: "Europe/Vienna", CH: "Europe/Zurich",
  PL: "Europe/Warsaw", CZ: "Europe/Prague", SK: "Europe/Bratislava", HU: "Europe/Budapest", RO: "Europe/Bucharest", BG: "Europe/Sofia", GR: "Europe/Athens", CY: "Asia/Nicosia", HR: "Europe/Zagreb", SI: "Europe/Ljubljana",
  SE: "Europe/Stockholm", DK: "Europe/Copenhagen", NO: "Europe/Oslo", FI: "Europe/Helsinki", EE: "Europe/Tallinn", LV: "Europe/Riga", LT: "Europe/Vilnius", NZ: "Pacific/Auckland",
};
export const clockOf = (country: string | null): string | null => (country && CLOCKS[country]) || null;

export interface Entry {
  supplier: Supplier;
  offers: Offer[];
}
/** The stores that take orders for a release now. Those that reach Israel come first, then the more credible. A store marked high risk comes last. */
export function entrants(release: Release): Entry[] {
  const ids = new Set(release.products.map((p) => p.id));
  const rank = (s: Supplier) => (s.status === "high_risk" ? 2 : reachesIsrael(s) ? 0 : 1);
  return [...Map.groupBy(offers.filter((o) => ids.has(o.product) && isOpen(o)), (o) => o.supplier)]
    .map(([id, list]) => ({ supplier: supplierById.get(id)!, offers: list }))
    .toSorted((a, b) => rank(a.supplier) - rank(b.supplier) || (credibilityOf(b.supplier.id).score ?? -1) - (credibilityOf(a.supplier.id).score ?? -1));
}

/** What only you can say about a store. */
export const STORE_STEPS = ["account", "email", "login", "address"] as const;
export type StoreStep = (typeof STORE_STEPS)[number];
interface Prepared {
  stores: Record<string, StoreStep[]>;
  /** Releases with a budget set aside. */
  budget: string[];
}
const prepared = (): Prepared => ({ stores: {}, budget: [], ...load<Partial<Prepared>>("launch", {}) });

/** The stores you prepare for: those you chose here, those you follow and those you have an order with, when they sell the release. */
export function myStores(release: Release): Supplier[] {
  const chosen = prepared().stores;
  const selling = new Set(offers.filter((o) => release.products.some((p) => p.id === o.product)).map((o) => o.supplier));
  const wanted = new Set([
    ...Object.keys(chosen),
    ...[...selling].filter((id) => isFollowed("supplier", id) || deals.some((d) => d.supplier === id && d.stage !== "delivered")),
  ]);
  return [...wanted].map((id) => supplierById.get(id)).filter((s) => s !== undefined);
}
export const isChosen = (id: string): boolean => id in prepared().stores;
export const stepsOf = (id: string): StoreStep[] => prepared().stores[id] ?? [];

export function chooseStore(id: string, on: boolean): boolean {
  const next = prepared();
  if (on) next.stores[id] ??= [];
  else delete next.stores[id];
  return save("launch", next);
}
export function setStep(id: string, step: StoreStep, on: boolean): boolean {
  const next = prepared();
  next.stores[id] = STORE_STEPS.filter((s) => (s === step ? on : stepsOf(id).includes(s)));
  return save("launch", next);
}
export const hasBudget = (release: string): boolean => prepared().budget.includes(release);
export function setBudget(release: string, on: boolean): boolean {
  const next = prepared();
  next.budget = on ? [...new Set([...next.budget, release])] : next.budget.filter((r) => r !== release);
  return save("launch", next);
}

export const CHECKS = ["msrp", "watch", "budget", "push", "store"] as const;
export type CheckId = (typeof CHECKS)[number];
/** What the page can see for itself, plus the budget, which only you know. */
export function readiness(release: Release, push: boolean): Record<CheckId, boolean> {
  return {
    msrp: release.products.some((p) => officialPrices(p.id).some((r) => r.price)),
    watch: release.products.some((p) => isFollowed("product", p.id)),
    budget: hasBudget(release.event.id),
    push,
    store: myStores(release).length > 0,
  };
}
/** Whether somebody checked who stands behind the store. It says nothing about how good the answer was. */
export const isRated = (id: string): boolean => credibilityOf(id).score !== null;

export function progress(release: Release, push: boolean): { done: number; total: number } {
  const general = Object.values(readiness(release, push));
  const stores = myStores(release).flatMap((s) => [isRated(s.id), ...STORE_STEPS.map((step) => stepsOf(s.id).includes(step))]);
  const all = [...general, ...stores];
  return { done: all.filter(Boolean).length, total: all.length };
}

const compact = (iso: string): string => new Date(iso).toISOString().replace(/[-:]|\.\d+/g, "");
const dayOnly = (iso: string): string => iso.replaceAll("-", "");
/** One calendar entry with reminders: a day and an hour before when the hour is known, two days before when only the day is. */
export function reminder(e: CalendarEvent, title: string, note: string, now = Date.now()): string {
  const next = timing(e, now);
  const day = next.day ?? e.start;
  const safe = (s: string) => s.replace(/[\\;,]/g, "\\$&").replaceAll("\n", "\\n");
  const alarm = (before: string) => ["BEGIN:VALARM", "ACTION:DISPLAY", `TRIGGER:-${before}`, `DESCRIPTION:${safe(title)}`, "END:VALARM"];
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//TCG MA//EN", "BEGIN:VEVENT",
    `UID:${e.id}-${next.next ?? "day"}@nt-command-center`, `DTSTAMP:${compact(new Date(now).toISOString())}`,
    ...(next.at
      ? [`DTSTART:${compact(next.at)}`, `DTEND:${compact(new Date(Date.parse(next.at) + 1_800_000).toISOString())}`]
      : [`DTSTART;VALUE=DATE:${dayOnly(day)}`, `DTEND;VALUE=DATE:${dayOnly(addDays(day, 1))}`]),
    `SUMMARY:${safe(title)}`, `DESCRIPTION:${safe(note)}`,
    ...(next.at ? [...alarm("P1D"), ...alarm("PT1H")] : alarm("P2D")),
    "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n");
}

export const daysTo = (day: string): number => daysBetween(today(), day);
