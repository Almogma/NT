/** How far a purchase is known to be possible: a short line for a card and the whole table for an offer's page. */
import { checkoutOf, STAGES, type FactView, type Purchase } from "../checkout";
import type { Offer } from "../data";
import { ago, formatStamp } from "../dates";
import { html, type Html } from "../html";
import { formatNumber, own, t } from "../i18n";
import { icon } from "../icons";
import { formatPrice } from "../money";
import { section, sourceLink } from "../view";

const steps = (stage: Purchase["stage"]): Html => html`<span class="ladder" aria-hidden="true">${STAGES.map((_, i) => html`<i class="${i <= STAGES.indexOf(stage) && "on"}"></i>`)}</span>`;

export function purchaseLine(offer: Offer): Html {
  const { stage, marks } = checkoutOf(offer);
  return html`<p class="purchase-line purchase-${stage}" title="${t(`co.stage.${stage}.note`)}">${steps(stage)}<b>${t(`co.stage.${stage}`)}</b>${marks.includes("manual") && html`<span class="muted">${t("co.mark.manual")}</span>`}</p>`;
}

function answer(f: FactView): Html | string {
  if (f.answer === null) return html`<span class="muted">${t(`co.reason.${f.reason ?? "never"}`)}</span>`;
  const more = f.price ? formatPrice(f.price) : f.quantity !== null ? formatNumber(f.quantity) : null;
  return html`<b>${more ?? t(f.answer)}</b>${f.old && html` <span class="tag">${t("co.old")}</span>`}`;
}
const factRow = (f: FactView): Html => html`<tr class="${(f.answer === null || f.old) && "unknown"}"><th scope="row">${t(`co.fact.${f.fact}`)}</th><td>${answer(f)}${f.source && f.source.text && html`<small class="block">${own(f.source)}</small>`}</td>
  <td>${f.method && t(`co.method.${f.method}`)}</td><td>${f.source && sourceLink(f.source)}</td></tr>`;

export function purchaseSection(offer: Offer): Html {
  const p = checkoutOf(offer);
  const at = STAGES.indexOf(p.stage);
  return section(t("co.title"), html`<p class="muted">${t("co.lead")}</p>
    <ol class="stairs">${STAGES.map((s, i) => html`<li class="${i <= at && "on"} ${i === at && "here"}" ${i === at && "aria-current=step"}>${icon(i <= at ? "check" : "question")}<b>${t(`co.stage.${s}`)}</b></li>`)}</ol>
    <p>${t(`co.stage.${p.stage}.note`)}</p>
    <p class="tags">${p.marks.map((m) => html`<span class="tag ${m === "manual" && "urgent"}">${t(`co.mark.${m}`)}</span>`)}<span class="tag">${icon("plane")}${t(`co.shipping.${p.shipping}`)}</span></p>
    <p class="fine">${p.readAt ? t("co.read", { when: `${formatStamp(p.readAt)} (${ago(p.readAt)})` }) : t("co.unread")}</p>
    <details><summary>${t("co.all")}</summary><div class="table-wrap"><table class="fact-table"><thead><tr><th>${t("co.col.fact")}</th><th>${t("co.col.answer")}</th><th>${t("co.col.method")}</th><th>${t("news.source")}</th></tr></thead><tbody>${p.facts.map(factRow)}</tbody></table></div></details>`, null, "purchase");
}
