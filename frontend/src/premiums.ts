/** How the distance from Bandai's official price is shown, on every page that shows a price. */
import { offers, productById, unitsOf, supplierById, type Offer, type Product } from "./data";
import { formatDate } from "./dates";
import { html, type Html } from "./html";
import { formatNumber, t } from "./i18n";
import { checkOffer } from "./identity";
import { kindInText } from "./labels";
import type { FeedItem } from "./live";
import { formatAbout, formatMoney, priceText, showPrice } from "./money";
import { badge, BAND_IDS, bands, estimate, estimatedPremium, homeRegion, officialPrices, premium, type EstimatedPremium, type MsrpRecord, type NoPremium, type OfferLike, type Premium } from "./msrp";
import { isOpen } from "./offers";
import type { Post } from "./social";
import { load } from "./store";
import { sourceLink } from "./view";

/** Where Bandai has published nothing, an estimate may stand beside the empty answer. It never takes the place of an official price. */
export type Result = Premium | (NoPremium & { estimated?: EstimatedPremium | null });
export const known = (p: Result): p is Premium => p.band !== "unavailable";
export const crossRegion = (): boolean => load("msrpCrossRegion", true);

export function measure(offer: OfferLike): Result {
  const official = premium(offer, { crossRegion: crossRegion() });
  return known(official) ? official : { ...official, estimated: estimatedPremium(offer) };
}
export const estimateOf = (p: Result): EstimatedPremium | null => (known(p) ? null : (p.estimated ?? null));
/** A price whose title names something else than the record is measured against nothing. */
export const asOfferLike = (o: Offer): OfferLike & { seller: string } => ({
  product: checkOffer(o)?.warnings.some((w) => w.id === "product_mismatch") ? "" : o.product, unit: o.unit, price: o.price, price_kind: o.price_kind ?? "full",
  country: supplierById.get(o.supplier)!.country, seller: o.supplier,
});
export const offerPremium = (o: Offer): Result => measure(asOfferLike(o));

const signed = (amount: number, currency: string): string => `${amount > 0 ? "+" : ""}${formatMoney(amount, currency)}`;

export function badgeText(p: Result): string {
  const b = badge(p);
  if (b.key === "below" || b.key === "above") return t(`msrp.${b.key}`, { n: formatNumber(b.percent) });
  return b.key === "multiple" ? t("msrp.multiple", { n: formatNumber(b.times) }) : t(`msrp.${b.key}`);
}

/** Everything the reader needs to judge the figure, one short sentence each. */
function conditions(p: Premium): string[] {
  const r = p.reference;
  return [
    r.basis === "calculated" ? t("msrp.calculated", { price: priceText(r.published.price), unit: kindInText(r.published.unit) }) : t("msrp.published"),
    ...(p.cross_region ? [t("msrp.cross", { region: t(`msrp.region.${r.region}`) })] : []),
    ...(p.tax_adjusted ? [t("msrp.tax.adjusted")] : p.tax_mismatch === null ? [t("msrp.tax.unknown")] : p.tax_mismatch ? [t("msrp.tax.mismatch")] : []),
    ...(p.rate_date ? [t("msrp.converted", { date: formatDate(p.rate_date) })] : []),
  ];
}

/** The same distance, without a word that could pass for Bandai's own price. */
function estimateText(e: EstimatedPremium): string {
  const b = badge(e);
  if (b.key === "below" || b.key === "above") return t(`msrp.estimate.${b.key}`, { n: formatNumber(b.percent) });
  return b.key === "multiple" ? t("msrp.estimate.multiple", { n: formatNumber(b.times) }) : t("msrp.estimate.at");
}

/** Which launch price the estimate rests on, and what was added to it. */
export function estimateBasis(e: EstimatedPremium): string {
  const { based_on: from, markup_percent } = e.estimate.record;
  return t("msrp.estimate.basis", { game: from.name, code: from.code, price: priceText(from.price), n: markup_percent });
}

export function premiumBadge(p: Result): Html {
  const e = estimateOf(p);
  if (e) return html`<span class="premium estimate band-${e.band}" title="${t("msrp.estimate")}: ${priceText(e.estimate)}. ${estimateBasis(e)}">${estimateText(e)}</span>`;
  const why = known(p) ? `${priceText(p.reference)}. ${conditions(p).join(". ")}` : t(`msrp.reason.${p.reason}`);
  return html`<span class="premium band-${p.band}" title="${why}">${badgeText(p)}</span>`;
}

