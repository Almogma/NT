/** The supplier explorer: where to, the numbers, the filters, and the stores as cards, a table or a map. */
import { priceNotes } from "../held";
import { offerName, place } from "../cards";
import { collections } from "../collections";
import { credibilityOf, RULES } from "../credibility";
import { EDITIONS, supplierById, suppliers, type Supplier } from "../data";
import { formatDate, formatStamp } from "../dates";
import {
  answers, DESTINATION_CHOICES, factsOf, fairPrice, matches, PRICE_CHOICES, sorted, onlyPreorders, payUnknown, READY_SCORE, RELIABLE_GOAL, RELIABLE_SCORE, SORTS, tally, WEIGHTS, type Choice, type Facts,
} from "../explorer";
import { checkedOptions } from "../freshness";
import { needProfiles } from "../intel";
import { needFreshness } from "../lifecycle";
import { html, type Html } from "../html";
import { formatNumber, list, own, t, term, tn } from "../i18n";
import { icon } from "../icons";
import { languageName, countryName, flag, kindName, language, supplierStatusName, yesNo } from "../labels";
import type { SavedList } from "../lists";
import { priceText } from "../money";
import { bands } from "../msrp";
import { displayCurrency } from "../offers";
import { offerPremium, premiumBadge } from "../premiums";
import { blocked, load, save } from "../store";
import { openWatch } from "../watchform";
import { download, empty, firstOf, header, kept, layoutOf, link, options, params as current, readyCount, resultBar, saveListButton, select, toast, toCsv, type View } from "../view";
import { netherlands, originLine, SIGN, statusText, TONE } from "./delivery";
import { profile } from "./profile";
import { bandOptions, credibilityBadge, report } from "./report";
import { trustLegend } from "../signs";
import { byStockGroup, editionsOf, reviewFigure, stockPill, storeRow } from "./storecard";
import { askedSet, SETS, STOCKS, stockOf } from "../stock";
import { MOST, picked, tray, versus } from "./versus";

const choiceOf = (params: URLSearchParams): Choice => DESTINATION_CHOICES.find((c) => c === params.get("to")) ?? "all";

/** The page as it was asked for. With no address of its own it opens on the destination chosen last time. */
function wanted(params: URLSearchParams): URLSearchParams {
  const last = load<Choice>("destination", "all");
  if (params.size || last === "all" || !DESTINATION_CHOICES.includes(last)) return params;
  history.replaceState(null, "", `#/suppliers?to=${last}`);
  return current();
}

const MARK: Record<Choice, () => Html | null> = {
  all: () => icon("globe"), israel: () => flag("IL"), usa: () => flag("US"), europe: () => flag("EU"), shipmycards: () => icon("box"),
  both: () => html`${flag("IL")}${icon("box")}`, verify: () => icon("question"),
};
function destinations(params: URLSearchParams): Html {
  const [now, counts] = [choiceOf(params), tally(params, "to", [...DESTINATION_CHOICES])];
  return html`<nav class="to-nav" aria-label="${t("to.label")}">${DESTINATION_CHOICES.map((c) => html`<a href="${link("suppliers", params, { to: c })}" data-destination="${c}" ${c === now && html`aria-current="true"`}>${MARK[c]()}<span>${t(`to.${c}`)}</span><b>${formatNumber(counts.get(c)!)}</b></a>`)}</nav>`;
}

