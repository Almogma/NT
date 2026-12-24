/** Cards that several pages share. */
import { accountOf } from "./accounts";
import type { Change } from "./activity";
import { credibilityOf, type Assessment } from "./credibility";
import { events, offers, productById, products, supplierById, type CalendarEvent, type Offer, type Product, type Supplier } from "./data";
import { daysBetween, formatDate, formatRange, formatStamp, relativeDays, today } from "./dates";
import { monogram, productArt } from "./art";
import { html, type Html } from "./html";
import { formatNumber, list, own, t, term, tn, tr } from "./i18n";
import { icon } from "./icons";
import { age, countryName, flag, kindInText, kindName, language, seal, state, supplierStatus, yesNo } from "./labels";
import { live } from "./live";
import { followsOffer } from "./mine";
import { formatAbout, formatMoney, formatPrice } from "./money";
import { byPrice, displayCurrency, isOpen, offerKey, toLead, type Lead } from "./offers";
import { bestPremium, known, offerPremium, officialPrice, premiumBadge, premiumDetails } from "./premiums";
import { sign, stage, stars, toneOf, trustRing } from "./signs";
import { mainReview, outOfFive, shippingStatus, shippingTone, storeChecked, takesPaypal } from "./stores";
import { followButton, outside } from "./view";
import { allocationFor, allocationTag } from "./views/allocation";
import { proofBox, reachTiles, verdict } from "./views/glance";
import { titleWarning } from "./views/identify";
import { purchaseLine } from "./views/purchase";

export const place = (s: Supplier): string =>
  s.country ? [s.city, countryName(s.country)].filter(Boolean).join(", ") : (s.region ?? t("country.none"));

/** "NT-01 booster box", in either language. */
export const offerTitle = (product: Product, unit: string): string => `${product.code ?? product.name} ${kindInText(unit)}`;

/** What the store asked before, when the monitoring has followed this listing long enough to know. */
export function priceMove(o: Offer): { before: number; percent: number; at: string } | "same" | null {
  if (!o.price) return null;
  const { amount, currency } = o.price;
  const points = live.history.find((h) => h.supplier === o.supplier && h.product === o.product && h.unit === o.unit)?.points.filter((x) => x.price?.currency === currency) ?? [];
  if (points.length < 2) return null;
  const last = points.findLast((x) => x.price!.amount !== amount);
  return last ? { before: last.price!.amount, percent: Math.round((amount / last.price!.amount - 1) * 100), at: last.at } : "same";
}
export function moveBadge(o: Offer): Html | null {
  const move = priceMove(o);
  if (!move || move === "same") return null;
  const way = move.percent < 0 ? "down" : "up";
  return html`<span class="move move-${way}">${icon(way)}${t(`card.move.${way}`, { n: formatNumber(Math.abs(move.percent)), price: formatMoney(move.before, o.price!.currency) })}</span>`;
}

export const trustLink = (s: Supplier): Html => html`<a class="ring-link" href="#/suppliers?report=${s.id}">${trustRing(credibilityOf(s.id))}<span class="sr">${t("cred.report")}, ${s.name}</span></a>`;

export const storeSigns = (s: Supplier): Html => {
  const paypal = takesPaypal(s);
  return html`<ul class="signs signs-three">
    ${sign("card", t("card.paypal"), toneOf(paypal), `${t("supplier.paypal")}: ${yesNo(paypal)}`)}
    ${sign("layers", t("card.wholesale"), toneOf(s.wholesale), `${t("supplier.wholesale")}: ${yesNo(s.wholesale)}`)}
    ${sign("box", t("card.cases"), toneOf(s.sells_cases), `${t("supplier.cases")}: ${yesNo(s.sells_cases)}`)}
  </ul>`;
};

