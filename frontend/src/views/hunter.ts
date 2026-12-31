import { priceNotes } from "../held";
import { accountOf } from "../accounts";
import { doorLine } from "../doors";
import { leadTable, moveBadge, offerLanguage, offerTitle, place, stateNow } from "../cards";
import { EDITIONS, offers, products, supplierById, type Offer } from "../data";
import { formatStamp } from "../dates";
import { game } from "../game";
import { html, type Html } from "../html";
import { factsOf } from "../explorer";
import { formatNumber, list, own, t, tn, tr } from "../i18n";
import { icon } from "../icons";
import { age, countryName, flag, kindName, languageName, productLabel, yesNo } from "../labels";
import { isCredible, reachOf, SEALED } from "../market";
import { formatAbout, showPrice } from "../money";
import { byPrice, comparable, displayCurrency, englishFirst, isOpen, offerKey, toLead, wasOpen, type Lead } from "../offers";
import { withinPremium } from "../msrp";
import { known, offerPremium, premiumBadge, premiumDetails } from "../premiums";
import { isClosed, postCard } from "../posts";
import { allPosts } from "../finds";
import { followsOffer } from "../mine";
import { empty, firstOf, header, later, layoutOf, layoutSwitch, link, outside, params as current, saveListButton, section, segments, select, stockToggle, toast, type View } from "../view";
import { reasonNote } from "./against";
import { trustLegend, trustRing, trustWord } from "../signs";
import { byStock, inStock, stockCount, stockOf } from "../stock";
import { leadTyped, typedWords } from "../typed";
import { reachesIsrael, shippingStatus, takesPaypal } from "../stores";
import { checkedOptions, passesChecked } from "../freshness";
import { credibilityOf, openRisks, recordOf } from "../credibility";
import { STAGES, checkoutOf } from "../checkout";
import { allocationFor, allocationTag } from "./allocation";
import { titleWarning } from "./identify";
import { purchaseLine } from "./purchase";
import { bandOptions, passesBand } from "./report";
import { reachPill, stockPill, warningPills } from "./storecard";

const TABS = {
  open: isOpen,
  lapsed: (o: Offer) => wasOpen(o) && !isOpen(o),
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
  const best = Math.min(...leads.map((l) => l.converted ?? Infinity));
  const row = (label: string, cell: (l: Lead) => Html | string) => html`<tr><th scope="row">${label}</th>${leads.map((l) => html`<td>${cell(l)}</td>`)}</tr>`;
  return section(
    `${t("hunter.compare")}: ${offerTitle(leads[0]!.product, leads[0]!.offer.unit)}, ${languageName(leads[0]!.product.language)}`,
    html`${leads.length === 1 && html`<p class="quiet">${t("hunter.compare.one")}</p>`}
    <div class="table-wrap" tabindex="0" role="region" aria-label="${t("hunter.compare")}"><table class="versus">
      <thead><tr><td></td>${leads.map((l) => html`<th scope="col"><a href="#/suppliers?id=${l.supplier.id}">${l.supplier.name}</a> <a class="muted small-text" href="${link("hunter", params, { compare: leads.filter((x) => x !== l).map((x) => offerKey(x.offer)).join(",") })}">${t("do.remove")}</a></th>`)}</tr></thead>
      <tbody>
        ${row(t("filter.country"), (l) => html`${flag(l.supplier.country)} ${place(l.supplier)}`)}
        ${row(t("hunter.price"), (l) => (l.offer.price ? html`<b class="${l.converted === best && "best"}">${showPrice(l.offer.price)}</b>` : t("price.none")))}
        ${row(t("msrp.against"), (l) => premiumBadge(offerPremium(l.offer)))}
        ${row(t("door.title"), (l) => doorLine(l.offer) || "–")}
        ${row(t("hunter.state"), (l) => stateNow(l.offer))}
        ${row(t("co.title"), (l) => purchaseLine(l.offer))}
        ${row(t("allocation.confidence"), (l) => allocationTag(allocationFor(l.offer)))}
        ${row(t("hunter.quantity"), (l) => (l.offer.quantity === null ? t("unknown") : formatNumber(l.offer.quantity)))}
        ${row(t("hunter.limit"), (l) => (l.offer.max_per_customer === null ? t("unknown") : formatNumber(l.offer.max_per_customer)))}
        ${row(t("supplier.israel"), (l) => t(`ship.${shippingStatus(l.supplier)}`))}
        ${row(t("supplier.risks"), (l) => (l.supplier.risks.length ? list(l.supplier.risks.map(own)) : "–"))}
        ${row(t("hunter.checked"), (l) => formatStamp(l.offer.checked_at))}
      </tbody>
    </table></div>
    <p class="fine">${t("door.note")}</p>`,
    { text: t("do.clear"), hash: link("hunter", params, { compare: "" }) },
    "compare-block",
  );
}

