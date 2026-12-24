/** The store card, the same on every page. It answers who, from where, to where, how reliable, what and for how much. */
import { accountOf } from "../accounts";
import { credibilityBand, moveBadge, offerTitle, place } from "../cards";
import { monogram } from "../art";
import type { Supplier } from "../data";
import { formatStamp } from "../dates";
import { factsOf, type Choice, type Facts } from "../explorer";
import { html, type Html } from "../html";
import { formatNumber, list, own, t, term, tn } from "../i18n";
import { icon } from "../icons";
import { flag, kindName, language, supplierStatus, yesNo } from "../labels";
import { formatAbout, formatPrice } from "../money";
import { offerPremium, premiumBadge } from "../premiums";
import { research } from "../research";
import { stars, trustRing } from "../signs";
import { isListed } from "../sites";
import { takesPaypal } from "../stores";
import { followButton, outside } from "../view";
import { destinationRows, routeBox } from "./delivery";
import { proofBox } from "./glance";

export const editionsOf = (f: Facts): ("en" | "ja")[] =>
  (["en", "ja"] as const).filter((l) => (f.s.naruto_languages as string[]).includes(l) || f.leads.some((x) => x.product.language === l));

export const reviewFigure = (f: Facts): Html => f.reviews
  ? html`<span class="review-line">${stars(f.reviews.rating)}<b>${t("fact.reviews", { rating: formatNumber(f.reviews.rating) })}</b> <span class="muted">${tn("cred.reviews.count", f.reviews.count)}</span></span>`
  : html`<span class="muted">${t("fact.reviews.none")}</span>`;

export const reliability = (f: Facts): Html => html`<a class="rely" href="#/suppliers?report=${f.s.id}">${trustRing(f.trust)}
  <span>${credibilityBand(f.trust)}<small>${t("fact.coverage", { n: f.trust.coverage })}</small></span><span class="rely-reviews">${reviewFigure(f)}</span></a>`;

/** Only what is known to be so. An empty place is not a no: the details say what is unknown. */
export function goods(f: Facts): Html {
  const preorders = f.leads.filter((l) => l.offer.state === "preorder").length;
  return html`<p class="tags">${editionsOf(f).map((l) => language(l))}
    ${preorders > 0 && html`<span class="tag strong">${tn("fact.preorders", preorders)}</span>`}
    ${(f.s.sells_cases === true || f.leads.some((l) => l.offer.unit === "booster_case")) && html`<span class="tag">${icon("box")}${t("fact.cases")}</span>`}
    ${f.s.wholesale === true && html`<span class="tag">${icon("layers")}${t("fact.wholesale")}</span>`}
    ${!f.leads.length && html`<span class="muted">${t(!f.s.naruto_listed ? "supplier.naruto.no" : f.s.kind === "distributor" ? "supplier.naruto.distributor" : "supplier.naruto.yes")}</span>`}</p>`;
}

export const lowPrice = (f: Facts): Html | null => f.low && html`<div class="low">
  <span class="muted">${t("fact.price")}: ${offerTitle(f.low.product, f.low.offer.unit)}${f.low.offer.quantity !== null && html`, ${tn("offer.listed", f.low.offer.quantity)}`}</span>
  <b>${formatPrice(f.low.offer.price!)}</b><span class="tags">${premiumBadge(offerPremium(f.low.offer))}${moveBadge(f.low.offer)}</span>
  ${f.landed !== null && html`<small class="muted">${t("fact.landed")}: ${formatAbout(f.landed, "ILS")}</small>`}</div>`;

export function storeCard(s: Supplier, extra?: Html | null, note?: Html | null, choice: Choice = "all"): Html {
  const f = factsOf(s);
  const access = accountOf(s.id);
  const pays = s.payments.map((p) => term("pay", p.method));
  return html`<li class="supplier card status-edge-${s.status}"><div class="card-body">
    <div class="store-top">${monogram(s.name)}<div><h2><a href="#/suppliers?id=${s.id}">${s.name}</a></h2>
      <p class="muted">${flag(s.country)} ${place(s)}, ${kindName(s.kind)}</p></div>${followButton("supplier", s.id, s.name, true)}</div>
    ${reliability(f)}
    ${destinationRows(f)}
    ${routeBox(f, choice)}
    ${note}
    ${goods(f)}
    ${lowPrice(f)}
    ${access?.to_buy === "required" && html`<p class="fine">${icon("card")} ${t("fact.account")}</p>`}
    ${s.risks[0] && html`<p class="warn clamp">${icon("question")}<span>${own(s.risks[0])}</span></p>`}
    <div class="card-end">
      <details class="card-details"><summary>${t("card.more")}</summary>
        <dl class="facts">
          <div><dt>${t("csv.status")}</dt><dd>${isListed(research.sites, s.id) ? t("fact.listed") : supplierStatus(s.status)}</dd></div>
          <div><dt>${t("supplier.payment")}</dt><dd>${pays.length ? list(pays) : t("unknown")}</dd></div>
          <div><dt>${t("supplier.paypal")}</dt><dd>${yesNo(takesPaypal(s))}</dd></div>
          <div><dt>${t("supplier.wholesale")}</dt><dd>${yesNo(s.wholesale)}</dd></div>
          <div><dt>${t("supplier.cases")}</dt><dd>${yesNo(s.sells_cases)}</dd></div>
        </dl>
        ${f.landed !== null && f.left.length > 0 && html`<p class="fine">${t("fact.landed.more", { parts: list(f.left.map((m) => t(`cost.${m}`))) })}</p>`}
        ${s.risks.slice(1).map((r) => html`<p class="warn">${icon("question")}<span>${own(r)}</span></p>`)}
      </details>
      ${proofBox(s)}
      <div class="card-foot">
        <a class="button small primary" href="#/suppliers?id=${s.id}">${t("fact.details")}<span class="sr">, ${s.name}</span></a>
        ${s.website && outside(s.website, html`${icon("link")}${t("supplier.visit")}`, "button small")}
        ${f.leads.length > 0 && html`<a class="button small icon-only" href="#/suppliers?id=${s.id}&tab=products" aria-label="${t("fact.products")}, ${s.name}" title="${t("fact.products")}">${icon("cards")}</a>`}
        ${extra}
        <button type="button" class="small icon-only" data-collect="${s.id}" aria-label="${t("coll.add", { name: s.name })}" title="${t("coll.add", { name: s.name })}">${icon("plus")}</button>
        ${f.checked && html`<span class="card-checked">${t("date.checked", { when: formatStamp(f.checked) })}</span>`}
      </div></div>
  </div></li>`;
}
