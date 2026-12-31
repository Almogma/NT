/** Every opportunity, ranked, with filters and sorting. One of them opens on a page of its own. */
import { type Opportunity, type Tier } from "../agent";
import { trustLink } from "../cards";
import { credibilityOf } from "../credibility";
import { EDITIONS, productById, supplierById } from "../data";
import { byGrade, GRADES, gradeOf } from "../intel";
import { englishFirst } from "../offers";
import { formatDate, formatStamp } from "../dates";
import { byDoor } from "../door";
import { bestWay } from "../doors";
import { fitsPrefs, priceOf } from "../hotprefs";
import { html, type Html } from "../html";
import { formatNumber, t, type Key } from "../i18n";
import { icon } from "../icons";
import { countryName, flag, language, languageName, productLabel, state } from "../labels";
import { convert, showPrice } from "../money";
import { withinPremium } from "../msrp";
import { premiumBadge } from "../premiums";
import { research } from "../research";
import { inStock } from "../stock";
import { onShelf, SHELVES, type Shelf } from "../shelves";
import { empty, header, layoutOf, link, params as current, resultBar, saveListButton, select, stockToggle, tabs, waiting, type View } from "../view";
import { mountPrefs, prefsTab } from "./hotprefs";
import { askedOf, measured, opportunityCard, opportunityHash, opportunityName, tierTag } from "./oppcard";
import { mountOpportunity, opportunityPage } from "./opportunity";
import { bandOptions, passesBand } from "./report";

const table = (items: Opportunity[]): Html => html`<div class="table-wrap" tabindex="0" role="region" aria-label="${t("nav.opportunities")}"><table class="price-table">
  <thead><tr><th class="num">${t("card.rank")}</th><th>${t("filter.product")}</th><th>${t("hunter.shop")}</th><th>${t("cred.title")}</th><th class="num">${t("hunter.price")}</th><th>${t("msrp.against")}</th><th>${t("hunter.state")}</th><th>${t("card.israel")}</th><th>${t("event.deadline")}</th><th>${t("hunter.checked")}</th></tr></thead>
  <tbody>${items.map((i) => {
    const asked = priceOf(i);
    const against = measured(i);
    const supplier = i.supplier ? supplierById.get(i.supplier) : undefined;
    return html`<tr class="opportunity"><td class="num" data-label="${t("card.rank")}"><b>${formatNumber(i.score)}</b><small class="block">${tierTag(i)}</small></td>
      <td><a href="${opportunityHash(i)}">${opportunityName(i)}</a> ${language(i.language)}</td>
      <td>${flag(i.country)} ${supplier ? html`<a href="#/suppliers?id=${supplier.id}">${supplier.name}</a>` : html`<bdi>${i.supplier_name}</bdi>`}</td>
      <td data-label="${t("cred.title")}">${supplier ? trustLink(supplier) : t("unknown")}</td>
      <td class="num" data-label="${t("hunter.price")}">${asked ? showPrice(asked) : "–"}</td>
      <td data-label="${t("msrp.against")}">${against && premiumBadge(against)}</td>
      <td>${state(i.state)}</td><td data-label="${t("card.israel")}">${t(`hot.route.${i.route}`)}</td><td data-label="${t("event.deadline")}">${i.deadline ? formatDate(i.deadline) : "–"}</td><td class="checked">${formatStamp(i.verified_at)}</td></tr>`;
  })}</tbody></table></div>`;

const VIEWS = {
  verified: ["super_hot", "hot", "hot_forwarding", "interesting", "standard"],
  check: ["needs_verification"],
  risk: [],
  expired: ["expired"],
} as const satisfies Record<string, readonly Tier[]>;
type Tab = keyof typeof VIEWS;
/** With grades the class decides the tab. Without, the older class does, and there is no tab for risks. */
const inTab = (item: Opportunity, tab: Tab): boolean => item.grade
  ? tab === (item.grade === "high_risk" ? "risk" : item.grade === "insufficient_evidence" ? "check" : "verified")
  : (VIEWS[tab] as readonly Tier[]).includes(item.tier);
const OPEN_GRADES = GRADES.filter((g) => g !== "insufficient_evidence" && g !== "high_risk");

/** Percent over Bandai's price, or over our estimate while there is none. */
const overReference = (i: Opportunity): number | null => i.premium ?? i.prices.estimate_premium;

