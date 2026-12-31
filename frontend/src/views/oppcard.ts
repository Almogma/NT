/** One opportunity as a card: what it costs, what was checked, why it stands out and what speaks against it. */
import { CHECKS, FACTORS, type FactorId, type FactorScore, type GateId, type Opportunity, type Said, type Tier, HOT_TIERS } from "../agent";
import { monogram, productArt } from "../art";
import { offerName, stateNow, trustLink } from "../cards";
import { doorLine, type Asked } from "../doors";
import { productById, supplierById } from "../data";
import { formatDate, formatStamp, relativeDays, today } from "../dates";
import { minorToMoney, priceOf, reached, wishes } from "../hotprefs";
import { html, type Html } from "../html";
import type { Grade } from "../grades";
import { formatNumber, t, term, tn } from "../i18n";
import { icon } from "../icons";
import { countryName, flag, language, yesNo } from "../labels";
import { formatMoney, formatPrice, priceText, showPrice } from "../money";
import { estimateOf, known, measure, premiumBadge, type Result } from "../premiums";
import { flagsNow, readingOf } from "../shelves";
import { ring, sign, stage, stars, toneOf, type Tone } from "../signs";
import { followButton, outside } from "../view";
import { conflictBox } from "./fresh";

const FAILED: readonly (string | undefined)[] = ["high_risk", "insufficient_evidence"] satisfies Grade[];
/** Too little is known, or something speaks against it. No score is shown then, because it would look like praise. */
export const unproven = (i: Pick<Opportunity, "grade">): boolean => FAILED.includes(i.grade);
export const isHot = (i: Opportunity): boolean => (HOT_TIERS as readonly Tier[]).includes(i.tier) && !unproven(i);
export const opportunityHash = (i: Opportunity): string => `#/opportunities?id=${encodeURIComponent(i.id)}`;
/** "NT-01 booster box", for other pages. */
export const opportunityName = (item: Opportunity): string => {
  const product = productById.get(item.product);
  return product ? (item.unit ? offerName(product, item.unit) : (product.code ?? product.name)) : item.product;
};
export const measured = (i: Opportunity): Result | null => {
  const price = priceOf(i);
  return price && measure({ product: i.product, unit: i.unit, price, country: i.country });
};

type Point = Said<string>;
/** Ratings keep one decimal. Percents, scores and counts are whole. */
const numberOf = ({ id, value }: Point): string => (typeof value === "number" ? formatNumber(id === "good_reviews" ? Math.round(value * 10) / 10 : Math.abs(Math.round(value))) : value ? formatDate(value) : "");
/** A reason or a limit in words. One this page does not know yet shows its plain name. */
export const pointText = (group: "reason" | "limit", p: Point): string => term(`opp.${group}`, p.id).replaceAll("{n}", numberOf(p));
/** Why a check did not pass, or what holds an offer back, as a line of its own. */
export function gateText(gate: GateId | "deadline"): string {
  const text = gate === "deadline" ? t("hot.changed.deadline") : term("opp.gate", gate);
  return `${text[0]!.toUpperCase()}${text.slice(1).replace(/\.$/, "")}`;
}
/** The gap to the reference at today's rate, so it never differs from the badge beside it. */
function sameGap(i: Opportunity, all: readonly Point[]): Point[] {
  const now = measured(i);
  const gap = now && (known(now) ? now.percent : estimateOf(now)?.percent);
  return all.map((p) => (/^(below|near|above)_/.test(p.id) && gap != null && gap < 0 === p.id.startsWith("below") ? { ...p, value: gap } : p));
}
const points = (group: "reason" | "limit", all: readonly Point[], most = Infinity): Html | false => all.length > 0 && html`<ul class="points points-${group}">${all.slice(0, most).map((p) => html`<li>${icon(group === "reason" ? "check" : "question")}<span>${p.url ? outside(p.url, pointText(group, p), "point-link") : pointText(group, p)}</span></li>`)}</ul>`;
export const pointList = (i: Opportunity, group: "reason" | "limit"): Html | false => points(group, sameGap(i, group === "reason" ? i.reasons : i.limits));

const PASSED = { true: "yes", false: "no", null: "maybe" } as const satisfies Record<string, Tone>;
const toneOfCheck = (passed: boolean | null): Tone => PASSED[String(passed) as keyof typeof PASSED];
export const passedCount = (i: Opportunity): number => i.checks.filter((c) => c.passed === true).length;
/** Every mandatory check as one mark, so the evidence is seen before a word is read. */
export function evidenceStrip(i: Opportunity): Html | false {
  // A copy from before the checks existed says nothing about them.
  if (!i.checks.length) return false;
  const n = passedCount(i);
  const missing = CHECKS.map((id) => i.checks.find((c) => c.id === id)).filter((c) => c !== undefined && c.passed !== true).map((c) => t(`hot.check.${c!.id}`));
  return html`<div class="strip" title="${missing.length ? `${t("hot.missing")} ${missing.join(", ")}` : t("hot.allpassed")}">
    <span class="strip-marks" aria-hidden="true">${CHECKS.map((id) => html`<i class="mark-${toneOfCheck(i.checks.find((c) => c.id === id)?.passed ?? null)}"></i>`)}</span>
    <span>${t("hot.passed", { n: formatNumber(n), total: formatNumber(CHECKS.length) })}</span></div>`;
}

