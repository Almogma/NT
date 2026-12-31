/** The part of the prices page that measures listings against Bandai's official prices. */
import { offerLanguage, offerTitle, place } from "../cards";
import { products, type Product } from "../data";
import { html, type Html } from "../html";
import { formatNumber, list, own, t, tn } from "../i18n";
import { flag, language, supplierStatus } from "../labels";
import { byDoor, type DoorWay } from "../door";
import { bestWay, gapText, sumText } from "../doors";
import { comparable } from "../market";
import { formatAbout, formatMoney, showPrice } from "../money";
import { byPremium, market, premiumByLanguage, withinPremium } from "../msrp";
import { displayCurrency, offerKey, type Lead } from "../offers";
import { asOfferLike, bandLegend, crossRegion, estimateOf, known, offerPremium, premiumBadge, premiumDetails, type Result } from "../premiums";
import { empty, firstOf, outside, section, select } from "../view";
import { shippingStatus } from "../stores";

interface Row {
  lead: Lead;
  premium: Result;
  landed: DoorWay | null;
}

const SORTS: Record<string, (a: Row, b: Row) => number> = {
  premium: (a, b) => byPremium(a.premium, b.premium),
  price: (a, b) => (a.lead.perBox ?? a.lead.converted ?? Infinity) - (b.lead.perBox ?? b.lead.converted ?? Infinity),
  landed: (a, b) => byDoor(a.landed, b.landed),
  country: (a, b) => place(a.lead.supplier).localeCompare(place(b.lead.supplier)),
};
const SHOWN = 20;
const LIMITS = ["0", "25", "50", "100"] as const;

export const againstFilters = (params: URLSearchParams): Html => html`
  ${select(t("msrp.filter"), "premium", [["", t("filter.all")], ...LIMITS.map((n): [string, string] => [n, t(`msrp.filter.${n}`)])], params)}
  ${select(t("filter.sort"), "sort", (["premium", "price", "landed", "country"] as const).map((k): [string, string] => [k === "premium" ? "" : k, t(`msrp.sort.${k}`)]), params)}`;

/** Says once, above the listings, which products Bandai has not priced. */
export function reasonNote(leads: Lead[]): Html | null {
  const unpriced = leads.filter((l) => {
    const p = offerPremium(l.offer);
    return !known(p) && p.reason === "msrp_unpublished";
  });
  const names = [...new Set(unpriced.map((l) => l.product.code ?? l.product.name))];
  return names.length ? html`<p class="quiet">${t("msrp.why.none", { names: list(names) })}</p>` : null;
}

const unknown = (): Html => html`<span class="muted">${t("unknown")}</span>`;
const TAXES = new Set(["sales_tax", "transit_import", "duty", "vat", "clearance"]);

function line({ lead: { offer: o, product: p, supplier: s }, premium: m, landed }: Row): Html {
  const cell = (label: string, content: Html | string | null, num = false) => html`<td class="${num && "num"}" data-label="${label}">${content}</td>`;
  const taxes = landed?.parts.filter((x) => TAXES.has(x.key)).reduce((sum, x) => sum + x.ils!, 0) ?? null;
  const open = landed !== null && landed.missing.length > 0;
  return html`<tr>
    <td>${flag(s.country)} <a href="#/suppliers?id=${s.id}">${s.name}</a><small class="block muted">${place(s)}</small></td>
    <td>${outside(o.url, offerTitle(p, o.unit))} ${offerLanguage(p, o)}</td>
    ${cell(t("msrp.against"), known(m) || estimateOf(m) ? premiumDetails(m) : html`<span class="muted">${t("product.msrp.none")}</span>`)}
    ${cell(t("msrp.col.price"), html`${showPrice(o.price!)}${o.price_kind === "deposit" && html`<small class="block muted">${t("price.deposit.only")}</small>`}`, true)}
    ${cell(t("msrp.col.premium"), premiumBadge(m))}
    ${cell(t("msrp.col.multiplier"), known(m) ? `${formatNumber(Math.round(m.multiplier * 100) / 100)}x` : "–", true)}
    ${cell(t("msrp.col.shipping"), s.shipping.cost ? own(s.shipping.cost) : html`<span class="muted">${t("unknown")}</span>`)}
    ${cell(t("msrp.col.tax"), taxes === null ? unknown() : t(open ? "door.sum.atleast" : "door.sum", { price: formatMoney(Math.round(taxes), "ILS") }), true)}
    ${cell(t("hunter.landed"), landed ? html`${sumText(landed)}${gapText(landed) && html`<small class="block muted">${gapText(landed)}</small>`}` : unknown(), true)}
    ${cell(t("msrp.col.israel"), t(`ship.${shippingStatus(s)}`))}
    ${cell(t("msrp.col.status"), supplierStatus(s.status))}
    <td><a class="button small" href="#/calculator?add=${offerKey(o)}">${t("do.calculate")}</a></td>
  </tr>`;
}

