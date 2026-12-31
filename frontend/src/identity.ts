/**
 * What a listing really sells: which product, edition and package, and what its price is for.
 *
 * The same rules as backend/ntintel/identity.py, from the same data/recognition.json, tested on the same
 * cases. A price is compared with MSRP only when `comparable` is true.
 */
import ownRules from "../../data/recognition.json";
import { products, supplierById, type Language, type Offer, type Product, type Unit } from "./data";
import { t, type Key } from "./i18n";
import { kindName, languageName } from "./labels";
import type { PriceKind } from "./msrp";

export interface ListingText {
  title: string;
  url?: string | null;
  code?: string | null;
  barcode?: string | null;
  /** What the source states apart from the title. */
  unit?: string | null;
  language?: Language | null;
  price_kind?: PriceKind | null;
  /** The seller's country. It suggests an edition where none is stated. */
  country?: string | null;
  /** Distance of the price from the reference price, when it is known. */
  percent?: number | null;
  /** The one that somebody read the page for. A title with its code or its set need not name the game. */
  product?: string | null;
}
export type Confidence = "certain" | "likely" | "possible" | "none";
export interface Finding {
  id: string;
  value: string | null;
}
export interface Identity {
  product: string | null;
  unit: string | null;
  language: Language | null;
  price_kind: PriceKind;
  confidence: Confidence;
  reasons: Finding[];
  warnings: Finding[];
  /** False when the price may belong to something else, or is not a full price. */
  comparable: boolean;
}

/** The packages of each product, from the smallest. Any other product comes in one form only. */
const CHAINS: Record<string, [string, string, string]> = {
  booster_pack: ["booster_pack", "booster_box", "booster_case"],
  starter_deck: ["starter_deck", "starter_display", "starter_case"],
  double_pack: ["double_pack", "display", "double_case"],
  // A blister has no display of its own: whatever holds many of them is the case.
  blister: ["blister", "blister_case", "blister_case"],
};
/** Kinds whose name says more than a code beside it: a double pack is often listed with NT-01. */
const OWN_NAME = ["double_pack", "blister", "starter_set", "premium", "accessory"];
const UNSAFE = new Set(["unit_mixed", "unit_mismatch", "unit_unclear", "several_units", "packaging_mismatch", "not_genuine", "empty_box", "mystery", "digital", "not_sealed", "product_mismatch"]);
const DOUBTFUL = new Set(["language_unstated", "language_both", "code_and_name", "barcode_conflict"]);
/** Further below the reference than this, a price is often a deposit or one pack. */
const LOW_PERCENT = -40;

const patterns = new Map<string, RegExp>();
function pattern(source: string): RegExp {
  let found = patterns.get(source);
  if (!found) patterns.set(source, (found = new RegExp(source, "giu")));
  found.lastIndex = 0;
  return found;
}
const search = (source: string, text: string): RegExpExecArray | null => pattern(source).exec(text);

const plain = (text: string): string => text.normalize("NFKC").toLowerCase().replace(/[\u2010-\u2015]/g, "-").replace(/\s+/g, " ").trim();

/** The words in an address. Its longest part names the page; others are often numbers. */
function pageName(url: string | null | undefined): string {
  if (!url || !URL.canParse(url)) return "";
  let path = new URL(url).pathname;
  try {
    path = decodeURIComponent(path);
  } catch { /* a broken address is read as it is */ }
  const name = path.split("/").reduce((a, b) => ([...b].length > [...a].length ? b : a), "");
  return plain(name.replace(/\.(html?|php|aspx?)$/, "").replace(/[-_+]/g, " "));
}

/** The title first. The address answers only what the title leaves open. */
class Text {
  readonly places: [string, string];
  constructor(title: string, url: string | null | undefined) {
    this.places = [plain(title), pageName(url)];
  }
  find(source: string): RegExpExecArray | null {
    return search(source, this.places[0]) ?? search(source, this.places[1]);
  }
  all(source: string): RegExpExecArray[] {
    const title = [...this.places[0].matchAll(pattern(source))];
    return title.length ? title : [...this.places[1].matchAll(pattern(source))];
  }
  number(source: string): number | null {
    const found = this.find(source);
    return found ? Number(found.slice(1).find(Boolean)) : null;
  }
}

