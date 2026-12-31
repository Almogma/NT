import { holdOf } from "../held";
import { supplierHead } from "../cards";
import { credibilityOf } from "../credibility";
import { forwarders, offers, products, shownSuppliers, suppliers, type Supplier } from "../data";
import { html, type Html } from "../html";
import { formatNumber, list, own, t, tn } from "../i18n";
import { countryName, flag, kindName, productLabel, supplierStatusName } from "../labels";
import { formatAbout } from "../money";
import { displayCurrency, isOpen, toLead, type Lead } from "../offers";
import { known, offerPremium, premiumBadge } from "../premiums";
import { empty, header, link, outside, section, select, sourceLink, stockToggle, tabs, type View } from "../view";
import { storeHas } from "../stock";
import { reachesIsrael } from "../stores";
import { worldMap } from "../worldmap";
import { bandOptions, passesBand } from "./report";

/** The lowest premium in a country, or why none can be measured. */
function bestOf(leads: Lead[]): ReturnType<typeof offerPremium> | null {
  const all = leads.filter((l) => l.offer.price).map((l) => offerPremium(l.offer));
  return all.filter(known).toSorted((a, b) => a.percent - b.percent)[0] ?? all[0] ?? null;
}

const sells = (s: Supplier, edition: string): boolean => (s.naruto_languages as string[]).includes(edition) || offers.some((o) => o.supplier === s.id && o.product.endsWith(`-${edition}`));
const LAYERS = {
  confirmed: (s: Supplier) => s.status === "verified_supplier",
  naruto: (s: Supplier) => s.naruto_listed,
  potential: (s: Supplier) => !s.naruto_listed,
  en: (s: Supplier) => sells(s, "en"),
  ja: (s: Supplier) => sells(s, "ja"),
  open: (s: Supplier) => offers.some((o) => o.supplier === s.id && isOpen(o)),
  israel: reachesIsrael,
  wholesale: (s: Supplier) => s.wholesale === true,
};
type Layer = keyof typeof LAYERS;