/** One offer. The same card on every page, with room for one more button. */
export function leadCard({ offer: o, product, supplier, converted, perBox }: Lead, extra?: Html | null): Html {
  const currency = displayCurrency();
  const measured = offerPremium(o);
  const [ship, paypal] = [shippingStatus(supplier), takesPaypal(supplier)];
  return html`<li class="lead card">
    ${stage(product.language, html`<span class="lead-art">${productArt(product, o.unit)}</span>`, { start: language(product.language), end: followsOffer(o, supplier.country) && html`<span class="tag strong">${icon("star")}${t("offer.followed")}</span>` })}
    <div class="card-body">
      <p class="tags">${state(o.state)}${o.unit === "booster_case" && html`<span class="tag">${icon("box")}${t("card.sealed")}</span>`}${age(o.checked_at)}</p>
      <h3 class="card-title">${outside(o.url, offerTitle(product, o.unit), "lead-name")}</h3>
      <div class="card-store"><div><a href="#/suppliers?id=${supplier.id}">${supplier.name}</a><p class="muted">${flag(supplier.country)} ${place(supplier)}</p></div>${trustLink(supplier)}</div>
      <div class="card-price"><strong>${o.price ? formatPrice(o.price) : t("price.none")}</strong>
        ${converted !== null && o.price?.currency !== currency && html`<span>${t("price.about", { price: formatAbout(converted, currency) })}</span>`}</div>
      <p class="tags">${o.price && premiumBadge(measured)}${moveBadge(o)}
        ${perBox !== null && o.unit === "booster_case" && html`<span class="tag">${t("price.perbox", { price: formatAbout(perBox, currency) })}</span>`}
        ${o.quantity !== null && html`<span class="tag">${tn("offer.listed", o.quantity)}</span>`}${o.max_per_customer !== null && html`<span class="tag">${t("offer.max", { n: o.max_per_customer })}</span>`}${accountOf(supplier.id)?.to_buy === "required" && html`<a class="tag" href="#/suppliers?id=${supplier.id}">${icon("card")}${t("accounts.buy.required")}</a>`}</p>
      ${purchaseLine(o)}<p class="tags">${allocationTag(allocationFor(o))}</p>
      <ul class="signs">${sign("plane", t("card.israel"), shippingTone(ship), t(`ship.${ship}`))}${sign("card", t("card.paypal"), toneOf(paypal), `${t("supplier.paypal")}: ${yesNo(paypal)}`)}</ul>
      ${supplier.risks[0] && html`<p class="warn clamp">${icon("question")}<span>${own(supplier.risks[0])}</span></p>`}
      ${titleWarning(o)}
      ${(known(measured) || o.note) && html`<details class="card-details"><summary>${t("card.more")}</summary>${o.note && html`<p class="note">${tr(o.note)}</p>`}${o.quantity !== null && html`<p class="fine">${t("allocation.stock_note")}</p>`}${known(measured) && premiumDetails(measured)}</details>`}
      <div class="card-foot">
        ${outside(o.url, html`${icon("link")}${t("card.open")}`, "button small primary")}
        ${o.price && html`<a class="button small icon-only" href="#/calculator?add=${offerKey(o)}" aria-label="${t("do.calculate")}" title="${t("do.calculate")}">${icon("calculator")}</a>`}
        ${extra}
        <span class="card-checked">${t("date.checked", { when: formatStamp(o.checked_at) })}</span>
      </div>
    </div>
  </li>`;
}