/** Whether the last digit fits the others, as in every UPC, EAN and JAN. */
export function validBarcode(value: string): boolean {
  if (!/^\d{12,13}$/.test(value)) return false;
  return [...value.padStart(13, "0")].reduce((sum, digit, i) => sum + Number(digit) * (i % 2 ? 3 : 1), 0) % 10 === 0;
}

/** The known packages of a product, from the smallest. `packed` is null where no source states the size. */
export function packaging(product: Product): { kind: string; packed: Unit | null }[] {
  const chain = [...new Set(CHAINS[product.kind] ?? [product.kind])];
  return chain.map((kind) => ({ kind, packed: product.units.find((u) => u.kind === kind) ?? null }));
}

const base = (product: Product): string => product.id.replace(new RegExp(`-${product.language}$`), "");
type Held = { product: Product; unit: string; value: string } | null;

export type Rules = typeof ownRules;

/** Another game is recognised by its own rules among its own products. Without them, the game of this site is meant. */
export function identify(listing: ListingText, catalogue: Product[] = products, rules: Rules = ownRules): Identity {
  const text = new Text(listing.title, listing.url);
  const result: Identity = { product: null, unit: null, language: null, price_kind: "unknown", confidence: "none", reasons: [], warnings: [], comparable: false };
  const { reasons, warnings } = result;
  const reason = (id: string, value: string | null = null) => void reasons.push({ id, value });
  const warn = (id: string, value: string | null = null) => void warnings.push({ id, value });
  const unsafe = () => warnings.some((w) => UNSAFE.has(w.id));

  const other = text.find(rules.other_games);
  if (other) {
    warn("other_game", other[0]);
    return result;
  }

  readOffer();
  const held = byBarcode();
  if (held) reason("barcode", held.value);
  const known = byName();
  if (!known) {
    newProduct();
    return result;
  }
  const product = edition(known.base);
  if (!product) return result;
  result.product = product.id;
  result.language = product.language;
  result.unit = unitOf(product);

  if (!known.strong || warnings.some((w) => DOUBTFUL.has(w.id))) result.confidence = "possible";
  else {
    const sure = reasons.some((r) => r.id === "barcode" || r.id === "code");
    const clear = result.unit && !unsafe() && !reasons.some((r) => r.id === "market");
    result.confidence = sure && clear ? "certain" : "likely";
  }
  result.comparable = result.unit !== null && result.confidence !== "possible"
    && (result.price_kind === "full" || result.price_kind === "unknown") && !unsafe();
  return result;

  function readOffer(): void {
    const stated = listing.price_kind;
    result.price_kind = stated && stated !== "unknown" ? stated
      : ((Object.entries(rules.price_kinds).find(([, source]) => text.find(source))?.[0] ?? "unknown") as PriceKind);
    if (result.price_kind === "deposit" || result.price_kind === "interest") warn(`price_${result.price_kind}`);
    for (const [id, source] of rules.suspicious as [string, string][]) {
      const found = text.find(source);
      if (found) warn(id, found[0]);
    }
    const { percent } = listing;
    if (percent != null && percent <= LOW_PERCENT) warn("price_low", String(Math.round(Math.abs(percent))));
  }

  /** The product and the package that a number on the page belongs to. */
  function byBarcode(): Held {
    const printed = new Map(catalogue.flatMap((p) => (p.barcodes ?? []).map((b): [string, Held] => [b.value.padStart(13, "0"), { product: p, unit: b.unit, value: b.value }])));
    if (listing.barcode) {
      const digits = listing.barcode.replace(/\D/g, "");
      if (!validBarcode(digits)) warn("barcode_invalid", listing.barcode);
      else {
        const found = printed.get(digits.padStart(13, "0"));
        if (found) return found;
        warn("barcode_unknown", digits);
      }
    }
    for (const found of text.all(String.raw`(?<!\d)\d{12,13}(?!\d)`)) {
      const match = printed.get(found[0].padStart(13, "0"));
      if (match) return match;
    }
    return null;
  }

  /** The product without its edition, and whether that rests on more than there being only one. */
  function byName(): { base: string; strong: boolean } | null {
    const spelled = listing.code ? [...plain(listing.code).matchAll(pattern(rules.codes))] : text.all(rules.codes);
    const codes = [...new Set(spelled.map((m) => `${m[1]}-${m[2]}`.toUpperCase()))];
    const byCode = new Map(catalogue.filter((p) => p.code && p.kind !== "blister").map((p) => [p.code!, p]));
    let kind = kindOf();

    const expected = catalogue.find((p) => p.id === listing.product);
    const sets = expected ? (rules.names as [string, string][]).filter(([, source]) => text.find(source)).flatMap(([id]) => [id, `${id}-${expected.kind}`]) : [];
    const meant = expected && ((expected.code && codes.includes(expected.code)) || sets.includes(base(expected)));
    if (!text.find(rules.game) && !meant && !held && !codes.some((c) => c.startsWith(`${rules.own_code}-`))) {
      warn("not_this_game");
      return null;
    }
    for (const code of codes) if (!byCode.has(code)) warn("code_unknown", code);
    const ours = codes.filter((c) => byCode.has(c));
    if (held) {
      if (ours.length && !ours.includes(held.product.code ?? "")) warn("barcode_conflict", ours[0]!);
      return { base: base(held.product), strong: true };
    }
    if (ours.length > 1) {
      warn("several_products", ours.join(", "));
      return null;
    }
    if (ours.length) {
      const [code] = ours as [string];
      // One set has its packs in boxes and its blisters under the same code.
      const product = catalogue.find((p) => p.code === code && p.kind === kind) ?? byCode.get(code)!;
      const agrees = kind === null || kind === product.kind;
      if (!agrees) warn("code_and_name", code);
      if (agrees || !OWN_NAME.includes(kind!)) {
        reason("code", code);
        return { base: base(product), strong: agrees };
      }
    } else if (codes.length) return null; // a product that is not in the catalogue yet
    if (kind === "promo") {
      warn("promo");
      return null;
    }

    for (const product of catalogue) {
      for (const alias of product.aliases ?? []) {
        if (!text.places[0].includes(plain(alias.text))) continue;
        reason("alias", alias.text);
        return { base: base(product), strong: true };
      }
    }
    const sure = kind !== null && OWN_NAME.includes(kind);
    if (kind === null && (text.find(rules.levels.box) || text.find(rules.levels.case))) kind = "booster_pack"; // what shops mean by a plain "Naruto card game box"
    const bases = [...new Set(catalogue.filter((p) => p.kind === kind).map(base))];
    // A set's blisters go by the set's name, with the kind added: op-18-blister.
    let match = (rules.names as [string, string][]).filter(([, source]) => text.find(source)).flatMap(([id]) => [id, `${id}-${kind}`]).filter((id) => bases.includes(id));
    if (match.length > 1) match = match.filter((id) => id !== rules.game_name); // the hero's name is also the name of the game
    if (match.length > 1) {
      warn("several_products", match.map((id) => id.toUpperCase()).join(", "));
      return null;
    }
    if (match.length || bases.length === 1) {
      reason("name");
      return { base: match[0] ?? bases[0]!, strong: match.length > 0 || sure };
    }
    warn("product_unclear");
    return null;
  }

  function edition(id: string): Product | null {
    const editions = new Map(catalogue.filter((p) => base(p) === id).map((p) => [p.language, p]));
    const other = text.find(rules.other_editions);
    if (other) {
      warn("edition_untracked", other[0]);
      return null;
    }
    const said = listing.language ? [listing.language]
      : (Object.entries(rules.language) as [Language, string][]).filter(([, source]) => text.find(source)).map(([name]) => name);
    if (held) {
      if (said.length === 1 && said[0] !== held.product.language) warn("barcode_conflict", said[0]);
      return held.product;
    }
    if (said.length === 1) {
      reason("language", said[0]);
      if (!editions.has(said[0]!)) warn("edition_unknown", said[0]);
      return editions.get(said[0]!) ?? null;
    }
    const any = [...editions.values()];
    if (said.length > 1) {
      warn("language_both");
      return editions.get("en") ?? any[0]!;
    }
    if (any.length === 1) {
      if (!["en", "ja"].includes(any[0]!.language)) warn("language_unstated");
      return any[0]!;
    }
    const { country } = listing;
    // Shops in France and its neighbours sell the French edition and often leave that out.
    const atHome = Object.entries((rules as { home_of?: Record<string, string[]> }).home_of ?? {}).find(([, countries]) => country && countries.includes(country))?.[0] as Language | undefined;
    if (atHome && editions.has(atHome)) {
      warn("language_unstated");
      return editions.get(atHome)!;
    }
    if (editions.has("ja") && search(rules.kana, text.places[0])) {
      reason("language", "ja");
      return editions.get("ja")!;
    }
    // China has an edition of its own, which is not followed here.
    const market = country ? (any.find((p) => p.sold_in?.some((m) => m.countries.includes(country))) ?? (country === "CN" ? null : editions.get("en")!)) : null;
    if (market) {
      reason("market", country);
      return market;
    }
    warn("language_unstated");
    return editions.get(editions.has("ja") && /[\u4e00-\u9fff]/.test(text.places[0]) ? "ja" : "en")!;
  }

  function unitOf(product: Product): string | null {
    const stated = listing.unit ?? null;
    const found = stated && text.find(rules.mixed_levels) ? null : statedPackage(product.kind, product.units);
    if (stated && found && stated !== found) {
      // "Booster pack" is the product's own name, so it does not contradict a box.
      if (found === product.kind) warn("unit_unstated");
      else warn("unit_mismatch", found);
    }
    let unit = stated ?? found;
    if (unit) reason("unit", unit);
    if (held && unit === null && !unsafe()) {
      unit = held.unit;
      reason("unit", unit);
    } else if (held && unit && held.unit !== unit) warn("barcode_other_unit", held.unit);
    if (unit === null && !unsafe()) warn("unit_unstated");
    return unit;
  }

  /** A code in the title settles it, whatever the address says about another product. */
  function kindOf(): string | null {
    const places = search(rules.codes, text.places[0]) ? text.places.slice(0, 1) : text.places;
    const kinds = rules.kinds as [string, string][];
    return places.map((place) => kinds.find(([, source]) => search(source, place))?.[0]).find(Boolean) ?? null;
  }

  /** A code that is not in the catalogue yet still tells a case from a box. */
  function newProduct(): void {
    const code = warnings.find((w) => w.id === "code_unknown")?.value;
    let kind = code ? (rules.code_kinds as Record<string, string>)[code.split("-")[0]!] : undefined;
    // A set that is known, but not yet as a blister: the first case of one must not go unnamed.
    if (warnings.some((w) => w.id === "code_and_name") && kindOf() === "blister") kind = "blister";
    if (kind) result.unit = listing.unit ?? statedPackage(kind, []);
  }

  function statedPackage(kind: string, units: Unit[]): string | null {
    const chain = CHAINS[kind];
    if (!chain) return kind;
    if (text.find(rules.mixed_levels)) {
      warn("unit_mixed");
      return null;
    }
    const [single, box, crate] = chain;
    const size = new Map(units.map((u) => [u.kind, u.quantity]));
    const booster = kind === "booster_pack" || kind === "blister";
    let inside = text.number(booster ? rules.counts.booster_pack : rules.counts.starter_deck);
    if (!booster && !(inside && inside > 1)) inside = text.number(rules.counts.in_display);
    const boxes = text.number(rules.counts.booster_box);
    // The title decides first, and in it the largest package named.
    const level = text.places.flatMap((place) => (["case", "box", "single"] as const).filter((name) => search(rules.levels[name], place)))[0];
    if (level === "case") {
      compareSize(size.get(crate), crate === box ? inside : boxes);
      return crate;
    }
    if (level === "box") {
      if (!booster && !inside && !text.find("display")) {
        warn("unit_unclear"); // shops also call one deck a box
        return null;
      }
      if (boxes && boxes > 1 && boxes !== inside) warn("several_units", String(boxes));
      compareSize(size.get(box), inside);
      return box;
    }
    if (inside && inside > 1) {
      if (inside === size.get(box)) return box;
      warn("several_units", String(inside));
      return single;
    }
    // "Naruto ST-01" alone, or with a barcode, says nothing about one deck or a whole display.
    const named = kind !== "booster_pack" && text.find((rules.kinds as [string, string][]).find(([id]) => id === kind)![1]);
    return level || named ? single : null;
  }

  function compareSize(known: number | undefined, said: number | null): void {
    if (known && said && said > 1 && said !== known) warn("packaging_mismatch", `${said}/${known}`);
  }
}

