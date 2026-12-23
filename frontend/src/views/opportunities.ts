import { FACTORS, TIERS, VERIFY_GATES, type FactorId, type FactorScore, type GateId, type HotCheck, type Opportunity, type Said, type Tier } from "../agent";
import { productArt } from "../art";
import { moveBadge, offerTitle, trustLink } from "../cards";
import { credibilityOf } from "../credibility";
import { offers, productById, supplierById } from "../data";
import { formatDate, formatStamp, relativeDays, today } from "../dates";
import { html, type Html } from "../html";
import { formatNumber, list, t, term, tn } from "../i18n";
import { icon } from "../icons";
import { countryName, flag, kindInText, language, languageName, seal, state, yesNo } from "../labels";
import { convert, formatAbout, formatPrice } from "../money";
import { displayCurrency, offerKey } from "../offers";
import { sign, stage, toneOf } from "../signs";
import { shippingTone } from "../stores";
import { withinPremium } from "../msrp";
import { measure, premiumBadge } from "../premiums";
import { bandOptions, passesBand } from "./report";
import { needFreshness, recordsOf } from "../lifecycle";
import { conflictBox, freshSection } from "./fresh";
import { historySection } from "./news";
import { research } from "../research";
import { empty, header, layoutOf, link, outside, params as current, resultBar, saveListButton, select, tabs, waiting, type View } from "../view";

const price = (minor: number | null, currency: string | null) =>
  minor === null || !currency ? null : { amount: minor / (currency === "JPY" || currency === "KRW" ? 1 : 100), currency };

const needsChecking = (gate: GateId): boolean => (VERIFY_GATES as readonly string[]).includes(gate);

/** What is known behind one criterion, in a few words. */
function known(item: Opportunity, id: FactorId): string {
  switch (id) {
    case "price": {
      const said = [...item.reasons, ...item.limits].find((r) => /_(msrp|estimate)$/.test(r.id));
      return said ? saidText(item.reasons.some((r) => r === said) ? "reason" : "limit", said) : "";
    }
    case "credibility":
      return item.credibility === null ? "" : t("opp.why.credibility", { n: formatNumber(item.credibility) });
    case "shipping":
      return t(`ship.${item.ships_to_israel}`);
    case "reviews":
      return item.reviews ? t("opp.why.reviews", { n: formatNumber(item.reviews.rating), count: formatNumber(item.reviews.count) }) : "";
    case "availability":
      return t(`state.${item.state}`);
    case "payment":
      return item.paypal === null ? "" : `PayPal: ${t(item.paypal ? "yes" : "no")}`;
    case "quantity":
      return item.quantity === null ? "" : formatNumber(item.quantity);
  }
}

/** One reason or limitation in words. The deposit itself stands elsewhere on the card. */
function saidText(group: "reason" | "limit", said: Said<string>): string {
  const n = said.value === null ? "" : typeof said.value === "number" ? formatNumber(Math.round(said.value * 10) / 10) : formatDate(said.value);
  return term(`opp.${group}`, said.id).replace("{n}", n);
}
const saidLine = (group: "reason" | "limit", said: Said<string>): Html => html`<li>${said.url ? outside(said.url, saidText(group, said)) : saidText(group, said)}</li>`;

const VERDICT = { true: ["check", "opp.check.passed"], false: ["cross", "opp.check.failed"], null: ["question", "opp.check.open"] } as const;
const checkLine = (check: HotCheck): Html => {
  const [mark, words] = VERDICT[`${check.passed}`];
  return html`<li>${icon(mark)}<span>${check.url ? outside(check.url, t(`opp.check.${check.id}`)) : t(`opp.check.${check.id}`)} <small>${t(words)}${check.at && `, ${formatStamp(check.at)}`}</small></span></li>`;
};

const factor = (item: Opportunity, f: FactorScore): Html => html`<li class="${f.earned === null && "unknown"}">
  <span>${t(`opp.factor.${f.id}`)}${known(item, f.id) && html`<small>${known(item, f.id)}</small>`}</span>
  ${f.earned === null
    ? html`<span class="muted">${t("opp.unknown")}</span>`
    : html`<span class="meter" aria-hidden="true"><i style="width:${f.weight ? Math.round((100 * f.earned) / f.weight) : 0}%"></i></span><b>${t("opp.points", { n: formatNumber(Math.round(f.earned * 10) / 10), of: f.weight })}</b>`}
</li>`;

/** A score never stands alone: next to it is how much of it is known. */
const score = (item: Opportunity): Html => html`<div class="opp-score tier-${item.tier}">
  <strong>${formatNumber(item.score)}</strong><span class="sr">${t("opp.outof")}</span>
  <small>${t("opp.coverage", { n: item.coverage })}</small>
</div>`;