export function leadTable(leads: Lead[], extra?: (l: Lead) => Html): Html {
  const currency = displayCurrency();
  return html`<div class="table-wrap" tabindex="0" role="region" aria-label="${t("prices.table")}"><table class="price-table">
    <thead><tr><th>${t("filter.product")}</th><th>${t("hunter.shop")}</th><th>${t("cred.title")}</th><th>${t("hunter.state")}</th><th class="num">${t("hunter.price")}</th><th class="num">${t("hunter.converted", { currency })}</th><th>${t("card.previous")}</th><th>${t("msrp.official")}</th><th>${t("card.israel")}</th><th>${t("hunter.checked")}</th>${extra && html`<th><span class="sr">${t("do.compare")}</span></th>`}</tr></thead>
    <tbody>${leads.map((l) => {
      const { offer: o, product, supplier } = l;
      const move = priceMove(o);
      return html`<tr class="lead">
        <td>${outside(o.url, offerTitle(product, o.unit), "lead-name")} ${language(product.language)}</td>
        <td>${flag(supplier.country)} <a href="#/suppliers?id=${supplier.id}">${supplier.name}</a><small class="block muted">${place(supplier)}</small></td>
        <td>${trustLink(supplier)}</td>
        <td>${state(o.state)}</td>
        <td class="num" data-label="${t("hunter.price")}">${o.price ? formatPrice(o.price) : html`<span class="muted">${t("prices.notshown")}</span>`}</td>
        <td class="num" data-label="${t("hunter.converted", { currency })}">${l.converted !== null && formatAbout(l.converted, currency)}</td>
        <td data-label="${t("card.previous")}">${o.price && (move === "same" ? html`<span class="muted">${t("card.move.same", { date: formatDate(live.history.find((h) => h.supplier === o.supplier && h.product === o.product && h.unit === o.unit)!.points[0]!.at) })}</span>` : (moveBadge(o) ?? html`<span class="muted">${t("card.move.unknown")}</span>`))}</td>
        <td data-label="${t("msrp.official")}">${o.price && premiumBadge(offerPremium(o))}</td>
        <td data-label="${t("card.israel")}">${t(`ship.${shippingStatus(supplier)}`)}</td>
        <td class="checked">${formatStamp(o.checked_at)} ${age(o.checked_at)}</td>
        ${extra && html`<td>${extra(l)}</td>`}
      </tr>`;
    })}</tbody>
  </table></div>`;
}

const countdown = (date: string): string => {
  const days = daysBetween(today(), date);
  return days < 0 ? t("card.out") : days === 0 ? t("card.today") : tn("card.days", days);
};

export function productCard(p: Product): Html {
  const listed = offers.filter((o) => o.product === p.id);
  const open = listed.filter(isOpen).length;
  const best = bestPremium(p.id);
  const low = listed.map((o) => toLead(o)).filter((l) => l.converted !== null).toSorted((a, b) => a.converted! - b.converted!)[0];
  const stores = new Set(listed.map((o) => o.supplier)).size;
  const closed = (["interest_list", "announced", "sold_out"] as const).find((value) => listed.some((o) => o.state === value));
  return html`<article class="product card product-${p.language}" id="${p.id}">
    <a class="product-art" href="#/products?id=${p.id}" tabindex="-1" aria-hidden="true">${stage(p.language, productArt(p), { start: language(p.language), end: p.release_date !== null && html`<span class="countdown">${icon("clock")}${countdown(p.release_date)}</span>` })}</a>
    <div class="card-body">
      <p class="tags">${p.code && html`<span class="code">${p.code}</span>`}<span class="muted">${kindName(p.kind)}</span> ${seal(p.status)}</p>
      <h2 class="card-title"><a href="#/products?id=${p.id}"><bdi>${p.name}</bdi></a></h2>
      ${p.name_ja && html`<p class="ja" lang="ja"><bdi>${p.name_ja}</bdi></p>`}
      <dl class="figures">
        <div><dt>${t("product.msrp")}</dt><dd>${officialPrice(p)}</dd></div>
        <div><dt>${t("card.lowest")}</dt><dd>${low ? html`<b>${formatAbout(low.converted!, displayCurrency())}</b> <small>${kindInText(low.offer.unit)}</small>` : html`<span class="muted">${t("price.none")}</span>`}</dd></div>
        <div><dt>${t("event.release")}</dt><dd>${p.release_date ? formatDate(p.release_date) : t("date.none")}</dd></div>
        <div><dt>${t("card.stores")}</dt><dd>${stores ? html`<a href="#/hunter?product=${p.id}&state=all">${tn("card.stores", stores)}</a>` : t("card.stores.none")}</dd></div>
      </dl>
      <p class="tags">${best && premiumBadge(best)}${open > 0 ? html`<span class="state state-preorder">${icon("check")}${tn("product.open", open)}</span>` : closed ? state(closed) : html`<span class="state">${t(listed.length ? "state.unknown" : "product.nolistings")}</span>`}</p>
      <div class="card-foot">
        <a class="button small primary" href="#/products?id=${p.id}">${t("card.view")}</a>
        <a class="button small icon-only" href="#/prices?product=${p.id}" aria-label="${t("card.prices")}, ${p.name}" title="${t("card.prices")}">${icon("chart")}</a>
        <a class="button small icon-only" href="#/alerts?product=${p.id}" aria-label="${t("do.alert")}, ${p.name}" title="${t("do.alert")}">${icon("bell")}</a>
        ${followButton("product", p.id, p.name, true)}
      </div>
    </div>
  </article>`;
}

