/** How sure it is that a store will get the goods: a line for a card and the whole account for a page. */
import { ALLOCATION_QUESTIONS, allocationOf, allocationTerms, type Allocation, type AllocationReason } from "../allocation";
import { offerName } from "../cards";
import { offers, productById, type Offer, type Supplier } from "../data";
import { html, Html } from "../html";
import { formatNumber, own, t, term, type Key } from "../i18n";
import { icon } from "../icons";
import { ownRecord } from "../mine";
import { section, sourceLink } from "../view";

export const allocationFor = (o: Pick<Offer, "supplier" | "product" | "state">): Allocation => allocationOf(o, ownRecord(o.supplier));
const degree = (a: Allocation): string => (a.confidence === null ? t("allocation.level.unknown") : t("allocation.of", { n: formatNumber(a.confidence) }));

export const allocationTag = (a: Allocation): Html =>
  html`<span class="sure sure-${a.level}" title="${t("allocation.note")}">${icon("layers")}${t(`allocation.kind.${a.kind}`)}<b><span class="sr">${t("allocation.confidence")}: </span>${degree(a)}</b></span>`;

const reasonRow = (r: AllocationReason, first: boolean): Html => html`<li><b>${t(`allocation.reason.${r.id}`)}</b>
  <span class="muted" ${!first && r.effect < 0 && "data-minus"}>${first ? t("allocation.start", { n: formatNumber(r.effect) }) : r.effect !== 0 && t("allocation.points", { n: `${r.effect > 0 ? "+" : "−"}${formatNumber(Math.abs(r.effect))}` })}</span>
  ${r.source && html`<p>${own(r.source)} ${sourceLink(r.source)}</p>`}</li>`;

function account(a: Allocation, quantity: boolean): Html {
  return html`<div class="sure-head"><div class="sure-dial sure-${a.level}"><strong>${a.confidence === null ? "?" : formatNumber(a.confidence)}</strong><span>${t(`allocation.level.${a.level}`)}</span></div>
      <div><h3>${t(`allocation.kind.${a.kind}`)}</h3><p class="muted">${t("allocation.note")}</p>${quantity && html`<p class="fine">${t("allocation.stock_note")}</p>`}</div></div>
    <h3>${t("allocation.why")}</h3><ul class="claims">${a.reasons.map((r, i) => reasonRow(r, i === 0 && a.confidence !== null))}</ul>
    <h3>${t("allocation.says")}</h3>
    <dl class="facts">${ALLOCATION_QUESTIONS.map((q) => {
      const x = a.answers[q];
      return html`<div><dt>${t(`allocation.question.${q}`)}</dt><dd>${x ? html`<b>${t(`allocation.answer.${q}.${x.value}` as Key)}</b> ${sourceLink(x.source)}` : html`<span class="muted">${t("allocation.answer.unknown")}</span>`}</dd></div>`;
    })}</dl>
    <h3>${t("allocation.buyers")}</h3>${a.experiences.length
      ? html`<ul class="claims">${a.experiences.map((e) => html`<li><span class="told told-${e.direction}">${icon(e.direction === "positive" ? "check" : "cross")}</span>${own(e)} <small class="muted">${term("platform", e.platform)}</small> ${sourceLink(e)}</li>`)}</ul>`
      : html`<p class="quiet">${t("allocation.buyers.none")}</p>`}`;
}

export const allocationSection = (offer: Offer): Html => section(t("allocation.confidence"), account(allocationFor(offer), offer.quantity !== null), null, "sure-block");

/** One tag for each different answer among a store's listings. */
export function allocationTags(s: Supplier): Html {
  const all = offers.filter((o) => o.supplier === s.id).map((o) => String(allocationTag(allocationFor(o))));
  return all.length ? new Html([...new Set(all)].join(" ")) : html`${t("unknown")}`;
}

/** A store's page. One account where all its listings rest on the same, otherwise one for each. */
export function supplierAllocation(s: Supplier): Html | null {
  const listed = offers.filter((o) => o.supplier === s.id);
  if (!listed.length && !allocationTerms.some((r) => r.supplier === s.id)) return null;
  const groups = Object.values(Object.groupBy(listed, (o) => {
    const a = allocationFor(o);
    return `${a.kind}${a.confidence}${a.reasons.map((r) => r.id).join()}`;
  })) as Offer[][];
  const body = !groups.length ? account(allocationFor({ supplier: s.id, product: "", state: "unknown" }), false)
    : groups.length === 1 ? account(allocationFor(groups[0]![0]!), listed.some((o) => o.quantity !== null))
    : html`${groups.map((group, i) => html`<details ${i === 0 && "open"}><summary>${allocationTag(allocationFor(group[0]!))} ${group.map((o) => offerName(productById.get(o.product)!, o.unit, o)).join(", ")}</summary>${account(allocationFor(group[0]!), group.some((o) => o.quantity !== null))}</details>`)}`;
  return section(t("allocation.confidence"), html`${body}<p><button type="button" class="small" data-inquire="${s.id}">${icon("mail")}${t("allocation.ask")}</button></p>`, null, "sure-block");
}
