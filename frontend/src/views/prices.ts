import { landedUnit } from "../assumptions";
import { offerTitle } from "../cards";
import { bars } from "../charts";
import { offers, products } from "../data";
import { formatDate, formatStamp } from "../dates";
import { html, type Html } from "../html";
import { formatNumber, list, t, tn, tr } from "../i18n";
import { age, countryName, flag, language, languageName, state } from "../labels";
import { formatAbout, formatMoney, priceText, rates, showPrice } from "../money";
import { byPrice, displayCurrency, isOpen, offerKey, toLead, type Lead } from "../offers";
import { offerPremium, estimateTable, officialTable, premiumBadge } from "../premiums";
import { empty, header, link, outside, section, select, stockToggle, tabs, type View } from "../view";
import { against, againstFilters } from "./against";
import { historyOf } from "./history";
import { inStock } from "../stock";

/** How many a long list shows before the rest is asked for. */
const FIRST = 12;
const isBoxed = (unit: string): boolean => unit === "booster_box" || unit === "booster_case";
const packs = (l: Lead): number | null => l.product.units.find((u) => u.kind === "booster_box" && u.contains === "booster_pack")?.quantity ?? null;

/** Boxes of different sets are different goods: each one is named, and no "cheapest" is drawn from them. */
const severalSets = (leads: Lead[]): boolean => new Set(leads.filter((l) => l.perBox !== null).map((l) => l.product.code)).size > 1;

function chart(leads: Lead[], label: string): Html {
  const currency = displayCurrency();
  const boxed = leads.filter((l) => l.perBox !== null);
  if (!boxed.length) return html`<p class="quiet">${t("price.none")}</p>`;
  const several = severalSets(boxed);
  const mixed = boxed.some((l) => isOpen(l.offer)) && boxed.some((l) => !isOpen(l.offer));
  const drawn = boxed.map((l) => ({
    label: html`${flag(l.supplier.country)} <a href="#/suppliers?id=${l.supplier.id}">${l.supplier.name}</a>${l.offer.unit === "booster_case" && html` <small>${t("kind.booster_case")}</small>`}${several && html`<small class="block">${l.product.code}, ${languageName(l.product.language)}</small>`}`,
    value: l.perBox!,
    text: l.offer.unit === "booster_box" ? priceText(l.offer.price!) : formatAbout(l.perBox!, currency),
    quiet: !isOpen(l.offer),
    title: `${l.supplier.name}: ${priceText(l.offer.price!)}, ${t("date.checked", { when: formatStamp(l.offer.checked_at) })}`,
  }));
  // Both parts are drawn to one scale, so a bar behind the fold compares with those before it.
  const most = Math.max(...drawn.map((r) => r.value));
  return html`${mixed && html`<p class="legend"><span class="swatch">${t("prices.chart.open")}</span><span class="swatch quiet-swatch">${t("prices.chart.closed")}</span></p>`}
    <div class="price-bars">${bars(drawn.slice(0, FIRST), label, most)}
    ${drawn.length > FIRST && html`<details class="orders-rest"><summary>${tn("prices.rest", drawn.length - FIRST)}</summary>${bars(drawn.slice(FIRST), label, most)}</details>`}</div>`;
}

