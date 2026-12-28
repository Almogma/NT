/** The radar only counts recent, successful readings of a specific public product page. */
import type { CloudOffer } from "./cloud";
import type { Money, Offer, Watch } from "./data";
import type { History, SourceHealth } from "./live";
import { offerKey } from "./offers";

export const sections = ["stock", "restocks", "drops", "preorders", "issues", "sold"] as const;
export type Section = typeof sections[number];
type ProductWatch = Watch & {
  connector?: string;
  publish?: boolean;
  status_reliable?: boolean;
  offer?: Pick<Offer, "supplier" | "product" | "unit"> | null;
};

const HOUR = 3_600_000;
export const MAX_AGE_MINUTES = 60;
export const EVENT_HOURS = 24;

export function productPages(watches: ProductWatch[]): Map<string, ProductWatch> {
  const byPage = new Map<string, ProductWatch>();
  for (const w of watches) {
    if (w.connector !== "product_page" || !w.allowed || w.publish === false || !w.offer) continue;
    byPage.set(pageKey({ ...w.offer, url: w.url }), w);
  }
  return byPage;
}

export const pageKey = (o: Pick<Offer, "supplier" | "product" | "unit" | "url">): string =>
  JSON.stringify([offerKey(o), o.url]);

export type Issue = "priceOnly" | "failed" | "offline" | "waiting" | "mismatch" | "stale" | "unknown";
export function issue(
  offer: Offer, watch: ProductWatch, source: SourceHealth | undefined, reading: CloudOffer | undefined,
  trusted: boolean, now: number,
): Issue | null {
  if (!watch.status_reliable) return "priceOnly";
  if (source?.health === "failing") return "failed";
  if (!trusted) return "offline";
  if (source?.health !== "ok" || !source.last_checked_at) return "waiting";
  const checked = Date.parse(offer.checked_at);
  // A manually curated offer can be newer than the latest automatic reading.
  if (!reading || reading.state !== offer.state || checked !== Date.parse(reading.checked_at) ||
      checked !== Date.parse(source.last_checked_at)) return "mismatch";
  const scale = reading.currency === "JPY" || reading.currency === "KRW" ? 1 : 100;
  if (offer.price && (offer.price.currency !== reading.currency || Math.round(offer.price.amount * scale) !== reading.price_minor)) return "mismatch";
  if (checked > now || now - checked > MAX_AGE_MINUTES * 60_000) return "stale";
  if (offer.state === "unknown" || offer.quantity === 0 && ["preorder", "in_stock"].includes(offer.state)) return "unknown";
  return null;
}

export function movements(offer: Offer, points: History["points"], now: number) {
  let restock: string | null = null;
  let drop: { at: string; previous: Money } | null = null;
  const last = points.at(-1);
  if (!last || last.state !== offer.state || Date.parse(last.at) > Date.parse(offer.checked_at)) return { restock, drop };
  // Only the latest transition of each kind matters. A later price rise cancels a drop.
  let samePrice = true;
  for (let i = points.length - 1; i > 0; i--) {
    const p = points[i]!, prev = points[i - 1]!;
    const at = Date.parse(p.at);
    if (!(at <= now && now - at <= EVENT_HOURS * HOUR && at > Date.parse(prev.at))) break;
    if (p.state !== offer.state) break;
    if (p.state === "in_stock" && prev.state === "sold_out") restock = p.at;
    const price = offer.price;
    if (samePrice && price && p.price?.currency === price.currency && p.price.amount === price.amount &&
        prev.price?.currency === price.currency && prev.price.amount > price.amount) {
      drop = { at: p.at, previous: prev.price };
    }
    if (price?.amount !== prev.price?.amount || price?.currency !== prev.price?.currency) samePrice = false;
  }
  return { restock, drop };
}
