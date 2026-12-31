/** What the supplier explorer knows about each store, and how it searches, filters, counts and orders them. */
import { accountOf } from "./accounts";
import { priceMove } from "./cards";
import { collections } from "./collections";
import { credibilityOf, recordOf, RULES, unprotected, type Assessment } from "./credibility";
import { EDITIONS, offers, productById, products, suppliers, type Product, type Supplier } from "./data";
import { accepts, destinationsOf, type Place, type PlaceAnswer } from "./destinations";
import { passesChecked } from "./freshness";
import { byDoor, gaps, type DoorWay } from "./door";
import { bestWay } from "./doors";
import { holdOf } from "./held";
import { EDITION_WORDS, kindName, countryWords } from "./labels";
import { messages } from "./messages";
import { deals } from "./mine";
import { byPrice, englishFirst, toLead, type Lead } from "./offers";
import { bands } from "./msrp";
import { estimateOf, known, offerPremium } from "./premiums";
import { research } from "./research";
import { isListed } from "./sites";
import { askedSet, bestStock, byStock, isReleased, setOf, stockOf, STOCKS, type Stock } from "./stock";
import { blocked, bookmarks } from "./store";
import { outOfFive, storeChecked } from "./stores";
import { isGoods, plain, sellsTyped, typedWords } from "./typed";

export const DESTINATION_CHOICES = ["all", "israel", "usa", "europe", "shipmycards", "both", "verify"] as const;
export type Choice = (typeof DESTINATION_CHOICES)[number];

export interface Reviews {
  /** Out of five, each page weighing as much as it has reviews. */
  rating: number;
  count: number;
}
export interface Facts {
  s: Supplier;
  to: Record<Place, PlaceAnswer>;
  trust: Assessment;
  reviews: Reviews | null;
  leads: Lead[];
  /** Those that can be ordered now, as read within the last day. */
  open: Lead[];
  stock: Stock;
  /** What makes the store count as in stock. A pre-order does so only while nothing that is asked for has been released. */
  ready: "in_stock" | "preorder" | null;
  /** The listing whose price stands on the card. */
  low: Lead | null;
  /** Percent above the official price, or above the marked estimate where Bandai published none. */
  premium: number | null;
  /** The best way to the door for one of `low`, with what its sum leaves out. */
  landed: DoorWay | null;
  origins: string[];
  checked: string | null;
}

export function reviewsOf(id: string): Reviews | null {
  const pages = recordOf.get(id)?.reviews ?? [];
  const count = pages.reduce((n, r) => n + r.count, 0);
  return count ? { count, rating: Math.round((pages.reduce((n, r) => n + outOfFive(r) * r.count, 0) / count) * 10) / 10 } : null;
}

/** The lowest score that "In stock" shows. It was the owner's choice. */
export const READY_SCORE = 65;
/** What the list of reliable stores asks for, the same score as the agent's pushes. */
export const RELIABLE_SCORE = 70;
/** How many reliable stores that list the game and have reviews the owner wants to see. The bar is never lowered to get there. */
export const RELIABLE_GOAL = 100;
const scored = (f: Facts, least: number): boolean => f.trust.score !== null && f.trust.score >= least && f.s.status !== "high_risk" && f.s.status !== "blacklisted";
const released = (asked: (p: Product) => boolean): boolean => products.some((p) => asked(p) && isReleased(p));
/** Whether "In stock" also has to count pre-orders, because nothing that is asked for can be on a shelf yet. */
export const onlyPreorders = (params: URLSearchParams): boolean => !released(askedFor(params));

/** Reliable, but nobody has read yet how one pays there. That is neither good news nor bad. */
export const payUnknown = (): Facts[] => suppliers.map(factsOf).filter((f) => scored(f, RELIABLE_SCORE) && !f.s.payments.length && f.s.accepts_paypal === null && !unprotected(f.s));
/** Whether what can still be bought costs no more than "slightly above" the reference. Null when there is no price to compare. */
export const fairPrice = (f: Facts): boolean | null => (f.premium === null ? null : f.premium <= bands().edges[0]);