const isReady = (params: URLSearchParams): boolean => answers(params).has("ready");
const isReliable = (params: URLSearchParams): boolean => (answers(params).get("reliable") ?? []).join() === "1";
const isUnprotected = (params: URLSearchParams): boolean => answers(params).has("unprotected");
const count = (params: URLSearchParams, change: Record<string, string>): number => matches(new URLSearchParams(link("suppliers", params, change).split("?")[1])).length;
/** Where a store is and where it ships are two questions, and the two that are asked most. Each number is what a press shows. */
function quick(params: URLSearchParams): Html {
  const local = (answers(params).get("country") ?? []).join() === "IL";
  const to = choiceOf(params);
  const pick = (mark: Html | null, label: string, change: { to: string; country: string } & Record<string, string>, on: boolean) => {
    const hash = link("suppliers", params, change);
    return html`<a href="${hash}" data-destination="${change.to}" ${change.country && "data-local"} ${on && html`aria-current="true"`}>${mark}<span>${label}</span><b>${formatNumber(matches(new URLSearchParams(hash.split("?")[1])).length)}</b></a>`;
  };
  const kept = local ? "" : (params.get("country") ?? "");
  const listed = isReady(params) || isReliable(params) || isUnprotected(params);
  const [ready, reliable, bare] = [isReady(params), isReliable(params), isUnprotected(params)];
  const inReady = matches(ready ? params : new URLSearchParams(link("suppliers", params, { stock: "", unprotected: "", ready: "1" }).split("?")[1]));
  // Each of the three is a list of its own, so choosing one leaves the others.
  const none = { reliable: "", unprotected: "", ready: "", stock: "" };
  const [toReliable, toBare] = [{ ...none, reliable: "1", sort: "trust" }, { ...none, unprotected: "1", sells: "", sort: "trust" }];
  return html`<nav class="quick" aria-label="${t("quick.label")}">
    <a class="quick-ready" data-reliable href="${link("suppliers", params, reliable ? { reliable: "", sells: "", sort: "" } : toReliable)}" ${reliable && html`aria-current="true"`}>${icon("shield")}<span>${t("quick.reliable", { n: RELIABLE_SCORE })}</span><b>${formatNumber(count(params, reliable ? {} : toReliable))}</b></a>
    <a class="quick-ready" data-ready href="${link("suppliers", params, ready ? { ready: "", sort: "" } : { ready: "1", sort: "trust", stock: "", unprotected: "" })}" ${ready && html`aria-current="true"`}>${icon("check")}<span>${t("quick.ready.score", { n: READY_SCORE })}</span>${readyCount({ shelf: inReady.filter((f) => f.ready === "in_stock").length, preorder: inReady.filter((f) => f.ready === "preorder").length })}</a>
    <a class="quick-ready" data-unprotected href="${link("suppliers", params, bare ? { unprotected: "", sort: "" } : toBare)}" ${bare && html`aria-current="true"`}>${icon("card")}<span>${t("quick.unprotected")}</span><b>${formatNumber(count(params, bare ? {} : toBare))}</b></a>
    ${pick(icon("globe"), t("to.all"), { to: "all", country: kept, ...(listed && { ready: "", reliable: "", unprotected: "", sells: "", sort: "" }) }, to === "all" && !local && !listed)}
    ${pick(flag("IL"), t("quick.local"), { to: "all", country: "IL" }, local)}
    ${pick(icon("plane"), t("dash.israel"), { to: "israel", country: kept }, to === "israel" && !local)}
    ${pick(icon("box"), t("home.reach.shipmycards"), { to: "shipmycards", country: kept }, to === "shipmycards" && !local)}</nav>`;
}
/** How many list this game, out of the wished number. The bar counts the same stores whatever else is chosen. */
function reliableHead(params: URLSearchParams): Html {
  const all = matches(new URLSearchParams({ reliable: "1" })).length;
  const here = matches(new URLSearchParams({ reliable: "1", sells: "naruto" })).length;
  const waiting = matches(new URLSearchParams({ reliable: "no" })).length;
  const bare = matches(new URLSearchParams({ unprotected: "1" })).length;
  const game = (answers(params).get("sells") ?? []).includes("naruto");
  const choice = (sells: string, label: string, on: boolean) => html`<a class="button" href="${link("suppliers", params, { sells })}" ${on && html`aria-current="true"`}>${label} <b>${formatNumber(count(params, { sells }))}</b></a>`;
  return html`<section class="reliable-head card" aria-label="${t("quick.reliable", { n: RELIABLE_SCORE })}">
    <p class="reliable-count"><b>${t("reliable.count", { n: here, goal: RELIABLE_GOAL })}</b></p>
    <span class="meter" aria-hidden="true"><i style="width:${Math.min(100, (100 * here) / RELIABLE_GOAL)}%"></i></span>
    <p>${tn("reliable.more", all - here)}</p>
    <p class="fine">${t("reliable.why", { n: RELIABLE_SCORE })}${waiting > 0 && html` ${tn("reliable.waiting", waiting)}`}${bare > 0 && html` <a href="${link("suppliers", new URLSearchParams(), { unprotected: "1", sort: "trust" })}">${tn("reliable.unprotected", bare)}</a>`}</p>
    <div class="switch" role="group" aria-label="${t("reliable.which")}">${choice("", t("reliable.all"), !game)}${choice("naruto", t("reliable.game"), game)}</div>
  </section>`;
}
/** What the list is, and what it asks of the buyer, before any store in it. */
const unprotectedHead = (waiting = payUnknown().length): Html => html`<section class="reliable-head card" aria-label="${t("quick.unprotected")}">
    <p class="reliable-count"><b>${t("unprotected.title")}</b></p>
    <p class="warn">${icon("card")}<span>${t("unprotected.warn")}</span></p>
    <p class="fine">${t("unprotected.why", { n: RELIABLE_SCORE })}${waiting > 0 && html` ${tn("unprotected.waiting", waiting)}`}</p>
  </section>`;
