/** What the bot can write about. The order is part of the settings code that the site makes: add at the end only. */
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
  // A box or a case at a shop with a good score, a bargain or not.
  trusted_offer: ["🛡", "Box or case at a reliable shop", "בוקס או קייס בחנות אמינה"],
} as const satisfies Record<string, readonly [string, string, string]>;

export type Category = keyof typeof CATEGORIES;
export const CATEGORY_IDS = Object.keys(CATEGORIES) as Category[];
export const isCategory = (id: string): id is Category => Object.hasOwn(CATEGORIES, id);

/**
 * Everything that a piece of news is about: its own category, and what its tags add. The monitoring puts the tag "push" on what
 * the owner should hear of without asking: a box or a case at a reliable shop that can be bought, and official news that matters.
 */
export function about({ category, tags = [] }: Pick<Event, "category" | "tags">): string[] {
  const more = tags.includes("push") ? [category === "official" || category === "new_product" ? "official" : "trusted_offer"] : [];
  return [category, ...tags, ...more];
}

/** Sorted by what a message says of the offer: the filters for price, score and shipping apply to these. */
export const ABOUT_OFFERS = new Set<string>(["super_hot", "hot_deal", "good_price", "shipmycards_deal", "new_preorder", "restock", "price_drop", "sealed_case", "wholesale", "needs_verification", "price_rise", "sold_out", "trusted_offer"]);

export const MODES = {
  deals: ["super_hot", "hot_deal", "good_price", "shipmycards_deal", "official", "health", "trusted_offer"],
  // Everything that was verified enough. The rest can be added one by one.
  all: ["super_hot", "hot_deal", "good_price", "shipmycards_deal", "new_product", "new_preorder", "restock", "price_drop", "sealed_case", "wholesale", "new_supplier", "shipping_update", "official", "deadline", "risk", "health", "trusted_offer"],
  official: ["new_product", "official", "deadline", "health"],
} as const satisfies Record<string, readonly Category[]>;
export type Mode = keyof typeof MODES;
