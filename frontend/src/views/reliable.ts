/** Reliable stores, by one question: from whom can I order right now, what, and for how much. Every filter there is stays on the stores page. */
import { offerLanguage, offerTitle, place } from "../cards";
import { shownSuppliers, type Offer } from "../data";
import { doorFor } from "../doors";
import type { Way } from "../door";
import { matches, RELIABLE_SCORE, type Facts } from "../explorer";
import { html, type Html } from "../html";
import { formatNumber, t, tn } from "../i18n";
import { icon } from "../icons";
import { flag, stateName } from "../labels";
import { reachOf } from "../market";
import { priceText, showPrice } from "../money";
import type { Lead } from "../offers";
import { trustRing } from "../signs";
import { header, link, outside, segments, stockToggle, type View } from "../view";
import { reviewFigure, stockPill, warningPills } from "./storecard";

const KINDS = { box: ["booster_box"], case: ["booster_case", "blister_case"], blister: ["blister", "blister_case"], deck: ["starter_deck", "starter_set", "starter_display", "double_pack"] } as const satisfies Record<string, readonly Offer["unit"][]>;
type Kind = keyof typeof KINDS;
const isKind = (l: Lead, kind: Kind): boolean => (KINDS[kind] as readonly string[]).includes(l.offer.unit);

/** Score, reviews and a protected payment: the same list as on the stores page. */
const all = (): Facts[] => {
  const shown = new Set(shownSuppliers.map((s) => s.id));
  return matches(new URLSearchParams({ reliable: "1" })).filter((f) => shown.has(f.s.id)).toSorted((a, b) => b.trust.score! - a.trust.score! || b.trust.coverage - a.trust.coverage);
};
export const openNow = (): number => all().filter((f) => f.open.length > 0).length;

/** How something from there gets here. The ways are those of the price to the door, and without a price those the store names. */
type Via = Way | "no" | "unknown";
function viaOf(f: Facts): Via {
  const priced = [...f.open, ...f.leads].find((l) => l.offer.price && l.offer.price_kind !== "deposit");
  const door = priced && doorFor(priced.offer);
  if (door) return door.ways[0]?.way ?? (door.closed ? "no" : "unknown");
  const reach = reachOf(f);
  return reach === "israel" ? "direct" : reach;
}
const viaPill = (via: Via): Html => html`<span class="pill pill-${via === "no" ? "no" : via === "unknown" ? "none" : "yes"}">${icon(via === "no" ? "cross" : via === "unknown" ? "question" : via === "direct" ? "plane" : "box")}${t(`now.via.${via}`)}</span>`;

function goods(l: Lead): Html {
  const { offer: o, product } = l;
  const best = doorFor(o)?.ways[0];
  const title = offerTitle(product, o.unit);
  return html`<li><span class="now-what"><b>${title}</b><small>${offerLanguage(product, o)} <span class="good-text">${stateName(o.state)}</span></small></span>
    <span class="now-price">${o.price ? showPrice(o.price) : html`<span class="muted">${t("price.none")}</span>`}${best && html`<small>${t("now.door", { price: t(best.missing.length ? "door.sum.atleast" : "door.sum", { price: priceText({ amount: Math.round(best.total), currency: "ILS" }) }) })}</small>`}</span>
    ${outside(o.url, html`${t("now.buy")}<span class="sr">: ${t("now.buy.what", { product: title, store: l.supplier.name })}</span>`, "button small primary")}</li>`;
}

const SHOWN = 3;
const head = (f: Facts, pills: Html): Html => html`<div class="now-head">${trustRing(f.trust)}
  <div><h3><a href="#/suppliers?id=${f.s.id}">${f.s.name}</a></h3><p class="muted">${flag(f.s.country)} ${place(f.s)}</p></div>
  <div class="tags">${pills}</div></div>`;
