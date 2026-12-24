import { landedUnit } from "../assumptions";
import { leadCard, leadTable, offerTitle, place } from "../cards";
import { EDITIONS, offers, products, type Offer } from "../data";
import { formatStamp } from "../dates";
import { html, type Html } from "../html";
import { formatNumber, list, own, t } from "../i18n";
import { icon } from "../icons";
import { countryName, flag, kindName, languageName, state } from "../labels";
import { formatAbout, formatPrice } from "../money";
import { byPrice, comparable, displayCurrency, isOpen, offerKey, toLead, type Lead } from "../offers";
import { withinPremium } from "../msrp";
import { known, offerPremium, premiumBadge } from "../premiums";
import { isClosed, postCard } from "../posts";
import { allPosts } from "../finds";
import { followsOffer } from "../mine";
import { empty, header, layoutOf, link, params as current, resultBar, saveListButton, section, select, tabs, toast, type View } from "../view";
import { reasonNote } from "./against";
import { reachesIsrael, shippingStatus, takesPaypal } from "../stores";
import { checkedOptions, passesChecked } from "../freshness";
import { credibilityOf } from "../credibility";
import { STAGES, checkoutOf } from "../checkout";
import { allocationFor, allocationTag } from "./allocation";
import { purchaseLine } from "./purchase";
import { bandOptions, passesBand } from "./report";

const TABS = {
  open: isOpen,
  list: (o: Offer) => o.state === "interest_list",
  soon: (o: Offer) => o.state === "announced" || o.state === "unknown",
  out: (o: Offer) => o.state === "sold_out",
  all: () => true,
};
type Tab = keyof typeof TABS;

const LIMITS = ["0", "25", "50", "100"] as const;
const premiumWithin = (o: Offer, limit: number): boolean => {
  const p = offerPremium(o);
  return withinPremium(known(p) ? p.percent : null, limit);
};

const chosen = (params: URLSearchParams): Offer[] => {
  const keys = (params.get("compare") ?? "").split(",");
  return keys.map((k) => offers.find((o) => offerKey(o) === k)).filter((o) => o !== undefined);
};

function compareTable(leads: Lead[], params: URLSearchParams): Html {
  const currency = displayCurrency();
  const best = Math.min(...leads.map((l) => l.converted ?? Infinity));
  const row = (label: string, cell: (l: Lead) => Html | string) => html`<tr><th scope="row">${label}</th>${leads.map((l) => html`<td>${cell(l)}</td>`)}</tr>`;
  const landed = leads.map((l) => l.offer.price && landedUnit(l.offer.price));
  const missing = [...new Set(landed.flatMap((c) => c?.missing ?? []))];
  return section(
    `${t("hunter.compare")}: ${offerTitle(leads[0]!.product, leads[0]!.offer.unit)}, ${languageName(leads[0]!.product.language)}`,
    html`${leads.length === 1 && html`<p class="quiet">${t("hunter.compare.one")}</p>`}
    <div class="table-wrap" tabindex="0" role="region" aria-label="${t("hunter.compare")}"><table class="versus">
      <thead><tr><td></td>${leads.map((l) => html`<th scope="col"><a href="#/suppliers?id=${l.supplier.id}">${l.supplier.name}</a> <a class="muted small-text" href="${link("hunter", params, { compare: leads.filter((x) => x !== l).map((x) => offerKey(x.offer)).join(",") })}">${t("do.remove")}</a></th>`)}</tr></thead>
      <tbody>
        ${row(t("filter.country"), (l) => html`${flag(l.supplier.country)} ${place(l.supplier)}`)}
        ${row(t("hunter.price"), (l) => (l.offer.price ? formatPrice(l.offer.price) : t("price.none")))}
        ${row(t("hunter.converted", { currency }), (l) => (l.converted === null ? "–" : html`<b class="${l.converted === best && "best"}">${formatAbout(l.converted, currency)}</b>`))}
        ${row(t("msrp.against"), (l) => premiumBadge(offerPremium(l.offer)))}
        <tr><th scope="row">${t("hunter.landed")}</th>${landed.map((c) => html`<td>${c ? formatAbout(c.total, "ILS") : "–"}</td>`)}</tr>
        ${row(t("hunter.state"), (l) => state(l.offer.state))}
        ${row(t("co.title"), (l) => purchaseLine(l.offer))}
        ${row(t("allocation.confidence"), (l) => allocationTag(allocationFor(l.offer)))}
        ${row(t("hunter.quantity"), (l) => (l.offer.quantity === null ? t("unknown") : formatNumber(l.offer.quantity)))}
        ${row(t("hunter.limit"), (l) => (l.offer.max_per_customer === null ? t("unknown") : formatNumber(l.offer.max_per_customer)))}
        ${row(t("supplier.israel"), (l) => t(`ship.${shippingStatus(l.supplier)}`))}
        ${row(t("supplier.risks"), (l) => (l.supplier.risks.length ? list(l.supplier.risks.map(own)) : "–"))}
        ${row(t("hunter.checked"), (l) => formatStamp(l.offer.checked_at))}
      </tbody>
    </table></div>
    <p class="fine">${missing.length ? t("prices.landed.help", { missing: list(missing.map((m) => t(`cost.${m}`))) }) : t("prices.landed.full")}</p>`,
    { text: t("do.clear"), hash: link("hunter", params, { compare: "" }) },
    "compare-block",
  );
}