/** What the listings say. A price that nobody can pay is still shown, but it is not compared with anything. */
function goodsOf(s: Supplier, leads: Lead[], preorders: boolean): Pick<Facts, "leads" | "open" | "low" | "stock" | "ready" | "premium" | "landed"> {
  const low = leads.filter((l) => l.offer.price).toSorted((a, b) => byStock(a, b) || Number(holdOf(a.offer) !== null) - Number(holdOf(b.offer) !== null) || byPrice(a, b))[0] ?? null;
  const buyable = low && stockOf(low.offer) !== "out" && !holdOf(low.offer) ? low : null;
  const measured = buyable && offerPremium(buyable.offer);
  const open = leads.filter((l) => stockOf(l.offer) === "open");
  return {
    leads, open, low, ready: open.some((l) => l.offer.state === "in_stock") ? "in_stock" : preorders && open.length ? "preorder" : null,
    stock: bestStock(leads, s.naruto_listed),
    premium: measured ? (known(measured) ? measured.percent : (estimateOf(measured)?.percent ?? null)) : null,
    landed: buyable && bestWay(buyable.offer),
  };
}

function gather(s: Supplier): Facts {
  return {
    s, ...goodsOf(s, offers.filter((o) => o.supplier === s.id).map((o) => toLead(o)).toSorted((a, b) => englishFirst(a.product, b.product) || byPrice(a, b)), !released(() => true)), to: destinationsOf(s), trust: credibilityOf(s.id), reviews: reviewsOf(s.id),
    origins: [...new Set((s.shipping.origins ?? []).map((o) => o.country))], checked: storeChecked(s),
  };
}

let kept: Map<string, Facts> | null = null;
/** Counting every filter asks the same questions many times, so the answers are kept until this drawing is done. */
export function factsOf(s: Supplier): Facts {
  if (!kept) {
    kept = new Map();
    queueMicrotask(() => { kept = null; });
  }
  let found = kept.get(s.id);
  if (!found) kept.set(s.id, (found = gather(s)));
  return found;
}

function askedFor(params: URLSearchParams, without?: string): (p: Product) => boolean {
  const set = without === "set" ? null : askedSet(params);
  const editions = without === "edition" ? [] : (answers(params).get("edition") ?? []);
  return (p) => (!set || setOf(p) === set) && (!editions.length || editions.includes(p.language));
}

/** Every store, seen only through the set, the edition and the kind of goods that are asked for. */
export function storesFor(params: URLSearchParams, without?: string): Facts[] {
  const set = without === "set" ? null : askedSet(params);
  const editions = without === "edition" ? [] : (answers(params).get("edition") ?? []);
  const wanted = askedFor(params, without);
  const preorders = !released(wanted);
  const words = typedWords(params.get("q")).filter(isGoods);
  return suppliers.map((s) => {
    const f = factsOf(s);
    return !set && !editions.length && !words.length ? f : { ...f, ...goodsOf(s, f.leads.filter((l) => wanted(l.product) && sellsTyped(l.offer, words)), preorders) };
  });
}

export const reaches = (f: Facts, place: Place): "1" | "no" | "unknown" => {
  const a = f.to[place];
  return accepts(a) ? "1" : a.status === "unsupported" ? "no" : "unknown";
};
export const goesTo = (f: Facts, choice: Choice): boolean => {
  switch (choice) {
    case "israel": case "usa": case "europe": case "shipmycards": return reaches(f, choice) === "1";
    case "both": return reaches(f, "israel") === "1" && reaches(f, "shipmycards") === "1";
    case "verify": return reaches(f, "israel") === "unknown" || reaches(f, "usa") === "unknown";
    default: return true;
  }
};