const openOnly = (params: URLSearchParams): Html => {
  const on = (answers(params).get("stock") ?? []).join() === "open";
  return html`<a class="button small" data-stock="open" href="${link("suppliers", params, { stock: on ? "" : "open" })}" ${on && html`aria-current="true"`}>${icon("check")}${t("stock.open")} <b>${formatNumber(tally(params, "stock", ["open"]).get("open")!)}</b></a>`;
};

/** Each number counts the stores in the data, and pressing it shows exactly those. */
const TILES: [name: "listed" | "israel" | "usa" | "europe" | "shipmycards" | "both" | "ja" | "en" | "wholesale" | "cases" | "found" | "check", key: string, value: string][] = [
  ["listed", "verified", "listed"], ["israel", "to", "israel"], ["usa", "to", "usa"], ["europe", "to", "europe"], ["shipmycards", "to", "shipmycards"], ["both", "to", "both"],
  ["ja", "edition", "ja"], ["en", "edition", "en"], ["wholesale", "wholesale", "1"], ["cases", "sells", "cases"], ["found", "found", "1"], ["check", "verified", "check"],
];
function dashboard(params: URLSearchParams): Html {
  const chosen = answers(params);
  const tile = (label: string, n: number, hash: string, on: boolean) => html`<a href="${hash}" ${on && html`aria-current="true"`}><b>${formatNumber(n)}</b><span>${label}</span></a>`;
  const bare = ![...chosen.keys()].length && choiceOf(params) === "all" && !params.get("q");
  return html`<nav class="dash" aria-label="${t("dash.label")}">
    ${tile(t("dash.total"), matches(new URLSearchParams()).length, link("suppliers", new URLSearchParams(), { to: "all", compare: params.get("compare") ?? "" }), bare)}
    ${TILES.map(([name, key, value]) => {
      const on = key === "to" ? choiceOf(params) === value : (chosen.get(key) ?? []).includes(value);
      return tile(t(`dash.${name}`), matches(new URLSearchParams({ [key]: value })).length, link("suppliers", params, { [key]: on ? "" : value }), on);
    })}</nav>`;
}

/** Which groups of filters are open, and whether the panel is, outlive a redraw: every choice draws the page again. */
const unfolded = new Set<string>();
const panel = { open: false, scroll: 0 };

