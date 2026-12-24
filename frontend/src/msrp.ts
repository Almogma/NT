/**
 * Asking prices measured against Bandai's own suggested retail price (MSRP).
 *
 * Nothing here writes text for the screen: results are keys and numbers. A price Bandai has
 * not published is never filled in. The backend twin is backend/ntintel/msrp.py, and both
 * are tested against frontend/src/samples/premium_cases.json.
 */
import estimatesJson from "../../data/estimates.json";
import msrpJson from "../../data/msrp.json";
import { productById, type Language, type Money, type Product, type Source, type Unit } from "./data";
import { convert, rates, type Rates } from "./money";
import { load, save } from "./store";

/** Bandai's sites: /en for the Americas, Europe, Oceania and the Middle East, /jp, and the two for Asia. */
export type Region = "global" | "japan" | "asia";

export interface MsrpRecord {
  product: string;
  unit: string;
  region: Region;
  /** coming_soon: Bandai says a price will follow. not_shown: that site has no price line at all. */
  state: "published" | "coming_soon" | "not_shown";
  price: Money | null;
  /** null when Bandai does not say. */
  tax_included: boolean | null;
  /** The price as printed on Bandai's page. */
  quote: string | null;
  announced_on: string | null;
  /** When this price was first read on Bandai's page. */
  seen_at: string | null;
  source: Source;
  /** Earlier prices, oldest first. */
  history: { price: Money; tax_included: boolean | null; seen_at: string; replaced_at: string; url: string }[];
}

/** A price the scheduled monitoring read on Bandai's page. */
export interface OfficialReading {
  product: string;
  region: Region;
  /** null when the page does not say what the price buys. Such a price is not used. */
  unit: string | null;
  amount_minor: number;
  currency: string;
  tax_included: boolean | null;
  url: string;
  first_seen_at: string;
  checked_at: string;
  /** The prices this one replaced, oldest first. */
  history?: Pick<OfficialReading, "amount_minor" | "currency" | "tax_included" | "url" | "first_seen_at">[];
}

export const msrpRecords = msrpJson as MsrpRecord[];

export const officialPrices = (product: string, records = msrpRecords): MsrpRecord[] =>
  records.filter((r) => r.product === product);

const PER_MAJOR: Record<string, number> = { JPY: 1, KRW: 1 };
const fromMinor = (minor: number, currency: string): number => minor / (PER_MAJOR[currency] ?? 100);
const round = (amount: number, currency: string): number => {
  const per = PER_MAJOR[currency] ?? 100;
  return Math.round(amount * per) / per;
};

/** When the current price took effect, as far as anyone knows. */
const began = (r: MsrpRecord): string | null => r.announced_on ?? r.seen_at;

/** Takes in newer prices from the monitoring. Every price that was replaced stays in the history. */
export function applyOfficialReadings(readings: OfficialReading[], records = msrpRecords): void {
  for (const reading of readings) {
    if (!reading.unit) continue;
    const same = (r: MsrpRecord) => r.product === reading.product && r.region === reading.region;
    // The entry that said "coming soon" becomes the price, whatever unit it was filed under.
    let record = records.find((r) => same(r) && r.unit === reading.unit) ?? records.find((r) => same(r) && !r.price);
    if (record && Date.parse(reading.checked_at) <= Date.parse(record.source.checked_at)) continue;
    if (!record) {
      record = {
        product: reading.product, unit: reading.unit, region: reading.region, state: "coming_soon", price: null, tax_included: null,
        quote: null, announced_on: null, seen_at: null, source: { url: reading.url, checked_at: reading.checked_at, kind: "official_statement" }, history: [],
      };
      records.push(record);
    }
    for (const step of [...(reading.history ?? []), reading]) replacePrice(record, step, reading);
  }
}