const edition = (f: Facts, language: string): boolean => (f.s.naruto_languages as string[]).includes(language) || f.leads.some((l) => l.product.language === language);
const SELLS: Record<string, (f: Facts) => boolean> = {
  naruto: (f) => f.s.naruto_listed,
  preorder: (f) => f.open.some((l) => l.offer.state === "preorder"),
  boxes: (f) => f.leads.some((l) => l.offer.unit === "booster_box"),
  cases: (f) => f.s.sells_cases === true || f.leads.some((l) => l.offer.unit === "booster_case"),
  decks: (f) => f.leads.some((l) => ["starter_deck", "starter_display", "double_pack"].includes(l.offer.unit)),
  upcoming: (f) => f.leads.some((l) => l.offer.state === "announced" || l.offer.state === "interest_list"),
  later: (f) => !f.s.naruto_listed,
};
const VERIFIED: Record<string, (f: Facts) => boolean> = {
  listed: (f) => isListed(research.sites, f.s.id),
  bandai: (f) => f.s.status === "verified_supplier",
  check: (f) => f.s.status === "needs_verification",
};
const NEGOTIATING = new Set(["contacted", "awaiting_response", "quote_received", "negotiating", "allocation_requested", "ready_for_review"]);
const MINE: Record<string, (f: Facts) => boolean> = {
  saved: (f) => bookmarks.has(f.s.id),
  negotiating: (f) => deals.some((d) => d.supplier === f.s.id && NEGOTIATING.has(d.stage)),
  bought: (f) => deals.some((d) => d.supplier === f.s.id && (d.stage === "delivered" || d.payments.length > 0)),
  blocked: (f) => blocked.has(f.s.id),
};
/** Found within the last day. */
export const isNew = (s: Supplier, now = Date.now()): boolean => s.discovered_at !== null && now - Date.parse(s.discovered_at) < 86_400_000;

export const PRICE_CHOICES = ["below", "25", "50", "100"] as const;
/** Each asks one question of one store. Several answers to one question widen the list, another question narrows it. */
const ASK: Record<string, (f: Facts, value: string) => boolean> = {
  israel: (f, v) => reaches(f, "israel") === v,
  usa: (f, v) => reaches(f, "usa") === v,
  europe: (f, v) => reaches(f, "europe") === v,
  // An old yes about Europe has to be checked again, and so has what it says of one country.
  netherlands: (f) => reaches(f, "europe") === "1" && f.to.europe.netherlands === "yes",
  shipmycards: (f, v) => reaches(f, "shipmycards") === v,
  arizona: (f, v) => reaches(f, "arizona") === v,
  shipcheck: (f) => f.to.israel.status === "verified" || f.to.usa.status === "verified" || f.to.shipmycards.status === "verified",
  origin: (f, v) => (v === "unknown" ? f.origins.length === 0 : f.origins.includes(v)),
  country: (f, v) => f.s.country === v,
  verified: (f, v) => VERIFIED[v]?.(f) ?? true,
  kind: (f, v) => f.s.kind === v,
  place: (f, v) => (v === "store" ? (f.s.premises ?? []).some((p) => p.use === "store") : f.s.website !== null),
  wholesale: (f) => f.s.wholesale === true,
  found: (f) => isNew(f.s),
  trust: (f, v) => (v === "unrated" ? f.trust.score === null : f.trust.score !== null && f.trust.score >= (RULES.bands[v as keyof typeof RULES.bands] ?? 0)),
  rating: (f, v) => f.reviews !== null && f.reviews.rating >= Number(v),
  reviews: (f, v) => f.reviews !== null && f.reviews.count >= Number(v),
  edition: (f, v) => edition(f, v),
  stock: (f, v) => f.stock === v,
  ready: (f) => f.ready !== null && scored(f, READY_SCORE),
  // A store that only takes payments without protection stands in a list of its own.
  reliable: (f, v) => scored(f, RELIABLE_SCORE) && !unprotected(f.s) && (f.reviews !== null) === (v === "1"),
  unprotected: (f) => scored(f, RELIABLE_SCORE) && unprotected(f.s) !== null,
  // A store that lists Naruto may carry a set that nobody has looked for there yet.
  set: (f) => f.s.naruto_listed || f.leads.length > 0,
  sells: (f, v) => SELLS[v]?.(f) ?? true,
  cases: (f) => SELLS.cases!(f),
  premium: (f, v) => f.premium !== null && (v === "below" ? f.premium < 0 : f.premium <= Number(v)),
  max: (f, v) => f.leads.some((l) => stockOf(l.offer) !== "out" && !holdOf(l.offer) && (l.perBox ?? l.converted ?? Infinity) <= Number(v)),
  // A sum with a gap may turn out to be more.
  landed: (f, v) => f.landed !== null && !gaps(f.landed) && f.landed.total <= Number(v),
  drop: (f) => f.leads.some((l) => { const move = priceMove(l.offer); return move !== null && move !== "same" && move.percent < 0; }),
  pay: (f, v) => f.s.payments.some((p) => p.method === v) || (v === "paypal" && f.s.accepts_paypal === true),
  account: (f, v) => (accountOf(f.s.id)?.to_buy ?? "unknown") === v,
  checked: (f, v) => passesChecked(f.checked, v),
  mine: (f, v) => MINE[v]?.(f) ?? true,
  collection: (f, v) => collections().some((c) => c.id === v && c.stores.includes(f.s.id)),
  stores: (f, v) => f.s.id === v,
};
export type Question = keyof typeof ASK;
/** Names that older links and saved lists use. */
const OLD: Record<string, [string, string]> = {
  naruto: ["sells", "naruto"], candidates: ["sells", "later"], wholesale: ["wholesale", "1"], paypal: ["pay", "paypal"], saved: ["mine", "saved"], blocked: ["mine", "blocked"],
};