/** What the shop's own title says against the record. Null when no title was recorded and nothing is known to be left open. */
export function checkOffer(offer: Offer, percent: number | null = null): Identity | null {
  const product = products.find((p) => p.id === offer.product);
  const title = plain(offer.title ?? "");
  const says = Object.values(ownRules.language).some((source) => search(source, title));
  let found: Identity | null = null;
  if (offer.title) {
    // A shop may leave the edition out of its title: the record says how it was read.
    found = identify({ title: offer.title, unit: offer.unit, language: says ? null : (product?.language ?? null), price_kind: offer.price_kind ?? "full", percent, product: offer.product });
    if (found.product !== offer.product) {
      found.warnings.push({ id: "product_mismatch", value: found.product });
      found.comparable = false;
    }
  }
  if (!product) return found;
  // What the page leaves open is no fact, even where somebody had to file it as something.
  const missing = offer.unit_stated === false ? ["unit_unstated"] : [];
  const open = offer.language_stated === false && !says;
  if (open && !soldThere(product, supplierById.get(offer.supplier)?.country ?? null)) missing.push("language_unstated");
  if (missing.length) {
    found ??= { product: product.id, unit: offer.unit, language: product.language, price_kind: offer.price_kind ?? "full", confidence: "none", reasons: [], warnings: [], comparable: false };
    found.warnings.push(...missing.map((id) => ({ id, value: null })));
    found.confidence = "possible";
    found.comparable = false;
  } else if (found?.confidence === "certain" && offer.language_stated === false) found.confidence = "likely";
  return found;
}