function replacePrice(record: MsrpRecord, step: NonNullable<OfficialReading["history"]>[number], reading: OfficialReading): void {
  const price = { amount: fromMinor(step.amount_minor, step.currency), currency: step.currency };
  const source: Source = { url: step.url, checked_at: reading.checked_at, kind: "official_statement" };
  const old = record.price;
  if (old?.amount === price.amount && old.currency === price.currency && record.tax_included === step.tax_included) {
    record.source = source;
    return;
  }
  const since = began(record);
  let from = step.first_seen_at;
  if (old && since) {
    if (Date.parse(from) <= Date.parse(since)) {
      if (step !== reading) return; // Research already knows a newer price.
      from = reading.checked_at; // The latest look at the page disagrees with research, so it wins from then on.
    }
    record.history.push({ price: old, tax_included: record.tax_included, seen_at: since, replaced_at: from, url: record.source.url });
  }
  Object.assign(record, {
    unit: reading.unit, state: "published", price, tax_included: step.tax_included, quote: null, announced_on: null,
    seen_at: from, source,
  });
}

// ---------- Packaging ----------

export interface Size {
  /** How many of the product's smallest item the unit holds, such as packs in a case. */
  count: number;
  /** The packaging records the count rests on. Empty for the smallest item itself. */
  packaging: Unit[];
  /** False when a step in the chain is stated by one source only. */
  confirmed: boolean;
}

/** null when nobody has published how the unit is packed. */
export function sizeOf(unit: string, product: Product): Size | null {
  const size: Size = { count: 1, packaging: [], confirmed: true };
  for (let at = unit; at !== product.kind; ) {
    const step = product.units.find((u) => u.kind === at);
    if (!step || size.packaging.includes(step)) return null;
    size.count *= step.quantity;
    size.packaging.push(step);
    size.confirmed &&= step.status !== "unverified";
    at = step.contains;
  }
  return size;
}

export interface Equivalents {
  per_pack: Money | null;
  per_box: Money | null;
  per_case: Money | null;
}

/** What a price comes to for each size, in its own currency. Unconfirmed packaging gives null. */
export function equivalents(product: Product, unit: string, price: Money): Equivalents {
  const own = sizeOf(unit, product);
  const each = (target: string): Money | null => {
    if (target === unit) return price;
    const size = sizeOf(target, product);
    if (!own?.confirmed || !size?.confirmed) return null;
    return { amount: round((price.amount * size.count) / own.count, price.currency), currency: price.currency };
  };
  return { per_pack: each("booster_pack"), per_box: each("booster_box"), per_case: each("booster_case") };
}

// ---------- The official reference ----------

export interface Reference extends Money {
  /** published: Bandai printed this price for this unit. calculated: worked out from the packaging. */
  basis: "published" | "calculated";
  unit: string;
  region: Region;
  tax_included: boolean | null;
  /** What Bandai published, when the reference is calculated from it. */
  published: { price: Money; unit: string };
  sources: Source[];
  packaging: Unit[];
}

/** Places Bandai serves from its Asia sites. Its events and distributor lists put the rest under /en. */
const ASIA = new Set(["SG", "MY", "PH", "HK", "TW", "MO", "TH", "ID", "VN", "KR"]);
export const regionOf = (country: string): Region => (country === "JP" ? "japan" : ASIA.has(country) ? "asia" : "global");
export const homeRegion = (language: Language): Region => (language === "ja" ? "japan" : "global");

interface Dated {
  price: Money;
  tax_included: boolean | null;
}
function inForce(record: MsrpRecord, at: string | null): Dated | null {
  if (at === null) return record.price && { price: record.price, tax_included: record.tax_included };
  const time = Date.parse(at);
  const old = record.history.find((h) => Date.parse(h.seen_at) <= time && time < Date.parse(h.replaced_at));
  if (old) return old;
  const since = began(record);
  return record.price && since && Date.parse(since) <= time ? { price: record.price, tax_included: record.tax_included } : null;
}

interface Lookup {
  records?: MsrpRecord[];
  /** The price in force at this time. Without it, the current one. */
  at?: string | null;
}