function table(rows: Lead[]): Html {
  const currency = displayCurrency();
  return html`<div class="table-wrap" tabindex="0" role="region" aria-label="${t("prices.table")}"><table class="price-table">
    <thead><tr><th>${t("filter.product")}</th><th>${t("hunter.shop")}</th><th>${t("hunter.state")}</th><th class="num">${t("hunter.price")}</th><th class="num">${t("prices.perbox", { currency })}</th><th class="num">${t("prices.perpack")}</th><th>${t("msrp.against")}</th><th class="num">${t("hunter.landed")}</th><th>${t("hunter.checked")}</th><th><span class="sr">${t("nav.calculator")}</span></th></tr></thead>
    <tbody>${rows.map((l) => {
      const { offer: o, product: p, supplier: s, perBox } = l;
      const each = packs(l);
      const cost = o.price && landedUnit(o.price);
      return html`<tr>
        <td>${outside(o.url, offerTitle(p, o.unit))} ${language(p.language)}${o.note && html`<p class="note">${tr(o.note)}</p>`}</td>
        <td>${flag(s.country)} <a href="#/suppliers?id=${s.id}">${s.name}</a><small class="block">${countryName(s.country)}</small></td>
        <td>${state(o.state)}${o.quantity !== null && html`<small class="block">${tn("offer.listed", o.quantity)}</small>`}${o.max_per_customer !== null && html`<small class="block">${t("offer.max", { n: o.max_per_customer })}</small>`}</td>
        <td class="num" data-label="${t("hunter.price")}">${o.price ? showPrice(o.price) : html`<span class="muted">${t("prices.notshown")}</span>`}</td>
        <td class="num" data-label="${t("hunter.perbox")}">${perBox !== null ? formatMoney(perBox, currency) : o.price && isBoxed(o.unit) && html`<span class="muted">${t("prices.norate")}</span>`}</td>
        <td class="num" data-label="${t("prices.perpack")}">${perBox !== null && each && formatMoney(perBox / each, currency)}</td>
        <td data-label="${t("msrp.against")}">${o.price && premiumBadge(offerPremium(o))}</td>
        <td class="num" data-label="${t("hunter.landed")}">${cost && formatAbout(cost.total, "ILS")}</td>
        <td class="checked">${formatStamp(o.checked_at)} ${age(o.checked_at)}</td>
        <td>${o.price && html`<a class="button small" href="#/calculator?add=${offerKey(o)}">${t("do.calculate")}</a>`}</td>
      </tr>`;
    })}</tbody>
  </table></div>`;
}

function countries(rows: Lead[]): Html {
  const currency = displayCurrency();
  const groups = [...Map.groupBy(rows.filter((l) => l.perBox !== null && l.supplier.country), (l) => l.supplier.country!)].map(([code, group]) => ({ code, best: group[0]!, stores: new Set(group.map((l) => l.supplier.id)).size }));
  if (!groups.length) return empty(t("hunter.none"));
  return html`${section(t("prices.cheapest"), html`<div class="price-bars">${bars(groups.map((g) => ({
      label: html`${flag(g.code)} ${countryName(g.code)}`,
      value: g.best.perBox!,
      text: g.best.offer.unit === "booster_box" ? priceText(g.best.offer.price!) : formatAbout(g.best.perBox!, currency),
      quiet: !isOpen(g.best.offer),
      title: g.best.supplier.name,
    })), t("prices.cheapest"))}</div>`)}
    <div class="table-wrap"><table>
      <thead><tr><th>${t("filter.country")}</th><th>${t("hunter.shop")}</th><th class="num">${t("prices.cheapest")}</th><th>${t("hunter.state")}</th><th class="num">${t("prices.stores")}</th></tr></thead>
      <tbody>${groups.map((g) => html`<tr><td>${flag(g.code)} <a href="#/suppliers?country=${g.code}">${countryName(g.code)}</a></td><td><a href="#/suppliers?id=${g.best.supplier.id}">${g.best.supplier.name}</a></td><td class="num">${formatMoney(g.best.perBox!, currency)}</td><td>${state(g.best.offer.state)}</td><td class="num">${formatNumber(g.stores)}</td></tr>`)}</tbody>
    </table></div>`;
}

