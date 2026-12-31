/** The seven separate scores of a store, and its risk signs by how sure they are. */
import { formatStamp } from "../dates";
import { html, type Html } from "../html";
import { formatNumber, own, t, term } from "../i18n";
import { DIMENSIONS, profiles, type Dimension, type Signal } from "../intel";
import { outside, section } from "../view";

const host = (url: string): string => new URL(url).hostname.replace(/^www\./, "");
/** A risk sign in words. Some carry a number, and where it is not at hand they are said without it. */
export function signalName(id: string, value?: number): string {
  const words = term("signal", id);
  return !words.includes("{n}") ? words : value === undefined ? term("signal", `${id}.any`) : words.replace("{n}", formatNumber(Math.abs(Math.round(value))));
}
/** Risk signs that lowered a score have their own words. */
const reason = (id: string): string => {
  const words = term("dim.because", id);
  return words === id.replaceAll("_", " ") ? signalName(id) : words;
};

/** Percent of the evidence. Under the first no number is shown, and under the second it gets no colour. */
const [ENOUGH, SURE] = [30, 50];
export const dimScore = (d: Pick<Dimension, "score" | "confidence">): number | null => (d.score === undefined || d.confidence < ENOUGH ? null : Math.round(d.score));
export const dimTone = (d: Pick<Dimension, "score" | "confidence">): string | false => {
  const score = dimScore(d);
  return score !== null && d.confidence >= SURE && (score >= 70 ? "meter-good" : score < 40 && "meter-bad");
};
const row = (d: Dimension): Html => {
  const score = dimScore(d);
  return html`<li class="dim ${score === null && "dim-none"}">
  <h3>${t(`dim.${d.id}`)}</h3>
  <b class="dim-score">${score === null ? t(d.score === undefined ? "dim.none" : "dim.thin") : formatNumber(score)}</b>
  <span class="meter ${score !== null && d.confidence < SURE && "meter-thin"} ${dimTone(d)}" aria-hidden="true"><i style="width:${score ?? 0}%"></i></span>
  ${d.because.length > 0 && html`<p class="fine">${d.because.map(reason).join(", ")}</p>`}
  ${d.confidence > 0 && html`<p class="fine">${t("dim.sure", { n: formatNumber(Math.round(d.confidence)) })}${d.proof.map((p) => html` ${outside(p.url, html`<bdi>${host(p.url)}</bdi>`, "source")}`)}</p>`}</li>`;
};

export function scores(id: string): Html {
  const profile = profiles.file?.suppliers[id];
  return section(t("dim.title"), profile
    ? html`<p class="muted">${t("dim.lead")}</p><ul class="dims">${DIMENSIONS.map((x) => profile.dimensions.find((d) => d.id === x)).filter((d) => d !== undefined).map(row)}</ul>`
    : html`<p class="quiet">${t(profiles.state === "waiting" ? "agent.loading" : profiles.state === "failed" ? "agent.failed" : "dim.wait")}</p>`);
}

const KINDS = ["confirmed_fact", "verified_complaint", "allegation", "automated_indicator"] as const;
const sign = (s: Signal): Html => html`<li><b>${signalName(s.id, s.value)}</b>${s.text && html`. ${own({ text: s.text, text_he: s.text_he })}`}
  ${s.url && outside(s.url, html`<bdi>${host(s.url)}</bdi>`, "source")}${s.at && html` <small class="muted">${formatStamp(s.at)}</small>`}</li>`;
/** Null until the file is here, and then the page keeps its older list of risks. */
export function riskSigns(id: string): Html | null {
  const profile = profiles.file?.suppliers[id];
  if (!profile) return null;
  return section(t("signal.title"), profile.risks.length
    ? html`${KINDS.map((k) => { const all = profile.risks.filter((r) => r.category === k).toSorted((a, b) => b.severity - a.severity); return all.length > 0 && html`<h3>${t(`signal.kind.${k}`)}</h3><ul class="claims risks risks-${k}">${all.map(sign)}</ul>`; })}`
    : html`<p class="quiet">${t("signal.none")}</p>`);
}