/** The official price of a unit in one region, or null. Another region's price is never passed off as this one's. */
export function reference(product: Product, unit: string, region = homeRegion(product.language), { records = msrpRecords, at = null }: Lookup = {}): Reference | null {
  const priced = officialPrices(product.id, records)
    .filter((r) => r.region === region)
    .flatMap((record) => {
      const dated = inForce(record, at);
      return dated ? [{ record, ...dated }] : [];
    });
  const make = (from: (typeof priced)[number], amount: number, packaging: Unit[]): Reference => ({
    amount,
    currency: from.price.currency,
    basis: from.record.unit === unit ? "published" : "calculated",
    unit,
    region,
    tax_included: from.tax_included,
    published: { price: from.price, unit: from.record.unit },
    sources: [from.record.source],
    packaging,
  });
  const exact = priced.find((p) => p.record.unit === unit);
  if (exact) return make(exact, exact.price.amount, []);
  const target = sizeOf(unit, product);
  if (!target?.confirmed) return null;
  for (const from of priced) {
    const size = sizeOf(from.record.unit, product);
    if (!size?.confirmed) continue;
    const amount = round((from.price.amount * target.count) / size.count, from.price.currency);
    return make(from, amount, [...new Set([...target.packaging, ...size.packaging])]);
  }
  return null;
}

export interface MsrpStep {
  /** null on the first step: older asking prices are measured against the first price Bandai gave. */
  from: string | null;
  reference: Reference;
}

/** When Bandai first gave a price in a region, as far as anyone knows. */
export const officialSince = (product: Product, region: Region, records = msrpRecords): string | null =>
  officialPrices(product.id, records).filter((r) => r.region === region).flatMap((r) => [...r.history.map((h) => h.seen_at), began(r)]).filter((at) => at !== null)
    .toSorted((a, b) => Date.parse(a) - Date.parse(b))[0] ?? null;

/** Every official price a unit has had in one region, oldest first. */
export function msrpSteps(product: Product, unit: string, region = homeRegion(product.language), records = msrpRecords): MsrpStep[] {
  const times = officialPrices(product.id, records)
    .filter((r) => r.region === region)
    .flatMap((r) => [...r.history.map((h) => h.seen_at), began(r)])
    .filter((at) => at !== null)
    .toSorted((a, b) => Date.parse(a) - Date.parse(b));
  const steps: MsrpStep[] = [];
  for (const at of times) {
    const now = reference(product, unit, region, { records, at });
    const last = steps.at(-1)?.reference;
    if (!now || (last && last.amount === now.amount && last.currency === now.currency && last.tax_included === now.tax_included)) continue;
    steps.push({ from: steps.length ? at : null, reference: now });
  }
  return steps;
}

// ---------- Bands ----------

export const BAND_IDS = ["below", "at", "light", "medium", "high", "very_high", "extreme"] as const;
export type Band = (typeof BAND_IDS)[number] | "unavailable";

export interface Bands {
  /** Within this many percent of MSRP, either way, counts as "at MSRP". It absorbs rounding. */
  at: number;
  /** Upper edges of light, medium, high and very_high, in percent above MSRP. An edge belongs to the lower band. */
  edges: [number, number, number, number];
}
export const BANDS: Bands = { at: 0.5, edges: [25, 50, 100, 200] };

export const validBands = ({ at, edges }: Bands): boolean =>
  Number.isFinite(at) && at >= 0 && edges.length === 4 && edges.every((edge, i) => Number.isFinite(edge) && edge > (edges[i - 1] ?? at));

/** The owner's own edges, or the defaults when none are saved or the saved ones make no sense. */
export function bands(): Bands {
  const saved = load<Bands>("msrpBands", BANDS);
  try {
    return validBands(saved) ? saved : BANDS;
  } catch {
    return BANDS;
  }
}
export const saveBands = (next: Bands): boolean => validBands(next) && save("msrpBands", next);

export function classify(percent: number | null, { at, edges } = bands()): Band {
  if (percent === null) return "unavailable";
  if (percent < -at) return "below";
  if (percent <= at) return "at";
  const index = edges.findIndex((edge) => percent <= edge);
  return BAND_IDS[index < 0 ? 6 : index + 2]!;
}

// ---------- The premium ----------