export function answers(params: URLSearchParams): Map<string, string[]> {
  const found = new Map<string, string[]>();
  const add = (key: string, value: string) => found.set(key, [...(found.get(key) ?? []), value]);
  for (const [key, raw] of params) for (const value of raw.split(",").filter(Boolean)) {
    if (key === "only") { if (OLD[value]) add(...OLD[value]); }
    else if (key in ASK) add(key, value);
  }
  return found;
}

const LANGUAGES = ["en", "he", "ja"].map((l) => new Intl.DisplayNames([l], { type: "region" }));
const both = (key: string): string => ((messages as unknown as Record<string, readonly string[]>)[key] ?? []).join(" ");
const PLACE_WORDS: Record<string, string> = { israel: "israel ישראל イスラエル", usa: "usa united states america ארהב ארצות הברית アメリカ", europe: "europe eu אירופה ヨーロッパ", shipmycards: "shipmycards" };
const texts = new Map<string, string>();
/** Everything a store can be found by, in Hebrew, English and Japanese at once. */
function haystack(f: Facts): string {
  const { s } = f;
  let text = texts.get(s.id);
  if (!text) {
    text = plain([
      s.name, s.city, s.region, countryWords(s.country), ...(s.country ? LANGUAGES.map((l) => l.of(s.country!)) : []), s.website && new URL(s.website).hostname,
      s.kind, kindName(s.kind), both(`kind.${s.kind}`), ...f.origins.flatMap((c) => LANGUAGES.map((l) => l.of(c))),
      ...factsOf(s).leads.flatMap((l) => [l.product.code, l.product.name, l.product.name_ja]),
      ...EDITIONS.filter((l) => edition(factsOf(s), l)).map((l) => EDITION_WORDS[l]),
      ...s.claims.flatMap((c) => [c.text, c.text_he]),
    ].filter(Boolean).join(" "));
    texts.set(s.id, text);
  }
  // Shipping answers change while the page is open, so they are not kept.
  return `${text} ${(["israel", "usa", "europe", "shipmycards"] as const).filter((p) => reaches(f, p) === "1").map((p) => PLACE_WORDS[p]).join(" ")}`;
}

/** `without` leaves one question out, to count what each of its answers would show. */
export function matches(params: URLSearchParams, without?: string): Facts[] {
  const words = typedWords(params.get("q"));
  const asked = [...answers(params)].filter(([key]) => key !== without);
  const showBlocked = (answers(params).get("mine") ?? []).includes("blocked");
  const to = (params.get("to") ?? "all") as Choice;
  return storesFor(params, without).filter((f) =>
    (without === "to" || goesTo(f, to)) && (blocked.has(f.s.id) ? showBlocked : true) &&
    asked.every(([key, values]) => values.some((v) => ASK[key]!(f, v))) &&
    words.every((w) => (isGoods(w) ? f.leads.length > 0 || (w === "case" && f.s.sells_cases === true && !askedSet(params)) || plain(f.s.name).includes(w) : haystack(f).includes(w))));
}
/** How many stores each answer to one question would show, with every other choice kept. */
export function tally(params: URLSearchParams, key: string, values: string[]): Map<string, number> {
  const pool = matches(params, key);
  return new Map(values.map((v) => [v, key === "to" ? pool.filter((f) => goesTo(f, v as Choice)).length : pool.filter((f) => ASK[key]!(f, v)).length]));
}

