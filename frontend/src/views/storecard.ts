/** The store card, the same on every page. It answers who, from where, to where, how reliable, what and for how much. */
import { priceNotes } from "../held";
import { accountOf } from "../accounts";
import { credibilityBand, moveBadge, offerLanguage, offerName, offerTitle, place } from "../cards";
import { monogram } from "../art";
import { openRisks, recordOf, unprotected, type ReviewProfile } from "../credibility";
import type { Language, Supplier } from "../data";
import { EDITIONS } from "../data";
import { formatStamp } from "../dates";
import { STOCKS, stockOf, type Stock } from "../stock";
import { factsOf, reaches, type Choice, type Facts } from "../explorer";
import { html, type Html } from "../html";
import { formatNumber, list, own, t, term, tn, tr } from "../i18n";
import { icon, type Icon } from "../icons";
import { flag, kindName, language, stateName, supplierStatus, yesNo } from "../labels";
import { reachOf, type Deal } from "../market";
import { gapText, sumText } from "../doors";
import { priceText, showPrice } from "../money";
import { offerPremium, premiumBadge } from "../premiums";
import { research } from "../research";
import { stars, trustRing, trustWord } from "../signs";
import { isListed } from "../sites";
import { takesPaypal } from "../stores";
import { followButton, later, outside } from "../view";
import { destinationRows, routeBox } from "./delivery";
import { proofBox } from "./glance";

export const editionsOf = (f: Facts): Language[] =>
  EDITIONS.filter((l) => (f.s.naruto_languages as string[]).includes(l) || f.leads.some((x) => x.product.language === l));

export const reviewFigure = (f: Facts): Html => f.reviews
  ? html`<span class="review-line">${stars(f.reviews.rating)}<b>${t("fact.reviews", { rating: formatNumber(f.reviews.rating) })}</b> <span class="muted">${tn("cred.reviews.count", f.reviews.count)}</span></span>`
  : html`<span class="muted">${t("fact.reviews.none")}</span>`;

export const reliability = (f: Facts): Html => html`<a class="rely" href="#/suppliers?report=${f.s.id}">${trustRing(f.trust)}
  <span>${credibilityBand(f.trust)}<small>${t("fact.coverage", { n: f.trust.coverage })}</small></span><span class="rely-reviews">${reviewFigure(f)}</span></a>`;

const STOCK_ICON: Record<Stock, Icon> = { open: "check", lapsed: "clock", soon: "clock", out: "cross", unknown: "question", none: "cross" };
export const STOCK_TONE: Record<Stock, string> = { open: "yes", lapsed: "ask", soon: "ask", out: "no", unknown: "none", none: "none" };
export const stockPill = (stock: Stock): Html => html`<span class="pill pill-${STOCK_TONE[stock]}">${icon(STOCK_ICON[stock])}${t(`stock.${stock}`)}</span>`;

/** Whether what the store sells can get to the owner. */
const REACH = { israel: ["yes", "plane"], shipmycards: ["yes", "box"], no: ["no", "cross"], unknown: ["none", "question"] } as const;
export const reachPill = (reach: Deal["reach"]): Html => html`<span class="pill pill-${REACH[reach][0]}">${icon(REACH[reach][1])}${t(`home.reach.${reach}`)}</span>`;

const LINES = 3;
/** What can be ordered, before any price: each listing with its state, and when that was read. */
export function stockBox(f: Facts, some = LINES): Html | null {
  if (f.stock === "none") return null;
  const lines = f.leads.toSorted((a, b) => STOCKS.indexOf(stockOf(a.offer)) - STOCKS.indexOf(stockOf(b.offer))).map(({ offer: o, product }) => {
    const stock = stockOf(o);
    return html`<li><span>${outside(o.url, offerTitle(product, o.unit))} ${offerLanguage(product, o)}</span>
      ${(f.leads.length > 1 || stock === "open" || o.state === "interest_list") && html`<span class="pill pill-${STOCK_TONE[stock]}">${icon(STOCK_ICON[stock])}${stock === "lapsed" ? t("stock.lapsed") : stateName(o.state)}</span>`}
      <small>${o.price ? html`${stock === "out" ? t("stock.price.out") : t("stock.price")} ${priceText(o.price)}${priceNotes(o)}. ` : null}${t("date.checked", { when: formatStamp(o.checked_at) })}</small></li>`;
  });
  return html`<div class="stock stock-${f.stock}"><p class="stock-head">${stockPill(f.stock)}</p>
    ${lines.length ? html`<ul>${lines.slice(0, some)}</ul>${lines.length > some && html`<details><summary>${tn("stock.more", lines.length - some)}</summary><ul>${lines.slice(some)}</ul></details>`}`
      : html`<p class="muted">${t("stock.unread")}</p>`}</div>`;
}