/** The score with how much of what it asks is known. */
export const scoreRing = (i: Opportunity, big = false): Html | false => !unproven(i) && html`<span class="score-mark">${ring(i.score, `opp ring-${i.tier}`, `${t("card.rank")} ${t("cred.of", { n: formatNumber(i.score) })}`, big)}<small>${t("opp.known", { n: formatNumber(i.coverage) })}</small></span>`;
/** The class in words. A file from before the grades shows the older one. */
export const className = (i: Opportunity): string => t(i.grade ? `grade.${i.grade}` : `opp.tier.${i.tier}`);
export const tierTag = (i: Opportunity): Html => i.grade ? html`<span class="tier grade-${i.grade}">${i.grade === "critical" && icon("flame")}${className(i)}</span>` : html`<span class="tier tier-${i.tier}">${i.tier === "super_hot" && icon("flame")}${t(`opp.tier.${i.tier}`)}</span>`;
export const deadlineTag = (i: Opportunity, now = today()): Html | null =>
  i.deadline ? html`<span class="tag ${i.deadline.slice(0, 10) >= now && "urgent"}" title="${formatDate(i.deadline)}">${icon("clock")}${t("opp.deadline", { when: relativeDays(now, i.deadline) })}</span>` : null;

export function reviewsLine(i: Opportunity): Html {
  if (!i.reviews) return html`<p class="review-line muted">${t("card.reviews.none")}</p>`;
  const { rating, count, url } = i.reviews;
  return html`<p class="review-line">${stars(rating)}<b>${formatNumber(rating)}</b>${outside(url, tn("cred.reviews.count", count), "muted")}</p>`;
}

const ROUTE: Record<Opportunity["route"], Tone> = { direct: "yes", us_forwarding: "maybe", none: "no", unknown: "maybe" };
export const routeSign = (i: Opportunity): Html => sign("plane", t(i.route === "us_forwarding" ? "hot.route.us" : "card.israel"), ROUTE[i.route], t(`hot.route.${i.route}`));

export const askedOf = (i: Opportunity): Asked => ({ price: priceOf(i), price_kind: i.price_kind, product: i.product, unit: i.unit, supplier: i.supplier, state: i.state });
/** The asking price, what it was before, and how it stands against Bandai's. */
export function priceBlock(i: Opportunity): Html {
  const asked = priceOf(i);
  const old = i.prices.previous;
  const before = old && asked && minorToMoney(old.minor, asked.currency);
  const against = measured(i);
  const estimate = against && estimateOf(against);
  return html`<div class="card-price"><strong>${asked ? showPrice(asked) : t("price.none")}</strong>
      ${before && html`<s><span class="sr">${t("card.previous")}: </span>${showPrice(before)}</s>`}
      ${old && Math.round(old.percent) !== 0 && html`<span class="move move-${old.percent < 0 ? "down" : "up"}">${icon(old.percent < 0 ? "down" : "up")}${formatNumber(Math.abs(Math.round(old.percent)))}%</span>`}</div>
    ${doorLine(askedOf(i))}
    ${against && html`<p class="msrp-line">${premiumBadge(against)}${known(against) && html`<span class="muted">${t(`hot.msrp.${against.reference.basis}`, { price: priceText(against.reference) })}</span>`}${estimate && html`<span class="muted">${t("hot.msrp.estimate", { price: priceText(estimate.estimate) })}</span>`}</p>`}`;
}

/** Hot by the evidence, but not by what this reader asked for. */
const againstRules = (i: Opportunity): Html | false => {
  const missed = wishes(i).filter((w) => w.met !== true);
  return isHot(i) && missed.length > 0 && html`<p class="fine">${t("hot.notmine")} ${missed.map((w) => t(`hot.pref.${w.id}`)).join(", ")}. <a href="#/opportunities?view=rules">${t("hot.prefs")}</a></p>`;
};

export const factorName = (id: FactorId): string => t(`opp.factor.${id}`);
const factor = (f: FactorScore): Html => html`<li class="${f.earned === null && "unknown"}">
  <span>${factorName(f.id)}</span>
  ${f.earned === null
    ? html`<span class="muted">${t("opp.unknown")}</span>`
    : html`<span class="meter" aria-hidden="true"><i style="width:${f.weight ? Math.round((100 * f.earned) / f.weight) : 0}%"></i></span><b>${t("opp.points", { n: formatNumber(Math.round(f.earned * 10) / 10), of: f.weight })}</b>`}
</li>`;
export const factorList = (i: Opportunity): Html => html`<ul class="factors">${FACTORS.map((id) => i.factors.find((f) => f.id === id)).filter((f) => f !== undefined).map(factor)}</ul><p class="fine">${t("opp.breakdown.help")}</p>`;

