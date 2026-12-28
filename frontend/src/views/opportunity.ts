/** One opportunity in full: the evidence behind every claim, the whole cost, and what to do next. */
import { CHECKS, type CheckId, type GateId, type HotCheck, type Opportunity } from "../agent";
import { landedUnit } from "../assumptions";
import { productArt } from "../art";
import { leadTable, trustLink } from "../cards";
import { recordOf } from "../credibility";
import { offers, productById, supplierById, type Claim } from "../data";
import { formatDate, formatStamp } from "../dates";
import { minorToMoney, priceOf } from "../hotprefs";
import { html, type Html } from "../html";
import { formatNumber, list, own, t, term } from "../i18n";
import { icon } from "../icons";
import { countryName, flag, kindName, language, languageName, seal, state } from "../labels";
import { needFreshness, recordsOf } from "../lifecycle";
import { live } from "../live";
import { convert, formatPrice, rates, showPrice } from "../money";
import { byPrice, displayCurrency, isOpen, offerKey, toLead } from "../offers";
import { officialPrice, premiumDetails } from "../premiums";
import { stage } from "../signs";
import { followButton, link, outside, section, sourceLink } from "../view";
import { allocationSection } from "./allocation";
import { evidenceBox } from "./evidence";
import { conflictBox, freshSection } from "./fresh";
import { historyOf } from "./history";
import { titleCheck } from "./identify";
import { historySection } from "./news";
import { deadlineTag, evidenceStrip, factorList, gateText, ils, measured, opportunityCard, opportunityName, pointList, priceBlock, reviewsLine, scoreRing, tierTag } from "./oppcard";
import { purchaseSection } from "./purchase";
import { review } from "./report";

const host = (url: string): string => new URL(url).hostname.replace(/^www\./, "");
const claims = (all: Claim[]): Html => html`<ul class="claims">${all.map((c) => html`<li>${own(c)} ${sourceLink(c)}</li>`)}</ul>`;

function checkRow(i: Opportunity, c: HotCheck | undefined, id: CheckId): Html {
  const passed = c?.passed ?? null;
  const why = passed === true ? null : i.gates.filter((g) => GATE_OF[g] === id);
  return html`<li class="check-row check-${passed === null ? "maybe" : passed ? "yes" : "no"}">${icon(passed === null ? "question" : passed ? "check" : "cross")}
    <div><b>${t(`hot.check.${id}`)}</b><span class="muted">${t(passed === null ? "hot.check.unknown" : passed ? "hot.check.yes" : "hot.check.no")}</span>${why?.map((g) => html`<p>${gateText(g)}.</p>`)}</div>
    <span class="check-source">${c?.url && outside(c.url, html`<bdi>${host(c.url)}</bdi>`, "source")}${c?.at && html`<time class="muted">${formatStamp(c.at)}</time>`}</span></li>`;
}
/** Which check each of them belongs to. */
const GATE_OF: Record<GateId, CheckId | null> = {
  supplier_unknown: "supplier", identity_unverified: "supplier", supplier_unrated: "credibility", supplier_low: "credibility",
  no_reviews: "reviews", few_reviews: "reviews", weak_reviews: "reviews", listing_unconfirmed: "listing", state_unknown: "availability", not_orderable: "availability",
  no_price: "price", no_msrp: "msrp", price_unmeasured: "attractive", not_attractive: "attractive", israel_no: "israel", israel_unconfirmed: "israel", israel_old_proof: "israel",
  supplier_high_risk: "risk", risk_unchecked: "risk", stale: "recent", not_recent: "recent",
  // These are about the offer as a whole.
  preorders_broken: null, not_comparable: "price", low_coverage: null, msrp_estimated: null, small_unit: null, terms_unread: null,
};

