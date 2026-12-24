import { geoCentroid, geoNaturalEarth1, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import world from "world-atlas/countries-110m.json";
import { supplierHead } from "../cards";
import { credibilityOf } from "../credibility";
import { forwarders, offers, products, shownSuppliers, suppliers, type Supplier } from "../data";
import { html, type Html } from "../html";
import { formatNumber, list, own, t, tn } from "../i18n";
import { countryName, flag, kindName, languageName, supplierStatusName } from "../labels";
import { formatAbout } from "../money";
import { displayCurrency, isOpen, toLead, type Lead } from "../offers";
import { known, offerPremium, premiumBadge } from "../premiums";
import { empty, header, link, outside, section, select, sourceLink, tabs, type View } from "../view";
import { reachesIsrael } from "../stores";
import { bandOptions, passesBand } from "./report";

const [WIDTH, HEIGHT] = [960, 470];
const topology = world as unknown as Topology<{ countries: GeometryCollection<{ name: string }> }>;
const land = feature(topology, topology.objects.countries).features.filter((f) => f.properties.name !== "Antarctica");
const projection = geoNaturalEarth1().fitSize([WIDTH, HEIGHT], { type: "FeatureCollection", features: land });
const draw = geoPath(projection);

/** Where each country's circle stands: near most of its people, since a middle point misplaces wide countries. */
const SPOTS: Record<string, [number, number]> = {
  US: [-98, 39], CA: [-100, 54], HK: [114.2, 22.3], SG: [103.8, 1.35], FR: [2.5, 46.7], NL: [5.3, 52.2], IL: [35, 31.5],
  GB: [-1.8, 52.8], JP: [138, 36], IT: [12.5, 42.8], ES: [-3.7, 40.2], DE: [10.3, 51], AU: [134, -25], BR: [-52, -11],
  MY: [102.2, 4], TH: [101, 15.5], KR: [127.8, 36.4], TW: [121, 23.7], PH: [122, 12.5], ID: [113, -1], CN: [104, 35],
  AE: [54.3, 24], GR: [22.5, 39.3], AT: [14.3, 47.6], BE: [4.6, 50.7], CH: [8.2, 46.8], PL: [19.3, 52.1], PT: [-8, 39.6],
  RO: [25, 45.9], SE: [15.5, 60], DK: [9.4, 56], MX: [-102, 23.5], CY: [33.2, 35], CZ: [15.4, 49.8], HU: [19.4, 47.1], TR: [35, 39],
};
function spot(code: string): [number, number] | null {
  const known = SPOTS[code];
  if (known) return projection(known);
  const name = new Intl.DisplayNames(["en"], { type: "region" }).of(code);
  const shape = land.find((f) => f.properties.name === name);
  return shape ? projection(geoCentroid(shape)) : null;
}

function worldMap(counts: Map<string, number>, selected: string, query: string): Html {
  const most = Math.max(...counts.values(), 1);
  const circles = [...counts].toSorted((a, b) => b[1] - a[1]).map(([code, n]) => {
    const at = spot(code);
    if (!at) return null;
    const r = 8 + 12 * Math.sqrt(n / most);
    const text = `${countryName(code)}: ${formatNumber(n)}, ${tn("map.stores", n)}`;
    return html`<a href="#/map?${query && `${query}&`}country=${code}" aria-label="${text}" class="${code === selected && "on"}"><title>${text}</title><circle class="hit" cx="${at[0]}" cy="${at[1]}" r="${Math.max(r, 14)}" /><circle cx="${at[0]}" cy="${at[1]}" r="${r}" /><text x="${at[0]}" y="${at[1] + 4}" text-anchor="middle">${n}</text></a>`;
  });
  return html`<div class="map-wrap" tabindex="0" role="region" aria-label="${t("map.label")}"><svg class="map" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="group" aria-label="${t("map.label")}" direction="ltr">
    <g class="land">${land.map((f) => html`<path d="${draw(f)}" />`)}</g><g class="spots">${circles}</g>
  </svg></div>`;
}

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
    (!status || s.status === status) && (!kind || s.kind === kind) && (!trust || passesBand(credibilityOf(s.id), trust)));
  const groups = Map.groupBy(chosen.filter((s) => s.country), (s) => s.country!);
  const counts = new Map([...groups].map(([code, group]) => [code, group.length]));
  const here = groups.get(country) ?? [];
  const nowhere = chosen.filter((s) => !s.country);
  const currency = displayCurrency();
  const rows = [...groups].map(([code, group]) => {
    const leads = offers.filter((o) => group.some((s) => s.id === o.supplier)).map((o) => toLead(o));
    const boxes = leads.map((l) => l.perBox).filter((x) => x !== null);
    return { code, stores: group.length, naruto: group.filter((s) => s.naruto_listed).length, israel: group.filter(reachesIsrael).length, open: leads.filter((l) => isOpen(l.offer)).length, best: boxes.length ? Math.min(...boxes) : null, premium: bestOf(leads) };
  }).toSorted((a, b) => (a.best ?? Infinity) - (b.best ?? Infinity) || b.stores - a.stores);
  const kept = new URLSearchParams([...params].filter(([key, value]) => key !== "country" && value));
  const all: [string, string] = ["", t("filter.all")];
  const has = (key: "status" | "kind") => [...new Set(suppliers.map((s) => s[key]))];
  return html`
    <form class="filters" data-filters>
      ${select(t("filter.country"), "country", [all, ...[...new Set([...groups.keys(), ...(country ? [country] : [])])].map((c): [string, string] => [c, countryName(c)]).toSorted((a, b) => a[1].localeCompare(b[1]))], params)}
      ${select(t("filter.product"), "product", [all, ...products.filter((p) => offers.some((o) => o.product === p.id)).map((p): [string, string] => [p.id, `${p.code ?? p.name}, ${languageName(p.language)}`])], params)}
      ${select(t("csv.status"), "status", [all, ...has("status").map((k): [string, string] => [k, supplierStatusName(k as Supplier["status"])])], params)}
      ${select(t("filter.type"), "kind", [all, ...has("kind").map((k): [string, string] => [k, kindName(k)])], params)}
      ${select(t("cred.filter"), "trust", bandOptions(), params)}
      ${select(t("map.layer"), "layer", [["", t("filter.all")], ...(Object.keys(LAYERS) as Layer[]).map((k): [string, string] => [k, t(`map.layer.${k}`)])], params)}
      <output>${t("filter.count", { n: chosen.length, total: shownSuppliers.length })}</output></form>
    ${worldMap(counts, country, String(kept))}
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
  return html`${worldMap(counts, country, "tab=forwarders")}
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
