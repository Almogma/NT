/** The five parts of the home page: the market today, prices against the reference, the next sets, reliable stores and news. */
import { monogram, productArt } from "../art";
import { offerTitle } from "../cards";
import { offers, productById, shownSuppliers, supplierById, type Product } from "../data";
import { daysBetween, formatDate, formatShortDate, formatStamp } from "../dates";
import { factsOf, type Facts } from "../explorer";
import { allPosts } from "../finds";
import { html, type Html } from "../html";
import { formatNumber, pick, t, term, tn } from "../i18n";
import { icon } from "../icons";
import { flag, language, languageName, seal } from "../labels";
import { live } from "../live";
import { COMPARE, deals, nextSets, opened, quotes, reachOf, reliableStores, SEALED, within, type Deal, type NextSet, type Quote, type Sealed } from "../market";
import { WINDOWS, type Move, type Trend, type Window } from "../marketfile";
import { formatAbout, formatMoney, formatPrice } from "../money";
import { displayCurrency } from "../offers";
import { estimateOf, known, officialPrice, premiumBadge } from "../premiums";
import { research } from "../research";
import { trustRing } from "../signs";
import { stockOf } from "../stock";
import { channelById } from "../posts";
import { empty, link, outside, section } from "../view";
import { stockPill } from "./storecard";

const n = formatNumber;
const oneDecimal = (x: number): string => n(Math.abs(Math.round(x * 10) / 10));
const segments = (label: string, items: { text: string; hash: string; on: boolean }[]): Html =>
  html`<p class="segments" role="group" aria-label="${label}">${items.map((i) => html`<a href="${i.hash}" ${i.on && "aria-current=true"}>${i.text}</a>`)}</p>`;

/* The market today. */

/** "+3.2%", with an arrow. Cheaper is good news for a buyer, so it is green. */
const change = (percent: number): Html => Math.round(percent * 10) === 0
  ? html`<span class="move move-flat">${t("market.flat")}</span>`
  : html`<span class="move move-${percent < 0 ? "down" : "up"}">${icon(percent < 0 ? "down" : "up")}<span class="sr">${t(percent < 0 ? "market.fell" : "market.rose")} </span>${oneDecimal(percent)}%</span>`;

function trendTile(unit: Sealed, trend: Trend | undefined, window: Window): Html {
  const name = t(`market.trend.${unit}`);
  if (trend?.status === "ready" && trend.percent !== null)
    return html`<div class="stat"><span>${name}</span><strong>${change(trend.percent)}</strong><small>${t("market.trend.of", { down: n(trend.down), up: n(trend.up), same: n(trend.same) })}</small></div>`;
  const why = !research.loaded ? t("agent.loading") : !trend ? t("market.trend.none") : trend.status === "collecting" && trend.ready_on ? t("market.trend.collecting", { date: formatShortDate(trend.ready_on), window: t(`market.window.${window}`) }) : tn("market.trend.few", trend.compared);
  return html`<div class="stat stat-wait"><span>${name}</span><strong class="long">${t("market.trend.wait")}</strong><small>${why}</small></div>`;
}

const moveRow = (m: Move): Html | null => {
  const [product, supplier] = [productById.get(m.product), supplierById.get(m.supplier)];
  const minor = m.currency === "JPY" || m.currency === "KRW" ? 1 : 100;
  return product && supplier ? html`<li>${change(m.percent)}<span>${outside(m.url, offerTitle(product, m.unit))} <small class="muted">${supplier.name}</small></span>
    <span class="row-price"><s><span class="sr">${t("news.before")}: </span>${formatMoney(m.before_minor / minor, m.currency)}</s> <b><span class="sr">${t("news.after")}: </span>${formatPrice({ amount: m.after_minor / minor, currency: m.currency })}</b></span></li>` : null;
};

const gapTag = (percent: number, official: boolean): Html =>
  html`<span class="premium ${!official && "estimate"} band-${percent <= 0 ? "below" : percent <= 25 ? "light" : percent <= 50 ? "medium" : "high"}">${percent > 0 ? "+" : percent < 0 ? "−" : ""}${n(Math.abs(Math.round(percent)))}%</span>`;

