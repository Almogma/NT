/** Whether a parcel can reach each destination, where it leaves from, and the pages behind both. */
import { supplierById, type Claim, type Supplier } from "../data";
import { formatDate } from "../dates";
import { accepts, type Place, type PlaceAnswer, type PlaceStatus } from "../destinations";
import { factsOf, type Choice, type Facts } from "../explorer";
import { html, type Html } from "../html";
import { own, t, tr } from "../i18n";
import { icon, type Icon } from "../icons";
import { countryName, flag } from "../labels";
import { openSheet } from "../sheet";
import { sourceLink } from "../view";
import { deliveryNote } from "./glance";

/** Those that every card answers. The Arizona address is asked about inside the last one. */
export const ON_CARD = ["israel", "usa", "europe", "shipmycards"] as const satisfies Place[];
export const SIGN = {
  verified: "check", policy: "check", restricted: "sliders", inquiry: "mail", login: "card", unsupported: "cross", reverify: "clock", unknown: "question",
} as const satisfies Record<PlaceStatus, Icon>;
/** Green is a yes, red is a no, amber needs a step from the buyer, and grey is not known. */
export const TONE = {
  verified: "yes", policy: "yes", restricted: "ask", inquiry: "ask", login: "ask", reverify: "ask", unsupported: "no", unknown: "none",
} as const satisfies Record<PlaceStatus, string>;

export const placeSign = (place: Place): Html | null => (place === "shipmycards" ? icon("box") : flag(({ israel: "IL", usa: "US", europe: "EU", arizona: "US" } as const)[place]));
/** An answer that follows from the USA says so, so it never passes for the store's own word. */
export const statusText = (a: PlaceAnswer): string => t(a.fromUsa && accepts(a) ? "reach.usa" : a.fromUsa && a.status === "unsupported" ? "reach.usa.no" : `reach.${a.status}`);
/** Which countries of Europe a page means is often left out, so one of them is always answered apart. */
export const netherlands = (a: PlaceAnswer): string | null => (accepts(a) && a.netherlands !== undefined ? t(`reach.netherlands.${a.netherlands ?? "unsaid"}`) : null);
export const statusPill = (a: PlaceAnswer): Html => html`<span class="pill pill-${TONE[a.status]}">${icon(SIGN[a.status])}${statusText(a)}</span>`;

/** An unknown answer says what little is known, such as that the store ships abroad without naming Israel. */
const hint = (s: Supplier, place: Place, a: PlaceAnswer): string | null => (a.status === "unknown" && (place === "israel" || place === "usa") ? deliveryNote(s, place) : null);
const row = (s: Supplier, place: Place, a: PlaceAnswer): Html => html`<li><button type="button" class="dest" data-dest="${s.id}:${place}">
  <span class="dest-place">${placeSign(place)}${t(`place.${place}`)}</span>${statusPill(a)}
  <small>${netherlands(a) && `${netherlands(a)}. `}${hint(s, place, a) ?? (a.checkedAt ? t("reach.checked", { when: formatDate(a.checkedAt.slice(0, 10)) }) : t("reach.never"))}</small><span class="sr">${t("reach.open", { name: s.name })}</span></button></li>`;
export const destinationRows = (f: Facts): Html => html`<ul class="dests" aria-label="${t("reach.title")}">${ON_CARD.map((place) => row(f.s, place, f.to[place]))}</ul>`;

const claims = (all: Claim[]): Html => html`<ul class="claims">${all.map((c) => html`<li>${own(c)}${c.quote && html`<blockquote dir="auto">${c.quote}</blockquote>`} ${sourceLink(c)}</li>`)}</ul>`;
const maybe = (c: Claim | null): Html => (c ? html`${own(c)} ${sourceLink(c)}` : html`<span class="muted">${t("reach.notpublished")}</span>`);

/** One destination in full: the answer, what it means and the pages it was read from. */
export function placeDetails(a: PlaceAnswer): Html {
  return html`<p>${statusPill(a)}</p>
    <p>${a.fromUsa && accepts(a) ? t("reach.usa.why") : a.fromUsa && a.status === "unsupported" ? t("reach.usa.no.why") : t(`reach.${a.status}.why`, { before: a.before ? t(`reach.${a.before}`) : "" })}</p>
    ${netherlands(a) && html`<p>${netherlands(a)}</p>`}
    <dl class="facts"><div><dt>${t("reach.cost")}</dt><dd>${maybe(a.cost)}</dd></div><div><dt>${t("reach.time")}</dt><dd>${maybe(a.deliveryTime)}</dd></div></dl>
    ${a.evidence.length > 0 && html`<h3>${t("reach.evidence")}</h3>${claims(a.evidence)}`}`;
}
export function openPlace(key: string): void {
  const at = key.lastIndexOf(":");
  const s = supplierById.get(key.slice(0, at));
  const place = key.slice(at + 1) as Place;
  if (!s) return;
  const { to } = factsOf(s);
  openSheet(`${s.name}: ${t(`place.${place}`)}`, html`${placeDetails(to[place])}
    ${place === "shipmycards" && html`<h3>${t("place.arizona")}</h3>${placeDetails(to.arizona)}`}
    <p class="link-row"><a class="button small" href="#/suppliers?id=${s.id}&tab=shipping">${t("tab.shipping")}</a></p>`);
}

