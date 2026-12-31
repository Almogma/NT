/** Up to four stores side by side. */
import { accountOf } from "../accounts";
import { offerName, place } from "../cards";
import { supplierById, type Supplier } from "../data";
import { formatStamp } from "../dates";
import { factsOf, type Facts } from "../explorer";
import { html, type Html } from "../html";
import { formatNumber, list, own, t, term, tn } from "../i18n";
import { icon } from "../icons";
import { flag, kindName, language, state, supplierStatus, yesNo } from "../labels";
import { gapText, sumText } from "../doors";
import { showPrice } from "../money";
import { offerPremium, premiumBadge } from "../premiums";
import { takesPaypal } from "../stores";
import { empty, header, link } from "../view";
import { allocationTags } from "./allocation";
import { netherlands, originLine, routeOf, statusPill } from "./delivery";
import { credibilityBadge } from "./report";
import { editionsOf, reviewFigure, stockPill } from "./storecard";

export const MOST = 4;
export const picked = (params: URLSearchParams): string[] => (params.get("compare") ?? "").split(",").filter((id) => supplierById.has(id)).slice(-MOST);
const without = (params: URLSearchParams, id: string): string => {
  const left = picked(params).filter((x) => x !== id);
  return link("suppliers", params, { compare: left.join(","), ...(left.length ? {} : { view: "", diff: "" }) });
};

const none = (): Html => html`<span class="muted">${t("unknown")}</span>`;
const maybe = (x: Html | string | null | false | undefined): Html => (x ? html`${x}` : none());
type Row = [label: () => string, cell: (f: Facts) => Html];
const refund = (s: Supplier) => s.terms.filter((x) => x.topic === "refund" || x.topic === "cancellation");

const ROWS: Record<"where" | "trust" | "goods" | "money", Row[]> = {
  where: [
    [() => t("loc.business"), (f) => html`${flag(f.s.country)} ${place(f.s)}`],
    [() => t("loc.origin"), (f) => originLine(f.s)],
    [() => t("place.israel"), (f) => statusPill(f.to.israel)],
    [() => t("place.usa"), (f) => statusPill(f.to.usa)],
    [() => t("place.europe"), (f) => html`${statusPill(f.to.europe)} ${netherlands(f.to.europe)}`],
    [() => t("place.shipmycards"), (f) => statusPill(f.to.shipmycards)],
    [() => t("route.title"), (f) => html`${t(`route.${routeOf(f, "israel").kind}`)}`],
    [() => t("reach.cost"), (f) => maybe(f.to.israel.cost && own(f.to.israel.cost))],
    [() => t("reach.time"), (f) => maybe(f.to.israel.deliveryTime && own(f.to.israel.deliveryTime))],
  ],
  trust: [
    [() => t("cred.title"), (f) => html`<a class="cred-link" href="#/suppliers?report=${f.s.id}">${credibilityBadge(f.trust)}</a>`],
    [() => t("cred.coverage"), (f) => html`${t("cred.coverage.value", { n: f.trust.coverage })}`],
    [() => t("filter.rating"), reviewFigure],
    [() => t("csv.status"), (f) => supplierStatus(f.s.status)],
    [() => t("allocation.confidence"), (f) => allocationTags(f.s)],
    [() => t("supplier.risks"), (f) => html`${f.s.risks.length ? list(f.s.risks.map(own)) : "–"}`],
    [() => t("col.checked"), (f) => maybe(f.checked && formatStamp(f.checked))],
  ],
  goods: [
    [() => t("filter.type"), (f) => html`${kindName(f.s.kind)}`],
    [() => t("stock.label"), (f) => stockPill(f.stock)],
    [() => t("versus.listed"), (f) => html`${f.leads.length ? tn("product.listings", f.leads.length) : t("card.stores.none")}`],
    [() => t("col.languages"), (f) => maybe(editionsOf(f).length > 0 && html`${editionsOf(f).map((l) => language(l))}`)],
    [() => t("facet.sells.preorder"), (f) => html`${formatNumber(f.open.filter((l) => l.offer.state === "preorder").length)}`],
    [() => t("supplier.cases"), (f) => html`${yesNo(f.s.sells_cases)}`],
    [() => t("supplier.wholesale"), (f) => html`${yesNo(f.s.wholesale)}`],
  ],
  money: [
    [() => t("supplier.listings"), (f) => maybe(f.leads.length > 0 && html`${f.leads.map(({ offer: o, product }) => html`<span class="versus-line">${offerName(product, o.unit, o)}: ${state(o.state)} <b>${o.price ? showPrice(o.price) : t("price.none")}</b> ${o.price && premiumBadge(offerPremium(o))}</span>`)}`)],
    [() => t("fact.landed"), (f) => maybe(f.landed && html`${sumText(f.landed)}${gapText(f.landed) && html`<small class="block muted">${gapText(f.landed)}</small>`}`)],
    [() => t("supplier.payment"), (f) => maybe(f.s.payments.map((p) => term("pay", p.method)).join(", "))],
    [() => t("supplier.paypal"), (f) => html`${yesNo(takesPaypal(f.s))}`],
    [() => t("accounts.title"), (f) => html`${t(`accounts.buy.${accountOf(f.s.id)?.to_buy ?? "unknown"}`)}`],
    [() => t("term.refund"), (f) => maybe(refund(f.s).length > 0 && html`${refund(f.s).map((x) => html`<span class="block">${own(x)}</span>`)}`)],
  ],
};