/** A listing, a post or a quote. */
export interface OfferLike {
  product: string;
  unit: string | null;
  price: Money | null;
  /** Where the seller is, which picks the region. */
  country: string | null;
  /** Whether the seller's price includes sales tax. Leave out when the page does not say. */
  tax_included?: boolean | null;
  /** What the price buys. A deposit or a figure on an interest list is never measured. Leave out for a full price. */
  price_kind?: PriceKind;
}
export type PriceKind = "full" | "deposit" | "interest" | "unknown";
const isPrice = (offer: OfferLike): boolean => offer.price_kind !== "deposit" && offer.price_kind !== "interest";

export type Reason =
  | "not_full_price"
  | "no_price"
  | "unknown_product"
  | "unknown_unit"
  | "msrp_unpublished"
  | "packaging_unconfirmed"
  | "other_region_only"
  | "no_rate";

export interface Premium {
  band: Exclude<Band, "unavailable">;
  percent: number;
  multiplier: number;
  /** Seller's price less MSRP. */
  difference: { offer: Money; msrp: Money };
  /** The MSRP this was measured against, in the seller's currency. An estimate when the currencies differ. */
  msrp: Money;
  reference: Reference;
  /** The reference is not the official price where the seller is. null when the seller's country is unknown. */
  cross_region: boolean | null;
  /** One price has sales tax in it and the other does not. null when either page does not say. */
  tax_mismatch: boolean | null;
  /** Japan's sales tax was taken off the MSRP to match a seller who quotes without tax. */
  tax_adjusted: boolean;
  /** Date of the exchange rate, or null when none was needed. */
  rate_date: string | null;
}
export interface NoPremium {
  band: "unavailable";
  reason: Reason;
}

export interface Options extends Lookup {
  rates?: Rates | null;
  bands?: Bands;
  /** Measure against another region's price when the seller's own region has none. */
  crossRegion?: boolean;
}

/** Japan's standard consumption tax, which Bandai's yen prices state they include. */
const JAPAN_TAX = 10;
const no = (reason: Reason): NoPremium => ({ band: "unavailable", reason });
/** Settles floating point, so that exactly 25% stays 25%. */
const tidy = (value: number): number => Math.round(value * 1e4) / 1e4;

export function premium(offer: OfferLike, options: Options = {}): Premium | NoPremium {
  const { crossRegion = true } = options;
  const table = options.rates === undefined ? rates() : options.rates;
  const product = productById.get(offer.product);
  if (!offer.price) return no("no_price");
  if (!isPrice(offer)) return no("not_full_price");
  if (!product) return no("unknown_product");
  if (!offer.unit) return no("unknown_unit");
  const unit = offer.unit;

  // A Japanese edition has one official price wherever it is sold: Japan's.
  const home = homeRegion(product.language);
  const local = offer.country ? regionOf(offer.country) : null;
  const first = product.language === "ja" ? home : (local ?? home);
  const others = (["global", "asia", "japan"] as const).filter((r) => r !== first);
  let found = reference(product, unit, first, options);
  if (!found) {
    const elsewhere = others.map((r) => reference(product, unit, r, options)).find((r) => r !== null) ?? null;
    if (!elsewhere) {
      const anyPrice = officialPrices(product.id, options.records).some((r) => inForce(r, options.at ?? null));
      return no(anyPrice ? "packaging_unconfirmed" : "msrp_unpublished");
    }
    if (!crossRegion) return no("other_region_only");
    found = elsewhere;
  }

  const over = distance({ ...offer, price: offer.price }, found, options, table);
  if (!over) return no("no_rate");
  const { reference: msrp, ...rest } = over;
  return { ...rest, difference: { offer: over.difference.offer, msrp: over.difference.reference }, msrp, reference: found };
}

interface Distance extends Pick<Premium, "band" | "percent" | "multiplier" | "cross_region" | "tax_mismatch" | "tax_adjusted" | "rate_date"> {
  difference: { offer: Money; reference: Money };
  /** The reference in the seller's currency. */
  reference: Money;
}

