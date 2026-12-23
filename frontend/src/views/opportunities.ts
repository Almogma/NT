import { FACTORS, TIERS, VERIFY_GATES, reasons, type FactorId, type FactorScore, type GateId, type Opportunity, type Tier } from "../agent";
import { productArt } from "../art";
import { offerTitle } from "../cards";
import { credibilityOf } from "../credibility";
import { offers, productById, supplierById } from "../data";
import { formatDate, formatStamp, relativeDays, today } from "../dates";
import { html, type Html } from "../html";
import { formatNumber, list, t, tn } from "../i18n";
import { icon } from "../icons";
import { countryName, flag, kindInText, language, languageName, seal, state } from "../labels";
import { formatPrice } from "../money";
import { offerKey } from "../offers";
import { measure, premiumBadge } from "../premiums";
import { credibilityBadge } from "./report";
import { research } from "../research";
import { empty, header, link, outside, section, select, tabs, type View } from "../view";

const price = (minor: number | null, currency: string | null) =>
  minor === null || !currency ? null : { amount: minor / (currency === "JPY" || currency === "KRW" ? 1 : 100), currency };

const needsChecking = (gate: GateId): boolean => (VERIFY_GATES as readonly string[]).includes(gate);

/** What is known behind one criterion, in a few words. */
function known(item: Opportunity, id: FactorId): string {
  const percent = (n: number) => `${formatNumber(Math.abs(Math.round(n)))}%`;
  const gap = (n: number, of: "premium" | "market") => t(`opp.why.${of}.${n > 0 ? "above" : "below"}`, { n: percent(n) });
  switch (id) {
    case "premium":
      return item.premium === null ? "" : gap(item.premium, "premium");
    case "market":
      return item.market_gap === null ? "" : gap(item.market_gap, "market");
    case "credibility":
      return item.credibility === null ? "" : t("opp.why.credibility", { n: formatNumber(item.credibility) });
    case "evidence":
      return t(`seal.${item.status}`);
    case "quantity":
      return item.quantity === null ? "" : formatNumber(item.quantity);
    case "israel":
      return t(`ship.${item.ships_to_israel}`);
    case "paypal":
      return item.paypal === null ? "" : t(item.paypal ? "yes" : "no");
    case "deadline":
      return item.deadline ? formatDate(item.deadline) : "";
    default:
      return "";
  }
}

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
  const why = reasons(item).map((id) => t(`opp.factor.${id}`));
  const checks = item.gates.filter(needsChecking);
  const caps = item.gates.filter((g) => !needsChecking(g));
  const listing = supplier && offers.find((o) => o.supplier === supplier.id && o.product === item.product && o.unit === item.unit);
  return html`<li class="opportunity" id="${item.id}">
    ${product && html`<div class="lead-art">${productArt(product, item.unit ?? undefined)}</div>`}
    <div class="lead-main">
      <p class="lead-title">${outside(item.url, title, "lead-name")} ${language(item.language)} <span class="tier tier-${item.tier}">${t(`opp.tier.${item.tier}`)}</span></p>
      <p class="lead-shop">${flag(item.country)} ${supplier ? html`<a href="#/suppliers?id=${supplier.id}">${supplier.name}</a> <a class="cred-link" href="#/suppliers?report=${supplier.id}">${credibilityBadge(credibilityOf(supplier.id))}<span class="sr">${t("cred.report")}, ${supplier.name}</span></a>` : html`<bdi>${item.supplier_name}</bdi>`}<span class="muted">${countryName(item.country)}</span></p>
      <p class="tags"><strong>${asked ? formatPrice(asked) : t("price.none")}</strong>
        ${asked && premiumBadge(measure({ product: item.product, unit: item.unit, price: asked, country: item.country }))}
        ${state(item.state)}${seal(item.status)}
        ${item.quantity !== null && html`<span class="tag">${tn("offer.listed", item.quantity)}</span>`}
        ${deposit && html`<span class="tag">${t("opp.deposit", { price: formatPrice(deposit) })}</span>`}
        ${item.deadline && html`<span class="tag ${item.deadline >= now && "urgent"}">${t("opp.deadline", { when: relativeDays(now, item.deadline) })}</span>`}
        <span class="ship ship-${item.ships_to_israel}">${icon("plane")}${item.ships_to_israel === "not_investigated" && `${t("log.field.israel")}: `}${t(`ship.${item.ships_to_israel}`)}</span></p>
      ${why.length > 0 && html`<p><b>${t("opp.why")}</b> ${list(why)}</p>`}
      ${checks.length > 0 && html`<div class="warn">${icon("question")}<ul>${checks.map((g) => html`<li>${t(`opp.gate.${g}`)}</li>`)}</ul></div>`}
      ${caps.length > 0 && item.tier !== "expired" && html`<p class="fine">${t("opp.nothot")} ${list(caps.map((g) => t(`opp.gate.${g}`)))}</p>`}
      <details><summary>${t("opp.breakdown")}</summary>
        <ul class="factors">${FACTORS.map((id) => item.factors.find((f) => f.id === id)).filter((f) => f !== undefined).map((f) => factor(item, f))}</ul>
        <p class="fine">${t("opp.breakdown.help")}</p></details>
      <p class="fine">${t("opp.found", { when: formatStamp(item.discovered_at) })}. ${t("opp.read", { when: formatStamp(item.verified_at) })}.${item.closed_at && ` ${t("opp.closed", { when: formatStamp(item.closed_at) })}.`}
        ${item.also_at.map((url) => html`${outside(url, `${t("opp.also")}: ${new URL(url).hostname.replace(/^www\./, "")}`, "source")} `)}</p>
    </div>
    <div class="opportunity-side">${score(item)}${listing?.price && html`<a class="button small" href="#/calculator?add=${offerKey(listing)}">${t("do.calculate")}</a>`}</div>
  </li>`;
}