type Option = [value: string, label: Html | string];
function facets(params: URLSearchParams, shown: number): Html {
  const chosen = answers(params);
  const boxes = (key: string, all: Option[], title?: string, some = 99): Html => {
    const counts = tally(params, key, all.map(([v]) => v));
    const on = chosen.get(key) ?? [];
    const entries = all.map(([value, text]) => html`<label class="facet ${!counts.get(value) && "facet-none"}"><input type="checkbox" name="${key}" value="${value}" ${on.includes(value) && "checked"} /><span>${text}</span><small>${formatNumber(counts.get(value)!)}</small></label>`);
    return html`<fieldset>${title && html`<legend>${title}</legend>`}${entries.slice(0, some)}${entries.length > some && html`<details class="facet-more" data-group="${key}" ${(unfolded.has(key) || all.slice(some).some(([v]) => on.includes(v))) && "open"}><summary>${t("facet.countries")}</summary>${entries.slice(some)}</details>`}</fieldset>`;
  };
  const group = (key: "shipping" | "origin" | "supplier" | "products" | "prices" | "pay" | "mine", body: Html) =>
    html`<details class="facet-group" data-group="${key}" ${unfolded.has(key) && "open"}><summary>${t(`facet.${key}`)}</summary><div>${body}</div></details>`;
  const reach = (key: "israel" | "usa" | "europe" | "shipmycards" | "arizona"): Html =>
    boxes(key, ([["1", "glance.yes"], ["no", "glance.no"], ["unknown", "glance.unknown"]] as const).map(([v, text]): Option => [v, html`<span class="sr">${t(`place.${key}`)}: </span>${t(text)}`]), t(`place.${key}`));
  const some = (values: (string | null)[]) => [...new Set(values.filter((x) => x !== null))].toSorted((a, b) => countryName(a).localeCompare(countryName(b)));
  const all = suppliers.map(factsOf);
  const perCountry = Map.groupBy(suppliers, (s) => s.country);
  const countries = some(suppliers.map((s) => s.country)).toSorted((a, b) => perCountry.get(b)!.length - perCountry.get(a)!.length);
  const land = (c: string): Option => [c, html`${flag(c)} ${countryName(c)}`];
  const methods = [...new Set(["paypal", ...suppliers.flatMap((s) => s.payments.map((p) => p.method))])];
  const number = (name: string, label: string) => html`<label>${label} <input type="number" inputmode="numeric" min="0" step="1" name="${name}" value="${params.get(name)}" /></label>`;
  const words = (key: string, values: readonly string[], label: (v: string) => string, title?: string) => boxes(key, values.map((v): Option => [v, label(v)]), title);
  const said = (base: string) => (v: string) => t(`${base}.${v}` as "facet.sells.naruto");
  const mine = collections();
  return html`<form id="explorer" class="facets ${panel.open && "open"}" data-filters data-own-fold aria-label="${t("facet.title")}">
    <input type="hidden" name="to" value="${params.get("to")}" /><input type="hidden" name="compare" value="${picked(params).join(",")}" /><input type="hidden" name="mapby" value="${params.get("mapby")}" />
    <div class="facets-head"><h2>${t("facet.title")}</h2><button type="button" class="icon-only" data-panel="close" aria-label="${t("do.close")}">${icon("cross")}</button></div>
    ${params.get("stores") && html`<label class="facet"><input type="checkbox" name="stores" value="${params.get("stores")}" checked /><span>${tn("facet.stores", params.get("stores")!.split(",").length)}</span></label>`}
    <div class="facets-first">
      <label>${t("stock.set")} <select name="set">${options([["", t("stock.set.all")], ...[...SETS].toReversed().map(([id, p]): [string, string] => [id, p.code ? `${p.code} ${p.name}` : p.name])], askedSet(params) ?? "")}</select></label>
      <label>${t("filter.sort")} <select name="sort">${SORTS.map((s) => html`<option value="${s}" ${s === (params.get("sort") ?? "") && "selected"}>${t(`sort.${s || "groups"}`)}</option>`)}</select></label>
      ${select(t("cred.filter"), "trust", bandOptions(), params)}
      ${boxes("reliable", [["1", t("quick.reliable", { n: RELIABLE_SCORE })]])}${boxes("unprotected", [["1", t("quick.unprotected")]])}${boxes("ready", [["1", t("quick.ready.score", { n: READY_SCORE })]])}${words("stock", STOCKS, (v) => t(`stock.${v as "open"}`), t("stock.label"))}<p class="fine">${t("stock.help")}</p></div>
    ${group("shipping", html`${reach("israel")}${reach("usa")}${reach("europe")}${boxes("netherlands", [["1", t("facet.netherlands")]])}${reach("shipmycards")}${boxes("shipcheck", [["1", t("facet.shipcheck")]])}`)}
    ${group("origin", html`${boxes("origin", [...some(all.flatMap((f) => f.origins)).map(land), ["unknown", t("facet.origin.unknown")]])}${boxes("country", countries.map(land), t("facet.country"), 6)}`)}
    ${group("supplier", html`${words("verified", ["listed", "bandai", "check"], said("facet.verified"), t("facet.verified"))}
      ${select(t("filter.rating"), "rating", [["", t("filter.all")], ["0", t("filter.rating.any")], ...["3", "4", "4.5"].map((n): [string, string] => [n, t("filter.rating.min", { n })])], params)}
      ${select(t("facet.reviews"), "reviews", [["", t("filter.all")], ...["10", "50", "100", "500"].map((n): [string, string] => [n, t("facet.reviews.min", { n })])], params)}
      ${words("kind", ["retailer", "distributor", "wholesaler", "marketplace_seller"], kindName, t("filter.type"))}
      ${words("place", ["store", "online"], said("facet.place"), t("facet.place"))}
      ${boxes("wholesale", [["1", t("suppliers.only.wholesale")]])}
      ${boxes("found", [["1", t("dash.found")]])}
      ${select(t("filter.checked"), "checked", checkedOptions(), params)}`)}
    ${group("products", html`${words("edition", EDITIONS, (l) => languageName(l), t("suppliers.edition"))}${words("sells", ["naruto", "preorder", "boxes", "cases", "decks", "upcoming", "later"], said("facet.sells"), t("facet.products"))}`)}
    ${group("prices", html`${number("max", t("facet.max", { currency: displayCurrency() }))}${number("landed", t("facet.landed"))}
      ${select(t("facet.premium"), "premium", [["", t("filter.all")], ...PRICE_CHOICES.map((p): [string, string] => [p, p === "below" ? t("facet.premium.below") : t("facet.premium.up", { n: p })])], params)}
      ${boxes("drop", [["1", t("facet.drop")]])}`)}
    ${group("pay", html`${words("pay", methods, (m) => term("pay", m))}${words("account", ["required", "optional", "unknown"], (v) => t(`accounts.buy.${v as "required"}`), t("facet.account"))}`)}
    ${group("mine", html`${words("mine", ["saved", "negotiating", "bought", ...(blocked.size ? ["blocked"] : [])], said("facet.mine"))}
      ${mine.length > 0 && boxes("collection", mine.map((c): Option => [c.id, html`<bdi>${c.name}</bdi>`]), t("coll.title"))}
      <p class="fine">${t("facet.mine.note")}</p>`)}
    <div class="facets-foot"><button type="button" class="primary" data-panel="close">${tn("facet.show", shown)}</button>
      <a class="button reset" href="${link("suppliers", new URLSearchParams(), { to: params.get("to") ?? "", compare: params.get("compare") ?? "" }) || "#/suppliers"}">${t("facet.reset")}</a>
      ${saveListButton()}<button type="button" data-export>${t("do.export")}</button></div>
  </form>`;
}

