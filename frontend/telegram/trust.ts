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
/** A shop with a good score, and no open question that holds the offer back. */
export const trusted = (card: Card): boolean => reliable(card.supplier) && card.tier !== "needs_verification" && card.tier !== "expired";
export const OPEN = new Set(["preorder", "in_stock"]);
const TIERS = ["super_hot", "hot", "hot_forwarding", "interesting", "standard", "needs_verification", "expired"];
export const HOT = new Set(TIERS.slice(0, 3));
/** What has no open question first. Among them what can be ordered now, then the better class and the higher score. */
export const best = (a: Card, b: Card): number =>
  Number(trusted(b)) - Number(trusted(a)) || Number(OPEN.has(b.purchase.state)) - Number(OPEN.has(a.purchase.state)) || TIERS.indexOf(a.tier) - TIERS.indexOf(b.tier) || (b.verification.score ?? 0) - (a.verification.score ?? 0);
export const ONE_PIECE = "one-piece";
/** The owner collects Naruto, and of One Piece only blisters, single or by the case, and the 4th Anniversary Set, the one premium product followed there. */
export const isNaruto = (card: Pick<Card, "game">): boolean => (card.game ?? "naruto") === "naruto";
export const isBlister = (card: Card): boolean => card.game === ONE_PIECE && /^(blister(_case)?|premium)$/.test(card.product.unit ?? "");
export const isCase = (card: Card): boolean => /_case$/.test(card.product.unit ?? "");
