/** Made-up news for the preview on the site and for the test message. Every message made of it says that it is an example. */
import type { Category } from "./categories";
import type { Card, Event, ListedShop } from "./types";

const shop: ListedShop = {
  id: "example", name: "Example Shop", country: "JP", city: "Osaka", ships_from: ["JP"], wholesale: false, credibility: 92, rating: 4.8, reviews: 1240, reviews_url: null,
  israel: "confirmed", usa: "confirmed", shipmycards: "confirmed", url: null,
};

export function exampleCard(now = new Date()): Card {
  return {
    id: "example", tier: "super_hot", active: true, url: "https://almogma.github.io/NT/",
    product: { id: "nt-01-en", name: "Booster Pack ENTER: Naruto Uzumaki", code: "NT-01", language: "en", unit: "booster_box" },
    supplier: shop,
    price: {
      minor: 10900, currency: "USD", kind: "full", ils: null, reference: { minor: 11564, currency: "USD", kind: "estimate", url: null },
      premium: -5.7, previous_minor: null, change: null, landed_ils: null, landed_unknown: [],
    },
    shipping: { israel: "confirmed", usa: "confirmed", shipmycards: "confirmed", cost_ils: null },
    purchase: { state: "preorder", quantity: 24, max_per_customer: 6, allocation: { level: "high", confidence: 85 }, deposit_minor: null, deposit_currency: null, deadline: null, paypal: true },
    verification: {
      verified_at: now.toISOString(), status: "verified", sources: [], score: 93,
      why: [{ id: "below_estimate", value: 5.7 }, { id: "credible", value: 92 }, { id: "ships_to_israel" }],
      but: [{ id: "msrp_estimated" }, { id: "shipping_cost_unknown" }, { id: "limit_per_customer", value: 6 }],
    },
  };
}

type Shape = Pick<Event, "title"> & { card?: Partial<{ [K in keyof Card]: unknown }>; changes?: Event["changes"]; supplier?: ListedShop };
const usd = (minor: number) => ({ minor, currency: "USD" });

/** What each category adds to the example offer. One without a card is news of another kind. */
const SHAPES: Partial<Record<Category, (card: Card) => Shape>> = {
  hot_deal: (c) => ({ title: { en: "", he: "" }, card: { tier: "hot", price: { ...c.price, minor: 11900, premium: 2.9 } } }),
  shipmycards_deal: (c) => ({ title: { en: "", he: "" }, card: { tier: "hot_forwarding", shipping: { ...c.shipping, israel: "no" }, verification: { ...c.verification, why: [{ id: "below_estimate", value: 5.7 }, { id: "credible", value: 92 }], but: [{ id: "forwarding_only" }] } } }),
  price_drop: (c) => ({ title: { en: "", he: "" }, changes: [{ field: "price", before: usd(13900), after: usd(10900) }], card: { price: { ...c.price, previous_minor: 13900, change: -21.6 } } }),
  restock: (c) => ({ title: { en: "", he: "" }, changes: [{ field: "state", before: "sold_out", after: "in_stock" }], card: { purchase: { ...c.purchase, state: "in_stock" } } }),
  sealed_case: (c) => ({ title: { en: "", he: "" }, card: { product: { ...c.product, unit: "booster_case" }, price: { ...c.price, minor: 129900, reference: { ...c.price.reference!, minor: 138773 }, premium: -6.4 }, purchase: { ...c.purchase, quantity: 3, max_per_customer: 1 } } }),
  trusted_offer: (c) => ({ title: { en: "", he: "" }, card: { tier: "interesting", product: { ...c.product, unit: "booster_case" }, price: { ...c.price, minor: 149900, reference: { ...c.price.reference!, minor: 138773 }, premium: 8 }, purchase: { ...c.purchase, quantity: 3, max_per_customer: 1 }, verification: { ...c.verification, score: 74, why: [{ id: "credible", value: 92 }, { id: "ships_to_israel" }] } } }),
  one_piece: (c) => ({ title: { en: "", he: "" }, card: { game: "one-piece", tier: "standard", product: { id: "op-18-blister-en", name: "Booster Pack OP-18", code: "OP-18", language: "en", unit: "blister_case" }, price: { ...c.price, minor: 21900, reference: null, premium: null }, verification: { ...c.verification, why: [{ id: "credible", value: 92 }], but: [] } } }),
  news: () => ({ title: { en: "A new article about the Naruto game (made up)", he: "כתבה חדשה על המשחק של נארוטו (מומצא)" } }),
  roundup: () => ({ title: { en: "What was new in the last three hours", he: "מה התחדש בשלוש השעות האחרונות" } }),
  new_product: () => ({ title: { en: "NT-02, the second booster set, was announced (made up)", he: "הוכרז NT-02, סט הבוסטרים השני (מומצא)" } }),
  official: () => ({ title: { en: "Bandai published the official price of a booster box (made up)", he: "Bandai פרסמה את המחיר הרשמי של בוקס בוסטרים (מומצא)" } }),
  deadline: () => ({ title: { en: "Pre-orders at Example Shop close tomorrow, 18:00", he: "ההזמנות המוקדמות ב-Example Shop נסגרות מחר, 18:00" } }),
  new_supplier: () => ({ title: { en: "New shop: Example Shop", he: "חנות חדשה: Example Shop" }, supplier: shop }),
  shipping_update: () => ({ title: { en: "Example Shop now ships to Israel", he: "Example Shop שולחת עכשיו לישראל" }, changes: [{ field: "israel", before: null, after: "confirmed" }], supplier: shop }),
  risk: () => ({ title: { en: "The credibility of Example Shop fell", he: "אמינות החנות Example Shop ירדה" }, changes: [{ field: "credibility", before: 92, after: 65 }], supplier: { ...shop, credibility: 65, rating: 3.1 } }),
  health: () => ({ title: { en: "The monitoring stopped and came back", he: "הניטור נעצר וחזר לפעול" } }),
  social: () => ({ title: { en: "A post offers a booster box, not verified yet", he: "פוסט מציע בוקס בוסטרים, עוד לא אומת" } }),
  update: () => ({ title: { en: "Example Shop changed its refund policy", he: "Example Shop שינתה את מדיניות ההחזרים" } }),
};
const WITHOUT_OFFER = new Set<Category>(["new_product", "official", "deadline", "new_supplier", "shipping_update", "risk", "health", "social", "update", "news", "roundup"]);

export function exampleEvent(category: Category, now = new Date()): Event {
  const card = exampleCard(now);
  const shape = SHAPES[category]?.(card);
  return {
    id: `example:${category}`, key: "example", at: now.toISOString(), category, priority: 1, url: null,
    title: shape?.title ?? { en: "", he: "" }, changes: shape?.changes ?? [], supplier: shape?.supplier ?? null,
    card: WITHOUT_OFFER.has(category) ? null : { ...card, ...(shape?.card as Partial<Card>) },
  };
}
/** Something to count in an example of the daily briefing. */
export const exampleDay = (now = new Date()): Event[] => (["price_drop", "new_supplier", "shipping_update", "sealed_case"] as const).map((c) => exampleEvent(c, now));