/** Every part of the cost, and in plain words the parts nobody knows. */
function costs(i: Opportunity): Html {
  const asked = priceOf(i);
  if (!asked) return html`<p class="quiet">${t("price.none")}</p>`;
  const cost = landedUnit(asked);
  const known = i.prices.landed;
  const listing = offers.find((o) => o.supplier === i.supplier && o.product === i.product && o.unit === i.unit && o.price);
  const row = (name: string, value: Html | string | null) => html`<div><dt>${name}</dt><dd>${value ?? html`<span class="muted">${t("unknown")}</span>`}</dd></div>`;
  if (!cost) return html`<p class="quiet">${t("price.norates")}</p>`;
  const shipping = known?.shipping_ils ?? null;
  const missing = cost.missing.filter((p) => p !== "shipping" || shipping === null);
  return html`<dl class="facts cost">
      ${row(t("hot.cost.goods"), html`<b>${ils(cost.goods)}</b>${asked.currency !== "ILS" && html` <span class="muted">(${formatPrice(asked)})</span>`}`)}
      ${row(t("hot.cost.shipping"), shipping === null ? null : ils(shipping))}
      ${row(t("hot.cost.fees"), cost.fees === null ? null : ils(cost.fees))}
      ${row(t("hot.cost.duty"), cost.duty === null ? null : ils(cost.duty))}
      ${row(t("hot.cost.vat"), cost.vat === null ? null : ils(cost.vat))}
      <div class="sum"><dt>${t(missing.length ? "hot.cost.sofar" : "hot.cost.total")}</dt><dd><b>${ils(cost.total + (shipping ?? 0))}</b></dd></div></dl>
    ${missing.length > 0 && html`<p class="warn">${icon("question")}<span>${t("hot.cost.missing", { parts: list(missing.map((p) => t(`hot.cost.part.${p}`))) })}</span></p>`}
    <p class="fine">${t("hot.cost.note")} ${rates()?.date && t("msrp.converted", { date: formatDate(rates()!.date) })}</p>
    ${listing && html`<p class="link-row"><a class="button small" href="#/calculator?add=${offerKey(listing)}">${icon("calculator")}${t("do.calculate")}</a><a class="button small" href="#/calculator?view=routes&add=${offerKey(listing)}">${icon("plane")}${t("calc.view.routes")}</a></p>`}`;
}

/** How the price stands next to every other price that can be compared. */
function against(i: Opportunity): Html {
  const asked = priceOf(i);
  const result = measured(i);
  const { previous, lowest_minor, comparable } = i.prices;
  const gap = (n: number) => html`<bdi dir="ltr">${n > 0 ? "+" : ""}${formatNumber(Math.round(n))}%</bdi>`;
  const row = (name: string, value: Html | string) => html`<div><dt>${name}</dt><dd>${value}</dd></div>`;
  const currency = asked?.currency ?? "ILS";
  return html`${result ? premiumDetails(result) : ""}<dl class="facts">
    ${i.premium !== null && row(t("msrp.filter"), gap(i.premium))}
    ${row(t("card.previous"), previous ? html`${showPrice(minorToMoney(previous.minor, currency)!)} ${gap(previous.percent)} <small class="muted">${formatStamp(previous.at)}</small>` : t("card.move.unknown"))}
    ${row(t("hot.lowest"), lowest_minor === null ? t("unknown") : showPrice(minorToMoney(lowest_minor, currency)!))}
    ${comparable
      ? html`${row(t("hot.comparable"), formatNumber(comparable.count))}${row(t("hot.comparable.lowest"), ils(comparable.lowest_ils))}${row(t("hot.comparable.median"), html`${ils(comparable.median_ils)} ${gap(comparable.gap)}`)}`
      : row(t("hot.comparable"), t("hot.comparable.none"))}
  </dl><p class="fine">${t("hot.comparable.note")}</p>`;
}

