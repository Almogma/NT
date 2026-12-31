/** Where every offer stands on the way from an interest list to goods, and what the store wrote about it. */
import { ALLOCATION_QUESTIONS } from "../allocation";
import type { Opportunity } from "../agent";
import { offerName, stateNow } from "../cards";
import { productById, supplierById } from "../data";
import { formatDate, formatStamp, today } from "../dates";
import { html, type Html } from "../html";
import { formatNumber, t, tn, type Key } from "../i18n";
import type { AllocationRow } from "../intel";
import { minorToMoney } from "../hotprefs";
import { credibilityOf } from "../credibility";
import { flag, productLabel } from "../labels";
import { balance, deals } from "../mine";
import { formatMoney, showPrice } from "../money";
import { research } from "../research";
import { readingOf } from "../shelves";
import { stockOf } from "../stock";
import { empty, firstOf, header, link, outside, params as current, section, segments, select, waiting, type View } from "../view";
import { opportunityName } from "./oppcard";

/** From the surest to the least. */
const STAGES = ["released", "guaranteed", "supplier_confirmed", "deposit_reservation", "preorder", "registration_of_interest", "announced", "lapsed", "sold_out"] as const;
const SHOWN = 20;
/** What the owner asked of a store and has not received yet. */
const waitingFor = () => deals.filter((d) => ["allocation_requested", "ready_for_review", "ordered", "allocation_confirmed", "deposit_paid", "fully_paid"].includes(d.stage));

/** An offer that was open too long ago stands apart, whatever its file still says. */
const stageOf = ({ a, item }: { a: AllocationRow; item: Opportunity }): (typeof STAGES)[number] => (stockOf(readingOf(item)) === "lapsed" ? "lapsed" : a.status);

function row(a: AllocationRow, item: Opportunity): Html {
  const store = supplierById.get(item.supplier ?? "");
  const price = minorToMoney(item.price_minor, item.currency);
  const deposit = minorToMoney(item.deposit_minor, item.deposit_currency);
  const said = ALLOCATION_QUESTIONS.filter((q) => a[q]);
  return html`<li class="card alloc-row"><div class="card-body">
    <h3>${store ? html`<a href="#/suppliers?id=${store.id}">${store.name}</a>` : html`<bdi>${item.supplier_name}</bdi>`} ${flag(item.country)}</h3>
    <p>${outside(item.url, opportunityName(item))}</p>
    <p class="tags">${stateNow(readingOf(item))}</p>
    <dl class="facts tight">
      <div><dt>${t(item.price_kind === "deposit" ? "alloc.price.deposit" : "alloc.price.full")}</dt><dd>${price ? showPrice(price) : t("price.none")}</dd></div>
      ${deposit && html`<div><dt>${t("alloc.deposit")}</dt><dd>${showPrice(deposit)}</dd></div>`}
      ${said.map((q) => html`<div><dt>${t(`allocation.question.${q}`)}</dt><dd>${t(`allocation.answer.${q}.${a[q]}` as Key)}</dd></div>`)}
      <div><dt>${t("allocation.confidence")}</dt><dd>${a.confidence === undefined ? t("allocation.level.unknown") : t("allocation.of", { n: formatNumber(a.confidence) })}</dd></div>
      <div><dt>${t("alloc.abroad")}</dt><dd>${t(`ship.${item.ships_to_israel}`)}</dd></div>
      ${a.release && html`<div><dt>${t(a.release <= today() ? "alloc.released" : "alloc.release")}</dt><dd>${formatDate(a.release)}</dd></div>`}
    </dl>
    ${!said.length && html`<p class="fine">${t("alloc.unread")}</p>`}
    <p class="fine">${outside(a.url, t("event.source"), "source")} <time datetime="${a.at}">${formatStamp(a.at)}</time>${a.proof && html` ${outside(a.proof, t("alloc.terms"), "source")}`}</p>
  </div></li>`;
}

function mine(): Html {
  const all = waitingFor();
  if (!all.length) return html`<p class="quiet">${t("alloc.mine.none")}</p>`;
  return html`<ul class="claims">${all.map((d) => {
    const { due } = balance(d);
    return html`<li><a href="#/crm?id=${d.id}">${d.supplierName}</a>, ${offerName(productById.get(d.product)!, d.unit)}. ${t("alloc.mine.asked")}: <b>${d.quantity === null ? t("unknown") : formatNumber(d.quantity)}</b>. ${t("alloc.mine.confirmed")}: <b>${d.allocated === null ? t("unknown") : formatNumber(d.allocated)}</b>${due !== null && due > 0 && html`. ${t("alloc.paylater")}: <b>${formatMoney(due, d.currency)}</b>`}</li>`;
  })}</ul>`;
}

export const allocationsView: View = {
  render(params) {
    const top = header(t("nav.allocations"), t("alloc.lead"));
    const file = research.intel;
    const own = section(t("alloc.mine"), mine(), { text: t("nav.crm"), hash: "#/crm" }, "open-block");
    if (!file) return html`${top}${!research.loaded ? waiting(t("agent.loading"), 4) : empty(t(research.failed ? "agent.failed" : "agent.none"))}${own}`;
    const items = new Map((research.opportunities?.items ?? []).map((i) => [i.id, i]));
    const known = file.allocations.flatMap((a) => (items.has(a.offer) ? [{ a, item: items.get(a.offer)! }] : []));
    const sold = [...new Set(known.map((x) => x.item.product))].filter((id) => productById.has(id));
    const product = sold.find((id) => id === params.get("product"));
    const all = known.filter((x) => !product || x.item.product === product);
    const of = (stage: string) => all.filter((x) => stageOf(x) === stage);
    const stages = STAGES.filter((s) => of(s).length);
    const stage = STAGES.find((s) => s === params.get("stage")) ?? stages[0];
    // Stores with a score stand first, then the surer supply.
    const score = (i: Opportunity): number => (i.supplier ? (credibilityOf(i.supplier).score ?? -1) : -1);
    const rows = stage ? of(stage).toSorted((x, y) => score(y.item) - score(x.item) || (y.a.confidence ?? -1) - (x.a.confidence ?? -1)) : [];
    return html`${top}
      <form class="filters" data-filters data-plain>${stage && html`<input type="hidden" name="stage" value="${stage}" />`}${select(t("filter.product"), "product", [["", t("filter.all")], ...sold.map((id): [string, string] => [id, productLabel(productById.get(id)!)])], current())}</form>
      ${segments(t("alloc.status"), stages.map((s) => ({ text: `${t(`alloc.status.${s}`)} ${formatNumber(of(s).length)}`, hash: link("allocations", params, { stage: s }), on: s === stage })))}
      ${stage && html`<p class="note">${t(`alloc.status.${stage}.what`)}</p>`}
      <h2 class="sr">${t("supplier.listings")}</h2>
      ${rows.length ? firstOf(rows, SHOWN, (some) => html`<ul class="alloc-list">${some.map((x) => row(x.a, x.item))}</ul>`, (n) => tn("alloc.more", n)) : html`<p class="quiet">${t("alloc.none")}</p>`}
      ${own}`;
  },
};
