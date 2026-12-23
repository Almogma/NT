/** What changed about a supplier: its review pages, its score, and what a person should look at. */
import type { ReviewProfile } from "../credibility";
import { stepLine } from "../charts";
import { formatDate, formatMonth, formatStamp } from "../dates";
import { html, type Html } from "../html";
import { formatNumber, t, term, tn } from "../i18n";
import { research } from "../research";
import type { TrustEntry, TrustFlag, TrustReason } from "../trust";
import { outside, section, waiting } from "../view";

const day = (moment: string): string => formatDate(moment.slice(0, 10));
const source = (url: string | null): Html | false => url !== null && html` ${outside(url, new URL(url).hostname.replace(/^www\./, ""), "source")}`;
const from = (x: { before: string | null; after: string | null }) => ({ before: x.before ?? t("unknown"), after: x.after ?? t("unknown") });

/** What a review page showed each time it was read, the newest first. */
export function trend(r: ReviewProfile): Html {
  if (!r.history?.length) return html`<p class="fine">${t("trust.trend.none")}</p>`;
  const rows = [...r.history, r].toReversed();
  return html`<details class="trend"><summary>${tn("trust.trend", rows.length)}</summary>
    <div class="table-wrap"><table>
      <thead><tr><th scope="col">${t("trust.trend.date")}</th><th scope="col">${t("trust.trend.rating")}</th><th scope="col">${t("trust.trend.count")}</th><th scope="col">${t("trust.trend.onestar")}</th></tr></thead>
      <tbody>${rows.map((x) => html`<tr><td>${day(x.as_of)}</td><td class="num">${formatNumber(x.rating)}</td><td class="num">${formatNumber(x.count)}</td><td class="num">${x.one_star_percent == null ? t("unknown") : `${x.one_star_percent}%`}</td></tr>`)}</tbody>
    </table></div></details>`;
}

function flagText(f: TrustFlag): string {
  if (f.kind === "complaints") return t("flag.complaints", { topic: term("topic", f.name ?? ""), month: f.after ? formatMonth(`${f.after}-01`) : t("cred.undated") });
  return t(`flag.${f.kind}`, { ...from(f), since: f.since ? day(f.since) : t("cred.undated") });
}

/** Nothing at all when there is nothing to look at, or when it is not known. */
export function trustFlags(id: string): Html | false {
  const flags = research.trust?.suppliers[id]?.flags ?? [];
  return flags.length > 0 && section(t("trust.flags"), html`
    <ul class="claims">${flags.map((f) => html`<li>${flagText(f)}${source(f.url)}</li>`)}</ul>
    <p class="fine">${t("trust.flags.note")}</p>`);
}

function reasonText(r: TrustReason): string {
  switch (r.kind) {
    case "reviews":
      return r.before === null ? t("reason.reviews.new", from(r)) : r.after === null ? t("reason.reviews.gone") : r.before === r.after ? t("reason.reviews.text") : t("reason.reviews", from(r));
    case "finding":
    case "finding_gone":
      return t(`reason.${r.kind}`, { name: term("finding", r.name ?? "") });
    case "part":
      return t("reason.part", { name: term("part", r.name ?? ""), ...from(r) });
    default:
      return t(`reason.${r.kind}`);
  }
}

const scoreText = (e: TrustEntry): string => (e.score === null ? t("trust.noscore") : String(e.score));

/** Drawn only from readings that gave a score. A time without one is in the list, never on the line. */
function scoreLine(entries: TrustEntry[]): Html | false {
  const points = entries.flatMap((e) => (e.score === null ? [] : [{ at: e.at, value: e.score }])).toReversed();
  return points.length > 1 && entries[0]!.score !== null && stepLine(points, formatNumber, t("trust.history"), null, research.trust!.generated_at);
}

/** Every recorded score, the newest first, with what moved it. */
export function scoreHistory(id: string): Html {
  const entries = research.trust?.suppliers[id]?.entries ?? [];
  const body = !research.loaded
    ? waiting(t("trust.history.loading"), 1)
    : !entries.length
      ? html`<p class="quiet">${t(research.failed ? "trust.history.failed" : "trust.history.none")}</p>`
      : entries.length === 1
        ? html`<p>${t("trust.history.steady", { date: day(entries[0]!.at) })}</p>`
        : html`${scoreLine(entries)}<ol class="claims score-log">${entries.map((e, i) => {
            const old = entries[i + 1];
            return html`<li>
              <b>${old ? t("change.fromto", { before: scoreText(old), after: scoreText(e) }) : scoreText(e)}</b>
              <span class="muted">${t(`band.${e.band}`)}. ${t("cred.coverage")} ${t("cred.coverage.value", { n: e.coverage })}. <time datetime="${e.at}">${formatStamp(e.at)}</time></span>
              <ul>${e.reasons.map((r) => html`<li>${reasonText(r)}${source(r.url)}</li>`)}</ul>
            </li>`;
          })}</ol>`;
  return section(t("trust.history"), html`${body}<p class="fine">${t("trust.history.note")}</p>`);
}