export function opportunityCard(item: Opportunity, now = today(), featured = false): Html {
  const product = productById.get(item.product);
  const supplier = item.supplier ? supplierById.get(item.supplier) : undefined;
  const title = opportunityName(item);
  const deposit = minorToMoney(item.deposit_minor, item.deposit_currency);
  const target = reached(item);
  const most = featured ? 6 : 3;
  const [reasons, limits] = [sameGap(item, item.reasons), sameGap(item, item.limits)];
  const rest = reasons.length > most || limits.length > 2;
  return html`<li class="opportunity card edge-${item.tier} ${featured && "featured"}" id="${item.id}">
    ${product && stage(item.language, html`<span class="lead-art">${productArt(product, item.unit ?? undefined)}</span>`, { start: language(item.language), end: scoreRing(item, featured) })}
    <div class="card-body">
      <p class="tags">${tierTag(item)}${stateNow(readingOf(item))}${deadlineTag(item, now)}${target && html`<span class="tag strong">${icon("target")}${t("hot.target.reached", { price: formatPrice(target.price) })}</span>`}</p>
      ${(flagsNow(item).length > 0 || item.stage === "archived") && html`<p class="tags">${item.stage === "archived" && html`<span class="tag">${icon("box")}${t("opp.stage.archived")}</span>`}${flagsNow(item).map((f) => html`<span class="sign-flag sign-flag-${f}">${t(`opp.flag.${f}`)}</span>`)}</p>`}
      <h3 class="card-title"><a class="lead-name" href="${opportunityHash(item)}">${title}</a>${product?.code && html`<small class="block muted"><bdi>${product.name}</bdi></small>`}</h3>
      <div class="card-store">${supplier && monogram(supplier.name)}<div>${supplier ? html`<a href="#/suppliers?id=${supplier.id}">${supplier.name}</a>` : html`<bdi>${item.supplier_name}</bdi>`}<p class="muted">${flag(item.country)} ${countryName(item.country)}</p></div>${supplier && trustLink(supplier)}</div>
      ${reviewsLine(item)}
      ${priceBlock(item)}
      <p class="tags">
        ${item.unit === "booster_case" && html`<span class="tag">${icon("box")}${t("card.sealed")}</span>`}
        ${item.quantity !== null && html`<span class="tag">${tn("offer.listed", item.quantity)}</span>`}
        ${item.max_per_customer !== null && html`<span class="tag">${t("offer.max", { n: item.max_per_customer })}</span>`}
        ${deposit && html`<span class="tag">${t("opp.deposit", { price: priceText(deposit) })}</span>`}</p>
      ${evidenceStrip(item)}
      <ul class="signs">${routeSign(item)}${sign("card", t("card.paypal"), toneOf(item.paypal), `${t("supplier.paypal")}: ${yesNo(item.paypal)}`)}</ul>
      ${item.grade === "high_risk" && html`<p class="warn">${icon("shield")}<span>${(item.grade_because ?? []).map((x) => term("why", x)).join(". ")}</span></p>`}
      ${points("reason", reasons, most)}${points("limit", limits, 2)}
      ${againstRules(item)}
      ${conflictBox(item)}
      <details class="card-details"><summary>${t("card.more")}</summary>
        ${rest && html`${points("reason", reasons.slice(most))}${points("limit", limits.slice(2))}`}
        ${item.factors.length > 0 && html`<h4>${t("opp.breakdown")}</h4>${factorList(item)}`}</details>
      <div class="card-foot">
        <a class="button small primary" href="${opportunityHash(item)}">${t("hot.details")}</a>
        ${outside(item.url, html`${icon("link")}${t(item.origin === "post" ? "card.open.post" : "card.open")}`, "button small")}
        ${followButton("opportunity", item.id, `${title}, ${item.supplier_name}`, true)}
        <span class="card-checked">${t("opp.read", { when: formatStamp(item.verified_at) })}</span>
      </div>
    </div>
  </li>`;
}

/** One line, for the shorter lists. */
export const opportunityRow = (i: Opportunity): Html => {
  const asked = priceOf(i);
  const old = i.prices.previous;
  return html`<li><a href="${opportunityHash(i)}">${flag(i.country)}<span><b>${opportunityName(i)}</b><small>${i.supplier_name}</small></span><span class="row-price">${asked && showPrice(asked)}${old && old.percent < 0 && html`<small class="good-text">−${formatNumber(Math.abs(Math.round(old.percent)))}%</small>`}</span></a></li>`;
};
export const ils = (amount: number): string => formatMoney(Math.round(amount), "ILS");
