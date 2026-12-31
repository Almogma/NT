/** What the owner asked of the bot. The site packs it into a link, and the bot keeps the only true copy. */
import { ABOUT_OFFERS, CATEGORY_IDS, MODES, about, isCategory, type Category, type Mode } from "./categories";
import { ships } from "./shipping";
import { ONE_PIECE, usable, vouched } from "./trust";
import type { Event } from "./types";

export const LANGUAGES = ["he", "en"] as const;
export const CURRENCIES = ["ILS", "USD", "EUR", "JPY"] as const;
export const DETAILS = ["short", "normal", "full"] as const;
export const FREQUENCIES = ["instant", "hourly", "daily"] as const;
/** direct: ships to Israel itself. reach: also through ShipMyCards. */
export const DESTINATIONS = ["any", "reach", "direct"] as const;

export interface Settings {
  language: (typeof LANGUAGES)[number];
  currency: (typeof CURRENCIES)[number];
  detail: (typeof DETAILS)[number];
  images: boolean;
  categories: Category[];
  frequency: (typeof FREQUENCIES)[number];
  /** Hours in Israel. */
  quiet: { from: number; to: number } | null;
  /** The most urgent news may come in quiet hours. */
  urgent: boolean;
  minScore: number | null;
  /** Percent above the reference price. */
  maxPremium: number | null;
  destinations: (typeof DESTINATIONS)[number];
  /** The hour of the daily briefing in Israel. */
  digest: number | null;
}

/** On 24 December 2026 the owner asked for pushes without asking, found that good deals alone were too few, and got everything that helps to buy. */
export const DEFAULTS: Settings = {
  language: "he", currency: "ILS", detail: "normal", images: true, categories: CATEGORY_IDS.filter((c) => (MODES.deals as readonly string[]).includes(c)), frequency: "instant",
  quiet: null, urgent: false, minScore: null, maxPremium: null, destinations: "any", digest: null,
};

export function modeOf(settings: Settings): Mode | null {
  const chosen = new Set(settings.categories);
  return (Object.keys(MODES) as Mode[]).find((m) => MODES[m].length === chosen.size && MODES[m].every((c) => chosen.has(c))) ?? null;
}

// ---------- The code in ?start=set_<code> ----------

const VERSION = 1;
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const HOURS = 24;
const optional = (n: number | null): number => (n === null ? 0 : n + 1);
const back = (n: number): number | null => (n === 0 ? null : n - 1);

export function encode(s: Settings): string {
  const bits: number[] = [];
  const put = (value: number, width: number): void => {
    for (let i = width - 1; i >= 0; i--) bits.push((value >> i) & 1);
  };
  put(VERSION, 4);
  put(LANGUAGES.indexOf(s.language), 2);
  put(CURRENCIES.indexOf(s.currency), 3);
  put(DETAILS.indexOf(s.detail), 2);
  put(Number(s.images), 1);
  put(FREQUENCIES.indexOf(s.frequency), 2);
  put(optional(s.quiet ? s.quiet.from : null), 5);
  put(s.quiet?.to ?? 0, 5);
  put(Number(s.urgent), 1);
  put(optional(s.minScore), 7);
  put(optional(s.maxPremium), 9);
  put(DESTINATIONS.indexOf(s.destinations), 2);
  put(optional(s.digest), 5);
  // Last, so that a category added later only makes the code longer.
  for (const id of CATEGORY_IDS) put(Number(s.categories.includes(id)), 1);
  while (bits.length % 6) bits.push(0);
  let code = "";
  for (let i = 0; i < bits.length; i += 6) code += ALPHABET[parseInt(bits.slice(i, i + 6).join(""), 2)];
  return code;
}

/** Null for anything that this version did not write. */
export function decode(code: string): Settings | null {
  if (!/^[\w-]{8,40}$/.test(code)) return null;
  const bits = [...code].map((c) => ALPHABET.indexOf(c).toString(2).padStart(6, "0")).join("");
  let at = 0;
  const take = (width: number): number => parseInt(bits.slice(at, (at += width)).padEnd(width, "0") || "0", 2);
  if (take(4) !== VERSION) return null;
  const language = LANGUAGES[take(2)];
  const currency = CURRENCIES[take(3)];
  const detail = DETAILS[take(2)];
  const images = take(1) === 1;
  const frequency = FREQUENCIES[take(2)];
  const from = back(take(5));
  const to = take(5);
  const urgent = take(1) === 1;
  const minScore = back(take(7));
  const maxPremium = back(take(9));
  const destinations = DESTINATIONS[take(2)];
  const digest = back(take(5));
  const categories = CATEGORY_IDS.filter(() => take(1) === 1);
  if (!language || !currency || !detail || !frequency || !destinations) return null;
  if ((from ?? 0) >= HOURS || to >= HOURS || (digest ?? 0) >= HOURS || (minScore ?? 0) > 100) return null;
  return { language, currency, detail, images, frequency, quiet: from === null || from === to ? null : { from, to }, urgent, minScore, maxPremium, destinations, digest, categories };
}

