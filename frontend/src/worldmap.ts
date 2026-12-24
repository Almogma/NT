/** A world map with a circle for each country. The outlines are heavy, so pages load it when they need it. */
import { geoCentroid, geoNaturalEarth1, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import world from "world-atlas/countries-110m.json";
import { html, type Html } from "./html";
import { formatNumber, t, tn } from "./i18n";
import { countryName } from "./labels";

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

/** One circle for each country, as large as its number of stores. */
export function worldMap(counts: Map<string, number>, selected: string | string[], hashOf: (code: string) => string): Html {
  const most = Math.max(...counts.values(), 1);
  const circles = [...counts].toSorted((a, b) => b[1] - a[1]).map(([code, n]) => {
    const at = spot(code);
    if (!at) return null;
    const r = 8 + 12 * Math.sqrt(n / most);
    const text = `${countryName(code)}: ${formatNumber(n)}, ${tn("map.stores", n)}`;
    return html`<a href="${hashOf(code)}" aria-label="${text}" class="${[selected].flat().includes(code) && "on"}"><title>${text}</title><circle class="hit" cx="${at[0]}" cy="${at[1]}" r="${Math.max(r, 14)}" /><circle cx="${at[0]}" cy="${at[1]}" r="${r}" /><text x="${at[0]}" y="${at[1] + 4}" text-anchor="middle">${n}</text></a>`;
  });
  return html`<div class="map-wrap" tabindex="0" role="region" aria-label="${t("map.label")}"><svg class="map" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="group" aria-label="${t("map.label")}" direction="ltr">
    <g class="land">${land.map((f) => html`<path d="${draw(f)}" />`)}</g><g class="spots">${circles}</g>
  </svg></div>`;
}
