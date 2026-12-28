/** Small signs that every card shares. The words carry the meaning, the colour and the shape repeat it. */
import { BANDS, RULES, type Assessment, type Band } from "./credibility";
import { html, Html } from "./html";
import { formatNumber, t } from "./i18n";
import { icon, type Icon } from "./icons";
import type { Language } from "./data";

export type Tone = "yes" | "no" | "maybe";
export const toneOf = (value: boolean | null): Tone => (value === null ? "maybe" : value ? "yes" : "no");
const MARK = { yes: "check", no: "cross", maybe: "question" } as const satisfies Record<Tone, Icon>;

/** One fact with its answer: yes, no or not known. The full sentence is read aloud and shown on hover. */
export const sign = (name: Icon, label: string, tone: Tone, full: string): Html =>
  html`<li class="sign sign-${tone}" title="${full}">${icon(name)}<span aria-hidden="true">${label}</span><span class="sr">${full}</span>${icon(MARK[tone])}</li>`;

/** A dial from 0 to 100. Empty and dashed when there is no score. */
export function ring(value: number | null, tone: string, full: string, big = false): Html {
  const length = 2 * Math.PI * 19;
  return html`<span class="ring ring-${tone} ${big && "ring-big"}" title="${full}"><svg viewBox="0 0 44 44" aria-hidden="true" focusable="false"><circle cx="22" cy="22" r="19" class="ring-track" />${
    value !== null && html`<circle cx="22" cy="22" r="19" class="ring-value" stroke-dasharray="${((value / 100) * length).toFixed(1)} ${length.toFixed(1)}" />`
  }</svg><b aria-hidden="true">${value === null ? "?" : formatNumber(value)}</b><span class="sr">${full}</span></span>`;
}

export function trustRing(a: Assessment, big = false): Html {
  const band = t(a.score === null && !a.checked ? "cred.unchecked" : `band.${a.band}`);
  return ring(a.score, a.band, a.score === null ? t("card.trust.none", { band }) : t("card.trust", { n: a.score, band }), big);
}

/** The score in a word that needs no explaining. The dial beside it already says the full class aloud. */
export const trustWord = (band: Band): Html => html`<span class="cred trust cred-${band}" aria-hidden="true">${t(`trust.${band}`)}</span>`;

/** Which scores each word stands for. */
export const trustLegend = (): Html => html`<div class="trust-legend"><p>${t("trust.legend")}</p><ul>${BANDS.map((band, i) => html`<li><span class="cred cred-${band}"><b>${i ? `${RULES.bands[band]}–${RULES.bands[BANDS[i - 1]!] - 1}` : `${RULES.bands[band]}+`}</b> ${t(`trust.${band}`)}</span></li>`)}<li><span class="cred cred-unrated"><b>?</b> ${t("trust.legend.none")}</span></li></ul></div>`;

/** Five stars filled as far as the rating goes. Decorative: the figure stands beside it. */
export const stars = (outOfFive: number): Html =>
  html`<span class="stars" style="--fill:${(outOfFive / 5) * 100}%" aria-hidden="true"></span>`;

/** The lit ground every picture stands on. */
export const stage = (language: Language, picture: Html, corners: { start?: Html | null | false; end?: Html | null | false } = {}): Html =>
  html`<div class="card-stage stage-${language}">${picture}${corners.start && html`<div class="corner corner-start">${corners.start}</div>`}${corners.end && html`<div class="corner corner-end">${corners.end}</div>`}</div>`;