const SHOWN = 6;
function quoteTable(all: Quote[]): Html {
  const currency = displayCurrency();
  const row = (q: Quote) => html`<tr>
    <td><a href="#/hunter?product=${q.product.id}&state=all">${offerTitle(q.product, q.unit)}</a> ${language(q.product.language)}</td>
    <td class="num" data-label="${t("market.col.middle")}">${q.middle !== null ? html`<b>${formatAbout(q.middle, currency)}</b>${q.priced < COMPARE && html` <small class="block muted">${tn("market.from", q.priced)}</small>`}` : "–"}</td>
    <td class="num" data-label="${t("market.col.best")}">${q.best ? html`${outside(q.best.offer.url, formatAbout(q.best.converted!, currency))} <small class="block muted">${q.best.supplier.name}</small>` : html`<span class="muted">${t("market.best.none")}</span>`}</td>
    <td data-label="${t("market.col.gap")}">${q.over !== null ? gapTag(q.over, q.official) : html`<span class="muted">–</span>`}</td>
    <td data-label="${t("market.col.stock")}"><span class="stock-split">${q.open > 0 && html`<b class="good-text">${tn("market.open", q.open)}</b>`}${q.soon > 0 && html`<span>${tn("market.soon", q.soon)}</span>`}${q.out > 0 && html`<span class="bad-text">${tn("market.out", q.out)}</span>`}</span></td></tr>`;
  const table = (rows: Quote[]) => html`<div class="table-wrap" tabindex="0" role="region" aria-label="${t("market.table")}"><table class="price-table market-table">
    <thead><tr><th>${t("filter.product")}</th><th class="num">${t("market.col.middle")}</th><th class="num">${t("market.col.best")}</th><th>${t("market.col.gap")}</th><th>${t("market.col.stock")}</th></tr></thead><tbody>${rows.map(row)}</tbody></table></div>`;
  return html`${table(all.slice(0, SHOWN))}${all.length > SHOWN && html`<details><summary>${tn("market.more", all.length - SHOWN)}</summary>${table(all.slice(SHOWN))}</details>`}`;
}

export function marketToday(params: URLSearchParams): Html {
  const asked = params.get("market") as Window | null;
  const window: Window = asked && WINDOWS.includes(asked) ? asked : "day";
  const file = research.market;
  const all = quotes();
  const sealed = offers.filter((o) => (SEALED as readonly string[]).includes(o.unit)).map((o) => stockOf(o));
  const [open, out] = [sealed.filter((s) => s === "open").length, sealed.filter((s) => s === "out").length];
  const turns = within(file?.openings ?? [], window);
  const back = turns.filter(opened).length;
  const moves = within(file?.moves ?? [], window).map(moveRow).filter((r) => r !== null);
  return section(t("market.title"), html`
    ${segments(t("market.window"), WINDOWS.map((w) => ({ text: t(`market.window.${w}`), hash: link("command", params, { market: w === "day" ? "" : w }), on: w === window })))}
    <div class="stats">
      ${SEALED.map((unit) => trendTile(unit, file?.units[unit]?.trends[window], window))}
      <a class="stat" href="#/hunter"><span>${t("market.stat.open")}</span><strong>${n(open)}</strong><small>${file ? t("market.stat.opened", { n: n(back) }) : t("market.stat.now")}</small></a>
      <a class="stat" href="#/hunter?state=sold_out"><span>${t("market.stat.out")}</span><strong>${n(out)}</strong><small>${file ? t("market.stat.closed", { n: n(turns.length - back) }) : t("market.stat.now")}</small></a>
    </div>
    ${moves.length > 0 && html`<h3>${t("market.moves")}</h3><ul class="market-moves">${moves.slice(0, 5)}</ul>`}
    ${all.length ? quoteTable(all) : empty(t("market.empty"), undefined, "chart")}
    <p class="fine">${t("market.note")} ${file?.since && t("market.since", { date: formatDate(file.since.slice(0, 10)) })}</p>`, { text: t("nav.analytics"), hash: "#/analytics?view=moves" }, "market-block");
}

