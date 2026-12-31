/** What a program should not decide alone. The answers stay with the reader. */
import { supplierById } from "../data";
import { formatStamp } from "../dates";
import { html, type Html } from "../html";
import { formatNumber, t, term, type Key } from "../i18n";
import { decide, openReviews, verdicts, type Review } from "../intel";
import { flag } from "../labels";
import { research } from "../research";
import { empty, kept, link, outside, rerender, segments, waiting } from "../view";
import { signalName } from "./dimensions";
import { opportunityName } from "./oppcard";

const KINDS = ["risk", "conflict", "price", "identity", "promising", "stale"] as const;

function name(r: Review): Html {
  const item = r.offer && research.opportunities?.items.find((i) => i.id === r.offer);
  const store = supplierById.get(r.supplier ?? "");
  return html`${item && html`<a href="#/opportunities?id=${encodeURIComponent(item.id)}">${opportunityName(item)}</a>, `}${store ? html`<a href="#/suppliers?id=${store.id}">${store.name}</a> ${flag(store.country)}` : html`<bdi>${item ? item.supplier_name : new URL(r.url).hostname.replace(/^www\./, "")}</bdi>`}`;
}
const because = (r: Review): string => r.because.map((b) => (r.kind === "risk" ? signalName(b) : term("why", b))).join(". ");

const row = (r: Review): Html => html`<li class="review-item severity-${r.severity}">
  <div><p class="tags"><b>${t(`review.kind.${r.kind}`)}</b></p><h3>${name(r)}</h3><p>${because(r)}.</p>
    <p class="fine">${outside(r.url, t("event.source"), "source")}${r.at && html` <time datetime="${r.at}">${formatStamp(r.at)}</time>`}</p></div>
  <div class="actions"><button type="button" class="small" data-decide="fine" data-id="${r.id}">${t("review.fine")}</button><button type="button" class="small" data-decide="problem" data-id="${r.id}">${t("review.problem")}</button></div></li>`;

export function reviewTab(params: URLSearchParams): Html {
  const file = research.intel;
  if (!file) return !research.loaded ? waiting(t("agent.loading"), 4) : empty(t(research.failed ? "agent.failed" : "agent.none"));
  const open = openReviews(file);
  const kind = KINDS.find((k) => k === params.get("kind"));
  const shown = open.filter((r) => !kind || r.kind === kind);
  const done = verdicts();
  const decided = file.reviews.filter((r) => r.id in done);
  return html`<p>${t("review.lead")}</p>
    ${segments(t("review.title"), [{ text: `${t("filter.all")} ${formatNumber(open.length)}`, hash: link("agents", params, { kind: "" }), on: !kind }, ...KINDS.filter((k) => open.some((r) => r.kind === k)).map((k) => ({ text: `${t(`review.kind.${k}` as Key)} ${formatNumber(open.filter((r) => r.kind === k).length)}`, hash: link("agents", params, { kind: k }), on: k === kind }))])}
    ${shown.length ? html`<h2 class="sr">${t("review.title")}</h2><ul class="review-list">${shown.map(row)}</ul>` : html`<p class="quiet">${t("review.none")}</p>`}
    ${decided.length > 0 && html`<details><summary>${t("review.done")} <span class="tab-count">${formatNumber(decided.length)}</span></summary><ul class="review-list">${decided.map((r) => html`<li class="review-item"><div><h3>${name(r)}</h3><p>${t(`review.${done[r.id]!.verdict}`)}. <time class="muted">${formatStamp(done[r.id]!.at)}</time></p></div><button type="button" class="small" data-decide="" data-id="${r.id}">${t("review.undo")}</button></li>`)}</ul></details>`}`;
}

export function mountReviews(root: HTMLElement): void {
  root.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLElement>("[data-decide]");
    if (!button) return;
    kept(decide(button.dataset.id!, (button.dataset.decide as "fine" | "problem") || null));
    rerender();
  });
}
