/** What the ranking holds back is recommended nowhere: not by an answer, a plan, a lowest price or a figure. It is still listed, with the reason beside its price. */
import rules from "../../data/intelligence.json";
import type { Opportunity } from "./agent";
import { type Offer } from "./data";
import { html, type Html } from "./html";
import { t, term } from "./i18n";
import { icon } from "./icons";
import { estimateOf, known, offerPremium } from "./premiums";
import { research } from "./research";

/** About the store, and about the price. SHOP_DANGERS and price_too_low in backend/ntintel/hot.py. */
export const HOLDS = ["supplier_high_risk", "preorders_broken", "sign_waits_for_review", "price_too_low"] as const;
export type Hold = (typeof HOLDS)[number];
type Listed = Pick<Offer, "supplier" | "product" | "unit">;

let [file, byId]: [unknown, Map<string, Opportunity>] = [null, new Map()];
/** What the ranking last said of this offer. */
export function rankedOf(o: Listed): Opportunity | undefined {
  if (file !== research.opportunities) [file, byId] = [research.opportunities, new Map(research.opportunities?.items.map((i) => [i.id, i]))];
  return byId.get(`offer:${o.supplier}/${o.product}/${o.unit}`);
}
/** Why nothing may recommend it, or null. Before the ranking is read, only a price far below the reference shows. */
export function holdOf(o: Offer): Hold | null {
  const ranked = rankedOf(o);
  if (ranked) return HOLDS.find((h) => (ranked.gates as string[]).includes(h)) ?? null;
  const measured = offerPremium(o);
  const gap = known(measured) ? measured.percent : (estimateOf(measured)?.percent ?? null);
  return gap !== null && gap <= rules.grades.far_below ? "price_too_low" : null;
}
export const holdText = (hold: Hold): string => term("opp.gate", hold);

/** What to know of a price before reading it: that it is only a deposit, and why the offer is held back. */
export const priceNotes = (o: Offer): Html | null => {
  const hold = o.price ? holdOf(o) : null;
  if (!hold && !(o.price && o.price_kind === "deposit")) return null;
  return html`${o.price && o.price_kind === "deposit" && html`<span class="tag price-note">${t("price.deposit")}</span>`}${hold && html`<span class="tag pill-no price-note" title="${holdText(hold)}">${icon("question")}${t(`hold.${hold}`)}</span>`}`;
};