/** The page opens on what can be ordered. A search shows everyone who lists it, sold out ones too, until "In stock" is on. */
const usualTab = (params: URLSearchParams): Tab => (params.get("q")?.trim() ? "all" : "open");
const tabOf = (params: URLSearchParams): Tab => {
  const asked = params.get("state") ?? "";
  return asked in TABS ? (asked as Tab) : usualTab(params);
};

/** Every filter except the tab and "In stock", so each can say how many it holds. */
function wantedOffers(params: URLSearchParams): Lead[] {
  const [supplier, product, unit, language, country, limit, trust, status, checked, stage, sure] = ["supplier", "product", "unit", "language", "country", "premium", "trust", "status", "checked", "stage", "sure"].map((k) => params.get(k) ?? "");
  const max = Number(params.get("max"));
  const words = typedWords(params.get("q"));
  return offers
      .map((o) => toLead(o))
      .filter(
        (l) =>
          leadTyped(l, words) &&
          (!supplier || l.supplier.id === supplier) &&
          (!product || l.product.id === product) &&
          (!unit || l.offer.unit === unit || (unit === "sealed" && (SEALED as readonly string[]).includes(l.offer.unit))) &&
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
const inTab = (params: URLSearchParams, leads: Lead[]): Lead[] => leads.filter((l) => TABS[tabOf(params)](l.offer));
export const matchOffers = (params: URLSearchParams): Lead[] => inTab(params, wantedOffers(params)).filter((l) => !params.has("instock") || inStock(l.offer));

const scoreOf = (l: Lead): number | null => credibilityOf(l.supplier.id).score;
/** English cards first, and among them the most credible store. In one store: what is open for sure, then the best price. */
export const byTrust = (a: Lead, b: Lead): number => englishFirst(a.product, b.product) || (scoreOf(b) ?? -1) - (scoreOf(a) ?? -1) || byStock(a, b) || byPrice(a, b);

/** One line for each offer: who sells, how credible the store is, the price and whether it reaches the owner. A press opens the rest. */
function orderRow({ offer: o, product, supplier, perBox }: Lead, extra: Html): Html {
  const currency = displayCurrency();
  const measured = offerPremium(o);
  const trust = credibilityOf(supplier.id);
  const paypal = takesPaypal(supplier);
  const risks = openRisks(supplier, recordOf.get(supplier.id));
  return html`<li class="lead order card"><details>
    <summary>${trustRing(trust)}
      <span class="order-what"><b class="lead-name">${offerTitle(product, o.unit)}</b> ${offerLanguage(product, o)}<small>${flag(supplier.country)} <bdi>${supplier.name}</bdi></small></span>
      <span class="order-price"><strong>${o.price ? showPrice(o.price) : t("price.none")}</strong>${priceNotes(o)}</span>
      ${doorLine(o)}
      <span class="tags">${trustWord(trust.band)}${stockPill(stockOf(o))}${reachPill(reachOf(factsOf(supplier)))}${o.price && known(measured) && premiumBadge(measured)}${warningPills(supplier)}${followsOffer(o, supplier.country) && html`<span class="tag strong">${icon("star")}${t("offer.followed")}</span>`}${icon("chevron")}</span>
    </summary>
    ${later(() => html`<div class="order-more">
      <p class="tags">${stateNow(o)}${o.price && !known(measured) && premiumBadge(measured)}${moveBadge(o)}${perBox !== null && o.unit === "booster_case" && html`<span class="tag">${t("price.perbox", { price: formatAbout(perBox, currency) })}</span>`}${o.quantity !== null && html`<span class="tag">${tn("offer.listed", o.quantity)}</span>`}${o.max_per_customer !== null && html`<span class="tag">${t("offer.max", { n: o.max_per_customer })}</span>`}${accountOf(supplier.id)?.to_buy === "required" && html`<span class="tag">${icon("card")}${t("accounts.buy.required")}</span>`}</p>
      ${risks.map((risk) => html`<p class="warn">${icon("question")}<span>${own(risk)}</span></p>`)}
      ${titleWarning(o)}
      ${o.note && html`<p class="note">${tr(o.note)}</p>`}
      ${purchaseLine(o)}<p class="tags">${allocationTag(allocationFor(o))}</p>
      <p class="note">${t("supplier.israel")}: ${t(`ship.${shippingStatus(supplier)}`)}. ${t("supplier.paypal")}: ${yesNo(paypal)}.</p>
      ${o.quantity !== null && html`<p class="fine">${t("allocation.stock_note")}</p>`}
      ${known(measured) && premiumDetails(measured)}
      <div class="card-foot">
        ${outside(o.url, html`${icon("link")}${t("card.open")}`, "button small primary")}
        <a class="button small" href="#/suppliers?id=${supplier.id}">${icon("store")}${t("order.store")}</a>
        ${o.price && html`<a class="button small icon-only" href="#/calculator?add=${offerKey(o)}" aria-label="${t("do.calculate")}" title="${t("do.calculate")}">${icon("calculator")}</a>`}
        ${extra}
        <span class="card-checked">${t("date.checked", { when: formatStamp(o.checked_at) })} ${age(o.checked_at)}</span>
      </div>
    </div>`)}
  </details></li>`;
}

/** Filters that few need. They stand one press further in, and that part is open while one of them is set. */
const RARE = ["country", "premium", "max", "trust", "status", "checked", "stage", "sure", "paypal", "mine"];

const FIRST = 12;
function rows(leads: Lead[], extra: (l: Lead) => Html): Html {
  const some = (part: Lead[]) => html`<ul class="orders">${part.map((l) => orderRow(l, extra(l)))}</ul>`;
  return firstOf(leads, FIRST, some, (n) => tn("deal.more", n));
}

/** From the credible stores down to those that have no score yet. */
function groups(leads: Lead[], extra: (l: Lead) => Html): Html[] {
  const parts = [
    ["order.group.high", leads.filter((l) => isCredible(l.supplier.id))],
    ["order.group.low", leads.filter((l) => scoreOf(l) !== null && !isCredible(l.supplier.id))],
    ["order.group.none", leads.filter((l) => scoreOf(l) === null)],
  ] as const;
  return parts.filter(([, part]) => part.length > 0).map(([name, part]) => html`<h3 class="order-group">${t(name)} <span class="tab-count">${formatNumber(part.length)}</span></h3>${rows(part, extra)}`);
}

export const hunterView: View = {
  render(params) {
    const [product, unit] = ["product", "unit"].map((k) => params.get(k) ?? "");
    const wanted = wantedOffers(params);
    const tab = tabOf(params);
    const byPriceFirst = params.get("sort") === "price";
    const [here, ready] = [inTab(params, wanted), params.has("instock")];
    const stocked = here.filter((l) => inStock(l.offer));
    const apart = tab === "open" ? here.length - stocked.length : 0;
    const found = ready ? stocked : here;
    const shown = byPriceFirst ? found : found.toSorted(byTrust);
    const lapsed = tab === "open" ? wanted.filter((l) => TABS.lapsed(l.offer)).length : 0;
    const picked = chosen(params);
    const compareButton = (l: Lead) => html`<button type="button" class="small icon-only" data-compare="${offerKey(l.offer)}" aria-pressed="${String(picked.includes(l.offer))}" aria-label="${t("do.compare")}, ${l.supplier.name}" title="${t("do.compare")}">${icon("scale")}</button>`;
    const social = allPosts().filter((p) => (p.price || p.kind === "allocation" || p.kind === "restock") && !isClosed(p) && (!product || p.products.includes(product)) && (!unit || p.unit === unit));
    const all: [string, string] = ["", t("filter.all")];
    const countries = [...new Set(offers.map((o) => toLead(o).supplier.country).filter((c) => c !== null))];
    const shop = supplierById.get(params.get("supplier") ?? "");
    const units = ["", "booster_box", "booster_case"] as const;
    const rare = RARE.filter((name) => params.get(name)).length + (unit && !(units as readonly string[]).includes(unit) ? 1 : 0);
    return html`
      ${header(t("nav.hunter"), t("hunter.lead"))}
      <div class="find-bar hunt-bar">
        <label class="grow"><span class="sr">${t("filter.search")}</span>${icon("search")}<input form="hunt" type="search" name="q" value="${params.get("q")}" placeholder="${t(game.id === "one-piece" ? "hunter.search.op" : "hunter.search")}" /></label>
        ${stockToggle(params, { form: "hunt", count: stockCount(stocked.map((l) => l.offer)) })}
      </div>
      <div class="order-bar">
        ${segments(t("hunter.unit"), units.map((u) => ({ text: t(u ? `deal.unit.${u}` : "filter.all"), hash: link("hunter", params, { unit: u }), on: unit === u })))}
        ${countries.includes("IL") && html`<a class="button" data-local href="${link("hunter", params, { country: params.get("country") === "IL" ? "" : "IL" })}" ${params.get("country") === "IL" && html`aria-current="true"`}>${flag("IL")}${t("stock.local")}</a>`}
        <form id="hunt" class="filters" data-filters data-tucked>
          <input type="hidden" name="compare" value="${params.get("compare")}" />
          <input type="hidden" name="supplier" value="${params.get("supplier")}" />
          ${select(t("hunter.state"), "state", (Object.keys(TABS) as Tab[]).map((key): [string, string] => [key === usualTab(params) ? "" : key, `${t(`hunter.tab.${key}`)} (${formatNumber(wanted.filter((l) => TABS[key](l.offer)).length)})`]), params)}
          ${select(t("filter.sort"), "sort", [["", t("order.sort.trust")], ["price", t("order.sort.price")]], params)}
          ${select(t("filter.product"), "product", [all, ...products.filter((p) => offers.some((o) => o.product === p.id)).map((p): [string, string] => [p.id, productLabel(p)])], params)}
          ${select(t("filter.language"), "language", [all, ...EDITIONS.map((l): [string, string] => [l, languageName(l)])], params)}
          <label class="toggle"><input type="checkbox" name="israel" value="1" ${params.has("israel") && "checked"} /><span>${icon("plane")}${t("suppliers.israel")}</span></label>
          <details class="more-filters" ${rare > 0 && "open"}><summary>${t("feed.more")}${rare > 0 && html` <span class="tab-count">${rare}</span>`}</summary><div>
            ${select(t("hunter.unit"), "unit", [all, ["sealed", t("market.stat.sealed")], ...[...new Set(offers.map((o) => o.unit))].map((u): [string, string] => [u, kindName(u)])], params)}
            ${select(t("filter.country"), "country", [all, ...countries.map((c): [string, string] => [c, countryName(c)])], params)}
            ${select(t("msrp.filter"), "premium", [all, ...LIMITS.map((n): [string, string] => [n, t(`msrp.filter.${n}`)])], params)}
            <label>${t("hunter.max", { currency: displayCurrency() })} <input type="number" name="max" min="0" inputmode="decimal" value="${params.get("max")}" /></label>
            ${select(t("cred.title"), "trust", bandOptions(), params)}
            ${select(t("filter.seal"), "status", [all, ...(["verified", "corroborated", "unverified"] as const).map((s): [string, string] => [s, t(`seal.${s}`)])], params)}
            ${select(t("filter.checked"), "checked", checkedOptions(), params)}
            ${select(t("co.filter"), "stage", [all, ...STAGES.slice(1).map((s): [string, string] => [s, t("co.filter.from", { stage: t(`co.stage.${s}`) })])], params)}
            ${select(t("allocation.confidence"), "sure", [all, ...(["high", "medium", "low", "unknown"] as const).map((l): [string, string] => [l, t(`allocation.level.${l}`)])], params)}
            <label class="toggle"><input type="checkbox" name="paypal" value="1" ${params.has("paypal") && "checked"} /><span>${icon("card")}${t("filter.paypal")}</span></label>
            <label class="toggle"><input type="checkbox" name="mine" value="1" ${params.has("mine") && "checked"} /><span>${icon("star")}${t("hunter.mine")}</span></label>
            ${saveListButton()}${layoutSwitch("hunter", ["cards", "table"])}
          </div></details>
        </form>
      </div>
      <h2 class="sr">${t("supplier.listings")}</h2>
      <div class="result-bar"><output>${tn(tab === "open" ? "order.count.open" : "order.count", shown.length)}</output>${apart > 0 && html`<span class="muted">${tn("instock.apart", apart)}</span>`}${lapsed > 0 && html`<a href="${link("hunter", params, { state: "lapsed", instock: "" })}">${tn("order.count.stale", lapsed)}</a>`}${shop && html`<a href="${link("hunter", params, { supplier: "" })}">${t("hunter.oneshop", { name: shop.name })}</a>`}<div class="chosen" data-chosen></div></div>
      ${shown.length > 0 && trustLegend()}
      ${picked.length > 0 && compareTable(picked.map((o) => toLead(o)), params)}
      ${shown.length
        ? layoutOf("hunter") === "table" ? firstOf(shown, 40, (some) => leadTable(some, compareButton), (n) => tn("deal.more", n)) : html`<div class="leads-list">${byPriceFirst ? rows(shown, compareButton) : groups(shown, compareButton)}</div>`
        : ready && here.length ? empty(t("instock.none"), { text: t("instock.off"), hash: link("hunter", params, { instock: "" }) })
        : empty(t("hunter.none"), { text: t("do.clear.filters"), hash: "#/hunter?state=all" })}
      ${social.length > 0 && html`<details class="orders-rest orders-social"><summary>${t("hunter.social")} <span class="tab-count">${formatNumber(social.length)}</span></summary><p class="muted">${t("hunter.social.lead")} <a href="#/feed">${t("nav.feed")}</a></p><ul class="posts">${social.map(postCard)}</ul></details>`}
      ${reasonNote(shown)}
      <p class="fine">${t("order.fine")}</p>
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