const openStore = (f: Facts, leads: Lead[]): Html => html`<li class="card now-store" data-store="${f.s.id}">
  <div class="now-side">${head(f, html`${viaPill(viaOf(f))}${warningPills(f.s)}`)}<p class="now-reviews">${reviewFigure(f)}</p></div>
  <div class="now-deals"><ul class="now-goods">${leads.slice(0, SHOWN).map(goods)}</ul>
  ${leads.length > SHOWN && html`<details><summary>${tn("now.more", leads.length - SHOWN)}</summary><ul class="now-goods">${leads.slice(SHOWN).map(goods)}</ul></details>`}</div></li>`;
const closedStore = (f: Facts, sells = true): Html => html`<li class="now-line" data-store="${f.s.id}">${head(f, html`${sells && stockPill(f.stock)}${viaPill(viaOf(f))}`)}</li>`;

const FIRST = 8;
export const reliableView: View = {
  render(params) {
    const kind = (Object.keys(KINDS) as Kind[]).find((k) => k === params.get("kind"));
    const [onlyOpen, mine] = [params.has("instock"), params.has("mine")];
    const every = all();
    const stores = every
      .map((f) => ({ f, leads: f.leads.filter((l) => !kind || isKind(l, kind)), open: f.open.filter((l) => !kind || isKind(l, kind)) }))
      .filter(({ f }) => !mine || !["no", "unknown"].includes(viaOf(f)));
    const open = stores.filter((x) => x.open.length > 0);
    const closed = stores.filter((x) => !x.open.length && (kind ? x.leads.length > 0 : x.f.stock !== "none"));
    const without = kind ? [] : stores.filter((x) => x.f.stock === "none");
    const kinds = (Object.keys(KINDS) as Kind[]).filter((k) => every.some((f) => f.leads.some((l) => isKind(l, k))));
    const lines = (some: typeof closed, sells = true) => html`<ul class="now-lines card">${some.map((x) => closedStore(x.f, sells))}</ul>`;
    return html`${header(t("nav.reliable"), t("now.lead"))}
      <form class="now-bar" data-filters data-own-fold aria-label="${t("now.show")}">
        ${kind && html`<input type="hidden" name="kind" value="${kind}" />`}
        ${segments(t("now.kind"), [{ text: t("now.kind.all"), hash: link("reliable", params, { kind: "" }), on: !kind }, ...kinds.map((k) => ({ text: t(`now.kind.${k}`), hash: link("reliable", params, { kind: k }), on: k === kind }))])}
        <label class="toggle"><input type="checkbox" name="mine" value="1" ${mine && "checked"} /><span>${icon("plane")}${t("now.reach")}</span></label>
        ${stockToggle(params)}
      </form>
      <div class="now-title"><h2>${open.length ? tn("now.open", open.length) : t("now.open.none")}</h2><p class="muted">${t("now.of", { n: formatNumber(every.length) })}</p></div>
      ${open.length > 0 && html`<ul class="now-stores">${open.map((x) => openStore(x.f, x.open))}</ul>`}
      ${!onlyOpen && closed.length > 0 && html`<div class="now-title"><h2>${t("now.closed")} <span class="tab-count">${closed.length}</span></h2><p class="muted">${t("now.closed.why")}</p></div>
        ${lines(closed.slice(0, FIRST))}${closed.length > FIRST && html`<details class="orders-rest"><summary>${tn("stores.more", closed.length - FIRST)}</summary>${lines(closed.slice(FIRST))}</details>`}`}
      ${!onlyOpen && without.length > 0 && html`<details class="orders-rest"><summary>${tn("now.without", without.length)}</summary>${lines(without, false)}</details>`}
      <p class="fine now-rule">${t("now.rule", { n: RELIABLE_SCORE })}</p>
      <p class="tags"><a class="button" href="#/suppliers?to=all">${icon("store")}${t("now.all")}</a><a class="button" href="#/suppliers?unprotected=1&sort=trust">${icon("card")}${t("now.unprotected")}</a></p>`;
  },
};
