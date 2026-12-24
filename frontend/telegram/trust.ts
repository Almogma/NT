/** Which offers lead a list. The monitoring uses the same score for its alerts about cases. */
import type { Card } from "./types";

export const TRUSTED = 70;
/** A shop with a good score, and no open question that holds the offer back. */
export const trusted = (card: Card): boolean => (card.supplier?.credibility ?? 0) >= TRUSTED && card.tier !== "needs_verification" && card.tier !== "expired";
export const OPEN = new Set(["preorder", "in_stock"]);
const TIERS = ["super_hot", "hot", "hot_forwarding", "interesting", "standard", "needs_verification", "expired"];
export const HOT = new Set(TIERS.slice(0, 3));
/** Reliable shops first. Among them what can be ordered now, then the better class and the higher score. */
export const best = (a: Card, b: Card): number =>
  Number(trusted(b)) - Number(trusted(a)) || Number(OPEN.has(b.purchase.state)) - Number(OPEN.has(a.purchase.state)) || TIERS.indexOf(a.tier) - TIERS.indexOf(b.tier) || (b.verification.score ?? 0) - (a.verification.score ?? 0);
export const isCase = (card: Card): boolean => /_case$/.test(card.product.unit ?? "");