/** The full comparison for one price, with the way to Bandai's own page. */
export function premiumDetails(p: Result): Html {
  const e = estimateOf(p);
  if (e) {
    const r = e.estimate.record.based_on;
    const abroad = e.estimate.currency !== e.converted.currency;
    return html`<details class="premium-details"><summary>${t("msrp.estimate")}: ${showPrice(e.estimate)}</summary>
      <p>${t("msrp.estimate.why")}</p>
      <dl class="facts">
        ${abroad && html`<div><dt>${t("hunter.converted", { currency: e.converted.currency })}</dt><dd>${formatAbout(e.converted.amount, e.converted.currency)}</dd></div>`}
        <div><dt>${t("msrp.difference")}</dt><dd>${signed(e.difference.offer.amount, e.difference.offer.currency)}</dd></div>
        <div><dt>${t("msrp.col.multiplier")}</dt><dd>${formatNumber(Math.round(e.multiplier * 100) / 100)}x</dd></div>
      </dl>
      <p>${estimateBasis(e)}</p>
      <p>${[r.source, ...r.confirmed_by, ...e.estimate.packaging.flatMap((u) => u.sources)].map((s) => sourceLink(s))}</p></details>`;
  }
  if (!known(p)) return html`<p class="fine">${t(`msrp.reason.${p.reason}`)}</p>`;
  const r = p.reference;
  const abroad = r.currency !== p.msrp.currency;
  return html`<details class="premium-details"><summary>${t(r.basis === "calculated" ? "msrp.official.calculated" : "msrp.official")}: ${showPrice(r)}</summary>
    <dl class="facts">
      ${abroad && html`<div><dt>${t("hunter.converted", { currency: p.msrp.currency })}</dt><dd>${formatAbout(p.msrp.amount, p.msrp.currency)}</dd></div>`}
      <div><dt>${t("msrp.difference")}</dt><dd>${signed(p.difference.offer.amount, p.difference.offer.currency)}${abroad && ` (${signed(p.difference.msrp.amount, p.difference.msrp.currency)})`}</dd></div>
      <div><dt>${t("msrp.col.multiplier")}</dt><dd>${formatNumber(Math.round(p.multiplier * 100) / 100)}x</dd></div>
    </dl>
    <ul class="plain">${conditions(p).map((c) => html`<li>${c}</li>`)}</ul>
    <p>${r.sources.map((s) => sourceLink(s, t("msrp.evidence")))} ${r.packaging.flatMap((u) => u.sources).map((s) => sourceLink(s))}</p>
  </details>`;
}

const taxText = (included: boolean | null): string => t(included === null ? "msrp.tax.unknown" : included ? "msrp.tax.in" : "msrp.tax.out");

/** What to print where a page has room for one official price: the one from the edition's own region. */
export function officialPrice(p: Product): Html | string {
  const home = officialPrices(p.id).find((r) => r.region === homeRegion(p.language) && r.price);
  return home ? html`${showPrice(home.price!)} ${sourceLink(home.source, t("msrp.evidence"))}` : t("product.msrp.none");
}

const row = (r: MsrpRecord, first: Html | null): Html => html`<tr>
  ${first}
  <td>${t(`msrp.region.${r.region}`)}</td>
  <td>${r.price ? html`<b>${showPrice(r.price)}</b> <small>/ ${kindInText(r.unit)}</small>${r.quote && html`<small class="block muted"><bdi>${r.quote}</bdi></small>`}` : html`<span class="muted">${t(`msrp.state.${r.state === "coming_soon" ? "coming_soon" : "not_shown"}`)}</span>`}
    ${r.history.map((h) => html`<small class="block muted">${t("msrp.official.earlier", { price: priceText(h.price), date: formatDate(h.replaced_at) })}</small>`)}</td>
  <td>${r.price && taxText(r.tax_included)}</td>
  <td>${sourceLink(r.source, t("msrp.evidence"))}</td>
</tr>`;

