/** The verification report of one supplier, and the small signs of its score that other pages show. */
import { place } from "../cards";
import {
  BANDS, CATEGORIES, credibilityOf, fewReviews, isIndependent, isRecent, manyUnhappy, openRisks, questions, recordOf, RULES, saveWeights, weights,
  type Assessment, type Band, type CategoryName, type CredibilityRecord, type Finding, type ReviewProfile, type ReviewTheme, type Weights,
} from "../credibility";
import type { Claim, Supplier } from "../data";
import { formatMonth, formatStamp, today } from "../dates";
import { html, type Html } from "../html";
import { formatNumber, list, own, pick, t, term, tn } from "../i18n";
import { icon } from "../icons";
import { flag, kindName, supplierStatus } from "../labels";
import { delivers } from "../stores";
import { scoreHistory, trend, trustFlags } from "./trust";
import { kept, outside, section, sourceLink, toast } from "../view";

export const reportLink = (id: string): string => `#/suppliers?report=${id}`;

/** The score with its class in words. The colour only repeats it. */
export function credibilityBadge(a: Assessment): Html {
  if (a.score === null) return html`<span class="cred cred-unrated">${t(a.checked ? "band.unrated" : "cred.unchecked")}</span>`;
  return html`<span class="cred cred-${a.band}"><b>${a.score}</b>${t(`band.${a.band}`)}</span>`;
}

/** Lets a list be narrowed to a class or better, or to stores with no score. */
export const bandOptions = (): [string, string][] => [
  ["", t("filter.all")],
  ...BANDS.filter((b) => b !== "risk").map((b): [string, string] => [b, t("cred.filter.min", { band: t(`band.${b}`) })]),
  ["unrated", t("cred.filter.unrated")],
];
export const passesBand = (a: Assessment, wanted: string | null): boolean =>
  !wanted || (wanted === "unrated" ? a.score === null : a.score !== null && a.score >= (RULES.bands[wanted as Exclude<Band, "unrated">] ?? 0));

const percent = (x: number): number => Math.floor(x * 100 + 0.5);

function part(name: CategoryName, a: Assessment, now: Weights): Html {
  const { value, confidence } = a.categories[name];
  return html`<li>
    <div class="part-head"><b>${t(`part.${name}`)}</b><span class="muted">${t("cred.weight", { n: now[name] })}</span></div>
    ${value === null
      ? html`<p class="muted">${t("cred.part.unknown")}</p>`
      : html`<div class="part-bar" aria-hidden="true"><span style="width:${percent(value)}%;opacity:${0.35 + 0.65 * confidence}"></span></div>
          <p class="muted">${t("cred.part.value", { value: percent(value), confidence: percent(confidence) })}</p>`}
  </li>`;
}

function theme(x: ReviewTheme): Html {
  const when = x.latest ? `${t(isRecent(x, today()) ? "cred.recent" : "cred.older")}, ${formatMonth(`${x.latest}-01`)}` : t("cred.undated");
  return html`<li><b>${term("topic", x.topic)}</b>${x.cards != null && html` <span class="tag">${t(x.cards ? "cred.cards" : "cred.other")}</span>`}: ${own(x)} <span class="muted">${t(x.reports === "several" ? "cred.several" : "cred.one")}. ${when}</span></li>`;
}

export function review(r: ReviewProfile): Html {
  const themes = (direction: ReviewTheme["direction"]) => {
    const found = r.themes.filter((x) => x.direction === direction).toSorted((a, b) => (b.latest ?? "").localeCompare(a.latest ?? ""));
    return found.length > 0 && html`<div><h4>${t(`cred.${direction}`)}</h4><ul class="claims">${found.map(theme)}</ul></div>`;
  };
  return html`<article class="review">
    <div class="review-head">
      <h3>${outside(r.url, term("platform", r.platform))}</h3>
      <p class="review-rating">${t("cred.rating", { rating: formatNumber(r.rating), scale: r.scale })}</p>
      <p class="tags">
        <span class="tag">${tn("cred.reviews.count", r.count)}</span>
        ${r.recent_count != null && html`<span class="tag">${tn("cred.reviews.recent", r.recent_count)}</span>`}
        ${r.one_star_percent != null && html`<span class="tag">${t("cred.reviews.onestar", { n: r.one_star_percent })}</span>`}
        ${r.replies_percent != null && html`<span class="tag">${t("cred.reviews.replies", { n: r.replies_percent })}</span>`}
      </p>
    </div>
    ${r.caution && html`<p class="warn">${icon("question")}<span>${pick(r.caution)}</span></p>`}
    ${r.themes.length > 0 && html`<div class="split even">${themes("positive")}${themes("negative")}</div>`}
    ${trend(r)}
    <p class="fine">${t("cred.asof", { date: formatStamp(r.as_of) })}. ${sourceLink(r)}</p>
  </article>`;
}