const SORTS = {
  score: null,
  premium: overReference,
  price: (i) => { const p = priceOf(i); return p && convert(p, "ILS"); },
  landed: null,
  trust: (i) => (i.credibility === null ? null : -i.credibility),
  deadline: (i) => (i.deadline ? Date.parse(i.deadline) : null),
  checked: (i) => -Date.parse(i.verified_at),
  found: (i) => -Date.parse(i.discovered_at),
} as const satisfies Record<string, ((i: Opportunity) => number | null) | null>;
type Sort = keyof typeof SORTS;
const sortAsked = (params: URLSearchParams): Sort => { const s = params.get("sort") ?? ""; return s in SORTS ? (s as Sort) : "score"; };
/** What is not known goes last, whichever way the list is sorted. */
function sorted(items: Opportunity[], sort: Sort): Opportunity[] {
  // A sum with a part missing looks low, so full sums come first.
  if (sort === "landed") return items.map((i) => [i, bestWay(askedOf(i))] as const).toSorted(([, a], [, b]) => byDoor(a, b)).map(([i]) => i);
  const by = SORTS[sort];
  if (!by) return items.toSorted((a, b) => byGrade(a, b) || englishFirst(productById.get(a.product), productById.get(b.product)) || Number(b.promising) - Number(a.promising) || b.score - a.score);
  return items.map((i) => [i, by(i)] as const).toSorted(([, a], [, b]) => (a === null ? 1 : 0) - (b === null ? 1 : 0) || (a ?? 0) - (b ?? 0)).map(([i]) => i);
}

/** What the filters let through, on every tab. */
function wantedBy(params: URLSearchParams, items: Opportunity[]): Opportunity[] {
  const [product, country, lang, trust, limit, tier, show] = ["product", "country", "language", "trust", "premium", "tier", "show"].map((k) => params.get(k) ?? "");
  return items.filter((i) => (!product || i.product === product) && (!country || i.country === country) && (!lang || i.language === lang)
    && (!tier || gradeOf(i) === tier || i.tier === tier) && (!(SHELVES as readonly string[]).includes(show!) || onShelf[show as Shelf](i)) && (!params.has("mine") || fitsPrefs(i))
    && (!params.has("instock") || (productById.has(i.product) && inStock({ state: i.state, checked_at: i.verified_at, product: i.product })))
    && (!params.has("israel") || i.route === "direct") && (!params.has("cases") || i.unit === "booster_case") && (!params.has("paypal") || i.paypal === true)
    && (!trust || (i.supplier !== null && supplierById.has(i.supplier) && passesBand(credibilityOf(i.supplier), trust))) && (!limit || withinPremium(overReference(i), Number(limit))));
}
const tabAsked = (params: URLSearchParams): Tab => {
  const asked = params.get("view") ?? "";
  return asked in VIEWS ? (asked as Tab) : "verified";
};
/** The opportunities a saved list holds. Null until the agents' file has been read. */
export const matchOpportunities = (params: URLSearchParams): string[] | null =>
  research.opportunities && wantedBy(params, research.opportunities.items).filter((i) => inTab(i, tabAsked(params))).map((i) => i.id);

/** A link in an old message still leads to the shop and the product it was about. */
function gone(id: string): Html {
  const [supplier, product] = id.replace(/^[a-z_]+:/, "").split("/");
  const [s, p] = [supplierById.get(supplier ?? ""), productById.get(product ?? "")];
  return html`<div class="notice"><p>${t("opp.gone")}</p>${(s || p) && html`<p>${t("opp.gone.about")}: ${s && html`<a href="#/suppliers?id=${s.id}">${s.name}</a>`}${s && p && ", "}${p && html`<a href="#/hunter?product=${p.id}&state=all">${p.code ?? p.name}, ${languageName(p.language)}</a>`}</p>`}</div>`;
}