const STATUS_GROUPS = [
  ["confirmed", (s: Supplier) => s.status === "verified_supplier"],
  ["listing", (s: Supplier) => s.status !== "verified_supplier" && s.naruto_listed],
  ["potential", (s: Supplier) => s.status !== "verified_supplier" && !s.naruto_listed],
] as const;
/** Every store stands in one group. A distributor without a score is named by Bandai, so it is not simply unknown. */
const GROUPS = [
  ["reliable", RULES.bands.credible, (_: Supplier, score: number | null) => score !== null && score >= RULES.bands.credible],
  ["promising", RULES.bands.promising, (_: Supplier, score: number | null) => score !== null && score >= RULES.bands.promising && score < RULES.bands.credible],
  ["careful", 0, (_: Supplier, score: number | null) => score !== null && score < RULES.bands.promising],
  ["official", 0, (s: Supplier, score: number | null) => score === null && s.status === "verified_supplier"],
  ["unrated", 0, (s: Supplier, score: number | null) => score === null && s.status !== "verified_supplier"],
] as const;

const compareButton = (s: Supplier, chosen: string[]): Html =>
  html`<button type="button" class="small icon-only" data-compare="${s.id}" aria-pressed="${String(chosen.includes(s.id))}" aria-label="${t("suppliers.compare.add", { name: s.name })}" title="${t("suppliers.compare.add", { name: s.name })}">${icon("scale")}</button>`;

const cell = (f: Facts, place: "israel" | "usa" | "europe" | "shipmycards"): Html => {
  const a = f.to[place];
  return html`<button type="button" class="dest-cell pill pill-${TONE[a.status]}" data-dest="${f.s.id}:${place}">${icon(SIGN[a.status])}<span>${statusText(a)}</span><span class="sr">${t("reach.open.table", { place: t(`place.${place}`), name: f.s.name })}</span></button>${a.checkedAt && html`<small class="block muted">${formatDate(a.checkedAt.slice(0, 10))}</small>`}`;
};
const table = (shown: Facts[], chosen: string[]): Html => html`<div class="table-wrap explorer-table" tabindex="0" role="region" aria-label="${t("nav.suppliers")}"><table class="price-table">
  <thead><tr><th class="stick-0">${t("product.name")}</th><th>${t("filter.country")}</th><th>${t("loc.origin")}</th><th class="stick-1">${t("place.israel")}</th><th class="stick-2">${t("place.usa")}</th><th class="stick-3">${t("place.shipmycards")}</th><th>${t("place.europe")}</th><th>${t("stock.label")}</th><th>${t("cred.title")}</th><th>${t("filter.rating")}</th><th>${t("col.languages")}</th><th>${t("col.premium")}</th><th>${t("col.checked")}</th><th><span class="sr">${t("do.compare")}</span></th></tr></thead>
  <tbody>${shown.map((f) => {
    const { s, low } = f;
    return html`<tr class="supplier-row">
      <td class="stick-0"><a href="#/suppliers?id=${s.id}">${s.name}</a><small class="block muted">${kindName(s.kind)}</small></td>
      <td data-label="${t("filter.country")}">${flag(s.country)} ${place(s)}</td>
      <td data-label="${t("loc.origin")}">${originLine(s)}</td>
      <td class="stick-1" data-label="${t("place.israel")}">${cell(f, "israel")}</td>
      <td class="stick-2" data-label="${t("place.usa")}">${cell(f, "usa")}</td>
      <td class="stick-3" data-label="${t("place.shipmycards")}">${cell(f, "shipmycards")}</td>
      <td data-label="${t("place.europe")}">${cell(f, "europe")}</td>
      <td data-label="${t("stock.label")}">${stockPill(f.stock)}</td>
      <td data-label="${t("cred.title")}"><a class="cred-link" href="#/suppliers?report=${s.id}">${credibilityBadge(f.trust)}</a></td>
      <td data-label="${t("filter.rating")}">${reviewFigure(f)}</td>
      <td data-label="${t("col.languages")}">${editionsOf(f).map((l) => language(l))}${!editionsOf(f).length && html`<span class="muted">${t("unknown")}</span>`}</td>
      <td data-label="${t("col.premium")}">${low ? html`${stockOf(low.offer) !== "out" && premiumBadge(offerPremium(low.offer))}<small class="block muted">${offerName(low.product, low.offer.unit, low.offer)}, ${priceText(low.offer.price!)}${priceNotes(low.offer)}${stockOf(low.offer) === "out" && html`, ${t("stock.out")}`}</small>` : html`<span class="muted">${t("price.none")}</span>`}</td>
      <td class="checked">${f.checked && formatStamp(f.checked)}</td>
      <td>${compareButton(s, chosen)}</td></tr>`;
  })}</tbody>
</table></div>`;

