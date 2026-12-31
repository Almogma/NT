/** What each kept value must look like. A browser or a backup file may hold anything, and one wrong value must not stop the page. */
export type Check = (value: unknown) => boolean;
type Shape = { list: Check } | { map: Check } | { fields: Record<string, Check> } | { one: Check };

export const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
export const text: Check = (v) => typeof v === "string";
export const number: Check = (v) => typeof v === "number" && Number.isFinite(v);
export const flag: Check = (v) => typeof v === "boolean";
export const code: Check = (v) => typeof v === "string" && /^[A-Z]{3}$/.test(v);
export const moment: Check = (v) => typeof v === "string" && !Number.isNaN(Date.parse(v));
export const among = (...allowed: string[]): Check => (v) => allowed.includes(v as string);
/** An empty date field is kept as "". */
export const day: Check = (v) => v === "" || moment(v);
/** Null, or missing in what an older version of the page kept. */
export const maybe = (check: Check): Check => (v) => v === null || v === undefined || check(v);
export const list = (check: Check): Check => (v) => Array.isArray(v) && v.every(check);
export const map = (check: Check): Check => (v) => isObject(v) && Object.values(v).every(check);
export const has = (fields: Record<string, Check>): Check => (v) => isObject(v) && Object.entries(fields).every(([key, check]) => check(v[key]));

const texts = list(text);
export const money = has({ amount: number, currency: code });
const goods = { product: text, unit: text };

/** A purchase in the calculator. What is missing is filled in when it opens. */
const DRAFT: Record<string, Check> = {
  lines: list(has({ label: text, quantity: number, price: money })), shipping: maybe(money), paymentFeePercent: maybe(number), conversionFeePercent: maybe(number), dutyPercent: maybe(number),
  vatPercent: maybe(number), payOn: day, expectedOn: day, depositPercent: maybe(number), rateShiftPercent: number, shippingOptions: list(has({ name: text, price: money })),
};
const purchase: Check = (v) => isObject(v) && Object.entries(v).every(([key, x]) => DRAFT[key]?.(x) ?? true);

const SHAPES: Record<string, Shape> = {
  blocked: { list: text }, bookmarks: { list: text }, recent: { list: text }, homeHidden: { list: text }, homeAdded: { list: text },
  collections: { list: has({ id: text, name: text, stores: texts, updatedAt: text }) },
  lists: { list: has({ id: text, name: text, page: among("hunter", "opportunities", "suppliers", "feed", "products"), query: text, seen: texts }) },
  letters: { list: has({ name: text, language: among("en", "ja", "de", "fr", "es", "it"), text }) },
  hotTargets: { list: has({ id: text, ...goods, price: money }) },
  changes: { list: has({ kind: text, id: text, seenAt: moment, currency: maybe(code) }) },
  collectionDays: { list: has({ on: moment, value: number, cost: number }) },
  finds: { list: has({ id: text, url: text, seller: text, text, note: text, products: texts, kind: text, unit: maybe(text), quantity: maybe(number), price: maybe(money), deposit: maybe(money), deadline: maybe(day), addedAt: moment }) },
  deals: {
    list: has({
      id: text, supplier: maybe(text), supplierName: text, ...goods, currency: code, stage: text, createdAt: moment, updatedAt: moment, arrivesOn: maybe(day), followUpOn: maybe(day),
      quantity: maybe(number), allocated: maybe(number), unitPrice: maybe(number), deposit: maybe(number), paid: maybe(number), refunded: maybe(number), refundFor: maybe(among("owed", "goodwill")),
      payments: maybe(list(has({ id: text, due: day, amount: maybe(number), paid: flag }))), log: list(has({ at: moment, text })),
    }),
  },
  collection: {
    list: has({
      id: text, form: among("sealed", "single", "graded"), ...goods, language: text, quantity: number, cost: maybe(number), currency: code, boughtOn: maybe(day),
      values: list(has({ id: text, on: day, amount: number, currency: code, basis: text })), sales: list(has({ id: text, on: day, quantity: number, price: number, currency: code, fees: maybe(number) })),
    }),
  },
  notes: { map: text }, layouts: { map: text }, watches: { map: texts }, rateOverrides: { map: number }, scenarios: { map: purchase }, reviewed: { map: has({ verdict: text, at: moment }) },
  follows: { fields: { product: texts, country: texts, channel: texts, opportunity: texts } },
  draft: { fields: DRAFT },
  hotPrefs: { fields: { all: isObject, products: map(isObject) } },
  launch: { fields: { stores: map(texts), budget: texts } },
  routes: { fields: { purpose: text, insured: flag, carrier: maybe(text), storageDays: maybe(number), shops: map(isObject), mine: map(isObject), through: list(isObject) } },
  notify: { one: has({ quiet: maybe(isObject), rules: list(has({ id: text, name: text, enabled: flag, kinds: texts, products: texts, suppliers: texts, countries: texts, languages: texts, units: texts, tiers: maybe(texts), channels: texts, max_price: maybe(money) })) }) },
  agentDraft: { one: maybe(isObject) }, credibilityWeights: { one: maybe(isObject) }, msrpBands: { one: has({ at: number, edges: list(number) }) },
  visits: { one: maybe(has({ previous: maybe(moment), start: moment, last: moment })) },
  snapshot: { one: maybe(has({ offers: map(Array.isArray), suppliers: texts, products: isObject, events: texts })) },
  rates: { one: maybe(has({ ilsPer: map(number), date: text, source: text })) },
  currency: { one: code }, language: { one: maybe(text) }, webPushLine: { one: maybe(text) }, notifyCopied: { one: maybe(text) }, destination: { one: text }, botSettings: { one: text },
  railSlim: { one: flag }, filtersOpen: { one: flag }, msrpCrossRegion: { one: flag },
};
const own = (key: string): Shape | undefined => SHAPES[key.split(".").at(-1)!];

/** What can be used of a kept value: a list without its damaged records. Undefined when nothing can. */
export function usable(key: string, value: unknown): unknown {
  const shape = own(key);
  if (!shape) return value;
  if ("one" in shape) return shape.one(value) ? value : undefined;
  if ("list" in shape) return Array.isArray(value) ? value.filter(shape.list) : undefined;
  if (!isObject(value)) return undefined;
  return Object.fromEntries(Object.entries(value).filter(([field, v]) => ("map" in shape ? shape.map(v) : (shape.fields[field]?.(v) ?? true))));
}
/** Whether nothing in it is damaged. */
export const sound = (key: string, value: unknown): boolean => JSON.stringify(usable(key, value)) === JSON.stringify(value);
/** A file whose record is damaged. `parts` names them. */
export class Damaged extends Error {
  constructor(readonly parts: string[]) {
    super(`Damaged: ${parts.join(", ")}`);
  }
}
/** The name of a kept value, with how many of its records are damaged when only some are. */
export function damageOf(key: string, value: unknown): string | null {
  if (sound(key, value)) return null;
  const left = usable(key, value);
  const [all, good] = [value, left].map((v) => (Array.isArray(v) ? v.length : isObject(v) ? Object.keys(v).length : 0));
  return all && left !== undefined ? `${key} (${all - good!}/${all})` : key;
}
