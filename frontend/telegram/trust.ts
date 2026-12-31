/** The owner wants shops with a score of 70 or more, "in everything": neither a list nor a push shows another. The site keeps them. */
import type { Card, Event } from "./types";

export const TRUSTED = 70;
export const reliable = (shop: { credibility: number | null } | null | undefined): boolean => (shop?.credibility ?? 0) >= TRUSTED;
const OF_A_SHOP = new Set(["deadline", "new_supplier", "shipping_update"]);
/** News of a shop with a good score, or of no shop at all. News that is always about a shop and names none passes only with the mark `push`: the monitoring gives it to official dates, and names the shop in all the rest. */
export const vouched = (event: Event): boolean => {
  const shop = event.card?.supplier ?? event.supplier;
  return shop ? reliable(shop) : !OF_A_SHOP.has(event.category) || (event.tags?.includes("push") ?? false);
};
/** Whether every part that is read of a card is there. A file of another version may lack one, and what cannot be read is neither listed nor told. */
export const whole = (card: unknown): card is Card => {
  const { id, product, price, shipping, purchase, verification } = (card ?? {}) as Partial<Card>;
  return typeof id === "string" && typeof product?.id === "string" && typeof product.name === "string" && typeof product.language === "string"
    && Boolean(price) && (price!.minor === null || Number.isFinite(price!.minor)) && Boolean(shipping) && typeof purchase?.state === "string" && !Number.isNaN(Date.parse(verification?.verified_at ?? ""));
};
/** A shop with a good score, and no open question that holds the offer back. */
export const trusted = (card: Card): boolean => reliable(card.supplier) && card.tier !== "needs_verification" && card.tier !== "expired";
export const OPEN = new Set(["preorder", "in_stock"]);
/** As on the site (OPEN_FOR_HOURS in src/stock.ts): what was read longer ago was open, and nobody knows whether it still is. */
export const OPEN_FOR = 24 * 3_600_000;
export const readLately = (card: Card, now: number): boolean => now - Date.parse(card.verification.verified_at) <= OPEN_FOR;
/** Open when its page was last read, whenever that was. */
export const wasOpen = (card: Card): boolean => card.active && OPEN.has(card.purchase.state) && card.purchase.quantity !== 0;
/** The owner wants to hear only of what can be ordered now: in stock, or a pre-order that is open. Stock that a page does not state does not count. What the monitoring holds back is no offer to anybody, not even to who follows it. */
export const orderable = (card: Card, now: number): boolean => wasOpen(card) && readLately(card, now) && !card.held;
/** News of an offer that can be ordered, or of no offer. A warning passes always, and that something sold out is said only to who asked for it. */
export const usable = (event: Event): boolean => !event.card || orderable(event.card, Date.parse(event.at)) || event.category === "risk" || event.category === "sold_out";
const TIERS = ["super_hot", "hot", "hot_forwarding", "interesting", "standard", "needs_verification", "expired"];
export const HOT = new Set(TIERS.slice(0, 3));
/** The owner buys mainly English cards, so these stand first everywhere. The other languages are shown after them, none before another. */
export const englishFirst = (a: Card | null | undefined, b: Card | null | undefined): number => Number(b?.product.language === "en") - Number(a?.product.language === "en");
/** English first, then what has no open question. Among them what can be ordered now, then the better class and the higher score. */
export const best = (a: Card, b: Card): number =>
  englishFirst(a, b) || Number(trusted(b)) - Number(trusted(a)) || Number(OPEN.has(b.purchase.state)) - Number(OPEN.has(a.purchase.state)) || TIERS.indexOf(a.tier) - TIERS.indexOf(b.tier) || (b.verification.score ?? 0) - (a.verification.score ?? 0);
export const ONE_PIECE = "one-piece";
/** The owner collects Naruto, and of One Piece only blisters, single or by the case, and the 4th Anniversary Set, the one premium product followed there. */
export const isNaruto = (card: Pick<Card, "game">): boolean => (card.game ?? "naruto") === "naruto";
export const isBlister = (card: Card): boolean => card.game === ONE_PIECE && /^(blister(_case)?|premium)$/.test(card.product.unit ?? "");
export const isCase = (card: Card): boolean => /_case$/.test(card.product.unit ?? "");