/** Official prices, one line for each region Bandai sells in. */
export function officialTable(list: Product[]): Html {
  const many = list.length > 1;
  return html`<div class="table-wrap" tabindex="0" role="region" aria-label="${t("msrp.official.title")}"><table>
    <thead><tr>${many && html`<th>${t("filter.product")}</th>`}<th>${t("msrp.region")}</th><th>${t("msrp.official")}</th><th>${t("msrp.tax")}</th><th>${t("msrp.checked")}</th></tr></thead>
    <tbody>${list.flatMap((p) => officialPrices(p.id).map((r, i) => row(r, many ? html`<td>${i === 0 && html`<a href="#/products?id=${p.id}">${p.code ?? p.name}</a> <small class="muted">${t(`lang.${p.language}`)}</small>`}</td>` : null)))}</tbody>
  </table></div>`;
}

/** The yardstick used while Bandai has no price, set apart from its own prices. Null when no product here needs one. */
export function estimateTable(list: Product[]): Html | null {
  const found = list.flatMap((p) => unitsOf(p).flatMap((unit) => { const e = estimate(p, unit); return e ? [{ p, e }] : []; }));
  if (!found.length) return null;
  return html`<section class="block"><h2>${t("msrp.estimate.title")}</h2>
    <p class="muted">${t("msrp.estimate.lead", { n: found[0]!.e.record.markup_percent })}</p>
    <div class="table-wrap" tabindex="0" role="region" aria-label="${t("msrp.estimate.title")}"><table class="price-table">
    <thead><tr><th>${t("filter.product")}</th><th class="num">${t("msrp.estimate")}</th><th class="num">${t("msrp.estimate.launch")}</th><th>${t("msrp.checked")}</th></tr></thead>
    <tbody>${found.map(({ p, e }) => { const from = e.record.based_on; return html`<tr>
      <td>${p.code ?? p.name} ${kindInText(e.unit)} <small class="muted">${t(`lang.${p.language}`)}</small></td>
      <td class="num" data-label="${t("msrp.estimate")}"><b>${showPrice(e)}</b></td>
      <td class="num" data-label="${t("msrp.estimate.launch")}">${showPrice(from.price)} <small class="muted">/ ${kindInText(e.record.unit)}, ${from.code}</small></td>
      <td>${sourceLink(from.source)}</td></tr>`; })}</tbody></table></div></section>`;
}

/** The colours and where each one ends. */
export function bandLegend(): Html {
  const { at, edges } = bands();
  const range = ["", `±${at}%`, ...edges.map((e, i) => `${i === 0 ? at : edges[i - 1]}–${e}%`), `>${edges[3]}%`];
  return html`<ul class="legend">${BAND_IDS.map((id, i) => html`<li><span class="premium band-${id}">${t(`msrp.band.${id}`)}</span> ${range[i] && html`<bdi dir="ltr">${range[i]}</bdi>`}</li>`)}<li><span class="premium estimate">${t("msrp.estimate")}</span></li><li><span class="premium band-unavailable">${t("msrp.band.unavailable")}</span></li></ul>`;
}

/** A post may name several products, and each has its own official price. A deposit is never measured. */
export function postPremiums(post: Post, country: string | null): Html | null {
  if (!post.price) return null;
  const found = post.products.map((id) => ({ id, result: measure({ product: id, unit: post.unit, price: post.price, country }) }));
  return html`${found.map(({ id, result }) => html`<span class="nowrap">${found.length > 1 && html`<small>${productById.get(id)?.code} </small>`}${premiumBadge(result)}</span>`)}`;
}

export const itemPremium = (i: FeedItem): Html | null =>
  i.product && i.price && !i.kind.startsWith("msrp_") ? premiumBadge(measure({ product: i.product, unit: i.unit, price: i.price, country: i.country })) : null;

/** The listing with the lowest premium, or the reason none can be measured. */
export function bestPremium(product: string): Result | null {
  const priced = offers.filter((o) => o.product === product && o.price);
  const open = priced.filter(isOpen);
  const all = (open.length ? open : priced).map(offerPremium);
  if (!all.length) return null;
  return all.filter(known).toSorted((a, b) => a.percent - b.percent)[0] ?? all[0]!;
}