export function opportunityPage(i: Opportunity, all: Opportunity[]): Html {
  const product = productById.get(i.product);
  const supplier = i.supplier ? supplierById.get(i.supplier) : undefined;
  const record = supplier && recordOf.get(supplier.id);
  const title = opportunityName(i);
  const asked = priceOf(i);
  const limit = asked && convert(asked, displayCurrency());
  const listing = offers.find((o) => o.supplier === i.supplier && o.product === i.product && o.unit === i.unit);
  const title_check = listing && titleCheck(listing);
  const same = offers.filter((o) => o.product === i.product && o.unit === i.unit && o.supplier !== i.supplier && isOpen(o)).map((o) => toLead(o)).toSorted(byPrice);
  const ship = supplier?.shipping;
  const terms = (topics: string[]) => supplier?.terms.filter((x) => topics.includes(x.topic)) ?? [];
  const termList = (topics: string[]) => {
    const found = terms(topics);
    return found.length ? html`<ul class="claims">${found.map((x) => html`<li><b>${term("term", x.topic)}</b>: ${own(x)}${x.quote && html`<blockquote dir="auto">${x.quote}</blockquote>`} ${sourceLink(x)}</li>`)}</ul>` : html`<p class="quiet">${t("hot.terms.none")}</p>`;
  };
  const others = all.filter((x) => x.id !== i.id && x.product === i.product && x.tier !== "expired" && x.origin === "post" && x.unit === i.unit).slice(0, 3);
  const changed = i.tier_changed;
  const risks = supplier ? [...supplier.risks, ...(record?.risks ?? [])] : [];
  return html`
    <a class="back" href="#/opportunities${i.tier === "needs_verification" ? "?view=check" : i.tier === "expired" ? "?view=expired" : ""}">${t("hot.back")}</a>
    <article class="opp-page edge-${i.tier}">
      ${product && stage(i.language, html`<span class="lead-art">${productArt(product, i.unit ?? undefined)}</span>`, { start: language(i.language), end: scoreRing(i, true) })}
      <div class="opp-main">
        <p class="tags">${tierTag(i)}${state(i.state)}${deadlineTag(i)}${seal(i.status)}${i.flags.map((f) => html`<span class="sign-flag sign-flag-${f}">${t(`opp.flag.${f}`)}</span>`)}</p>
        <h1 tabindex="-1">${title}</h1>
        <div class="card-store"><div>${supplier ? html`<a href="#/suppliers?id=${supplier.id}">${supplier.name}</a>` : html`<bdi>${i.supplier_name}</bdi>`}<p class="muted">${flag(i.country)} ${countryName(i.country)}</p></div>${supplier && trustLink(supplier)}</div>
        ${reviewsLine(i)}${priceBlock(i)}${evidenceStrip(i)}
        <div class="actions">
          ${outside(i.url, html`${icon("link")}${t(i.origin === "post" ? "card.open.post" : "card.open")}`, "button primary")}
          ${followButton("opportunity", i.id, `${title}, ${i.supplier_name}`)}
          <a class="button" href="${link("alerts", new URLSearchParams(), { product: i.product, unit: i.unit ?? "", supplier: supplier?.id ?? "", max: limit ? String(Math.round(limit)) : "", kinds: "price_down,restock,preorder_open" })}">${icon("bell")}${t("hot.alert")}</a>
          <a class="button" href="#/opportunities?view=rules&for=${i.product}">${icon("target")}${t("hot.targets.price")}</a>
          <button type="button" data-inquire="${supplier?.id ?? ""}" data-product="${i.product}">${icon("mail")}${t("do.inquiry")}</button>
          <a class="button" href="${link("hunter", new URLSearchParams(), { product: i.product, unit: i.unit ?? "" })}">${icon("scale")}${t("hot.compare")}</a>
          ${supplier && html`<a class="button" href="#/suppliers?report=${supplier.id}">${icon("shield")}${t("cred.report")}</a>`}
          <a class="button" href="#/crm?new=1&supplier=${supplier?.id ?? ""}">${icon("note")}${t("do.track")}</a>
          ${supplier && followButton("supplier", supplier.id, supplier.name, true)}
        </div>
        <p class="fine">${t("opp.read", { when: formatStamp(i.verified_at) })}. ${t("opp.found", { when: formatStamp(i.discovered_at) })}. ${t("hot.nobuy")}</p>
      </div>
    </article>
    ${conflictBox(i)}
    <div class="split even">
      ${section(t("hot.why"), pointList(i, "reason") || html`<p class="quiet">${t("hot.why.none")}</p>`)}
      ${section(t("hot.limits"), pointList(i, "limit") || html`<p class="quiet">${t("hot.limits.none")}</p>`)}
    </div>
    ${i.checks.length > 0 && section(t("hot.checks"), html`<p class="muted">${t("hot.checks.lead")}</p><ul class="check-list">${CHECKS.map((id) => checkRow(i, i.checks.find((c) => c.id === id), id))}</ul>
      ${i.gates.filter((g) => GATE_OF[g] === null).map((g) => html`<p class="notice">${gateText(g)}.</p>`)}
      ${changed && html`<p class="notice">${t("hot.changed", { when: formatStamp(changed.at), before: t(`opp.tier.${changed.before}`), after: t(`opp.tier.${changed.after}`) })} ${changed.because.map((x) => (x === "score" ? t("hot.changed.score") : `${gateText(x)}.`)).join(" ")}</p>`}`)}
    ${listing && html`<div class="split even">${purchaseSection(listing)}${allocationSection(listing)}</div>`}
    <div class="split even">
      ${section(t("hot.cost"), costs(i))}
      ${section(t("hot.against"), against(i))}
    </div>
    ${i.factors.length > 0 && section(t("opp.breakdown"), html`<p class="muted">${t("hot.score.lead", { score: formatNumber(i.score), n: i.coverage })}</p>${factorList(i)}`, { text: t("opp.tune"), hash: "#/agents?tab=settings" })}
    ${section(t("supplier.history"), historyOf((h) => h.supplier === i.supplier && h.product === i.product && h.unit === i.unit))}
    ${section(t("hot.similar"), same.length ? leadTable(same.slice(0, 12)) : html`<p class="quiet">${t("hot.similar.none")}</p>`, null, "open-block")}
    ${others.length > 0 && section(t("hot.similar.posts"), html`<ul class="opportunities">${others.map((x) => opportunityCard(x))}</ul>`, null, "open-block")}
    ${section(t("cred.reviews"), record?.reviews.length ? html`<p class="fine">${t("cred.reviews.note")}</p>${record.reviews.map(review)}` : html`<p class="quiet">${t("cred.reviews.none")}</p>`, supplier && { text: t("cred.report"), hash: `#/suppliers?report=${supplier.id}` })}
    <div class="split even">
      <div>
        ${section(t("supplier.shipping"), html`<p><b>${t(`hot.route.${i.route}`)}</b></p>${ship?.evidence.length ? claims(ship.evidence) : html`<p class="quiet">${t("hot.ship.none")}</p>`}
          ${ship && html`<dl class="facts">${(["cost", "delivery_time", "minimum_order", "restrictions"] as const).filter((k) => ship[k]).map((k) => html`<div><dt>${t(`ship.${k}`)}</dt><dd>${own(ship[k]!)} ${sourceLink(ship[k]!)}</dd></div>`)}</dl>`}
          ${i.route === "us_forwarding" && html`<p><a href="#/map?tab=forwarders">${t("ship.forwarders")}</a></p>`}`)}
        ${section(t("supplier.payment"), supplier?.payments.length ? html`<ul class="claims">${supplier.payments.map((p) => html`<li><b>${term("pay", p.method)}</b>. ${own(p.evidence)} ${sourceLink(p.evidence)}</li>`)}</ul><p class="fine">${t("hot.pay.note")}</p>` : html`<p class="quiet">${t("hot.pay.none")}</p>`)}
      </div>
      <div>
        ${section(t("hot.preorder"), termList(["preorder", "deposit", "allocation", "minimum_quantity"]))}
        ${section(t("hot.refund"), termList(["refund", "cancellation"]))}
      </div>
    </div>
    ${section(t("supplier.risks"), risks.length ? html`<ul class="claims risks">${risks.map((r) => html`<li>${own(r)} ${sourceLink(r)}</li>`)}</ul>` : html`<p class="quiet">${t("cred.risks.none")}</p>`)}
    ${product && section(t("filter.product"), html`<dl class="facts big">
        <div><dt>${t("filter.product")}</dt><dd><a href="#/products?id=${product.id}"><bdi>${product.name}</bdi></a></dd></div>
        <div><dt>${t("filter.code")}</dt><dd>${product.code ?? "–"}</dd></div><div><dt>${t("filter.language")}</dt><dd>${languageName(product.language)}</dd></div>
        <div><dt>${t("filter.type")}</dt><dd>${i.unit ? kindName(i.unit) : kindName(product.kind)}</dd></div>
        <div><dt>${t("event.release")}</dt><dd>${product.release_date ? formatDate(product.release_date) : t("date.none")}</dd></div>
        <div><dt>${t("product.msrp")}</dt><dd>${officialPrice(product)}</dd></div></dl><p class="fine">${t("art.note")}.</p>${title_check}`)}
    ${section(t("hot.origin"), html`<ul class="plain">${[i.url, ...i.also_at].map((url) => html`<li>${outside(url, html`<bdi>${host(url)}</bdi>`, "source")}</li>`)}</ul>${evidenceBox({ record: "opportunity", ref: i.id })}`)}
    ${historySection({ ref: i.id })}
    ${freshSection(recordsOf("opportunity", i.id))}
    ${live.trusted ? "" : html`<p class="fine">${t("hot.live.off")}</p>`}
  `;
}
export const mountOpportunity = (root: HTMLElement): void => needFreshness(root);