export const supplierHead = (s: Supplier, level: "h1" | "h2" = "h2", ring = true): Html => {
  const name = level === "h1" ? html`<h1 tabindex="-1">${s.name}</h1>` : html`<h2><a href="#/suppliers?id=${s.id}">${s.name}</a></h2>`;
  return html`<div class="supplier-id">${monogram(s.name)}<div>${name}<p class="muted">${flag(s.country)} ${kindName(s.kind)}, ${place(s)}</p></div>${ring && trustLink(s)}</div>`;
};

/** Reviews from outside the store's own website, or a plain statement that none were read. */
export function reviewLine(s: Supplier): Html {
  const r = mainReview(s.id);
  if (!r) return html`<p class="review-line muted">${t("card.reviews.none")}</p>`;
  const rating = outOfFive(r);
  return html`<p class="review-line">${stars(rating)}<b>${formatNumber(rating)}</b><span class="muted">${tn("cred.reviews.count", r.count)}, ${term("platform", r.platform)}</span></p>`;
}

export function storeCard(s: Supplier, extra?: Html | null, note?: Html | null): Html {
  const a = credibilityOf(s.id);
  const mine = offers.filter((o) => o.supplier === s.id).map((o) => toLead(o)).toSorted(byPrice);
  const first = mine.find((l) => l.offer.price);
  const checked = storeChecked(s);
  const pays = s.payments.map((p) => term("pay", p.method));
  return html`<li class="supplier card status-edge-${s.status}">
    <div class="card-body">
      ${supplierHead(s, "h2", false)}
      ${verdict(s)}
      ${reachTiles(s)}
      ${proofBox(s)}
      ${note}
      ${((!note && s.status !== "needs_verification") || s.naruto_languages.length > 0) && html`<p class="tags">${!note && s.status !== "needs_verification" && supplierStatus(s.status)}${s.naruto_languages.map((l) => language(l))}</p>`}
      ${reviewLine(s)}
      ${storeSigns(s)}
      ${first
        ? html`<p class="store-offer"><span>${offerTitle(first.product, first.offer.unit)}</span><b>${formatPrice(first.offer.price!)}</b>${premiumBadge(offerPremium(first.offer))}</p>`
        : html`<p class="store-offer muted">${t(!s.naruto_listed ? "supplier.naruto.no" : s.kind === "distributor" ? "supplier.naruto.distributor" : "supplier.naruto.yes")}</p>`}
      <details class="card-details"><summary>${t("card.more")}</summary>
        <dl class="facts">
          <div><dt>${t("cred.coverage")}</dt><dd>${t("cred.coverage.value", { n: a.coverage })}</dd></div>
          <div><dt>${t("csv.status")}</dt><dd>${supplierStatus(s.status)}</dd></div>
          <div><dt>${t("supplier.payment")}</dt><dd>${pays.length ? list(pays) : t("unknown")}</dd></div>
          <div><dt>${t("supplier.listings")}</dt><dd>${mine.length ? html`<a href="#/suppliers?id=${s.id}">${tn("product.listings", mine.length)}</a>` : t("card.stores.none")}</dd></div>
        </dl>
        ${s.risks.map((r) => html`<p class="warn">${icon("question")}<span>${own(r)}</span></p>`)}
      </details>
      <div class="card-foot">
        <a class="button small primary" href="#/suppliers?id=${s.id}">${t("do.open")}</a>
        <a class="button small icon-only" href="#/suppliers?report=${s.id}" aria-label="${t("cred.report")}, ${s.name}" title="${t("cred.report")}">${icon("shield")}</a>
        ${s.website && outside(s.website, html`${icon("link")}<span class="sr">${t("supplier.visit")} ${s.name}</span>`, "button small icon-only")}
        ${extra}
        ${followButton("supplier", s.id, s.name, true)}
        ${checked && html`<span class="card-checked">${t("date.checked", { when: formatStamp(checked) })}</span>`}
      </div>
    </div>
  </li>`;
}

