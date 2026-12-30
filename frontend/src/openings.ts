/** At what hours a store puts goods up, learned by backend/ntintel/rhythm.py from what was seen. */
import { STORES_DATA_URL, fetchFile } from "./agent";
import { clockIn } from "./dates";
import { html, type Html } from "./html";
import { t } from "./i18n";
import { section } from "./view";

export interface ShopHours {
  /** The store's time zone. The window is on its clock. */
  zone: string;
  /** Different days whose hour is known. */
  days: number;
  /** On how many of them an opening was seen, and not only a new page. */
  opened: number;
  /** Null while too little is known, or no hours stand out. */
  window: { start: number; hours: number; inside: number } | null;
  openings: { product: string | null; unit: string | null; after: string | null; at: string; source: "page" | "reading" | "discord" }[];
}
export interface Openings {
  version: 1;
  /** Days that must be known before hours are told. */
  needed: number;
  shops: Record<string, ShopHours>;
}

export const fetchOpenings = (base = STORES_DATA_URL) => fetchFile<Openings>("openings.json", base);

const HOUR = 3_600_000;
const reader = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** The store's hours on the reader's clock, as they fall next. */
export function hoursFor(shop: ShopHours, now = Date.now(), zone = reader()): { from: string; to: string } | null {
  if (!shop.window) return null;
  let at = Math.ceil(now / HOUR) * HOUR;
  while (Number(clockIn(shop.zone, at).slice(0, 2)) !== shop.window.start) at += HOUR;
  return { from: clockIn(zone, at), to: clockIn(zone, at + shop.window.hours * HOUR) };
}

/** Nothing for a store that nothing was seen at. */
export function openingHours(file: Openings | null, supplier: string): Html | false {
  const shop = file?.shops[supplier];
  if (!file || !shop) return false;
  const hours = hoursFor(shop);
  const told = hours && shop.window
    ? t("open.hours", { ...hours, inside: shop.window.inside, days: shop.days })
    : shop.days < file.needed ? t("open.early", { days: shop.days, needed: file.needed }) : t("open.scattered", { days: shop.days });
  return section(t("open.title"), html`<p>${told}</p><p class="fine">${t("open.how", { opened: shop.opened, days: shop.days })}</p>`);
}