const byOrigin = (params: URLSearchParams): boolean => params.get("mapby") === "origin";
const mapSwitch = (params: URLSearchParams, shown: Facts[]): Html => {
  const missing = shown.filter((f) => (byOrigin(params) ? !f.origins.length : !f.s.country)).length;
  return html`<div class="map-block"><div class="switch" role="group" aria-label="${t("map.by")}">
      ${([["", "business"], ["origin", "origin"]] as const).map(([value, key]) => html`<a class="button" href="${link("suppliers", params, { mapby: value })}" ${(value === "origin") === byOrigin(params) && html`aria-current="true"`}>${t(`map.by.${key}`)}</a>`)}</div>
    <div data-world class="map-hold"></div>
    <p class="fine">${t("map.by.help")} ${missing > 0 && tn("map.by.missing", missing)}</p></div>`;
};

/** Lists that were saved from this page. */
const views = (): Html | false => {
  const saved = load<SavedList[]>("lists", []).filter((l) => l.page === "suppliers");
  return saved.length > 0 && html`<p class="chip-links saved-views"><b>${t("facet.views")}</b>${saved.map((l) => html`<a class="button small" href="#/suppliers${l.query && `?${l.query}`}"><bdi>${l.name}</bdi></a>`)}</p>`;
};

const FIRST = 20;
function cards(shown: Facts[], params: URLSearchParams): Html {
  const [chosen, to, sort] = [picked(params), choiceOf(params), params.get("sort")];
  const lines = (all: Facts[]) => html`<ul class="orders">${all.map((f) => storeRow(f, compareButton(f.s, chosen), to, isReliable(params) ? "reliable" : isUnprotected(params) ? "unprotected" : isReady(params) ? "ready" : null))}</ul>`;
  const grid = (all: Facts[]) => firstOf(all, FIRST, lines, (n) => tn("stores.more", n));
  if (sort === "status") return html`${STATUS_GROUPS.map(([key, test]) => {
    const group = shown.filter((f) => test(f.s));
    return group.length > 0 && html`<h2 class="group-title">${t(`suppliers.group.${key}`)} <span class="tab-count">${group.length}</span></h2>${grid(group)}`;
  })}`;
  // Stores where nothing of the game was found stand last, whatever their score.
  const without = shown.filter((f) => f.stock === "none");
  if (isReliable(params)) {
    const [here, others] = [shown.filter((f) => f.s.naruto_listed || f.leads.length > 0), shown.filter((f) => !f.s.naruto_listed && !f.leads.length)];
    return html`${([["reliable.game", null, here], ["reliable.other", "reliable.other.why", others]] as const).map(([title, why, group]) => group.length > 0 && html`<h2 class="group-title">${t(title)} <span class="tab-count">${group.length}</span></h2>${why && html`<p class="group-why">${t(why)}</p>`}${grid(group)}`)}`;
  }
  if (isUnprotected(params)) return html`${([["fair", true], ["high", false], ["unknown", null]] as const).map(([name, fair]) => {
    const group = shown.filter((f) => fairPrice(f) === fair);
    return group.length > 0 && html`<h2 class="group-title">${t(`unprotected.${name}`)} <span class="tab-count">${group.length}</span></h2><p class="group-why">${t(`unprotected.${name}.why`, { n: bands().edges[0] })}</p>${grid(group)}`;
  })}`;
  if (isReady(params) && sort !== "best") return grid(shown);
  if (!sort || sort === "groups") return html`${GROUPS.map(([key, n, test]) => {
    const group = shown.filter((f) => f.stock !== "none").filter((f) => test(f.s, f.trust.score));
    return group.length > 0 && html`<h2 class="group-title">${t(`glance.group.${key}`)} <span class="tab-count">${group.length}</span></h2><p class="group-why">${t(`glance.group.${key}.why`, { n })}</p>${grid(group)}`;
  })}${without.length > 0 && html`<h2 class="group-title">${t("stock.none")} <span class="tab-count">${without.length}</span></h2><p class="group-why">${t("stock.none.why")}</p>${grid(without)}`}`;
  if (sort === "best") return byStockGroup(shown, (f) => f.stock, grid, answers(params).has("stock"));
  return grid(shown);
}