const claims = (all: Claim[], none: string): Html =>
  all.length ? html`<ul class="claims">${all.map((c) => html`<li>${own(c)} ${sourceLink(c)}</li>`)}</ul>` : html`<p class="quiet">${none}</p>`;

/** One entry for each page and text, since a store's record and its background check may quote the same line. */
const unique = <T extends Claim>(all: T[]): T[] => [...new Map(all.map((c) => [`${c.url} ${c.text}`, c])).values()];

const search = (address: string, words: string): string => address + encodeURIComponent(words);

function searched(s: Supplier, record: CredibilityRecord | undefined): Html {
  const read = [...new Set((record?.reviews ?? []).map((r) => term("platform", r.platform)))];
  const byHand: [string, string][] = [
    ["Google", search("https://www.google.com/maps/search/?api=1&query=", s.name)],
    ["Reddit", search("https://www.reddit.com/search/?q=", `"${s.name}"`)],
    ["Facebook", search("https://www.facebook.com/search/top?q=", s.name)],
    ["Trustpilot", search("https://www.trustpilot.com/search?query=", s.website ? new URL(s.website).hostname.replace(/^www\./, "") : s.name)],
  ];
  return html`
    <ul class="claims">
      ${read.map((name) => html`<li>${name}: ${t("cred.searched.read")}</li>`)}
      ${(record?.searched ?? []).map((x) => html`<li>${term("platform", x.place)}: ${t(`cred.searched.${x.result}`)} <span class="muted">${t("date.checked", { when: formatStamp(x.checked_at) })}</span></li>`)}
    </ul>
    <p>${t("cred.byhand")}</p>
    <p class="link-row">${byHand.map(([name, url]) => outside(url, name, "button small"))}</p>`;
}