/* Boxes and cases against the reference price. */

const REACH = { israel: ["yes", "plane"], shipmycards: ["yes", "box"], no: ["no", "cross"], unknown: ["none", "question"] } as const;
export const reachPill = (reach: Deal["reach"]): Html => html`<span class="pill pill-${REACH[reach][0]}">${icon(REACH[reach][1])}${t(`home.reach.${reach}`)}</span>`;

function dealCard(d: Deal): Html {
  const { offer: o, product, supplier, converted } = d.lead;
  const e = estimateOf(d.measured);
  const reference = known(d.measured) ? t(`hot.msrp.${d.measured.reference.basis}`, { price: formatPrice(d.measured.reference) }) : e ? t("hot.msrp.estimate", { price: formatPrice(e.estimate) }) : t("deal.noreference");
  return html`<li class="deal">
    <span class="deal-art">${productArt(product, o.unit)}</span>
    <div class="deal-what"><h4>${outside(o.url, offerTitle(product, o.unit))} ${language(product.language)}</h4>
      <p><a href="#/suppliers?id=${supplier.id}">${flag(supplier.country)} ${supplier.name}</a> <span class="muted">${t("deal.trust", { n: n(d.facts.trust.score!) })}</span></p>
      <p class="tags">${reachPill(d.reach)}</p></div>
    <div class="deal-price"><strong>${formatPrice(o.price!)}</strong>${converted !== null && o.price!.currency !== displayCurrency() && html`<small>${t("price.about", { price: formatAbout(converted, displayCurrency()) })}</small>`}
      ${d.gap !== null && premiumBadge(d.measured)}
      <small>${reference}</small>
      ${d.market !== null && Math.round(d.market) !== 0 && html`<small>${t(d.market < 0 ? "deal.market.below" : "deal.market.above", { n: n(Math.abs(Math.round(d.market))) })}</small>`}
      <small>${t("date.checked", { when: formatStamp(o.checked_at) })}</small></div>
  </li>`;
}

export function dealBoard(params: URLSearchParams): Html {
  const asked = params.get("deal");
  const all = deals();
  const units = SEALED.filter((u) => all.some((d) => d.lead.offer.unit === u));
  const unit = units.find((u) => u === asked);
  const shown = unit ? all.filter((d) => d.lead.offer.unit === unit) : all;
  return html`<div class="deals-head"><div><h3>${t("deal.title")}</h3><p>${t("deal.lead")}${all.some((d) => d.gap !== null) && all.every((d) => d.gap === null || d.gap > 0) && html` <b>${t("deal.allabove")}</b>`}</p></div>
    ${units.length > 1 && segments(t("deal.unit"), [{ text: t("filter.all"), hash: link("command", params, { deal: "" }), on: !unit }, ...units.map((u) => ({ text: t(`deal.unit.${u}`), hash: link("command", params, { deal: u }), on: u === unit }))])}</div>
    ${shown.length ? html`<ul class="deals">${shown.slice(0, 6).map(dealCard)}</ul>${shown.length > 6 && html`<details><summary>${tn("deal.more", shown.length - 6)}</summary><ul class="deals">${shown.slice(6)
      .map(dealCard)}</ul></details>`}` : html`<p class="quiet">${t("deal.none")} <a href="#/hunter">${t("nav.hunter")}</a></p>`}`;
}

/* The next sets. */

const editionLine = (p: Product, now: string): Html => html`<li>${language(p.language)} ${p.release_date
  ? html`<span><b>${formatDate(p.release_date)}</b> <small class="muted">${tn("card.days", daysBetween(now, p.release_date))}</small></span>` : html`<span class="muted">${t("sets.nodate")}</span>`}</li>`;

