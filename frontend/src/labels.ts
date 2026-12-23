import type { Language, OfferState, SupplierStatus, Verification } from "./data";
import { html, type Html } from "./html";

const flagFiles = import.meta.glob<string>(
  "../node_modules/flag-icons/flags/4x3/{ae,au,br,ca,de,es,fr,gb,gr,hk,il,it,jp,kr,my,nl,ph,sg,th,tw,us}.svg",
  { eager: true, query: "?url", import: "default" },
);
const countryNames = new Intl.DisplayNames(["en"], { type: "region" });

export const countryName = (code: string | null): string => (code ? countryNames.of(code)! : "Country not confirmed");

export function flag(code: string | null): Html | null {
  const file = code && flagFiles[`../node_modules/flag-icons/flags/4x3/${code.toLowerCase()}.svg`];
  return file ? html`<img class="flag" src="${file}" alt="" width="20" height="15" />` : null;
}

export const languageName: Record<Language, string> = { en: "English", ja: "Japanese" };

export const language = (code: Language): Html =>
  html`<span class="lang lang-${code}">${languageName[code]}</span>`;

const kinds: Record<string, string> = {
  booster_pack: "Booster pack",
  booster_box: "Booster box",
  booster_case: "Booster case",
  starter_deck: "Starter deck",
  starter_display: "Starter deck display",
  starter_set: "Starter set",
  double_pack: "Double pack",
  display: "Display",
  premium: "Premium collection",
  accessory: "Accessory",
  distributor: "Distributor",
  wholesaler: "Wholesaler",
  retailer: "Retailer",
  marketplace_seller: "Marketplace seller",
};
export const kindName = (kind: string): string => kinds[kind] ?? kind;

/** "24 booster packs", "1 booster box". */
export function countOf(quantity: number, kind: string): string {
  const name = kindName(kind).toLowerCase();
  if (quantity === 1) return `1 ${name}`;
  return `${quantity} ${name.endsWith("x") ? `${name}es` : `${name}s`}`;
}

export const stateName: Record<OfferState, string> = {
  announced: "Not open yet",
  interest_list: "Waiting list",
  preorder: "Pre-order open",
  in_stock: "In stock",
  sold_out: "Sold out",
  unknown: "Unclear",
};
export const state = (value: OfferState): Html => html`<span class="state state-${value}">${stateName[value]}</span>`;

const verificationText: Record<Verification, [string, string]> = {
  verified: ["Official", "Stated by Bandai"],
  corroborated: ["Two sources", "Stated by at least two sources, not by Bandai"],
  unverified: ["Unconfirmed", "Stated by a single source"],
};
/** Bandai's own statements get a red seal. Everything else stays plain. */
export function seal(value: Verification): Html {
  const [name, title] = verificationText[value];
  return html`<span class="seal seal-${value}" title="${title}">${name}</span>`;
}

export const supplierStatusName: Record<SupplierStatus, string> = {
  verified_supplier: "Named by Bandai",
  trusted_candidate: "Trusted candidate",
  needs_verification: "Needs checking",
  high_risk: "High risk",
  blacklisted: "Blacklisted",
};
export const supplierStatus = (value: SupplierStatus): Html =>
  html`<span class="status status-${value}">${supplierStatusName[value]}</span>`;

export const yesNo = (value: boolean | null): string => (value === null ? "Not known" : value ? "Yes" : "No");
