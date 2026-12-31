/** What you ask of a hot opportunity, on top of the checks every one of them must pass. Kept in this browser. */
import type { Opportunity } from "./agent";
import { supplierById, type Language, type Money } from "./data";
import { gaps } from "./door";
import { bestWay } from "./doors";
import { convert } from "./money";
import { load, save } from "./store";
import { mainReview, outOfFive } from "./stores";

/** Null, false or an empty list asks for nothing. */
export interface HotPrefs {
  trust: number | null;
  reviews: number | null;
  rating: number | null;
  /** Percent above Bandai's price: 0 for at or under it. */
  premium: number | null;
  /** For one unit, in shekels. */
  landed: number | null;
  languages: Language[];
  countries: string[];
  units: string[];
  /** Only sellers that ship to Israel themselves. */
  direct: boolean;
  /** Sellers that reach only the US warehouse count too. */
  forwarding: boolean;
  paypal: boolean;
  quantity: number | null;
  sealed: boolean;
  /** Hours since the listing was last read. */
  age: number | null;
}
export const NO_PREFS: HotPrefs = {
  trust: null, reviews: null, rating: null, premium: null, landed: null, languages: [], countries: [], units: [],
  direct: false, forwarding: true, paypal: false, quantity: null, sealed: false, age: null,
};

/** One price you are waiting for. */
export interface Target {
  id: string;
  product: string;
  unit: string;
  price: Money;
}

interface Stored {
  all: Partial<HotPrefs>;
  /** Rules of one product replace the general ones. */
  products: Record<string, Partial<HotPrefs>>;
}
const stored = (): Stored => ({ all: {}, products: {}, ...load<Partial<Stored>>("hotPrefs", {}) });
export const generalPrefs = (): HotPrefs => ({ ...NO_PREFS, ...stored().all });
export const ownPrefs = (product: string): boolean => product in stored().products;
export const productsWithPrefs = (): string[] => Object.keys(stored().products);
export const prefsFor = (product: string): HotPrefs => ({ ...generalPrefs(), ...stored().products[product] });
export function savePrefs(prefs: HotPrefs, product: string | null = null): boolean {
  const now = stored();
  if (product) now.products[product] = prefs;
  else now.all = prefs;
  return save("hotPrefs", now);
}
export function dropPrefs(product: string | null = null): boolean {
  const now = stored();
  if (product) delete now.products[product];
  else now.all = {};
  return save("hotPrefs", now);
}

export const targets = (): Target[] => load<Target[]>("hotTargets", []);
export const putTarget = (target: Target): boolean => save("hotTargets", [...targets().filter((x) => x.id !== target.id), target]);
export const dropTarget = (id: string): boolean => save("hotTargets", targets().filter((x) => x.id !== id));

const HOUR = 3_600_000;
export const minorToMoney = (minor: number | null | undefined, currency: string | null | undefined): Money | null =>
  minor == null || !currency ? null : { amount: minor / (currency === "JPY" || currency === "KRW" ? 1 : 100), currency };
export const priceOf = (item: Pick<Opportunity, "price_minor" | "currency">): Money | null => minorToMoney(item.price_minor, item.currency);

export type PrefId = Exclude<keyof HotPrefs, "forwarding">;
/** False when it breaks a wish, null when nobody knows. An unknown never counts as met. */
export type Wish = { id: PrefId; met: boolean | null };

const atLeast = (value: number | null | undefined, least: number): boolean | null => (value == null ? null : value >= least);

/** Every wish that applies to an opportunity, with its answer. */
export function wishes(item: Opportunity, prefs = prefsFor(item.product), now = Date.now()): Wish[] {
  const found: Wish[] = [];
  const ask = (id: PrefId, met: boolean | null) => void found.push({ id, met });
  /** Over our estimate while Bandai has published no price. */
  const over = item.premium ?? item.prices.estimate_premium;
  const review = item.supplier && supplierById.has(item.supplier) ? mainReview(item.supplier) : undefined;
  if (prefs.trust !== null) ask("trust", atLeast(item.credibility, prefs.trust));
  if (prefs.reviews !== null) ask("reviews", atLeast(review?.count, prefs.reviews));
  if (prefs.rating !== null) ask("rating", atLeast(review && outOfFive(review), prefs.rating));
  if (prefs.premium !== null) ask("premium", over === null ? null : over <= prefs.premium);
  if (prefs.landed !== null) {
    const cost = bestWay({ price: priceOf(item), price_kind: item.price_kind, product: item.product, unit: item.unit, supplier: item.supplier });
    // The known part may already be too much. When it is not, a missing part leaves the question open.
    ask("landed", !cost ? null : cost.total > prefs.landed ? false : gaps(cost) ? null : true);
  }
  if (prefs.languages.length) ask("languages", prefs.languages.includes(item.language));
  if (prefs.countries.length) ask("countries", item.country === null ? null : prefs.countries.includes(item.country));
  if (prefs.units.length) ask("units", item.unit === null ? null : prefs.units.includes(item.unit));
  if (prefs.direct || !prefs.forwarding) {
    const ships = item.ships_to_israel;
    ask("direct", ships === "confirmed" ? true : ships === "no" || ships === "forwarder" ? false : null);
  }
  if (prefs.paypal) ask("paypal", item.paypal);
  if (prefs.quantity !== null) ask("quantity", atLeast(item.quantity, prefs.quantity));
  if (prefs.sealed) ask("sealed", item.unit === null ? null : item.unit === "booster_case");
  if (prefs.age !== null) ask("age", now - Date.parse(item.verified_at) <= prefs.age * HOUR);
  return found;
}
export const fitsPrefs = (item: Opportunity): boolean => wishes(item).every((w) => w.met === true);

/** The target an offer has reached. Null when it has none, costs more, or has no rate to compare by. */
export function reached(item: Opportunity): Target | null {
  const price = priceOf(item);
  if (!price || (item.stage !== "active" && item.stage !== "pending")) return null;
  return targets().find((x) => {
    if (x.product !== item.product || x.unit !== item.unit) return false;
    const asked = convert(price, x.price.currency);
    return asked !== null && asked <= x.price.amount;
  }) ?? null;
}