export const pricesView: View = {
  render(params) {
    const product = params.get("product") ?? "";
    const only = params.get("only") ?? "";
    const tab = params.get("tab") ?? "";
    const currency = displayCurrency();
    const rows = offers.filter((o) => (!product || o.product === product) && (only !== "open" || isOpen(o)) && (!params.has("instock") || inStock(o))).map((o) => toLead(o)).toSorted(byPrice);
    const boxes = rows.map((l) => l.perBox).filter((x) => x !== null);
    const [low, middle, high] = [boxes[0], boxes[Math.floor((boxes.length - 1) / 2)], boxes.at(-1)];
    const missing = [...new Set(rows.flatMap((l) => (l.offer.price && landedUnit(l.offer.price)?.missing) || []))];
    const now = rates();
    const figure = (label: string, value: number, sub: string | null) => html`<div class="stat"><span>${label}</span><strong>${formatAbout(value, currency)}</strong><small>${sub}</small></div>`;
    const above = (value: number) => (value > low! ? t("prices.spread", { n: Math.round((value / low! - 1) * 100) }) : null);
    const view = (value: string, text: string) => ({ text, hash: link("prices", params, { tab: value }), on: tab === value });
    return html`
      ${header(t("nav.prices"), t("prices.lead"))}
      ${tabs(t("prices.tabs"), [view("", t("prices.tab.all")), view("countries", t("prices.tab.countries")), view("editions", t("prices.tab.editions")), view("msrp", t("msrp.tab")), view("official", t("msrp.tab.official")), view("history", t("prices.tab.history"))])}
      <form class="filters" data-filters>
        <input type="hidden" name="tab" value="${tab}" />
        ${tab !== "editions" && tab !== "official" && select(t("filter.product"), "product", [["", t("filter.all")], ...products.filter((p) => offers.some((o) => o.product === p.id)).map((p): [string, string] => [p.id, `${p.code ?? p.name}, ${languageName(p.language)}`])], params)}
        ${tab !== "history" && tab !== "official" && select(t("filter.show"), "only", [["", t("prices.only.all")], ["open", t("prices.only.open")]], params)}
        ${tab === "msrp" && againstFilters(params)}
        ${tab !== "history" && tab !== "official" && stockToggle(params)}
        <output>${tab !== "history" && tab !== "official" && tab !== "msrp" && tn("prices.count", rows.length)}</output>
      </form>
      ${tab === "history"
        ? historyOf((h) => !product || h.product === product)
        : tab === "msrp"
          ? against(rows, params)
        : tab === "official"
          ? html`<p class="muted">${t("msrp.official.lead")}</p>${officialTable(products)}${estimateTable(products)}`
        : tab === "countries"
          ? countries(rows)
          : tab === "editions"
            ? html`<p class="muted">${t("prices.editions.lead")}</p><div class="split even">${(["en", "ja"] as const).map((code) => {
                const mine = rows.filter((l) => l.product.language === code);
                return section(t(`edition.${code}`), mine.some((l) => l.perBox !== null) ? chart(mine, t(`edition.${code}`)) : html`<p class="quiet">${t("prices.editions.none", { language: languageName(code) })}</p>`);
              })}</div>`
            : !rows.length
              ? empty(t("hunter.none"), { text: t("do.clear.filters"), hash: "#/prices" })
              : html`${low !== undefined && html`${!severalSets(rows) && html`<div class="stats">${figure(t("prices.low"), low, rows[0]!.supplier.name)}${figure(t("prices.middle"), middle!, above(middle!))}${figure(t("prices.high"), high!, above(high!))}</div>`}
                  ${section(t("prices.chart", { currency }), chart(rows, t("prices.chart", { currency })))}`}
                ${table(rows.slice(0, FIRST))}
                ${rows.length > FIRST && html`<details class="orders-rest"><summary>${tn("prices.rest", rows.length - FIRST)}</summary>${table(rows.slice(FIRST))}</details>`}
                <p class="fine">${missing.length ? t("prices.landed.help", { missing: list(missing.map((m) => t(`cost.${m}`))) }) : t("prices.landed.full")}</p>`}
      <p class="fine">${now?.date ? t("prices.rates", { source: now.source, date: formatDate(now.date) }) : html`<a href="#/calculator">${t("prices.rates.none")}</a>`}</p>
    `;
  },
};