/** Whether sources name this edition for the shop's country, or no other can be sold there. */
function soldThere(product: Product, country: string | null): boolean {
  const homes = (ownRules as { home_of?: Record<string, string[]> }).home_of ?? {};
  // Null where it may be sold anywhere.
  const places = (p: Product): string[] | null => {
    const markets = [...(p.sold_in ?? []).map((m) => m.countries), ...(homes[p.language] ? [homes[p.language]!] : [])];
    return markets.length && markets.every((m) => m.length) ? markets.flat() : null;
  };
  if (country && product.sold_in?.some((m) => m.countries.includes(country))) return true;
  return !products.some((p) => base(p) === base(product) && p.id !== product.id && (!country || (places(p)?.includes(country) ?? true)));
}

/** The finding as a sentence, in the language of the site. */
export function findingText({ id, value }: Finding): string {
  const key = `identity.${id}` as Key;
  if (id === "packaging_mismatch" && value) {
    const [said, known] = value.split("/") as [string, string];
    return t(key, { said, known });
  }
  const units = ["unit", "unit_mismatch", "barcode_other_unit"];
  const isLanguage = value === "en" || value === "ja" || value === "fr";
  return t(key, { value: value === null ? "" : units.includes(id) ? kindName(value) : isLanguage ? languageName(value) : value });
}
