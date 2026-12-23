/** The user's alert rules, and which updates they let through. Mirrors `fits` in backend/ntintel/alerts.py. */
import { lang } from "./i18n";
import type { FeedItem } from "./live";
import { convert } from "./money";
import { BANDS, withinPremium } from "./msrp";
import { defaultSettings, type NotifySettings, type Rule } from "./rules";
import { load, save } from "./store";

export const settings = (): NotifySettings => ({ ...load("notify", defaultSettings(lang())), language: lang() });
export const saveSettings = (next: NotifySettings): boolean => save("notify", next);

export function fits(item: FeedItem, rule: Rule): boolean {
  if (!rule.enabled || item.priority > rule.priority) return false;
  const filters: [string[], string | null][] = [
    [rule.kinds, item.kind], [rule.products, item.product], [rule.suppliers, item.supplier],
    [rule.countries, item.country], [rule.languages, item.language], [rule.units, item.unit], [rule.tiers ?? [], item.tier ?? null],
  ];
  if (filters.some(([allowed, value]) => allowed.length > 0 && (value === null || !allowed.includes(value)))) return false;
  if (rule.wholesale && !item.wholesale) return false;
  if (rule.ships_to_israel && item.ships_to_israel !== "confirmed") return false;
  if (rule.paypal && !item.paypal) return false;
  const least: [number | null | undefined, number | null | undefined][] = [
    [rule.min_credibility, item.credibility], [rule.min_reviews, item.reviews], [rule.min_rating, item.rating], [rule.min_quantity, item.quantity],
  ];
  if (least.some(([wanted, value]) => wanted != null && (value == null || value < wanted))) return false;
  if (rule.max_premium != null && !withinPremium(item.premium, rule.max_premium, BANDS.at)) return false;
  if (rule.min_premium_drop != null) {
    if (item.premium === null || item.previous_premium === null) return false;
    if (item.previous_premium - item.premium < rule.min_premium_drop) return false;
  }
  if (!rule.max_price) return true;
  if (!item.price) return false;
  const amount = convert(item.price, rule.max_price.currency);
  return amount === null || amount <= rule.max_price.amount;
}