/** The class in words with how much evidence stands behind it. The score itself is in the dial. */
export const credibilityBand = (a: Assessment): Html => html`<span class="cred cred-${a.band}">${t(a.score === null && !a.checked ? "cred.unchecked" : `band.${a.band}`)}</span>`;

export const eventRow = (e: CalendarEvent, now = today()): Html => html`<li class="event-row event-${e.kind}">
  <time datetime="${e.start}">${e.start < now ? t("date.now") : relativeDays(now, e.start)}</time>
  <div><b>${tr(e.title)}</b><p class="tags"><span>${formatRange(e.start, e.end)}</span> ${language(e.language)} ${seal(e.status)}</p></div>
</li>`;

/** One change between visits, with a link to what changed. */
export function changeRow(c: Change, badges?: Html | null): Html | null {
  const [supplierId, productId, unit] = c.id.split("~");
  let name: string;
  let hash: string;
  let picture: Html | null;
  if (unit) {
    const product = productById.get(productId!);
    const supplier = supplierById.get(supplierId!);
    if (!product || !supplier) return null; // The listing has since left the data.
    name = t("change.offer", { item: offerTitle(product, unit), shop: supplier.name });
    hash = `#/hunter?product=${product.id}&state=all`;
    picture = productArt(product, unit);
  } else if (c.kind === "supplier_new") {
    const supplier = supplierById.get(c.id);
    if (!supplier) return null;
    name = `${supplier.name}, ${place(supplier)}`;
    hash = `#/suppliers?id=${supplier.id}`;
    picture = monogram(supplier.name);
  } else if (c.kind === "event_new") {
    const event = events.find((e) => e.id === c.id);
    if (!event) return null;
    name = `${tr(event.title)}, ${formatRange(event.start, event.end)}`;
    hash = `#/calendar?month=${event.start.slice(0, 7)}`;
    picture = null;
  } else {
    const product = products.find((p) => p.id === c.id);
    if (!product) return null;
    name = `${product.code ?? ""} ${product.name}`.trim();
    hash = `#/products?id=${product.id}`;
    picture = productArt(product);
  }
  const shown = (value: string | number | undefined) =>
    typeof value === "number" ? formatMoney(value, c.currency!) : value ? formatDate(value) : t("date.none");
  return html`<li class="change change-${c.kind}">
    <span class="change-art">${picture ?? icon("clock")}</span>
    <div><b>${term("change", c.kind)}</b><a href="${hash}">${name}</a>${c.before !== undefined && html`<span>${t("change.fromto", { before: shown(c.before), after: shown(c.after) })}</span>`}${badges}</div>
    <time datetime="${c.seenAt}">${formatStamp(c.seenAt)}</time>
  </li>`;
}