export const opportunitiesView: View = {
  render(params) {
    const file = research.opportunities;
    const id = params.get("id");
    const target = id ? file?.items.find((i) => i.id === id) : undefined;
    if (target) return opportunityPage(target, file!.items);
    const rules = params.get("view") === "rules";
    const wanted = file ? wantedBy(params, file.items) : [];
    const tab = tabAsked(params);
    const graded = file?.items.some((i) => i.grade) ?? false;
    const top = html`${header(t("nav.opportunities"), t("opp.lead"))}
      ${tabs(t("opp.tabs"), [
        ...(Object.keys(VIEWS) as Tab[]).filter((key) => key !== "risk" || graded).map((key) => ({
          text: t(`opp.tab.${key}`), on: !rules && key === tab, count: rules ? file?.items.filter((i) => inTab(i, key)).length : file ? wanted.filter((i) => inTab(i, key)).length : undefined,
          hash: link("opportunities", rules ? new URLSearchParams() : params, { view: key === "verified" ? "" : key, id: "", tier: "", for: "" }),
        })),
        { text: t("hot.prefs"), on: rules, hash: "#/opportunities?view=rules" },
      ])}`;
    if (rules) return html`${top}${prefsTab(params)}`;
    if (!file) return html`${top}${!research.loaded ? waiting(t("agent.loading")) : empty(t(research.failed ? "agent.failed" : "opp.none.yet"), { text: t("nav.hunter"), hash: "#/hunter" })}`;
    const sort = sortAsked(params);
    const shown = sorted(wanted.filter((i) => inTab(i, tab)), sort);
    const unverified = wanted.filter((i) => inTab(i, "check")).length;
    const any: [string, string] = ["", t("filter.all")];
    const codes = [...new Set(file.items.map((i) => i.product))].filter((x) => productById.has(x));
    const places = [...new Set(file.items.map((i) => i.country).filter((c) => c !== null))];
    const draw = (items: Opportunity[]) => (layoutOf("opportunities") === "table" ? table(items) : html`<ul class="opportunities">${items.map((i) => opportunityCard(i))}</ul>`);
    // Groups follow the class. Any other order runs through all of them.
    const groups: [Key, Opportunity[]][] = sort !== "score" ? [] : tab === "verified"
      ? graded ? OPEN_GRADES.map((g) => [`grade.${g}`, shown.filter((i) => i.grade === g)]) : VIEWS.verified.map((tier) => [`opp.tier.${tier}`, shown.filter((i) => i.tier === tier)])
      : tab === "check" ? [["hot.shelf.promising", shown.filter((i) => i.promising)], [graded ? "grade.insufficient_evidence" : "opp.tier.needs_verification", shown.filter((i) => !i.promising)]] : [];
    return html`
      ${top}
      <form class="filters" data-filters>
        <input type="hidden" name="view" value="${tab === "verified" ? "" : tab}" />
        ${select(t("filter.sort"), "sort", (Object.keys(SORTS) as Sort[]).map((s): [string, string] => [s === "score" ? "" : s, t(`hot.sort.${s}`)]), params)}
        ${tab === "verified" && select(t("hot.class"), "tier", [any, ...(graded ? OPEN_GRADES.map((x): [string, string] => [x, t(`grade.${x}`)]) : VIEWS.verified.map((x): [string, string] => [x, t(`opp.tier.${x}`)]))], params)}
        ${select(t("filter.show"), "show", [any, ...SHELVES.map((x): [string, string] => [x, t(`hot.shelf.${x}`)])], params)}
        ${select(t("filter.product"), "product", [any, ...codes.map((x): [string, string] => { const p = productById.get(x)!; return [x, productLabel(p)]; })], params)}
        ${select(t("filter.language"), "language", [any, ...EDITIONS.map((l): [string, string] => [l, languageName(l)])], params)}
        ${select(t("filter.country"), "country", [any, ...places.map((c): [string, string] => [c, countryName(c)])], params)}
        ${select(t("cred.title"), "trust", bandOptions(), params)}
        ${select(t("hot.reference"), "premium", [any, ...(["0", "25", "50", "100"] as const).map((n): [string, string] => [n, t(`msrp.filter.${n}`)])], params)}
        ${stockToggle(params)}
        <label class="toggle"><input type="checkbox" name="israel" value="1" ${params.has("israel") && "checked"} /><span>${icon("plane")}${t("hot.route.direct")}</span></label>
        <label class="toggle"><input type="checkbox" name="cases" value="1" ${params.has("cases") && "checked"} /><span>${icon("box")}${t("opp.cases")}</span></label>
        <label class="toggle"><input type="checkbox" name="paypal" value="1" ${params.has("paypal") && "checked"} /><span>${icon("card")}${t("filter.paypal")}</span></label>
        <label class="toggle"><input type="checkbox" name="mine" value="1" ${params.has("mine") && "checked"} /><span>${icon("sliders")}${t("hot.fits")}</span></label>
        ${saveListButton()}
      </form>
      ${resultBar("opportunities", shown.length, file.items.length)}
      ${tab === "check" && html`<p class="notice">${t("opp.check.lead")}</p>`}
      ${tab === "risk" && html`<p class="notice">${t("opp.risk.lead")}</p>`}
      ${id && gone(id)}
      ${!shown.length
        ? empty(t(tab === "verified" && unverified ? "opp.none.verified" : "opp.none"), tab === "verified" && unverified ? { text: `${t("opp.tab.check")} (${unverified})`, hash: link("opportunities", params, { view: "check", tier: "" }) } : { text: t("do.clear.filters"), hash: "#/opportunities" })
        : groups.length ? groups.filter(([, items]) => items.length > 0).map(([name, items]) => html`<h2 class="group-title">${t(name)} <span class="tab-count">${formatNumber(items.length)}</span></h2>${draw(items)}`) : draw(shown)}
      <p class="fine">${t("opp.updated", { when: formatStamp(file.generated_at) })} <a href="#/agents?tab=settings">${t("opp.tune")}</a></p>
    `;
  },
  mount(root) {
    if (current().get("view") === "rules") mountPrefs(root);
    if (current().has("id")) mountOpportunity(root);
  },
};