/** Averages for one product, each seller counted once. */
function standings(product: Product, leads: Lead[]): Html | null {
  const currency = displayCurrency();
  const unit = product.units.some((u) => u.kind === "booster_box") ? "booster_box" : product.kind;
  const m = market(leads.map((l) => asOfferLike(l.offer)), product, unit, currency, { crossRegion: crossRegion() });
  if (!m.lowest || !m.highest || m.average === null) return null;
  return html`<tr>
    <td><a href="#/products?id=${product.id}">${offerTitle(product, unit)}</a> ${language(product.language)}</td>
    <td class="num" data-label="${t("msrp.sellers")}">${formatNumber(m.sellers)}</td>
    <td class="num" data-label="${t("msrp.lowest")}">${formatAbout(m.lowest.amount, currency)} ${premiumBadge(m.lowest.premium)}</td>
    <td class="num" data-label="${t("msrp.average")}">${formatAbout(m.average, currency)}</td>
    <td class="num" data-label="${t("msrp.highest")}">${formatAbout(m.highest.amount, currency)} ${premiumBadge(m.highest.premium)}</td>
    <td class="num" data-label="${t("msrp.average.premium")}">${m.average_percent === null ? "–" : percent(m.average_percent)}</td>
  </tr>`;
}

export const percent = (value: number): Html => html`<bdi dir="ltr">${value > 0 ? "+" : ""}${formatNumber(Math.round(value))}%</bdi>`;

export function against(leads: Lead[], params: URLSearchParams): Html {
  const limit = params.get("premium") ?? "";
  const priced = leads.filter((l) => l.offer.price);
  // A deposit is not what the goods cost, so no average or lowest price counts it.
  const payable = priced.filter((l) => comparable(l.offer));
  const rows = priced
    .map((lead): Row => ({ lead, premium: offerPremium(lead.offer), landed: bestWay(lead.offer) }))
    .filter((r) => limit === "" || withinPremium(known(r.premium) ? r.premium.percent : null, Number(limit)))
    .toSorted(SORTS[params.get("sort") ?? ""] ?? SORTS.premium);
  const head = [["msrp.col.supplier"], ["filter.product"], ["msrp.official"], ["msrp.col.price", 1], ["msrp.col.premium"], ["msrp.col.multiplier", 1], ["msrp.col.shipping"], ["msrp.col.tax", 1], ["hunter.landed", 1], ["msrp.col.israel"], ["msrp.col.status"]] as const;
  const editions = premiumByLanguage(payable.map((l) => asOfferLike(l.offer)), { crossRegion: crossRegion() });
  return html`
    <p class="muted">${t("msrp.lead")}</p>
    ${reasonNote(priced)}
    ${bandLegend()}
    ${rows.length
      ? firstOf(rows, SHOWN, (some) => html`<div class="table-wrap" tabindex="0" role="region" aria-label="${t("msrp.table")}"><table class="price-table wide-table">
          <thead><tr>${head.map(([key, num]) => html`<th class="${num && "num"}">${t(key)}</th>`)}<th><span class="sr">${t("nav.calculator")}</span></th></tr></thead>
          <tbody>${some.map(line)}</tbody></table></div>`, (n) => tn("prices.rest", n))
      : empty(t("hunter.none"), { text: t("do.clear.filters"), hash: "#/prices?tab=msrp" })}
    ${section(t("msrp.markets"), html`<div class="table-wrap"><table class="price-table">
      <thead><tr><th>${t("filter.product")}</th><th class="num">${t("msrp.sellers")}</th><th class="num">${t("msrp.lowest")}</th><th class="num">${t("msrp.average")}</th><th class="num">${t("msrp.highest")}</th><th class="num">${t("msrp.average.premium")}</th></tr></thead>
      <tbody>${products.map((p) => standings(p, payable))}</tbody></table></div><p class="fine">${t("msrp.asking")}</p>`)}
    ${section(t("msrp.bylanguage"), html`<div class="stats">${(["en", "ja"] as const).map((code) => {
      const e = editions[code];
      return html`<div class="stat"><span>${t(`edition.${code}`)}</span><strong>${e.average_percent === null ? "–" : percent(e.average_percent)}</strong><small>${e.listings ? t("filter.count", { n: e.listings, total: payable.filter((l) => l.product.language === code).length }) : t("msrp.bylanguage.none")}</small></div>`;
    })}</div>`)}`;
}
