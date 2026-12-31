/** What the bot can write about. The order is part of the settings code that the site makes: add at the end only. */
import { ONE_PIECE, isBlister } from "./trust";
import type { Event } from "./types";

export const CATEGORIES = {
  super_hot: ["🔥", "Super Hot", "סופר חמה"],
  hot_deal: ["⚡", "Hot deal", "הזדמנות חמה"],
  good_price: ["💎", "Good price at a reliable shop", "מחיר טוב בחנות אמינה"],
  shipmycards_deal: ["📮", "Hot through ShipMyCards", "חמה דרך ShipMyCards"],
  new_product: ["🆕", "New product", "מוצר חדש"],
  new_preorder: ["📝", "New pre-order", "הזמנה מוקדמת חדשה"],
  restock: ["🔄", "Back in stock", "חזר למלאי"],
  price_drop: ["📉", "Price drop", "ירידת מחיר"],
  sealed_case: ["📦", "Sealed case", "קייס סגור"],
  wholesale: ["🏭", "Wholesale", "סיטונאות"],
  new_supplier: ["🏪", "New shop", "חנות חדשה"],
  shipping_update: ["🚚", "Shipping update", "עדכון משלוח"],
  official: ["🏛", "Official announcement", "הודעה רשמית"],
  deadline: ["⏰", "Deadline", "מועד אחרון"],
  risk: ["⚠️", "Risk alert", "אזהרת סיכון"],
  needs_verification: ["🔎", "Needs verification", "דורש אימות"],
  health: ["🩺", "Monitoring status", "מצב הניטור"],
  price_rise: ["📈", "Price rise", "עליית מחיר"],
  sold_out: ["⛔", "Sold out", "אזל"],
  social: ["💬", "Social media post", "פוסט ברשתות"],
  update: ["📰", "Other update", "עדכון אחר"],
  // A bargain or not.
  trusted_offer: ["🛡", "Box or case at a reliable shop", "בוקס או קייס בחנות אמינה"],
  news: ["🗞", "Naruto news", "חדשות נארוטו"],
  one_piece: ["🏴‍☠️", "One Piece: blisters, anniversary set", "וואן פיס: בליסטרים וסט יום השנה"],
  roundup: ["🧭", "Round-up every 3 hours", "סיכום כל 3 שעות"],
} as const satisfies Record<string, readonly [string, string, string]>;

export type Category = keyof typeof CATEGORIES;
export const CATEGORY_IDS = Object.keys(CATEGORIES) as Category[];
export const isCategory = (id: string): id is Category => Object.hasOwn(CATEGORIES, id);

const NEWS = new Set(["update", "social"]);
/** News of One Piece without a card names its offers under it, and the monitoring names only what the owner asked for there: a shop that was found credible, with what is open at it, or a list of what was too much at once. */
const names = ({ card, category, key, also }: Partial<Event>): boolean => !card && Boolean(also?.length) && (category === "new_supplier" || key === "rest");
/**
 * Everything that a piece of news is about: its own category, and what its tags add. The monitoring puts the tag "push" on what
 * the owner should hear of without asking.
 */
export function about(event: Pick<Event, "category" | "tags" | "card" | "game"> & Partial<Pick<Event, "key" | "also">>): string[] {
  const { category, tags = [] } = event;
  // Another game has one switch for all, and only what the owner asked of it passes.
  if ((event.game ?? event.card?.game) === ONE_PIECE) return tags.includes("push") && (event.card ? isBlister(event.card) : names(event)) ? ["one_piece"] : [];
  const all = [category, ...tags];
  if (!tags.includes("push")) return all;
  if (category === "official" || (category === "new_product" && !event.card)) return [...all, "official"];
  if (NEWS.has(category)) return [...all, "news"];
  return ABOUT_OFFERS.has(category) || event.card ? [...all, "trusted_offer"] : all;
}

/** Sorted by what a message says of the offer: the filters for price, score and shipping apply to these. */
export const ABOUT_OFFERS = new Set<string>(["super_hot", "hot_deal", "good_price", "shipmycards_deal", "new_preorder", "restock", "price_drop", "sealed_case", "wholesale", "needs_verification", "price_rise", "sold_out", "trusted_offer", "one_piece"]);

export const MODES = {
  deals: ["super_hot", "hot_deal", "good_price", "shipmycards_deal", "official", "deadline", "new_supplier", "shipping_update", "health", "trusted_offer", "news", "one_piece", "roundup"],
  // Everything that was verified enough. The rest can be added one by one.
  all: ["super_hot", "hot_deal", "good_price", "shipmycards_deal", "new_product", "new_preorder", "restock", "price_drop", "sealed_case", "wholesale", "new_supplier", "shipping_update", "official", "deadline", "risk", "health", "trusted_offer", "news", "one_piece", "roundup"],
  official: ["new_product", "official", "deadline", "health"],
} as const satisfies Record<string, readonly Category[]>;
export type Mode = keyof typeof MODES;