export interface Route {
  place: Place;
  kind: "direct" | "forward" | "none" | "unknown";
  answer: PlaceAnswer;
}
/** Only what a page confirms is a route. ShipMyCards stands on the way to Israel only when the store ships to American addresses and does not refuse it. */
export function routeOf(f: Facts, choice: Choice): Route {
  const place = choice === "usa" || choice === "europe" || choice === "shipmycards" ? choice : "israel";
  const answer = f.to[place];
  if (accepts(answer)) return { place, kind: "direct", answer };
  if (place === "israel" && accepts(f.to.shipmycards)) return { place, kind: "forward", answer: f.to.shipmycards };
  return { place, kind: answer.status === "unsupported" ? "none" : "unknown", answer };
}

/** Where parcels leave from. The country of the business is never put in its place. */
export function originLine(s: Supplier): Html {
  const origins = s.shipping.origins ?? [];
  return origins.length
    ? html`${origins.map((o) => html`<span class="nowrap">${flag(o.country)} ${[o.city, countryName(o.country)].filter(Boolean).join(", ")}${o.scope && html` <small class="muted">(${tr(o.scope)})</small>`}</span> `)}`
    : html`<span class="muted">${t("loc.origin.unknown")}</span>`;
}
export function routeBox(f: Facts, choice: Choice): Html {
  const { place, kind, answer } = routeOf(f, choice);
  const origins = f.s.shipping.origins ?? [];
  return html`<details class="way way-${kind}"><summary>
      <span class="way-line" aria-hidden="true"><span class="way-end">${origins.length ? origins.slice(0, 3).map((o) => flag(o.country)) : html`<b>?</b>`}</span><i></i>${kind === "forward" && html`<span class="way-end">${icon("box")}</span><i></i>`}<span class="way-end">${placeSign(place)}</span></span>
      <span class="way-say"><span>${t("loc.origin")}: ${origins.length ? [...new Set(origins.map((o) => countryName(o.country)))].join(", ") : t("loc.unknown")}</span><b>${t(`route.${kind}`)}</b></span></summary>
    <dl class="facts">
      <div><dt>${t("loc.origin")}</dt><dd>${originLine(f.s)} ${origins.map((o) => sourceLink(o))}</dd></div>
      <div><dt>${t(`place.${place}`)}</dt><dd>${statusPill(f.to[place])}</dd></div>
      <div><dt>${t("reach.cost")}</dt><dd>${maybe(answer.cost)}</dd></div>
      <div><dt>${t("reach.time")}</dt><dd>${maybe(answer.deliveryTime)}</dd></div>
    </dl>
    ${(kind === "forward" || place === "shipmycards") && html`<p class="fine">${t("route.next")}</p>`}
    <p><a href="#/calculator?view=routes">${t("route.calc")}</a></p></details>`;
}

const PREMISES = ["registered", "office", "store"] as const;
/** Registration, office, shop, warehouse and destinations, each with its own source. */
export function locations(s: Supplier): Html {
  const premises = s.premises ?? [];
  const base = [s.city, s.country && countryName(s.country)].filter(Boolean).join(", ") || s.region;
  return html`<dl class="facts big">
      <div><dt>${t("loc.business")}</dt><dd>${base ? html`${flag(s.country)} ${base}` : t("loc.unknown")}</dd></div>
      ${PREMISES.map((use) => {
        const here = premises.filter((p) => p.use === use);
        return html`<div><dt>${t(`loc.${use}`)}</dt><dd>${here.length ? here.map((p) => html`${flag(p.country)} ${[p.city, countryName(p.country)].filter(Boolean).join(", ")} ${sourceLink(p)} `) : html`<span class="muted">${t("loc.unknown")}</span>`}</dd></div>`;
      })}
      <div><dt>${t("loc.origin")}</dt><dd>${originLine(s)} ${(s.shipping.origins ?? []).map((o) => sourceLink(o))}</dd></div>
    </dl><p class="fine">${t("loc.note")}</p>`;
}