export function opportunityCard(item: Opportunity, now = today()): Html {
  const product = productById.get(item.product);
  const supplier = item.supplier ? supplierById.get(item.supplier) : undefined;
  const title = product ? (item.unit ? offerTitle(product, item.unit) : (product.code ?? product.name)) : item.product;
  const asked = price(item.price_minor, item.currency);
  const deposit = price(item.deposit_minor, item.deposit_currency);
  const about = asked && asked.currency !== displayCurrency() ? convert(asked, displayCurrency()) : null;
  const checks = item.gates.filter(needsChecking);
  const caps = item.gates.filter((g) => !needsChecking(g));
  const listing = supplier && offers.find((o) => o.supplier === supplier.id && o.product === item.product && o.unit === item.unit);
  return html`<li class="opportunity card" id="${item.id}">
    ${product && stage(item.language, html`<span class="lead-art">${productArt(product, item.unit ?? undefined)}</span>`, { start: language(item.language), end: score(item) })}
    <div class="card-body">
      <p class="tags"><span class="tier tier-${item.tier}">${t(`opp.tier.${item.tier}`)}</span>${state(item.state)}${item.deadline && html`<span class="tag ${item.deadline >= now && "urgent"}">${icon("clock")}${t("opp.deadline", { when: relativeDays(now, item.deadline) })}</span>`}</p>
      ${(item.flags.length > 0 || item.stage === "archived") && html`<p class="tags">${item.stage === "archived" && html`<span class="tag">${icon("box")}${t("opp.stage.archived")}</span>`}${item.flags.map((f) => html`<span class="sign-flag sign-flag-${f}">${t(`opp.flag.${f}`)}</span>`)}</p>`}
      <h3 class="card-title">${outside(item.url, title, "lead-name")}</h3>
      <div class="card-store"><div>${supplier ? html`<a href="#/suppliers?id=${supplier.id}">${supplier.name}</a>` : html`<bdi>${item.supplier_name}</bdi>`}<p class="muted">${flag(item.country)} ${countryName(item.country)}</p></div>${supplier && trustLink(supplier)}</div>
      <div class="card-price"><strong>${asked ? formatPrice(asked) : t("price.none")}</strong>${about !== null && html`<span>${t("price.about", { price: formatAbout(about, displayCurrency()) })}</span>`}</div>
      <p class="tags">${asked && premiumBadge(measure({ product: item.product, unit: item.unit, price: asked, country: item.country }))}${listing && moveBadge(listing)}${seal(item.status)}
        ${item.unit === "booster_case" && html`<span class="tag">${icon("box")}${t("card.sealed")}</span>`}
        ${item.quantity !== null && html`<span class="tag">${tn("offer.listed", item.quantity)}</span>`}
        ${deposit && html`<span class="tag">${t("opp.deposit", { price: formatPrice(deposit) })}</span>`}</p>
      <ul class="signs">${sign("plane", t("card.israel"), shippingTone(item.ships_to_israel), t(`ship.${item.ships_to_israel}`))}${sign("card", t("card.paypal"), toneOf(item.paypal), `${t("supplier.paypal")}: ${yesNo(item.paypal)}`)}</ul>
      ${item.reasons.length > 0 && html`<p class="why"><b>${t("opp.why")}</b></p><ul class="claims">${item.reasons.slice(0, 5).map((r) => saidLine("reason", r))}</ul>`}
      ${item.limits.length > 0 && html`<p class="why"><b>${t("opp.limits")}</b></p><ul class="claims">${item.limits.map((r) => saidLine("limit", r))}</ul>`}
      ${checks.length > 0 && html`<div class="warn">${icon("question")}<ul>${checks.map((g) => html`<li>${t(`opp.gate.${g}`)}</li>`)}</ul></div>`}
      ${conflictBox(item)}
      <details class="card-details"><summary>${t("opp.breakdown")}</summary>
        <ul class="factors">${FACTORS.map((id) => item.factors.find((f) => f.id === id)).filter((f) => f !== undefined).map((f) => factor(item, f))}</ul>
        ${item.checks.length > 0 && html`<h4>${t("opp.checks", { n: item.checks.filter((c) => c.passed).length, of: item.checks.length })}</h4><ul class="claims">${item.checks.map(checkLine)}</ul>`}
        ${caps.length > 0 && item.tier !== "expired" && html`<p class="fine">${t("opp.nothot")} ${list(caps.map((g) => t(`opp.gate.${g}`)))}</p>`}
        <p class="fine">${t("opp.breakdown.help")}</p>
        <p class="fine">${t("opp.found", { when: formatStamp(item.discovered_at) })}.${item.closed_at && ` ${t("opp.closed", { when: formatStamp(item.closed_at) })}.`}${item.reopened_at && ` ${t("opp.reopened", { when: formatStamp(item.reopened_at) })}.`}${item.changed_at && ` ${t("opp.changed", { when: formatStamp(item.changed_at) })}.`} ${t("opp.stage")}: ${t(`opp.stage.${item.stage}`)}.
          ${item.also_at.map((url) => html`${outside(url, `${t("opp.also")}: ${new URL(url).hostname.replace(/^www\./, "")}`, "source")} `)}</p></details>
      <div class="card-foot">
        ${outside(item.url, html`${icon("link")}${t(item.origin === "post" ? "card.open.post" : "card.open")}`, "button small primary")}
        ${listing?.price && html`<a class="button small icon-only" href="#/calculator?add=${offerKey(listing)}" aria-label="${t("do.calculate")}" title="${t("do.calculate")}">${icon("calculator")}</a>`}
        <span class="card-checked">${t("opp.read", { when: formatStamp(item.verified_at) })}</span>
      </div>
    </div>
  </li>`;
}