/** The parts of the default order. They are printed on the page, so it is never a secret. */
export const WEIGHTS = { shipping: 40, trust: 30, products: 20, price: 10 } as const;
const REACH = { verified: 1, policy: 0.85, reverify: 0.5, restricted: 0.3, inquiry: 0.3, login: 0.3, unknown: 0.2, unsupported: 0 } as const;
const GOODS: Record<Stock, number> = { open: 1, lapsed: 0.7, soon: 0.6, unknown: 0.4, out: 0.2, none: 0 };
export function fit(f: Facts, choice: Choice): number {
  const places: Place[] = choice === "usa" || choice === "europe" ? [choice] : choice === "shipmycards" ? ["shipmycards"] : choice === "both" ? ["israel", "shipmycards"] : ["israel"];
  const reach = places.reduce((n, p) => n + REACH[f.to[p].status], 0) / places.length;
  const goods = GOODS[f.stock];
  // A price counts only beside a store that has a score, so a cheap unknown store gains nothing by it.
  const price = f.trust.score === null || f.premium === null ? 0 : f.premium <= 0 ? 1 : f.premium <= 25 ? 0.7 : f.premium <= 50 ? 0.4 : 0;
  return WEIGHTS.shipping * reach + WEIGHTS.trust * ((f.trust.score ?? 0) / 100) + WEIGHTS.products * goods + WEIGHTS.price * price;
}

export const SORTS = ["", "best", "trust", "reviews", "rating", "israel", "usa", "premium", "landed", "price", "checked", "newest", "preorders", "status", "country", "name"] as const;
const STATUS_ORDER = ["verified_supplier", "trusted_candidate", "needs_verification", "high_risk", "blacklisted"];
/** Not known stands between yes and no: it may still turn out to be a yes. */
const ANSWER_ORDER = ["1", "unknown", "no"];
const LAST = Number.POSITIVE_INFINITY;
export function sorted(all: Facts[], sort: string, choice: Choice): Facts[] {
  const byName = (a: Facts, b: Facts) => a.s.name.localeCompare(b.s.name);
  const byScore = (a: Facts, b: Facts) => (b.trust.score ?? -1) - (a.trust.score ?? -1) || STOCKS.indexOf(a.stock) - STOCKS.indexOf(b.stock) || b.trust.coverage - a.trust.coverage || byName(a, b);
  const rise = (of: (f: Facts) => number | null) => (a: Facts, b: Facts) => {
    const [x, y] = [of(a) ?? LAST, of(b) ?? LAST];
    return x === y ? byScore(a, b) : x - y;
  };
  const order: Record<string, (a: Facts, b: Facts) => number> = {
    "": byScore, groups: byScore, trust: byScore, name: byName,
    reviews: rise((f) => (f.reviews ? -f.reviews.count : null)), rating: rise((f) => (f.reviews ? -f.reviews.rating : null)),
    israel: rise((f) => ANSWER_ORDER.indexOf(reaches(f, "israel"))), usa: rise((f) => ANSWER_ORDER.indexOf(reaches(f, "usa"))),
    premium: rise((f) => f.premium), landed: (a, b) => byDoor(a.landed, b.landed) || byScore(a, b), price: rise((f) => f.leads.find((l) => l.perBox !== null && stockOf(l.offer) !== "out" && !holdOf(l.offer))?.perBox ?? null),
    checked: rise((f) => (f.checked ? -Date.parse(f.checked) : null)), newest: rise((f) => (f.s.discovered_at ? -Date.parse(f.s.discovered_at) : null)),
    preorders: rise((f) => -f.open.filter((l) => l.offer.state === "preorder").length),
    status: (a, b) => STATUS_ORDER.indexOf(a.s.status) - STATUS_ORDER.indexOf(b.s.status) || byName(a, b),
    country: (a, b) => (a.s.country ?? "~").localeCompare(b.s.country ?? "~") || byName(a, b),
  };
  const points = new Map(order[sort] ? [] : all.map((f) => [f, fit(f, choice)]));
  // The best match is first of all a store that can be ordered from.
  return all.toSorted(order[sort] ?? ((a, b) => STOCKS.indexOf(a.stock) - STOCKS.indexOf(b.stock) || points.get(b)! - points.get(a)! || byScore(a, b)));
}

export const filterSuppliers = (params: URLSearchParams): Supplier[] =>
  sorted(matches(params), params.get("sort") ?? "", (params.get("to") ?? "all") as Choice).map((f) => f.s);
export const productsNamed = (f: Facts): string[] => [...new Set(f.leads.map((l) => productById.get(l.offer.product)!.code ?? l.product.name))];
