import type { Language, OfferState, Product, SupplierStatus, Verification } from "./data";
import { html, type Html } from "./html";
import { locale, t, term, tn, type CountKey } from "./i18n";
import { icon } from "./icons";
import { freshness } from "./offers";

const flagFiles = import.meta.glob<string>("../node_modules/flag-icons/flags/4x3/??.svg", {
  eager: true,
  query: "?url",
  import: "default",
});

export const countryName = (code: string | null): string =>
  code ? new Intl.DisplayNames([locale()], { type: "region" }).of(code)! : t("country.none");

/** The country's English name too, so a search works in either language. */
/** Each edition's name in every language it may be typed in. */
export const EDITION_WORDS: Record<string, string> = { en: "english אנגלית 英語", ja: "japanese יפנית 日本語", fr: "french צרפתית フランス語" };
export const countryWords = (code: string | null): string =>
  code ? ["en", "he"].map((l) => new Intl.DisplayNames([l], { type: "region" }).of(code)).join(" ") : "";

export function flag(code: string | null): Html | null {
  const file = code && flagFiles[`../node_modules/flag-icons/flags/4x3/${code.toLowerCase()}.svg`];
  return file ? html`<img class="flag" src="${file}" alt="" width="20" height="15" loading="lazy" />` : null;
}

export const languageName = (code: Language | string): string =>
  code === "en" || code === "ja" || code === "fr" ? t(`lang.${code}`) : (new Intl.DisplayNames([locale()], { type: "language" }).of(code) ?? code);
export const language = (code: Language | string): Html => html`<span class="lang lang-${code}">${languageName(code)}</span>`;

export const kindName = (kind: string): string => term("kind", kind);
/** Inside a sentence, where English wants lower case. */
export const kindInText = (kind: string): string => kindName(kind).toLowerCase();
/** "OP-18 blister, French". A set and its blisters share one code, so a blister says that it is one. */
export const productLabel = (p: Product): string => `${p.code ?? p.name}${p.kind === "blister" && p.code ? ` ${kindInText(p.kind)}` : ""}, ${languageName(p.language)}`;

/** "24 booster packs", "1 booster box". */
export function countOf(quantity: number, kind: string): string {
  const known: Record<string, CountKey> = {
    booster_pack: "count.booster_pack",
    booster_box: "count.booster_box",
    starter_deck: "count.starter_deck",
    double_pack: "count.double_pack",
    blister: "count.blister",
  };
  return known[kind] ? tn(known[kind], quantity) : `${quantity} × ${kindName(kind)}`;
}

export const stateName = (value: OfferState): string => t(`state.${value}`);
const stateIcon = { announced: "clock", interest_list: "note", preorder: "check", in_stock: "check", sold_out: "cross", unknown: "question" } as const;
export const state = (value: OfferState): Html =>
  html`<span class="state state-${value}">${icon(stateIcon[value])}${stateName(value)}</span>`;

/** Bandai's own statements get a red seal. Everything else stays plain. */
export const seal = (value: Verification): Html =>
  html`<span class="seal seal-${value}" title="${t(`seal.${value}.help`)}">${t(`seal.${value}`)}</span>`;

export const supplierStatusName = (value: SupplierStatus): string => t(`vendor.${value}`);
export const supplierStatus = (value: SupplierStatus): Html =>
  html`<span class="status status-${value}">${supplierStatusName(value)}</span>`;

export const yesNo = (value: boolean | null): string => t(value === null ? "unknown" : value ? "yes" : "no");

/** Shown only when a reading is no longer fresh, so it stands out. */
export function age(checkedAt: string): Html | null {
  const value = freshness(checkedAt);
  return value === "fresh" ? null : html`<span class="age age-${value}">${icon("clock")}${t(`fresh.${value}`)}</span>`;
}