function setCard(set: NextSet, now: string): Html {
  const main = set.editions[0]!;
  const ids = new Set(set.editions.map((p) => p.id));
  const listed = offers.filter((o) => ids.has(o.product));
  const open = new Set(listed.filter((o) => stockOf(o) === "open").map((o) => o.supplier)).size;
  return html`<li class="card next-set"><span class="next-art">${productArt(main)}</span><div class="card-body">
    <p class="tags">${main.code && html`<span class="code">${main.code}</span>`}${seal(main.status)}</p>
    <h3 class="card-title"><a href="#/products?id=${main.id}"><bdi>${main.name}</bdi></a></h3>
    <ul class="next-dates">${set.editions.map((p) => editionLine(p, now))}</ul>
    <dl class="figures"><div><dt>${t("product.msrp")}</dt><dd>${officialPrice(main)}</dd></div>
    <div><dt>${t("sets.stores")}</dt><dd>${open ? html`<a href="#/suppliers?set=${set.id}&stock=open">${tn("sets.open", open)}</a>` : html`<span class="muted">${t(listed.length ? "sets.open.none" : "product.nolistings")}</span>`}</dd></div></dl>
  </div></li>`;
}
export function setsBlock(now: string): Html | null {
  const all = nextSets(now);
  return all.length ? section(t("sets.title"), html`<ul class="next-sets row-scroll">${all.slice(0, 8).map((s) => setCard(s, now))}</ul>`, { text: t("command.products.all"), hash: "#/products" }, "open-block") : null;
}

/* Reliable stores. */

function storeLine(f: Facts): Html {
  const open = f.open.slice(0, 2).map((l) => `${offerTitle(l.product, l.offer.unit)}, ${languageName(l.product.language)}`);
  return html`<li class="card home-store"><a class="home-store-id" href="#/suppliers?id=${f.s.id}">${monogram(f.s.name)}<span><b>${f.s.name}</b><small class="muted">${flag(f.s.country)} ${f.reviews ? tn("cred.reviews.count", f.reviews.count) : t("fact.reviews.none")}</small></span></a>
    <a href="#/suppliers?report=${f.s.id}" aria-label="${t("cred.report")}, ${f.s.name}, ${n(f.trust.score!)}">${trustRing(f.trust)}</a>
    <p class="tags">${stockPill(f.stock)}${reachPill(reachOf(f))}</p>
    ${open.length > 0 && html`<p class="fine">${open.join(". ")}</p>`}</li>`;
}
export function storesBlock(): Html {
  const all = reliableStores(shownSuppliers.map(factsOf));
  return section(t("home.reliable"), html`<p class="muted">${t("home.reliable.lead")}</p>
    ${all.length ? html`<ul class="home-stores">${all.slice(0, 9).map(storeLine)}</ul>` : html`<p class="quiet">${t("home.reliable.none")}</p>`}`, { text: tn("home.reliable.all", all.length), hash: "#/suppliers?trust=credible&sells=naruto" }, "open-block");
}

/* News about the game, not about single listings. */

const TOLD = ["official_update", "new_product", "msrp_published", "msrp_changed"];
const POSTS = ["announcement", "event"];
export function gameNews(): Html {
  const items = [
    ...live.feed.filter((i) => TOLD.includes(i.kind)).map((i) => ({ at: i.discovered_at, published: false, url: i.url as string | null, title: pick(i.title), from: term("item", i.kind), status: i.status, language: i.language as string | null })),
    ...allPosts().filter((p) => POSTS.includes(p.kind)).map((p) => ({ at: p.published_on ?? p.discovered_at, published: p.published_on !== null, url: p.url, title: pick(p.summary), from: channelById.get(p.channel)?.name ?? term("post.kind", p.kind), status: p.status, language: p.language as string | null })),
  ].toSorted((a, b) => b.at.localeCompare(a.at));
  return section(t("home.news"), items.length ? html`<ul class="home-news">${items.slice(0, 6).map((i) => html`<li class="card">
    <p class="tags"><time datetime="${i.at}">${t(i.published ? "home.news.published" : "home.news.found", { date: formatDate(i.at.slice(0, 10)) })}</time>${seal(i.status)}</p>
    <h3>${i.url ? outside(i.url, i.title) : i.title}</h3><p class="muted"><bdi>${i.from}</bdi></p></li>`)}</ul>` : html`<p class="quiet">${t("home.news.none")}</p>`, { text: t("nav.feed"), hash: "#/feed" }, "open-block");
}
