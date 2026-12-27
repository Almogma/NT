/** What is typed in a search, understood the way it was meant: NT01, NT-01 and "nt 01" are one set, and box, boxes and בוקסים are one thing. */
import type { Offer } from "./data";
import { game } from "./game";
import { EDITION_WORDS, countryWords } from "./labels";
import { messages } from "./messages";
import type { Lead } from "./offers";

/** Every way to write a kind of goods, in both languages. The old Hebrew words for a box and a case are understood too. */
const SAME: Record<string, string> = Object.fromEntries(Object.entries({
  box: "boxes display displays בוקס בוקסים דיספליי דיספליים קופסה קופסאות",
  case: "cases carton cartons קייס קייסים קרטון קרטונים",
  deck: "decks חפיסה חפיסות חפיסת",
  pack: "packs חבילה חבילות חבילת",
  booster: "boosters בוסטר בוסטרים",
  blister: "blisters בליסטר בליסטרים",
}).flatMap(([word, others]) => others.split(" ").map((other) => [other, word])));

const CODE = new RegExp(`(?<![\\p{L}\\p{N}])(${game.codes.join("|").toLowerCase()})[\\s\\-‐-―]*0*(\\d{1,2})(?!\\d)`, "gu");
/** One spelling for a search and for what it is looked for in. */
export const plain = (text: string): string =>
  text.normalize("NFKC").toLowerCase().replace(/["״'׳]/g, "")
    .replace(CODE, (_, letters: string, digits: string) => `${letters}${digits.padStart(2, "0")}`)
    .replace(/[\p{L}\p{N}]+/gu, (word) => SAME[word] ?? word);

const JOINING = new Set(["and", "or", "או"]);
export const typedWords = (text: string | null): string[] => plain(text ?? "").split(/[\s,]+/).filter((word) => word && !JOINING.has(word));

/** These words ask what a listing sells, so they are never looked for in the name of a store alone. */
const GOODS: Record<string, (unit: string) => boolean> = {
  box: (unit) => ["booster_box", "display", "starter_display"].includes(unit),
  case: (unit) => unit.endsWith("_case"),
  deck: (unit) => unit.startsWith("starter_"),
  blister: (unit) => unit.startsWith("blister"),
};
export const isGoods = (word: string): boolean => word in GOODS;
/** Several kinds in one search widen it: "boxes and cases". */
export const sellsTyped = (offer: Pick<Offer, "unit">, words: string[]): boolean => {
  const asked = words.filter(isGoods);
  return !asked.length || asked.some((word) => GOODS[word]!(offer.unit));
};

const both = (key: string): string => ((messages as unknown as Record<string, readonly string[]>)[key] ?? []).join(" ");
/** Whether one listing is what was typed: its set, its kind, its language, its store or the store's country. */
export function leadTyped({ offer, product, supplier }: Lead, words: string[]): boolean {
  if (!sellsTyped(offer, words)) return false;
  const text = plain([
    product.code, product.name, product.name_ja, both(`kind.${offer.unit}`), EDITION_WORDS[product.language],
    supplier.name, supplier.city, countryWords(supplier.country), supplier.website && new URL(supplier.website).hostname,
  ].filter(Boolean).join(" "));
  return words.every((word) => isGoods(word) || text.includes(word));
}