const table = (items: Opportunity[]): Html => html`<div class="table-wrap" tabindex="0" role="region" aria-label="${t("nav.opportunities")}"><table class="price-table">
  <thead><tr><th class="num">${t("card.rank")}</th><th>${t("filter.product")}</th><th>${t("hunter.shop")}</th><th>${t("cred.title")}</th><th class="num">${t("hunter.price")}</th><th>${t("msrp.official")}</th><th>${t("hunter.state")}</th><th>${t("card.israel")}</th><th>${t("event.deadline")}</th><th>${t("hunter.checked")}</th></tr></thead>
  <tbody>${items.map((i) => {
    const asked = price(i.price_minor, i.currency);
    const supplier = i.supplier ? supplierById.get(i.supplier) : undefined;
    return html`<tr class="opportunity"><td class="num" data-label="${t("card.rank")}"><b>${formatNumber(i.score)}</b><small class="block muted">${t("opp.coverage", { n: i.coverage })}</small></td>
      <td>${outside(i.url, opportunityName(i))} ${language(i.language)}</td>
      <td>${flag(i.country)} ${supplier ? html`<a href="#/suppliers?id=${supplier.id}">${supplier.name}</a>` : html`<bdi>${i.supplier_name}</bdi>`}</td>
      <td data-label="${t("cred.title")}">${supplier ? trustLink(supplier) : t("unknown")}</td>
      <td class="num" data-label="${t("hunter.price")}">${asked ? formatPrice(asked) : "–"}</td>
      <td data-label="${t("msrp.official")}">${asked && premiumBadge(measure({ product: i.product, unit: i.unit, price: asked, country: i.country }))}</td>
      <td>${state(i.state)}</td><td data-label="${t("card.israel")}">${t(`ship.${i.ships_to_israel}`)}</td><td data-label="${t("event.deadline")}">${i.deadline ? formatDate(i.deadline) : "–"}</td><td class="checked">${formatStamp(i.verified_at)}</td></tr>`;
  })}</tbody></table></div>`;

const VIEWS = {
  verified: ["super_hot", "hot", "hot_forwarding", "interesting", "standard"],
  check: ["needs_verification"],
  expired: ["expired"],
} as const satisfies Record<string, readonly Tier[]>;
type Tab = keyof typeof VIEWS;
const inTab = (item: Opportunity, tab: Tab): boolean => (VIEWS[tab] as readonly Tier[]).includes(item.tier);

/** What the filters let through, on every tab. */
function wantedBy(params: URLSearchParams, items: Opportunity[]): Opportunity[] {
  const [product, country, lang, trust, limit] = ["product", "country", "language", "trust", "premium"].map((k) => params.get(k) ?? "");
  return items.filter((i) => (!product || i.product === product) && (!country || i.country === country) && (!lang || i.language === lang)
    && (!params.has("israel") || i.ships_to_israel === "confirmed" || i.ships_to_israel === "forwarder") && (!params.has("cases") || i.unit === "booster_case") && (!params.has("paypal") || i.paypal === true)
    && (!trust || (i.supplier !== null && supplierById.has(i.supplier) && passesBand(credibilityOf(i.supplier), trust))) && (!limit || withinPremium(i.premium, Number(limit))));
}
const tabAsked = (params: URLSearchParams): Tab => {
  const asked = params.get("view") ?? "";
  return asked in VIEWS ? (asked as Tab) : "verified";
};
/** The opportunities a saved list holds. Null until the agents' file has been read. */
export const matchOpportunities = (params: URLSearchParams): string[] | null =>
  research.opportunities && wantedBy(params, research.opportunities.items).filter((i) => inTab(i, tabAsked(params))).map((i) => i.id);

