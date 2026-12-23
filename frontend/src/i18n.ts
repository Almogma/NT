import translations from "../../data/he.json";
import { en } from "./locales/en";
import { he } from "./locales/he";
import { load, save } from "./store";

export type Lang = "en" | "he";
export type Key = keyof typeof en;
/** Keys that come as `x.one` and `x.other`, picked by a number. */
export type CountKey = Key extends infer K ? (K extends `${infer Base}.other` ? Base : never) : never;
type Vars = Record<string, string | number>;

const dictionaries: Record<Lang, Record<string, string>> = { en, he };

let current: Lang = load<Lang | null>("language", null) ?? (navigator.language.startsWith("he") ? "he" : "en");
if (!(current in dictionaries)) current = "en";

export const lang = (): Lang => current;
export const locale = (): string => (current === "he" ? "he-IL" : "en-GB");
export const isRtl = (): boolean => current === "he";

export function setLang(next: Lang): boolean {
  current = next;
  applyLang();
  return save("language", next);
}

export function applyLang(): void {
  document.documentElement.lang = current;
  document.documentElement.dir = isRtl() ? "rtl" : "ltr";
}

const fill = (text: string, vars: Vars): string => text.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? ""));

export function t(key: Key, vars: Vars = {}): string {
  return fill(dictionaries[current][key] ?? en[key], vars);
}

/** Hebrew has its own form for two, so the dictionary may hold `.two` as well. */
export function tn(key: CountKey, n: number, vars: Vars = {}): string {
  const table = dictionaries[current];
  const form = new Intl.PluralRules(locale()).select(n);
  const text = table[`${key}.${form}`] ?? table[`${key}.other`]!;
  return fill(text, { n: formatNumber(n), ...vars });
}

/** A term whose key is built from data. Unknown values show as they are, so new data never breaks a page. */
export const term = (group: string, value: string): string => dictionaries[current][`${group}.${value}`] ?? value.replaceAll("_", " ");

/** Text that came with the research, in the reader's language when a translation exists. */
export function tr(text: string): string {
  return current === "he" ? ((translations as Record<string, string>)[text] ?? text) : text;
}

/** The same for records that carry their own Hebrew. */
export const own = (record: { text: string; text_he?: string | null }): string =>
  current === "he" ? (record.text_he ?? tr(record.text)) : record.text;

export const pick = (text: { en: string; he: string }): string => text[current] || text.en;

export const formatNumber = (n: number): string => new Intl.NumberFormat(locale()).format(n);