/** How far a price is from a reference. null without an exchange rate. */
function distance(
  offer: OfferLike & { price: Money },
  found: Money & { region: Region; tax_included: boolean | null },
  options: Options,
  table: Rates | null,
): Distance | null {
  const local = offer.country ? regionOf(offer.country) : null;
  const adjust = offer.tax_included === false && found.tax_included === true && found.region === "japan";
  const official: Money = {
    amount: adjust ? round(found.amount / (1 + JAPAN_TAX / 100), found.currency) : found.amount,
    currency: found.currency,
  };
  const msrp = convert(official, offer.price.currency, table);
  const asked = convert(offer.price, official.currency, table);
  if (msrp === null || asked === null) return null;
  const multiplier = offer.price.amount / msrp;
  const percent = tidy((multiplier - 1) * 100);
  const taxes = [offer.tax_included ?? null, found.tax_included];
  return {
    band: classify(percent, options.bands ?? bands()) as Premium["band"],
    percent,
    multiplier: tidy(multiplier),
    difference: {
      offer: { amount: round(offer.price.amount - msrp, offer.price.currency), currency: offer.price.currency },
      reference: { amount: round(asked - official.amount, official.currency), currency: official.currency },
    },
    reference: { amount: round(msrp, offer.price.currency), currency: offer.price.currency },
    cross_region: local && local !== found.region,
    tax_mismatch: taxes.includes(null) ? null : !adjust && taxes[0] !== taxes[1],
    tax_adjusted: adjust,
    rate_date: offer.price.currency === official.currency ? null : (table?.date ?? null),
  };
}

// ---------- The estimate that stands in until Bandai publishes a price ----------

/** Another Bandai game's launch price with the owner's markup. Kept apart from every official price. */
export interface EstimateRecord {
  id: string;
  products: string[];
  unit: string;
  region: Region;
  markup_percent: number;
  based_on: {
    name: string;
    code: string;
    released_on: string;
    price: Money;
    tax_included: boolean | null;
    quote: string;
    source: Source;
    confirmed_by: Source[];
    units: Unit[];
    note: string | null;
  };
}
export const estimateRecords = estimatesJson as EstimateRecord[];

export interface Estimate extends Money {
  kind: "estimate";
  unit: string;
  region: Region;
  tax_included: boolean | null;
  /** What it rests on, for the page to show. */
  record: EstimateRecord;
  /** Naruto packaging the box or case was worked out from. */
  packaging: Unit[];
}

/** null once Bandai publishes any price for the product, or when the packaging is not confirmed. */
export function estimate(product: Product, unit: string, records = msrpRecords, estimates = estimateRecords): Estimate | null {
  const record = estimates.find((e) => e.products.includes(product.id));
  if (!record || officialPrices(product.id, records).some((r) => r.price)) return null;
  const size = sizeOf(unit, product);
  if (!size?.confirmed) return null;
  const { price, tax_included } = record.based_on;
  return {
    kind: "estimate",
    amount: round((price.amount * (100 + record.markup_percent) * size.count) / 100, price.currency),
    currency: price.currency,
    unit,
    region: record.region,
    tax_included,
    record,
    packaging: size.packaging,
  };
}

/** Like Premium, but with no `msrp` and no `reference`, so it cannot be shown as a distance from an official price. */
export interface EstimatedPremium extends Omit<Distance, "reference" | "difference"> {
  estimate: Estimate;
  /** The estimate in the seller's currency. */
  converted: Money;
  difference: { offer: Money; estimate: Money };
}

export function estimatedPremium(offer: OfferLike, options: Options = {}): EstimatedPremium | null {
  const product = productById.get(offer.product);
  const found = product && offer.unit ? estimate(product, offer.unit, options.records) : null;
  if (!found || !offer.price || !isPrice(offer)) return null;
  const over = distance({ ...offer, price: offer.price }, found, options, options.rates === undefined ? rates() : options.rates);
  if (!over) return null;
  const { reference: converted, difference, ...rest } = over;
  return { ...rest, estimate: found, converted, difference: { offer: difference.offer, estimate: difference.reference } };
}

export type Badge =
  | { key: "below" | "above"; percent: number }
  | { key: "multiple"; times: number }
  | { key: "at" | "unverified" };