/** Only what is known to be so. An empty place is not a no: the details say what is unknown. */
export function goods(f: Facts): Html {
  const preorders = f.open.filter((l) => l.offer.state === "preorder").length;
  return html`<p class="tags">${editionsOf(f).map((l) => language(l))}
    ${preorders > 0 && html`<span class="tag strong">${tn("fact.preorders", preorders)}</span>`}
    ${(f.s.sells_cases === true || f.leads.some((l) => l.offer.unit === "booster_case")) && html`<span class="tag">${icon("box")}${t("fact.cases")}</span>`}
    ${f.s.wholesale === true && html`<span class="tag">${icon("layers")}${t("fact.wholesale")}</span>`}
    ${!f.leads.length && html`<span class="muted">${t(!f.s.naruto_listed ? "supplier.naruto.no" : f.s.kind === "distributor" ? "supplier.naruto.distributor" : "supplier.naruto.yes")}</span>`}</p>`;
}

/** Only for something that may still be ordered. The price of a sold out listing stands beside its state instead. */
export const lowPrice = (f: Facts): Html | false | null => f.low && stockOf(f.low.offer) !== "out" && html`<div class="low">
  <span class="muted">${t("fact.price")}: ${offerName(f.low.product, f.low.offer.unit, f.low.offer)}${f.low.offer.quantity !== null && html`, ${tn("offer.listed", f.low.offer.quantity)}`}</span>
  <b>${showPrice(f.low.offer.price!)}</b><span class="tags">${premiumBadge(offerPremium(f.low.offer))}${moveBadge(f.low.offer)}</span>
  ${f.landed && html`<small class="muted">${t("fact.landed")}: ${sumText(f.landed)}</small>`}</div>`;

/** Everything a card says below the name of the store. */
function storeBody(s: Supplier, extra: Html | null | undefined, note: Html | null | undefined, choice: Choice, f: Facts): Html {
  const access = accountOf(s.id);
  const pays = s.payments.map((p) => term("pay", p.method));
  return html`${stockBox(f)}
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
        ${f.landed && gapText(f.landed) && html`<p class="fine">${t("fact.landed")}: ${gapText(f.landed)}</p>`}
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
      </div></div>`;
}

export function storeCard(s: Supplier, extra?: Html | null, note?: Html | null, choice: Choice = "all", f: Facts = factsOf(s)): Html {
  return html`<li class="supplier card status-edge-${s.status}"><div class="card-body">
    <div class="store-top">${monogram(s.name)}<div><h2><a href="#/suppliers?id=${s.id}">${s.name}</a></h2>
      <p class="muted">${flag(s.country)} ${place(s)}, ${kindName(s.kind)}</p></div>${followButton("supplier", s.id, s.name, true)}</div>
    ${storeBody(s, extra, note, choice, f)}
  </div></li>`;
}

export const payPill = (s: Supplier): Html | null => unprotected(s) && html`<span class="pill pill-ask">${icon("card")}${t("unprotected.pill")}</span>`;
/** That the money has no protection is said in words. Anything else that is known against the store is one general sign. */
export function warningPills(s: Supplier): Html {
  const [pay, risks] = [unprotected(s), openRisks(s, recordOf.get(s.id))];
  return html`${payPill(s)}${risks.some((r) => r !== pay) && html`<span class="pill pill-ask">${icon("question")}${t("order.warning")}</span>`}`;
}