export function versus(params: URLSearchParams): Html {
  const stores = picked(params).map((id) => factsOf(supplierById.get(id)!));
  const only = params.has("diff");
  const back = link("suppliers", params, { view: "", diff: "" });
  const head = html`<a class="back" href="${back}">${t("versus.back")}</a>${header(t("suppliers.compare.title"), t("versus.lead"))}`;
  if (stores.length < 2) return html`${head}${empty(t("versus.one"), { text: t("versus.back"), hash: back }, "scale")}`;
  const groups = (Object.keys(ROWS) as (keyof typeof ROWS)[]).map((key) => {
    const rows = ROWS[key].map(([label, cell]) => {
      const cells = stores.map(cell);
      return { label: label(), cells, differs: new Set(cells.map((c) => String(c).replace(/#\/suppliers\?report=[\w-]+/g, ""))).size > 1 };
    }).filter((r) => r.differs || !only);
    return { key, rows };
  }).filter((g) => g.rows.length);
  return html`${head}
    <p class="link-row"><a class="button ${only && "primary"}" ${only && "aria-current=true"} href="${link("suppliers", params, { diff: only ? "" : "1" })}">${icon(only ? "check" : "filter")}${t("versus.diff")}</a></p>
    ${!groups.length ? html`<p class="quiet">${t("versus.same")}</p>` : html`<div class="table-wrap versus-wrap" tabindex="0" role="region" aria-label="${t("suppliers.compare.title")}"><table class="versus versus-stores">
      <thead><tr><td></td>${stores.map(({ s }) => html`<th scope="col"><a href="#/suppliers?id=${s.id}">${s.name}</a><a class="button small icon-only" href="${without(params, s.id)}" aria-label="${t("versus.remove", { name: s.name })}" title="${t("versus.remove", { name: s.name })}">${icon("cross")}</a></th>`)}</tr></thead>
      ${groups.map((g) => html`<tbody><tr class="versus-group"><th scope="colgroup" colspan="${stores.length + 1}">${t(`versus.${g.key}`)}</th></tr>
        ${g.rows.map((r) => html`<tr class="${r.differs && "differs"}"><th scope="row">${r.label}</th>${r.cells.map((c) => html`<td>${c}</td>`)}</tr>`)}</tbody>`)}
    </table></div>`}`;
}

/** Stays at the foot of the list while stores are being chosen. */
export function tray(params: URLSearchParams): Html | false {
  const chosen = picked(params);
  return chosen.length > 0 && html`<aside class="tray" aria-label="${t("versus.tray")}">
    <ul>${chosen.map((id) => { const { name } = supplierById.get(id)!; return html`<li><bdi>${name}</bdi><a href="${without(params, id)}" aria-label="${t("versus.remove", { name })}">${icon("cross")}</a></li>`; })}</ul>
    ${chosen.length > 1 ? html`<a class="button small primary" href="${link("suppliers", params, { view: "compare" })}">${icon("scale")}${t("versus.see")}</a>` : html`<span class="muted">${t("versus.one")}</span>`}
    <a class="tray-clear" href="${link("suppliers", params, { compare: "" })}">${t("do.clear")}</a></aside>`;
}