const tabOf = (params: URLSearchParams): Tab => ((params.get("state") ?? "open") in TABS ? ((params.get("state") ?? "open") as Tab) : "open");

/** Every filter except the tab, so each tab can say how many it holds. */
function wantedOffers(params: URLSearchParams): Lead[] {
  const [product, unit, language, country, limit, trust, status, checked, stage, sure] = ["product", "unit", "language", "country", "premium", "trust", "status", "checked", "stage", "sure"].map((k) => params.get(k) ?? "");
  const max = Number(params.get("max"));
  return offers
      .map((o) => toLead(o))
      .filter(
        (l) =>
          (!product || l.product.id === product) &&
          (!unit || l.offer.unit === unit) &&
          (!language || l.product.language === language) &&
          (!country || l.supplier.country === country) &&
          (limit === "" || premiumWithin(l.offer, Number(limit))) &&
          (!(max > 0) || (l.converted !== null && l.converted <= max)) &&
          (!trust || passesBand(credibilityOf(l.supplier.id), trust)) &&
          (!status || l.offer.status === status) &&
          (!checked || passesChecked(l.offer.checked_at, checked)) &&
          (!stage || STAGES.indexOf(checkoutOf(l.offer).stage) >= STAGES.findIndex((s) => s === stage)) &&
          (!sure || allocationFor(l.offer).level === sure) &&
          (!params.has("paypal") || takesPaypal(l.supplier) === true) &&
          (!params.has("mine") || followsOffer(l.offer, l.supplier.country)) &&
          (!params.has("israel") || reachesIsrael(l.supplier)),
      )
      .toSorted(byPrice);
}
export const matchOffers = (params: URLSearchParams): Lead[] => wantedOffers(params).filter((l) => TABS[tabOf(params)](l.offer));