export const suppliersView: View = {
  render(asked) {
    const one = asked.get("report") ?? asked.get("id");
    if (one !== null) {
      const supplier = supplierById.get(one);
      return !supplier ? empty(t("suppliers.missing"), { text: t("nav.suppliers"), hash: "#/suppliers" }) : asked.has("report") ? report(supplier) : profile(supplier, asked);
    }
    if (asked.get("view") === "compare") return versus(asked);
    const params = wanted(asked);
    const to = choiceOf(params);
    const shown = sorted(matches(params), params.get("sort") ?? "", to);
    const layout = layoutOf("suppliers");
    return html`
      ${header(t("nav.suppliers"), t("explore.lead"))}
      ${quick(params)}
      ${isReliable(params) && reliableHead(params)}
      ${isUnprotected(params) && unprotectedHead()}
      ${trustLegend()}
      <div class="explorer">
        ${facets(params, shown.length)}
        <div class="explorer-main">
          <div class="find-bar">
            <label class="grow"><span class="sr">${t("filter.search")}</span>${icon("search")}<input form="explorer" type="search" name="q" value="${params.get("q")}" placeholder="${t("facet.search")}" /></label>
            <button type="button" class="filters-fold" data-panel="open" aria-expanded="${String(panel.open)}">${icon("filter")}<span>${t("do.filters")}</span>${answers(params).size > 0 && html`<b class="tab-count">${answers(params).size}</b>`}</button>
          </div>
          ${views()}
          ${resultBar("suppliers", shown.length, suppliers.length, isReady(params) ? null : openOnly(params), ["cards", "table", "map"])}
          ${isReady(params) && html`<p class="fine ready-why">${t("quick.ready.why", { n: READY_SCORE })}${onlyPreorders(params) && html` ${t("quick.ready.preorders")}`}</p>`}
          ${params.get("sort") === "best" && html`<details class="how-best"><summary>${t("sort.why")}</summary><p class="fine">${t("sort.why.text", { ...WEIGHTS, place: t(`place.${to === "usa" || to === "europe" || to === "shipmycards" ? to : "israel"}`) })}</p></details>`}
          ${askedSet(params) && params.get("sort") !== "best" && !answers(params).has("stock") && shown.length > 0 && !shown.some((f) => f.stock === "open") && html`<p class="notice no-open">${icon("clock")}<span>${t("stock.noopen")}</span></p>`}
          ${layout === "map" && mapSwitch(params, shown)}
          ${!shown.length ? empty(isUnprotected(params) ? t("unprotected.none") : isReady(params) ? t("quick.ready.none", { n: READY_SCORE }) : t("suppliers.none"), { text: t("do.clear.filters"), hash: "#/suppliers?to=all" }) : layout === "table" ? firstOf(shown, 40, (some) => table(some, picked(params)), (n) => tn("stores.more", n)) : cards(shown, params)}
          <details class="orders-rest numbers"><summary>${t("quick.numbers")}</summary>${dashboard(params)}${destinations(params)}</details>
          <p><a href="#/map?tab=forwarders">${t("ship.forwarders")}</a></p>
        </div>
      </div>
      ${tray(params)}`;
  },
  mount(root) {
    if (current().has("id")) needFreshness(root);
    if (current().has("id")) needProfiles(root);
    const form = root.querySelector<HTMLFormElement>("#explorer");
    const world = root.querySelector<HTMLElement>("[data-world]");
    if (world) void drawMap(world);
    if (form) mountPanel(root, form);
    root.addEventListener("click", (event) => {
      const target = event.target as Element;
      const nav = target.closest<HTMLElement>("[data-destination]");
      if (nav) save("destination", nav.dataset.destination);
      const button = target.closest<HTMLButtonElement>("button");
      if (button?.dataset.watch) openWatch(button.dataset.watch);
      if (button?.dataset.compare) {
        const [id, now] = [button.dataset.compare, picked(current())];
        const next = now.includes(id) ? now.filter((x) => x !== id) : [...now, id];
        if (next.length > MOST) toast(t("versus.full"));
        location.hash = link("suppliers", current(), { compare: next.slice(-MOST).join(",") });
      }
      if (button && "export" in button.dataset) exportCsv();
    });
    root.addEventListener("change", (event) => {
      const field = event.target as HTMLTextAreaElement;
      if (!field.dataset.note) return;
      kept(save("notes", { ...load<Record<string, string>>("notes", {}), [field.dataset.note]: field.value }), "supplier.note.saved");
    });
  },
};

