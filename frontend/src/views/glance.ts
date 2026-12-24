/** What the answers about a store rest on: its score, and whether it delivers to Israel and to the USA. */
import { openRisks, recordOf } from "../credibility";
import { supplierById, type Claim, type Source, type Supplier } from "../data";
import { html, type Html } from "../html";
import { formatNumber, own, t, term } from "../i18n";
import { icon } from "../icons";
import { DESTINATIONS, delivers, deliveryClaims, shippingStatus, type Destination } from "../stores";
import { sourceLink } from "../view";


/** Why an answer is not a plain yes or no. Being an American store says nothing about delivery, so it is said apart. */
export function deliveryNote(s: Supplier, to: Destination): string | null {
  if (delivers(s, to) !== "unknown") return null;
  if (to === "israel") return t(`ship.${shippingStatus(s)}`);
  return t(s.country === "US" ? "glance.usa.based" : "ship.not_investigated");
}

interface Line {
  text: string;
  source: Pick<Source, "url" | "checked_at">;
  tone?: "warn";
}
const line = (c: Claim): Line => ({ text: own(c), source: c });
/** A store's record and its background check may quote the same line. */
const unique = (lines: Line[]): Line[] => [...new Map(lines.map((x) => [`${x.source.url} ${x.text}`, x])).values()];

export function scoreProof(s: Supplier): Line[] {
  const record = recordOf.get(s.id);
  const findings = record?.findings ?? [];
  return unique([
    ...(record?.reviews ?? []).map((r): Line => ({
      text: t("glance.review", { platform: term("platform", r.platform), rating: formatNumber(r.rating), scale: r.scale, count: formatNumber(r.count) }), source: r,
    })),
    ...[...openRisks(s, record), ...findings.filter((f) => f.direction === "against")].map((c): Line => ({ ...line(c), tone: "warn" })),
    ...findings.filter((f) => f.direction !== "against").map(line),
  ]);
}

const lines = (all: Line[], none: string): Html => all.length
  ? html`<ul class="claims">${all.map((x) => html`<li class="${x.tone}">${x.tone && icon("question")}${x.text} ${sourceLink(x.source)}</li>`)}</ul>`
  : html`<p class="quiet">${none}</p>`;

/** Every answer on the card with the pages it was read from. */
export const proof = (s: Supplier): Html => html`
  <h3>${t("glance.proof.score")}</h3>${lines(scoreProof(s), t("glance.proof.score.none"))}
  ${DESTINATIONS.map((to) => html`<h3>${t(`glance.proof.${to}`)}</h3>${lines(unique(deliveryClaims(s, to).map(line)), t("glance.proof.none"))}`)}
  <p class="link-row"><a class="button small" href="#/suppliers?report=${s.id}">${t("cred.report.open")}</a></p>`;

/** The pages behind a store are many, so they are written only when the panel is opened. */
export function proofBox(s: Supplier): Html {
  const n = scoreProof(s).length + DESTINATIONS.reduce((sum, to) => sum + unique(deliveryClaims(s, to).map(line)).length, 0);
  return html`<details class="card-details proof-box" data-proof="${s.id}"><summary>${t("glance.proof")} <span class="tab-count">${formatNumber(n)}</span></summary><div></div></details>`;
}
export function openProof(box: HTMLDetailsElement): void {
  const s = supplierById.get(box.dataset.proof!);
  if (s) box.querySelector("div")!.innerHTML = String(proof(s));
}
