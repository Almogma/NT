/** Cards that several pages share. */
import type { Change } from "./activity";
import { events, offers, productById, products, supplierById, type CalendarEvent, type Product, type Supplier } from "./data";
import { formatDate, formatRange, formatStamp, relativeDays, today } from "./dates";
import { monogram, productArt } from "./art";
import { html, type Html } from "./html";
import { own, t, term, tn, tr } from "./i18n";
import { icon } from "./icons";
import { age, countryName, flag, kindInText, kindName, language, seal, state, supplierStatus } from "./labels";
import { followsOffer } from "./mine";
import { formatAbout, formatMoney, formatPrice } from "./money";
import { displayCurrency, isOpen, offerKey, type Lead } from "./offers";
import { bestPremium, known, offerPremium, officialPrice, premiumBadge, premiumDetails } from "./premiums";
import { followButton, outside } from "./view";

export const place = (s: Supplier): string =>
  s.country ? [s.city, countryName(s.country)].filter(Boolean).join(", ") : (s.region ?? t("country.none"));

/** "NT-01 booster box", in either language. */
export const offerTitle = (product: Product, unit: string): string => `${product.code ?? product.name} ${kindInText(unit)}`;

export function leadCard({ offer: o, product, supplier, converted, perBox }: Lead, extra?: Html | null): Html {
  const currency = displayCurrency();
  const measured = offerPremium(o);
  return html`<li class="lead">
    <div class="lead-art">${productArt(product, o.unit)}</div>
    <div class="lead-main">
      <p class="lead-title">${outside(o.url, offerTitle(product, o.unit), "lead-name")} ${language(product.language)}</p>
      <p class="lead-shop">${flag(supplier.country)} <a href="#/suppliers?id=${supplier.id}">${supplier.name}</a><span class="muted">${place(supplier)}</span></p>
      <p class="tags">${state(o.state)}${o.quantity !== null && html`<span class="tag">${tn("offer.listed", o.quantity)}</span>`}${o.max_per_customer !== null && html`<span class="tag">${t("offer.max", { n: o.max_per_customer })}</span>`}${age(o.checked_at)}${followsOffer(o, supplier.country) && html`<span class="tag strong">${icon("star")}${t("offer.followed")}</span>`}</p>
      ${known(measured) && premiumDetails(measured)}
      ${o.note && html`<p class="note">${tr(o.note)}</p>`}
      ${supplier.risks[0] && html`<p class="warn">${icon("question")}<span>${own(supplier.risks[0])}</span></p>`}
    </div>
    <div class="lead-price">
      <strong>${o.price ? formatPrice(o.price) : t("price.none")}</strong>
      ${o.price && premiumBadge(measured)}
      ${converted !== null && o.price?.currency !== currency && html`<span>${t("price.about", { price: formatAbout(converted, currency) })}</span>`}
      ${perBox !== null && o.unit === "booster_case" && html`<span>${t("price.perbox", { price: formatAbout(perBox, currency) })}</span>`}
      <span class="muted">${t("date.checked", { when: formatStamp(o.checked_at) })}</span>
      ${o.price && html`<a class="button small" href="#/calculator?add=${offerKey(o)}">${t("do.calculate")}</a>`}
      ${extra}
    </div>
  </li>`;
}

export function productCard(p: Product): Html {
  const listed = offers.filter((o) => o.product === p.id);
  const open = listed.filter(isOpen).length;
  const best = bestPremium(p.id);
  return html`<article class="product product-${p.language}" id="${p.id}">
    <a class="product-art" href="#/products?id=${p.id}" tabindex="-1" aria-hidden="true">${productArt(p)}</a>
    <div class="product-body">
      <p class="tags">${language(p.language)} ${seal(p.status)}</p>
      <h2><a href="#/products?id=${p.id}">${p.code && html`<span class="code">${p.code}</span> `}<bdi>${p.name}</bdi></a></h2>
      ${p.name_ja && html`<p class="ja" lang="ja"><bdi>${p.name_ja}</bdi></p>`}
      <dl>
        <div><dt>${t("filter.type")}</dt><dd>${kindName(p.kind)}</dd></div>
        <div><dt>${t("event.release")}</dt><dd>${p.release_date ? html`${formatDate(p.release_date)} <small>${relativeDays(today(), p.release_date)}</small>` : t("date.none")}</dd></div>
        <div><dt>${t("product.msrp")}</dt><dd>${officialPrice(p)}</dd></div>
        ${best && html`<div><dt>${t("prices.low")}</dt><dd>${premiumBadge(best)}</dd></div>`}
      </dl>
      <div class="product-foot">
        ${listed.length > 0
          ? html`<a href="#/hunter?product=${p.id}">${tn("product.listings", listed.length)}${open > 0 && html`, <b>${tn("product.open", open)}</b>`}</a>`
          : html`<span class="muted">${t("product.nolistings")}</span>`}
        ${followButton("product", p.id, p.name, true)}
      </div>
    </div>
  </article>`;
}

export const supplierHead = (s: Supplier, level: "h1" | "h2" = "h2"): Html => {
  const name = level === "h1" ? html`<h1 tabindex="-1">${s.name}</h1>` : html`<h2><a href="#/suppliers?id=${s.id}">${s.name}</a></h2>`;
  return html`<div class="supplier-id">${monogram(s.name)}<div>${name}<p class="muted">${flag(s.country)} ${kindName(s.kind)}, ${place(s)}</p></div></div>
    <p class="tags">${supplierStatus(s.status)}</p>`;
};

export const eventRow = (e: CalendarEvent, now = today()): Html => html`<li class="event-row event-${e.kind}">
  <time datetime="${e.start}">${e.start < now ? t("date.now") : relativeDays(now, e.start)}</time>
  <div><b>${tr(e.title)}</b><p class="tags"><span>${formatRange(e.start, e.end)}</span> ${language(e.language)} ${seal(e.status)}</p></div>
</li>`;

/** One change between visits, with a link to what changed. */
export function changeRow(c: Change): Html | null {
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
    <div><b>${term("change", c.kind)}</b><a href="${hash}">${name}</a>${c.before !== undefined && html`<span>${t("change.fromto", { before: shown(c.before), after: shown(c.after) })}</span>`}</div>
    <time datetime="${c.seenAt}">${formatStamp(c.seenAt)}</time>
  </li>`;
}