/** One line for a store: its score, where it is, whether it has something to order and whether that arrives. A press opens the whole card. */
const TO = { "1": ["yes", "check", "glance.yes"], no: ["no", "cross", "glance.no"], unknown: ["none", "question", "glance.unknown"] } as const;
const toPill = (f: Facts, place: "israel" | "usa" | "europe"): Html => {
  const [tone, sign, said] = TO[reaches(f, place)];
  return html`<span class="pill pill-${tone}">${icon(sign)}${t("reliable.to", { place: t(`place.${place}`), answer: t(said) })}</span>`;
};
/** The page the figure was read on. A rating from Google is often read where another site quotes it, and then the name says so. */
function reviewLink(r: ReviewProfile, _: number, all: ReviewProfile[]): Html {
  const host = new URL(r.url).hostname.replace(/^www\./, "");
  const name = r.platform === "other" ? host : r.platform === "google" && !/(^|\.)google\./.test(host) ? t("reliable.quoted", { platform: term("platform", r.platform), host }) : term("platform", r.platform);
  // One page alone is what the figure above says, so only its name is left to tell.
  return outside(r.url, all.length === 1 ? t("reliable.source", { name }) : html`${name}: ${t("reliable.rating", { rating: formatNumber(r.rating), scale: r.scale })}, ${tn("cred.reviews.count", r.count)}`);
}

export function storeRow(f: Facts, extra: Html, choice: Choice, list: "ready" | "reliable" | "unprotected" | null = null): Html {
  const { s } = f;
  const pay = list === "unprotected" && unprotected(s);
  const said = (f.low ?? f.leads[0])?.offer.note;
  const long = list === "reliable" || list === "unprotected";
  const reach = reachOf(f);
  return html`<li class="supplier order card"><details>
    <summary>${trustRing(f.trust)}
      <span class="order-what"><b class="lead-name">${s.name}</b><small>${flag(s.country)} ${place(s)}${long && s.kind !== "retailer" && html`, ${kindName(s.kind)}`}</small></span>
      <span class="tags">${trustWord(f.trust.band)}${list === "ready" && f.ready ? html`<span class="pill pill-yes">${icon("check")}${stateName(f.ready)}</span>` : stockPill(f.stock)}${EDITIONS.filter((l) => f.leads.some((x) => x.product.language === l)).map((l) => language(l))}${s.country === "IL" && html`<span class="pill pill-yes">${icon("pin")}${t("store.local")}</span>`}${long ? html`${toPill(f, "israel")}${toPill(f, "usa")}` : s.country !== "IL" && reachPill(reach)}${toPill(f, "europe")}${warningPills(s)}${icon("chevron")}</span>
    </summary>
    ${later(() => html`<div class="order-more">${storeBody(s, html`${followButton("supplier", s.id, s.name, true)}${extra}`, null, choice, f)}</div>`)}
  </details>${pay && html`<div class="row-pay">${lowPrice(f) || html`<p class="muted">${t("unprotected.price.none")}</p>`}${said && html`<p class="note">${tr(said)}</p>`}<p class="warn">${icon("card")}<span>${own(pay)} ${outside(pay.url, t("unprotected.source"))} <small>${t("date.checked", { when: formatStamp(pay.checked_at) })}</small></span></p></div>`}${long && html`<div class="row-reviews">${reviewFigure(f)}<p>${(recordOf.get(s.id)?.reviews ?? []).map(reviewLink)}</p></div>`}</li>`;
}

/** Stores under a heading for each state of their stock, those that can be ordered from first. */
export function byStockGroup<T>(all: T[], stock: (one: T) => Stock, grid: (some: T[]) => Html, narrowed = false): Html {
  return html`${!narrowed && !all.some((one) => stock(one) === "open") && html`<p class="notice no-open">${icon("clock")}<span>${t("stock.noopen")}</span></p>`}${STOCKS.map((key) => {
    const group = all.filter((one) => stock(one) === key);
    return group.length > 0 && html`<h2 class="group-title">${t(`stock.${key}`)} <span class="tab-count">${group.length}</span></h2><p class="group-why">${t(`stock.${key}.why`)}</p>${grid(group)}`;
  })}`;
}