/** Settings as they were stored, which may be from before a field existed. */
export function restore(stored: unknown): Settings {
  const found = { ...DEFAULTS, ...(stored && typeof stored === "object" ? (stored as Partial<Settings>) : {}) };
  return { ...found, categories: found.categories.filter(isCategory) };
}

// ---------- Which news to send, and when ----------

/** What the owner pressed: products followed, offers saved, shops and products muted. */
export interface Marks {
  followed: Set<string>;
  saved: Set<string>;
  muted: Set<string>;
}
export type Decision = { send: "now" } | { send: "later"; at: number } | { send: "no"; because: string };

/** One switch is for all of One Piece, whichever way it comes. */
export const silenced = (event: Pick<Event, "game" | "card">, { categories }: Settings): boolean => (event.game ?? event.card?.game) === ONE_PIECE && !categories.includes("one_piece");

/** `waited` is for news that was held already, so its turn has come unless these are quiet hours. */
export function decide(event: Event, settings: Settings, marks: Marks, now: number, waited = false, radar = false): Decision {
  const no = (because: string): Decision => ({ send: "no", because });
  const { card } = event;
  const shop = card?.supplier?.id ?? event.supplier?.id;
  // A warning about a shop matters also when its offers are muted.
  if (shop && marks.muted.has(shop) && event.category !== "risk") return no("muted");
  // A shop without a good score is never told of, not even when its product is followed.
  if (!vouched(event) && event.category !== "risk") return no("credibility");
  if (!usable(event)) return no("stock");
  const wanted = card && (marks.followed.has(card.product.id) || marks.saved.has(card.id));
  if (!wanted) {
    // A price drop of a sealed case is news for whoever asked for sealed cases only.
    if (silenced(event, settings)) return no("category");
    if (!radar && !about(event).some((c) => isCategory(c) && settings.categories.includes(c))) return no("category");
    if (card && ABOUT_OFFERS.has(event.category)) {
      // What is not known does not pass.
      if (settings.minScore !== null && (card.verification.score ?? -1) < settings.minScore) return no("score");
      if (settings.maxPremium !== null && (card.price.premium ?? Infinity) > settings.maxPremium) return no("premium");
      const direct = ships(card.shipping.israel) === true;
      if (settings.destinations === "direct" && !direct) return no("destination");
      if (settings.destinations === "reach" && !direct && ships(card.shipping.shipmycards) !== true) return no("destination");
    }
  }
  const urgent = event.critical === true;
  if (settings.quiet && covers(settings.quiet, hourIn(now)) && !(settings.urgent && urgent)) return { send: "later", at: nextHour(now, settings.quiet.to) };
  if (urgent || waited || settings.frequency === "instant") return { send: "now" };
  return { send: "later", at: settings.frequency === "hourly" ? nextHour(now, (hourIn(now) + 1) % HOURS) : nextHour(now, settings.digest ?? 8) };
}

export const covers = ({ from, to }: { from: number; to: number }, hour: number): boolean => (from <= to ? from <= hour && hour < to : hour >= from || hour < to);
const clock = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" });
const part = (now: number, type: string): string => clock.formatToParts(now).find((p) => p.type === type)!.value;
export const hourIn = (now: number): number => Number(part(now, "hour"));
export const dayIn = (now: number): string => `${part(now, "year")}-${part(now, "month")}-${part(now, "day")}`;

/** When this hour next begins in Israel. Walks hour by hour, so a change of the clock does no harm. */
export function nextHour(now: number, hour: number): number {
  let at = Math.floor(now / 3_600_000) * 3_600_000;
  do at += 3_600_000;
  while (hourIn(at) !== hour && at - now < 26 * 3_600_000);
  return at;
}