function stores(params: URLSearchParams): Html {
  const country = params.get("country") ?? "";
  const layer = params.get("layer") ?? "";
  const [product, status, kind, trust] = ["product", "status", "kind", "trust"].map((k) => params.get(k) ?? "");
  const chosen = shownSuppliers.filter((s) =>
    (!(layer in LAYERS) || LAYERS[layer as Layer](s)) && (!product || offers.some((o) => o.supplier === s.id && o.product === product)) &&
    (!params.has("instock") || storeHas(s.id, product ? [product] : [])) &&
    (!status || s.status === status) && (!kind || s.kind === kind) && (!trust || passesBand(credibilityOf(s.id), trust)));
  const groups = Map.groupBy(chosen.filter((s) => s.country), (s) => s.country!);
  const counts = new Map([...groups].map(([code, group]) => [code, group.length]));
  const here = groups.get(country) ?? [];
  const nowhere = chosen.filter((s) => !s.country);
  const currency = displayCurrency();
  const rows = [...groups].map(([code, group]) => {
    const leads = offers.filter((o) => group.some((s) => s.id === o.supplier)).map((o) => toLead(o));
    const open = leads.filter((l) => isOpen(l.offer));
    const boxes = open.filter((l) => !holdOf(l.offer)).map((l) => l.perBox).filter((x) => x !== null);
    return { code, stores: group.length, naruto: group.filter((s) => s.naruto_listed).length, israel: group.filter(reachesIsrael).length, open: open.length, best: boxes.length ? Math.min(...boxes) : null, premium: bestOf(open) };
  }).toSorted((a, b) => (a.best ?? Infinity) - (b.best ?? Infinity) || b.stores - a.stores);
  const kept = new URLSearchParams([...params].filter(([key, value]) => key !== "country" && value));
  const all: [string, string] = ["", t("filter.all")];
  const has = (key: "status" | "kind") => [...new Set(suppliers.map((s) => s[key]))];
  return html`
    <form class="filters" data-filters>
      ${select(t("filter.country"), "country", [all, ...[...new Set([...groups.keys(), ...(country ? [country] : [])])].map((c): [string, string] => [c, countryName(c)]).toSorted((a, b) => a[1].localeCompare(b[1]))], params)}
      ${select(t("filter.product"), "product", [all, ...products.filter((p) => offers.some((o) => o.product === p.id)).map((p): [string, string] => [p.id, productLabel(p)])], params)}
      ${select(t("csv.status"), "status", [all, ...has("status").map((k): [string, string] => [k, supplierStatusName(k as Supplier["status"])])], params)}
      ${select(t("filter.type"), "kind", [all, ...has("kind").map((k): [string, string] => [k, kindName(k)])], params)}
      ${select(t("cred.filter"), "trust", bandOptions(), params)}
      ${select(t("map.layer"), "layer", [["", t("filter.all")], ...(Object.keys(LAYERS) as Layer[]).map((k): [string, string] => [k, t(`map.layer.${k}`)])], params)}
      ${stockToggle(params)}
      <output>${t("filter.count", { n: chosen.length, total: shownSuppliers.length })}</output></form>
    ${worldMap(counts, country, (code) => link("map", kept, { country: code }))}
    ${!chosen.length && html`<p class="quiet">${t("map.none")}</p>`}
    <p class="fine">${t("map.help")} ${nowhere.length > 0 && t("map.unplaced", { names: list(nowhere.map((s) => s.name)) })}</p>
    ${here.length > 0 && section(`${countryName(country)}: ${tn("map.stores", here.length)}`, html`<ul class="suppliers">${here.map((s) => html`<li class="supplier status-edge-${s.status}">${supplierHead(s)}</li>`)}</ul>`, { text: t("nav.suppliers"), hash: `#/suppliers?country=${country}` })}
    ${rows.length > 0 && section(t("map.table"), html`<div class="table-wrap"><table>
      <thead><tr><th>${t("filter.country")}</th><th class="num">${t("prices.cheapest")}</th><th>${t("msrp.against")}</th><th class="num">${t("map.col.open")}</th><th class="num">${t("map.col.stores")}</th><th class="num">${t("map.col.naruto")}</th><th class="num">${t("map.col.israel")}</th></tr></thead>
      <tbody>${rows.map((r) => html`<tr class="${r.code === country && "on"}"><td>${flag(r.code)} <a href="${link("map", params, { country: r.code })}">${countryName(r.code)}</a></td><td class="num">${r.best === null ? html`<span class="muted">–</span>` : formatAbout(r.best, currency)}</td><td>${r.premium && premiumBadge(r.premium)}</td>${[r.open, r.stores, r.naruto, r.israel].map((n) => html`<td class="num">${formatNumber(n)}</td>`)}</tr>`)}</tbody>
    </table></div>`)}`;
}

function warehouses(params: URLSearchParams): Html {
  if (!forwarders.length) return empty(t("map.nowarehouses"));
  const country = params.get("country") ?? "";
  const counts = new Map<string, number>();
  for (const f of forwarders) for (const code of f.warehouses) counts.set(code, (counts.get(code) ?? 0) + 1);
  const shown = forwarders.filter((f) => !country || f.warehouses.includes(country));
  const claims = (title: string, list_: (typeof forwarders)[number]["fees"]) =>
    list_.length > 0 && html`<h3>${title}</h3><ul class="claims">${list_.map((c) => html`<li>${own(c)} ${sourceLink(c)}</li>`)}</ul>`;
  return html`${worldMap(counts, country, (code) => `#/map?tab=forwarders&country=${code}`)}
    <p class="muted">${t("ship.forwarders.lead")} <a href="#/calculator?view=routes">${t("calc.view.routes")}</a></p>
    <ul class="suppliers">${shown.map((f) => html`<li class="supplier">
      <h2>${outside(f.website, f.name)}</h2>
      <p class="flags">${t("ship.warehouses")} ${f.warehouses.map((code) => html`<span class="nowrap">${flag(code)} ${countryName(code)}</span>`)}</p>
      <p><span class="ship ship-${f.ships_to_israel === null ? "inquiry" : f.ships_to_israel ? "confirmed" : "no"}">${t("supplier.israel")}: ${t(f.ships_to_israel === null ? "unknown" : f.ships_to_israel ? "yes" : "no")}</span></p>
      ${claims(t("supplier.evidence"), f.evidence)}${claims(t("ship.fees"), f.fees)}${claims(t("ship.restrictions"), f.restrictions)}
    </li>`)}</ul>`;
}

export const mapView: View = {
  render(params) {
    const tab = params.get("tab") ?? "";
    return html`
      ${header(t("nav.map"), t("map.lead"))}
      ${tabs(t("map.tabs"), [
        { text: t("map.tab.stores"), hash: "#/map", on: tab === "", count: shownSuppliers.length },
        { text: t("map.tab.forwarders"), hash: "#/map?tab=forwarders", on: tab === "forwarders", count: forwarders.length },
      ])}
      ${tab === "forwarders" ? warehouses(params) : stores(params)}
    `;
  },
};