/** What the badge says: "15% below", "at", "+25%", and above +200% a multiple such as "3.5x". */
export function badge(result: Pick<Premium, "band" | "percent" | "multiplier"> | NoPremium): Badge {
  if (result.band === "unavailable") return { key: "unverified" };
  if (result.band === "at") return { key: "at" };
  // Small steps keep a decimal, so that a price just past "at MSRP" never reads as 0%.
  const size = Math.abs(result.percent);
  const percent = size < 1 ? Math.round(size * 10) / 10 : Math.round(size);
  if (result.band === "below") return { key: "below", percent };
  return result.percent > 200 ? { key: "multiple", times: Math.round(result.multiplier * 10) / 10 } : { key: "above", percent };
}

/** For filters and alerts. Under the limit passes; a limit of 0 means at MSRP or below. No premium never passes. */
export function withinPremium(percent: number | null, limit: number, at = bands().at): boolean {
  if (percent === null) return false;
  return percent < limit || (limit === 0 && percent <= at);
}

/** Sorts the lowest premium first and listings without one last. */
export function byPremium(a: Premium | NoPremium, b: Premium | NoPremium): number {
  const value = (p: Premium | NoPremium) => (p.band === "unavailable" ? Infinity : p.percent);
  return value(a) === value(b) ? 0 : value(a) - value(b);
}

// ---------- History and market. These are asking prices, never completed sales. ----------

export interface PricePoint {
  at: string;
  price_minor: number | null;
  currency: string | null;
}
export interface PremiumPoint {
  at: string;
  /** What the seller asked, in the seller's currency. null while no price was shown. */
  price: Money | null;
  /** The same in the chart's currency. */
  amount: number | null;
  percent: number | null;
}
export interface PremiumHistory {
  currency: string;
  points: PremiumPoint[];
  /** The latest MSRP. null when there is no official price. */
  msrp: number | null;
  /** The MSRP line, one entry for each official price. The first has no date and holds from the start. */
  msrp_line: { from: string | null; amount: number }[];
  lowest: number | null;
  highest: number | null;
  /** Weighted by how long each price stood, up to `until`. */
  average: number | null;
  average_percent: number | null;
}

/**
 * One listing's price over time against the official price: a single one, or every step from
 * msrpSteps(). With steps, each moment is measured against the price then in force, and a new
 * official price adds a point even though the seller did nothing. Old prices are converted at
 * today's rate, so a line never moves because of the currency.
 */
export function premiumHistory(
  points: PricePoint[],
  official: Money | MsrpStep[] | null,
  { currency, until = new Date().toISOString(), table = rates() }: { currency?: string; until?: string; table?: Rates | null } = {},
): PremiumHistory {
  const steps = Array.isArray(official)
    ? official.map(({ from, reference: r }) => ({ from, price: r as Money }))
    : official ? [{ from: null, price: official }] : [];
  const shown = currency ?? steps.at(-1)?.price.currency ?? points.find((p) => p.currency)?.currency ?? "ILS";
  const line = steps.flatMap(({ from, price }) => {
    const amount = convert(price, shown, table);
    return amount === null ? [] : [{ from, amount }];
  });
  const msrp = line.at(-1)?.amount ?? null;
  const msrpAt = (at: string) => line.findLast((s) => s.from === null || Date.parse(s.from) <= Date.parse(at))?.amount ?? null;
  const sorted = points.toSorted((a, b) => Date.parse(a.at) - Date.parse(b.at));
  for (const { from } of line) {
    const standing = from && sorted.findLast((p) => Date.parse(p.at) <= Date.parse(from));
    if (standing && standing.at !== from) sorted.push({ ...standing, at: from });
  }
  sorted.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const out = sorted.map(({ at, price_minor, currency: code }): PremiumPoint => {
    const price = price_minor && code ? { amount: fromMinor(price_minor, code), currency: code } : null;
    const amount = price && convert(price, shown, table);
    const against = msrpAt(at);
    return { at, price, amount, percent: amount !== null && against ? tidy((amount / against - 1) * 100) : null };
  });
  const known = out.flatMap((p, i) => {
    if (p.amount === null) return [];
    const ends = Date.parse(out[i + 1]?.at ?? until);
    return [{ amount: p.amount, percent: p.percent, time: Math.max(0, ends - Date.parse(p.at)) }];
  });
  const time = known.reduce((sum, k) => sum + k.time, 0);
  const weigh = (values: number[]) => (time ? values.reduce((sum, v, i) => sum + v * known[i]!.time, 0) / time : mean(values));
  const average = known.length ? weigh(known.map((k) => k.amount)) : null;
  const percents = known.flatMap((k) => (k.percent === null ? [] : [k.percent]));
  // Either every price was measured or none was: the first official price holds from the start.
  const averagePercent = percents.length ? weigh(percents) : null;
  return {
    currency: shown,
    points: out,
    msrp,
    msrp_line: line,
    lowest: known.length ? Math.min(...known.map((k) => k.amount)) : null,
    highest: known.length ? Math.max(...known.map((k) => k.amount)) : null,
    average,
    average_percent: averagePercent === null ? null : tidy(averagePercent),
  };
}