/** On a phone the filters cover the page, and stay open and in place while each choice draws it again. */
function mountPanel(root: HTMLElement, form: HTMLFormElement): void {
  form.scrollTop = panel.scroll;
  form.addEventListener("scroll", () => { panel.scroll = form.scrollTop; }, { passive: true });
  form.addEventListener("toggle", (event) => {
    const box = event.target as HTMLDetailsElement;
    if (!box.dataset.group || !box.isConnected) return;
    if (box.open) unfolded.add(box.dataset.group);
    else unfolded.delete(box.dataset.group);
  }, true);
  const opener = root.querySelector<HTMLElement>("[data-panel=open]")!;
  const set = (open: boolean) => {
    panel.open = open;
    form.classList.toggle("open", open);
    opener.setAttribute("aria-expanded", String(open));
    (open ? form.querySelector<HTMLElement>("[data-panel]")! : opener).focus();
  };
  root.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLElement>("[data-panel]");
    if (button) set(button.dataset.panel === "open");
  });
  form.addEventListener("keydown", (event) => {
    if (!panel.open) return;
    if (event.key === "Escape") set(false);
    // Only where the panel covers the page must the focus stay in it.
    if (event.key !== "Tab" || getComputedStyle(form).position !== "fixed") return;
    const stops = [...form.querySelectorAll<HTMLElement>("button,a,input:not([type=hidden]),select,summary")].filter((x) => x.checkVisibility());
    const [first, last] = [stops[0]!, stops.at(-1)!];
    if (document.activeElement === (event.shiftKey ? first : last)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  });
}

async function drawMap(place: HTMLElement): Promise<void> {
  const { worldMap } = await import("../worldmap");
  const params = current();
  const key = byOrigin(params) ? "origin" : "country";
  // The chosen country itself is left out, so the other circles stay and can be added.
  const counts = new Map<string, number>();
  for (const f of matches(params, key)) for (const code of key === "origin" ? f.origins : [f.s.country]) if (code) counts.set(code, (counts.get(code) ?? 0) + 1);
  const on = answers(params).get(key) ?? [];
  place.innerHTML = String(worldMap(counts, on, (code) => link("suppliers", params, { [key]: (on.includes(code) ? on.filter((c) => c !== code) : [...on, code]).join(",") })));
}

function exportCsv(): void {
  const params = current();
  const reach = (f: Facts, place: "israel" | "usa" | "europe" | "shipmycards") => statusText(f.to[place]);
  const rows = sorted(matches(params), params.get("sort") ?? "", choiceOf(params)).map((f) => {
    const { s } = f;
    const trust = credibilityOf(s.id);
    return [
      s.name, countryName(s.country), kindName(s.kind), supplierStatusName(s.status), trust.score, trust.coverage, f.reviews?.rating ?? null, f.reviews?.count ?? null, s.website,
      list(f.origins.map(countryName)), reach(f, "israel"), reach(f, "usa"), reach(f, "europe"), netherlands(f.to.europe), reach(f, "shipmycards"), t(`stock.${f.stock}`), yesNo(s.accepts_paypal), yesNo(s.wholesale),
      s.contacts.map((c) => `${term("contact", c.channel)}: ${c.value}`).join("; "),
      s.claims.map(own).join(" | "), s.risks.map(own).join(" | "), s.claims.map((c) => c.url).join(" "),
    ];
  });
  const head = [t("product.name"), t("filter.country"), t("filter.type"), t("csv.status"), t("cred.score"), t("cred.coverage"), t("filter.rating"), t("facet.reviews"), t("supplier.website"), t("loc.origin"), t("place.israel"), t("place.usa"), t("place.europe"), t("facet.netherlands"), t("place.shipmycards"), t("stock.label"), t("supplier.paypal"), t("supplier.wholesale"), t("csv.contacts"), t("supplier.known"), t("supplier.risks"), t("csv.sources")];
  download("nt-suppliers.csv", "text/csv", toCsv([head, ...rows]));
}
