import translations from "../../data/he.json";
import { game } from "./game";
import { mainProduct, productById } from "./data";
import { messages, type Key } from "./messages";
import { load, save } from "./store";

export type { Key };
export const LANGS = { en: "English", he: "עברית" } as const;
export type Lang = keyof typeof LANGS;
/** Keys that come as `x.one` and `x.other`, picked by a number. Hebrew may add `x.two`. */
export type CountKey = Key extends infer K ? (K extends `${infer Base}.other` ? Base : never) : never;
type Vars = Record<string, string | number>;

const table: Record<string, readonly [string, string]> = messages;
const stored = load<string | null>("language", null);
let current: Lang = stored === "en" || stored === "he" ? stored : navigator.language.startsWith("he") ? "he" : "en";

export const lang = (): Lang => current;
export const locale = (): string => (current === "he" ? "he-IL" : "en-GB");

export function applyLang(): void {
  document.documentElement.lang = current;
  document.documentElement.dir = current === "he" ? "rtl" : "ltr";
}

export function setLang(next: Lang): boolean {
  current = next;
  applyLang();
  return save("language", next);
}

const find = (key: string): string | undefined => table[key]?.[current === "he" ? 1 : 0];
/** Texts may name the game and the set to look for first, so one text serves every game. */
const ofGame = (name: string): string | undefined =>
  name === "game" ? pick(game.name) : name === "official" ? game.official_name : name === "code" ? (productById.get(mainProduct)?.code ?? pick(game.name)) : undefined;
const fill = (text: string, vars: Vars): string => text.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? ofGame(name) ?? ""));

export const t = (key: Key, vars: Vars = {}): string => fill(find(key)!, vars);

export function tn(key: CountKey, n: number, vars: Vars = {}): string {
  const form = new Intl.PluralRules(locale()).select(n);
  return fill(find(`${key}.${form}`) ?? find(`${key}.other`)!, { n: formatNumber(n), ...vars });
}

/** A label for a value found in the data. A value nobody has named yet shows as it is, so new data never breaks a page. */
export const term = (group: string, value: string): string => find(`${group}.${value}`) ?? value.replaceAll("_", " ");

/** Text that came with the research, in the reader's language when a translation exists. */
export const tr = (text: string): string =>
  current === "he" ? ((translations as Record<string, string>)[text] ?? text) : text;

/** The same for records that carry their own Hebrew. */
export const own = (record: { text: string; text_he?: string | null }): string =>
  current === "he" ? (record.text_he ?? tr(record.text)) : record.text;

export const pick = (text: { en: string; he: string }): string => text[current] || text.en;

export const formatNumber = (n: number): string => new Intl.NumberFormat(locale()).format(n);

/** "a, b and c" in the reader's language. */
export const list = (items: string[]): string => new Intl.ListFormat(locale(), { type: "conjunction" }).format(items);