const mean = (values: number[]): number | null => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);

export interface SellerOffer extends OfferLike {
  /** Tells sellers apart, so that one with many listings counts once. */
  seller: string;
}
export interface Standing<T> {
  offer: T;
  /** The asking price for one `unit`, in the chosen currency. */
  amount: number;
  premium: Premium | NoPremium;
}
export interface Summary {
  sellers: number;
  average: number | null;
  average_percent: number | null;
}
export interface Market<T> extends Summary {
  /** Cheapest first, one for each seller. */
  sellers_by_price: Standing<T>[];
  lowest: Standing<T> | null;
  highest: Standing<T> | null;
  by_country: (Summary & { country: string | null })[];
}

const summary = (all: Standing<unknown>[]): Summary => ({
  sellers: all.length,
  average: mean(all.map((s) => s.amount)),
  average_percent: mean(all.flatMap(({ premium: p }) => (p.band === "unavailable" ? [] : [p.percent]))),
});

/** Asking prices for one product, brought to one unit such as a box. Pass only the listings that should count. */
export function market<T extends SellerOffer>(offers: T[], product: Product, unit: string, currency: string, options: Options = {}): Market<T> {
  const table = options.rates === undefined ? rates() : options.rates;
  const target = sizeOf(unit, product);
  const best = new Map<string, Standing<T>>();
  for (const offer of offers) {
    if (offer.product !== product.id || !offer.price || !offer.unit) continue;
    const size = sizeOf(offer.unit, product);
    if (offer.unit !== unit && !(size?.confirmed && target?.confirmed)) continue;
    const share = offer.unit === unit ? 1 : target!.count / size!.count;
    const converted = convert(offer.price, currency, table);
    if (converted === null) continue;
    const standing = { offer, amount: converted * share, premium: premium(offer, options) };
    const other = best.get(offer.seller);
    if (!other || standing.amount < other.amount) best.set(offer.seller, standing);
  }
  const all = [...best.values()].toSorted((a, b) => a.amount - b.amount);
  return {
    ...summary(all),
    sellers_by_price: all,
    lowest: all[0] ?? null,
    highest: all.at(-1) ?? null,
    by_country: [...Map.groupBy(all, (s) => s.offer.country)]
      .map(([country, group]) => ({ country, ...summary(group) }))
      .toSorted((a, b) => (a.average_percent ?? a.average ?? 0) - (b.average_percent ?? b.average ?? 0)),
  };
}

/** Average premium of the English and the Japanese editions, across every product with an official price. */
export function premiumByLanguage(offers: OfferLike[], options: Options = {}): Record<"en" | "ja", { listings: number; average_percent: number | null }> {
  const of = (language: Language) => {
    const found = offers
      .filter((o) => productById.get(o.product)?.language === language)
      .flatMap((o) => {
        const p = premium(o, options);
        return p.band === "unavailable" ? [] : [p.percent];
      });
    return { listings: found.length, average_percent: mean(found) };
  };
  return { en: of("en"), ja: of("ja") };
}