export const opportunitiesView: View = {
  render(params) {
    const head = header(t("nav.opportunities"), t("opp.lead"));
    const file = research.opportunities;
    if (!file) return html`${head}${!research.loaded ? waiting(t("agent.loading")) : empty(t(research.failed ? "agent.failed" : "opp.none.yet"), { text: t("nav.hunter"), hash: "#/hunter" })}`;
    const wanted = wantedBy(params, file.items);
    const id = params.get("id");
    const target = id ? file.items.find((i) => i.id === id) : undefined;
    const tab: Tab = target ? (Object.keys(VIEWS) as Tab[]).find((k) => inTab(target, k))! : tabAsked(params);
    const shown = wanted.filter((i) => inTab(i, tab));
    const unverified = wanted.filter((i) => inTab(i, "check")).length;
    const all: [string, string] = ["", t("filter.all")];
    const codes = [...new Set(file.items.map((i) => i.product))].filter((x) => productById.has(x));
    const places = [...new Set(file.items.map((i) => i.country).filter((c) => c !== null))];
    return html`
      ${head}
      ${tabs(t("opp.tabs"), (Object.keys(VIEWS) as Tab[]).map((key) => ({
        text: t(`opp.tab.${key}`), on: key === tab, count: wanted.filter((i) => inTab(i, key)).length,
        hash: link("opportunities", params, { view: key === "verified" ? "" : key, id: "" }),
      })))}
      <form class="filters" data-filters>
        <input type="hidden" name="view" value="${tab === "verified" ? "" : tab}" />
        ${select(t("filter.product"), "product", [all, ...codes.map((x): [string, string] => { const p = productById.get(x)!; return [x, `${p.code ?? p.name}, ${languageName(p.language)}`]; })], params)}
        ${select(t("filter.language"), "language", [all, ["en", t("lang.en")], ["ja", t("lang.ja")]], params)}
        ${select(t("filter.country"), "country", [all, ...places.map((c): [string, string] => [c, countryName(c)])], params)}
        ${select(t("cred.title"), "trust", bandOptions(), params)}
        ${select(t("msrp.filter"), "premium", [all, ...(["0", "25", "50", "100"] as const).map((n): [string, string] => [n, t(`msrp.filter.${n}`)])], params)}
        <label class="toggle"><input type="checkbox" name="cases" value="1" ${params.has("cases") && "checked"} /><span>${icon("box")}${t("opp.cases")}</span></label>
        <label class="toggle"><input type="checkbox" name="israel" value="1" ${params.has("israel") && "checked"} /><span>${icon("plane")}${t("suppliers.israel")}</span></label>
        <label class="toggle"><input type="checkbox" name="paypal" value="1" ${params.has("paypal") && "checked"} /><span>${icon("card")}${t("filter.paypal")}</span></label>
        ${saveListButton()}
      </form>
      ${resultBar("opportunities", shown.length, file.items.length)}
      ${tab === "check" && html`<p class="notice">${t("opp.check.lead")}</p>`}
      ${id && !target && html`<p class="notice">${t("opp.gone")}</p>`}
      ${target && html`<ul class="opportunities found-one">${opportunityCard(target)}</ul>${historySection({ ref: target.id })}${freshSection(recordsOf("opportunity", target.id))}`}
      ${shown.length
        ? TIERS.filter((tier) => shown.some((i) => i.tier === tier)).map((tier) => {
            const items = shown.filter((i) => i.tier === tier && i !== target);
            const cards = layoutOf("opportunities") === "table" ? table(items) : html`<ul class="opportunities">${items.map((i) => opportunityCard(i))}</ul>`;
            return tab === "verified" ? html`<h2 class="group-title">${t(`opp.tier.${tier}`)}</h2>${cards}` : cards;
          })
        : !target && empty(t(tab === "verified" && unverified ? "opp.none.verified" : "opp.none"), tab === "verified" && unverified ? { text: `${t("opp.tab.check")} (${unverified})`, hash: link("opportunities", params, { view: "check" }) } : { text: t("do.clear.filters"), hash: "#/opportunities" })}
      <p class="fine">${t("opp.updated", { when: formatStamp(file.generated_at) })} <a href="#/agents?tab=settings">${t("opp.tune")}</a></p>
    `;
  },
  mount(root) {
    if (current().has("id")) needFreshness(root);
  },
};

/** "NT-01 booster box", for other pages. */
export const opportunityName = (item: Opportunity): string => `${productById.get(item.product)?.code ?? item.product} ${item.unit ? kindInText(item.unit) : ""}`.trim();