export function report(s: Supplier): Html {
  const record = recordOf.get(s.id);
  const a = credibilityOf(s.id);
  const now = weights();
  const findings: Finding[] = record?.findings ?? [];
  const facts = unique([...s.claims, ...findings.filter((f) => f.direction !== "against")]);
  const risks = openRisks(s, record);
  const signs = CATEGORIES.filter((c) => (a.categories[c].value ?? 0) >= 0.75 && a.categories[c].confidence >= 0.3);
  const preorders = (record?.reviews ?? []).flatMap((r) => r.themes.filter((x) => x.cards || (x.cards == null && ["preorder", "allocation"].includes(x.topic))));
  const bandai = findings.filter((f) => f.topic === "bandai_history");
  const against = findings.filter((f) => f.direction === "against");
  const severe = risks.some((r) => r.severity >= RULES.severe_from);
  const why = a.score !== null ? null : !a.checked ? "cred.unchecked.why" : s.status === "verified_supplier" && !record?.reviews.length ? "cred.unrated.distributor" : "cred.unrated.why";
  const methods = s.payments.length ? s.payments.map((p) => term("pay", p.method)) : s.accepts_paypal ? [t("pay.paypal")] : [];
  const ship = s.shipping.status;
  return html`
    <a class="back" href="#/suppliers?id=${s.id}">${t("cred.back", { name: s.name })}</a>
    <article class="profile report">
      <h1 tabindex="-1">${t("cred.report.of", { name: s.name })}</h1>
      <p class="muted">${flag(s.country)} ${kindName(s.kind)}, ${place(s)}</p>
      <p class="tags">${supplierStatus(s.status)} ${credibilityBadge(a)}</p>
      <dl class="facts big">
        <div><dt>${t("cred.score")}</dt><dd class="score">${a.score === null ? html`<span class="muted">${t("unknown")}</span>` : html`<strong>${a.score}</strong> <span class="muted">/ 100</span>`}</dd></div>
        <div><dt>${t("cred.coverage")}</dt><dd class="score"><strong>${t("cred.coverage.value", { n: a.coverage })}</strong></dd></div>
        <div><dt>${t("supplier.israel")}</dt><dd>${t(`ship.${ship}`)}</dd></div>
        <div><dt>${t("dash.usa")}</dt><dd>${t(`glance.${delivers(s, "usa")}`)}</dd></div>
        <div><dt>${t("supplier.payment")}</dt><dd>${methods.length ? list(methods) : t("unknown")}</dd></div>
        ${record && html`<div><dt>${t("cred.checked")}</dt><dd>${formatStamp(record.checked_at)}</dd></div>`}
      </dl>
      ${why && html`<p>${t(why)}</p>`}
      ${a.score !== null && a.penalty > 0 && html`<p>${t("cred.penalty", { n: a.penalty })}</p>`}
      ${a.score !== null && severe && html`<p>${t("cred.capped", { n: RULES.severe_cap })}</p>`}
      ${a.score === RULES.bands.high - 1 && a.coverage < RULES.high_min_coverage && html`<p>${t("cred.topcap", { n: RULES.high_min_coverage })}</p>`}
      ${a.score === RULES.bands.credible - 1 && fewReviews(record) && html`<p>${t("cred.fewcap", { n: RULES.credible_min_reviews })}</p>`}
      ${a.score === RULES.unhappy_cap && manyUnhappy(record) && html`<p>${t("cred.unhappycap", { n: RULES.unhappy_percent, cap: RULES.unhappy_cap })}</p>`}
      <p class="fine">${t("cred.guarantee")}</p>
    </article>
    ${trustFlags(s.id)}
    ${section(t("cred.questions"), html`<ul class="claims">${questions(s, record).map((q) => html`<li>${t(`ask.${q}`)}</li>`)}</ul>
      <p><button type="button" data-inquire="${s.id}">${icon("mail")}${t("cred.ask")}</button></p>`)}
    <div class="split even">
      ${section(t("cred.positives"), signs.length ? html`<ul class="claims">${signs.map((c) => html`<li>${t(`sign.${c}`)}</li>`)}</ul>` : html`<p class="quiet">${t("cred.positives.none")}</p>`)}
      ${section(t("cred.risks"), risks.length
        ? html`<ul class="claims risks">${risks.toSorted((x, y) => y.severity - x.severity).map((r) => html`<li>${own(r)} <span class="muted">${t("cred.severity", { n: r.severity })}</span> ${sourceLink(r)}</li>`)}</ul>`
        : html`<p class="quiet">${t("cred.risks.none")}</p>`)}
    </div>
    ${against.length > 0 && section(t("cred.against"), claims(against, ""))}
    ${section(t("cred.reviews"), record?.reviews.length
      ? html`<p class="fine">${t("cred.reviews.note")}</p>${record.reviews.map(review)}`
      : html`<p class="quiet">${t("cred.reviews.none")}</p>`)}
    <div class="split even">
      ${section(t("cred.verified"), claims(facts.filter(isIndependent), t("cred.verified.none")))}
      ${section(t("cred.unconfirmed"), claims(facts.filter((c) => !isIndependent(c)), t("cred.unconfirmed.none")))}
    </div>
    <div class="split even">
      ${section(t("cred.preorders"), preorders.length ? html`<ul class="claims">${preorders.map(theme)}</ul><p class="fine">${t("cred.preorders.note")}</p>` : html`<p class="quiet">${t("cred.preorders.none")}</p>`)}
      ${section(t("cred.bandai"), html`${s.bandai_games.length > 0 && html`<p class="tags">${s.bandai_games.map((g) => html`<span class="tag">${term("game", g)}</span>`)}</p>`}
        ${bandai.length > 0 ? claims(bandai, "") : !s.bandai_games.length && html`<p class="quiet">${t("cred.bandai.none")}</p>`}
        <p class="fine">${t("cred.bandai.note")}</p>`)}
    </div>
    ${section(t("cred.how"), html`<p>${t("cred.how.lead")}</p><ul class="parts">${CATEGORIES.map((c) => part(c, a, now))}</ul>`, { text: t("nav.settings"), hash: "#/settings" })}
    ${scoreHistory(s.id)}
    ${section(t("cred.searched"), searched(s, record))}
  `;
}

/** The score in short, for a supplier's own page. */
export function credibilitySummary(s: Supplier): Html {
  const a = credibilityOf(s.id);
  return section(t("cred.title"), html`<p class="tags">${credibilityBadge(a)}<span class="tag">${t("cred.coverage")} ${t("cred.coverage.value", { n: a.coverage })}</span></p>
    <p class="fine">${t("cred.guarantee")}</p>`, { text: t("cred.report.open"), hash: reportLink(s.id) });
}

const fields = (): Html => html`<form class="fields" data-weights>${CATEGORIES.map((c) =>
  html`<label>${t(`part.${c}`)}<input type="number" inputmode="decimal" min="0" max="100" step="1" name="${c}" value="${weights()[c]}" /></label>`)}</form>`;

/** The settings block for the weights. Call mountWeights once it is on the page. */
export const weightSettings = (): Html => section(t("cred.weights"), html`<p>${t("cred.weights.lead")}</p>
  <div data-weights-box>${fields()}</div>
  <div class="actions"><button type="button" class="small" data-reset-weights>${t("cred.weights.reset")}</button></div>`);

export function mountWeights(root: HTMLElement): void {
  const box = root.querySelector("[data-weights-box]")!;
  box.addEventListener("change", () => {
    const data = new FormData(box.querySelector("form")!);
    const next = Object.fromEntries(CATEGORIES.map((c) => [c, data.get(c) === "" ? NaN : Number(data.get(c))])) as Weights;
    if (!saveWeights(next)) toast(t("cred.weights.invalid"));
  });
  root.querySelector("[data-reset-weights]")!.addEventListener("click", () => {
    kept(saveWeights(RULES.weights));
    box.innerHTML = String(fields());
  });
}