const VIEWS = {
  verified: ["hot", "good", "watch"],
  check: ["needs_verification"],
  expired: ["expired"],
} as const satisfies Record<string, readonly Tier[]>;
type Tab = keyof typeof VIEWS;
const inTab = (item: Opportunity, tab: Tab): boolean => (VIEWS[tab] as readonly Tier[]).includes(item.tier);

export const opportunitiesView: View = {
  render(params) {
    const head = header(t("nav.opportunities"), t("opp.lead"));
    const file = research.opportunities;
    if (!file) return html`${head}${empty(t(!research.loaded ? "agent.loading" : research.failed ? "agent.failed" : "opp.none.yet"), { text: t("nav.hunter"), hash: "#/hunter" })}`;
    const [product, country, lang] = ["product", "country", "language"].map((k) => params.get(k) ?? "");
    const wanted = file.items.filter((i) => (!product || i.product === product) && (!country || i.country === country) && (!lang || i.language === lang)
      && (!params.has("israel") || i.ships_to_israel === "confirmed" || i.ships_to_israel === "forwarder") && (!params.has("cases") || i.unit === "booster_case"));
    const id = params.get("id");
    const target = id ? file.items.find((i) => i.id === id) : undefined;
    const asked = params.get("view") ?? "";
    const tab: Tab = target ? (Object.keys(VIEWS) as Tab[]).find((k) => inTab(target, k))! : asked in VIEWS ? (asked as Tab) : "verified";
    const shown = wanted.filter((i) => inTab(i, tab));
    const waiting = wanted.filter((i) => inTab(i, "check")).length;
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
        <label class="toggle"><input type="checkbox" name="cases" value="1" ${params.has("cases") && "checked"} /><span>${icon("box")}${t("opp.cases")}</span></label>
        <label class="toggle"><input type="checkbox" name="israel" value="1" ${params.has("israel") && "checked"} /><span>${icon("plane")}${t("suppliers.israel")}</span></label>
      </form>
      ${tab === "check" && html`<p class="notice">${t("opp.check.lead")}</p>`}
      ${id && !target && html`<p class="notice">${t("opp.gone")}</p>`}
      ${target && html`<ul class="opportunities found-one">${opportunityCard(target)}</ul>`}
      ${shown.length
        ? TIERS.filter((tier) => shown.some((i) => i.tier === tier)).map((tier) => {
            const cards = html`<ul class="opportunities">${shown.filter((i) => i.tier === tier && i !== target).map((i) => opportunityCard(i))}</ul>`;
            return tab === "verified" ? section(t(`opp.tier.${tier}`), cards) : cards;
          })
        : !target && empty(t(tab === "verified" && waiting ? "opp.none.verified" : "opp.none"), tab === "verified" && waiting ? { text: `${t("opp.tab.check")} (${waiting})`, hash: link("opportunities", params, { view: "check" }) } : { text: t("do.clear.filters"), hash: "#/opportunities" })}
      <p class="fine">${t("opp.updated", { when: formatStamp(file.generated_at) })} <a href="#/agents?tab=settings">${t("opp.tune")}</a></p>
    `;
  },
};

/** "NT-01 booster box", for other pages. */
export const opportunityName = (item: Opportunity): string => `${productById.get(item.product)?.code ?? item.product} ${item.unit ? kindInText(item.unit) : ""}`.trim();