export const hunterView: View = {
  render(params) {
    const [product, unit] = ["product", "unit"].map((k) => params.get(k) ?? "");
    const wanted = wantedOffers(params);
    const tab = tabOf(params);
    const shown = wanted.filter((l) => TABS[tab](l.offer));
    const picked = chosen(params);
    const compareButton = (l: Lead) => html`<button type="button" class="small icon-only" data-compare="${offerKey(l.offer)}" aria-pressed="${String(picked.includes(l.offer))}" aria-label="${t("do.compare")}, ${l.supplier.name}" title="${t("do.compare")}">${icon("scale")}</button>`;
    const social = allPosts().filter((p) => (p.price || p.kind === "allocation" || p.kind === "restock") && !isClosed(p) && (!product || p.products.includes(product)) && (!unit || p.unit === unit));
    const all: [string, string] = ["", t("filter.all")];
    const countries = [...new Set(offers.map((o) => toLead(o).supplier.country).filter((c) => c !== null))];
    return html`
      ${header(t("nav.hunter"), t("hunter.lead"))}
      ${tabs(t("hunter.tabs"), (Object.keys(TABS) as Tab[]).map((key) => ({
        text: t(`hunter.tab.${key}`),
        hash: link("hunter", params, { state: key === "open" ? "" : key }),
        on: key === tab,
        count: wanted.filter((l) => TABS[key](l.offer)).length,
      })))}
      <form class="filters" data-filters>
        <input type="hidden" name="state" value="${params.get("state")}" /><input type="hidden" name="compare" value="${params.get("compare")}" />
        ${select(t("filter.product"), "product", [all, ...products.filter((p) => offers.some((o) => o.product === p.id)).map((p): [string, string] => [p.id, `${p.code ?? p.name}, ${languageName(p.language)}`])], params)}
        ${select(t("hunter.unit"), "unit", [all, ...[...new Set(offers.map((o) => o.unit))].map((u): [string, string] => [u, kindName(u)])], params)}
        ${select(t("filter.language"), "language", [all, ...EDITIONS.map((l): [string, string] => [l, languageName(l)])], params)}
        ${select(t("filter.country"), "country", [all, ...countries.map((c): [string, string] => [c, countryName(c)])], params)}
        ${select(t("msrp.filter"), "premium", [all, ...LIMITS.map((n): [string, string] => [n, t(`msrp.filter.${n}`)])], params)}
        <label>${t("hunter.max", { currency: displayCurrency() })} <input type="number" name="max" min="0" inputmode="decimal" value="${params.get("max")}" /></label>
        ${select(t("cred.title"), "trust", bandOptions(), params)}
        ${select(t("filter.seal"), "status", [all, ...(["verified", "corroborated", "unverified"] as const).map((s): [string, string] => [s, t(`seal.${s}`)])], params)}
        ${select(t("filter.checked"), "checked", checkedOptions(), params)}
        ${select(t("co.filter"), "stage", [all, ...STAGES.slice(1).map((s): [string, string] => [s, t("co.filter.from", { stage: t(`co.stage.${s}`) })])], params)}
        ${select(t("allocation.confidence"), "sure", [all, ...(["high", "medium", "low", "unknown"] as const).map((l): [string, string] => [l, t(`allocation.level.${l}`)])], params)}
        ${countries.includes("IL") && html`<a class="button" data-local href="${link("hunter", params, { country: params.get("country") === "IL" ? "" : "IL" })}" ${params.get("country") === "IL" && html`aria-current="true"`}>${flag("IL")}${t("stock.local")}</a>`}
        <label class="toggle"><input type="checkbox" name="paypal" value="1" ${params.has("paypal") && "checked"} /><span>${icon("card")}${t("filter.paypal")}</span></label>
        <label class="toggle"><input type="checkbox" name="mine" value="1" ${params.has("mine") && "checked"} /><span>${icon("star")}${t("hunter.mine")}</span></label>
        <label class="toggle"><input type="checkbox" name="israel" value="1" ${params.has("israel") && "checked"} /><span>${icon("plane")}${t("suppliers.israel")}</span></label>
        ${saveListButton()}
      </form>
      <h2 class="sr">${t("supplier.listings")}</h2>
      ${resultBar("hunter", shown.length, offers.length)}
      ${picked.length > 0 && compareTable(picked.map((o) => toLead(o)), params)}
      ${shown.length
        ? layoutOf("hunter") === "table" ? leadTable(shown, compareButton) : html`<ul class="leads">${shown.map((l) => leadCard(l, compareButton(l)))}</ul>`
        : empty(t("hunter.none"), { text: t("do.clear.filters"), hash: "#/hunter?state=all" })}
      ${reasonNote(shown)}
      <p class="fine">${t("command.best.fine")}</p>
      ${social.length > 0 && section(t("hunter.social"), html`<p class="muted">${t("hunter.social.lead")}</p><ul class="posts">${social.map(postCard)}</ul>`, { text: t("nav.feed"), hash: "#/feed" })}
    `;
  },
  mount(root) {
    root.addEventListener("click", (event) => {
      const key = (event.target as Element).closest<HTMLElement>("[data-compare]")?.dataset.compare;
      if (!key) return;
      const offer = offers.find((o) => offerKey(o) === key)!;
      let now = chosen(current());
      if (now.includes(offer)) now = now.filter((o) => o !== offer);
      else if (now[0] && !comparable(now[0], offer)) {
        toast(t("hunter.compare.differs"));
        now = [offer];
      } else now = [...now, offer].slice(-4);
      location.hash = link("hunter", current(), { compare: now.map(offerKey).join(",") });
    });
  },
};
