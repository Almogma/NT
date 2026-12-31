import { offerTitle } from "../cards";
import { offers, productById, products, supplierById, suppliers, unitsOf as unitsIn } from "../data";
import { allocationFor, allocationTag } from "./allocation";
import { evidenceBox } from "./evidence";
import { formatDate, formatStamp, relativeDays, today } from "../dates";
import { html, type Html } from "../html";
import { formatNumber, t, tn } from "../i18n";
import { sumsOf } from "../insights";
import { icon } from "../icons";
import { flag, kindName, language, languageName } from "../labels";
import { balance, deals, newDeal, putDeal, REFUND_FOR, removeDeal, STAGES, type Deal, type Stage } from "../mine";
import { CURRENCIES, formatMoney } from "../money";
import { PRIVATE_PAGE } from "../privatepage";
import { openSheet } from "../sheet";
import { download, empty, header, kept, link, options, outside, params as current, rerender, tabs, toast, toCsv, type View } from "../view";

const productOf = (d: Deal) => productById.get(d.product) ?? products[0]!;
const amount = (value: number | null, d: Deal): string => (value === null ? "–" : formatMoney(value, d.currency));
const unitsOf = (productId: string): string[] => unitsIn(productById.get(productId)!);
const nextStage = (stage: Stage): Stage | undefined => STAGES[STAGES.indexOf(stage) + 1];

const reminder = (d: Deal): Html | null =>
  d.followUpOn && d.stage !== "delivered" ? html`<span class="tag ${d.followUpOn <= today() && "urgent"}">${icon("bell")}${t("crm.reminder", { when: relativeDays(today(), d.followUpOn) })}</span>` : null;

function card(d: Deal): Html {
  const { total, due } = balance(d);
  const next = nextStage(d.stage);
  const product = productOf(d);
  return html`<li class="deal">
    <a class="deal-name" href="${link("crm", current(), { id: d.id })}">${flag(supplierById.get(d.supplier ?? "")?.country ?? null)} ${d.supplierName}</a>
    <p>${d.quantity !== null && `${formatNumber(d.quantity)} × `}${offerTitle(product, d.unit)} ${language(product.language)}</p>
    ${d.allocated !== null && d.quantity !== null && d.quantity > 0 && html`<p class="muted small-text">${t("crm.allocated")}: ${formatNumber(d.allocated)} / ${formatNumber(d.quantity)}</p><span class="meter" aria-hidden="true"><i style="width:${Math.min(100, Math.round((100 * d.allocated) / d.quantity))}%"></i></span>`}
    ${d.allocated !== null && d.quantity !== null && d.allocated < d.quantity && html`<p class="warn">${t("crm.short", { got: formatNumber(d.allocated), asked: formatNumber(d.quantity) })}</p>`}
    ${total !== null && html`<p class="muted">${t("crm.total")} ${amount(total, d)}${due !== null && due > 0 && html`, ${t("crm.due")} <b>${amount(due, d)}</b>`}</p>`}
    <div class="deal-foot">${reminder(d)}${next && html`<button type="button" class="small" data-advance="${d.id}" aria-label="${t("crm.stage.next", { name: d.supplierName, stage: t(`stage.${next}`) })}">${t(`stage.${next}`)}<span class="arrow"></span></button>`}</div>
  </li>`;
}

const board = (): Html => html`<div class="board" tabindex="0" role="region" aria-label="${t("crm.tab.board")}">${STAGES.map((stage) => {
  const here = deals.filter((d) => d.stage === stage);
  return html`<section class="lane ${!here.length && "lane-empty"}"><h2>${t(`stage.${stage}`)} <span class="tab-count">${here.length}</span></h2><ul>${here.map(card)}</ul></section>`;
})}</div>`;

const table = (): Html => html`<div class="table-wrap" tabindex="0" role="region" aria-label="${t("crm.tab.table")}"><table>
  <thead><tr><th>${t("crm.supplier")}</th><th>${t("filter.product")}</th><th>${t("crm.stage")}</th><th class="num">${t("crm.quantity")}</th><th class="num">${t("crm.allocated")}</th><th class="num">${t("crm.total")}</th><th class="num">${t("crm.paid.sum")}</th><th class="num">${t("crm.due")}</th><th>${t("crm.followup")}</th></tr></thead>
  <tbody>${deals.map((d) => {
    const b = balance(d);
    return html`<tr><td><a href="${link("crm", current(), { id: d.id })}">${d.supplierName}</a></td><td>${offerTitle(productOf(d), d.unit)} ${language(productOf(d).language)}</td><td>${t(`stage.${d.stage}`)}</td><td class="num">${d.quantity ?? "–"}</td><td class="num">${d.allocated ?? "–"}</td><td class="num">${amount(b.total, d)}</td><td class="num">${amount(b.paid, d)}</td><td class="num">${b.due !== null && b.due < 0 ? html`${t("crm.over")} ${amount(-b.due, d)}` : amount(b.due, d)}</td><td>${d.followUpOn ? formatDate(d.followUpOn) : "–"}</td></tr>`;
  })}</tbody>
</table></div>`;

/** Amounts in different currencies are never added together. */
function sums(): Html | null {
  const open = deals.filter((d) => d.stage !== "delivered");
  if (!open.length) return null;
  const rows = sumsOf(open);
  const unpriced = open.filter((d) => balance(d).total === null).length;
  const cells = (key: "total" | "paid" | "due" | "over") => rows.filter((r) => r[key] !== 0).map((r) => formatMoney(r[key], r.currency)).join(" + ");
  return html`<div class="stats">
    ${([["crm.total", "total"], ["crm.paid.sum", "paid"], ["crm.due", "due"], ["crm.over", "over"]] as const).filter(([, key]) => key !== "over" || cells(key)).map(([label, key]) => html`<div class="stat"><span>${t(label)}</span><strong class="long">${cells(key) || "–"}</strong>${unpriced > 0 && (key === "total" || key === "due") && html`<small>${tn("crm.unpriced", unpriced)}</small>`}</div>`)}
  </div>`;
}

function edit(deal: Deal, isNew: boolean): void {
  const number = (name: keyof Deal, label: string, step = "1") =>
    html`<label>${label}<input type="number" inputmode="decimal" min="0" step="${step}" name="${name}" value="${deal[name] as number | null}" /></label>`;
  const log = () => html`${deal.log.toReversed().map((l) => html`<li><time>${formatStamp(l.at)}</time><p>${l.text}</p></li>`)}`;
  const totals = () => {
    const b = balance(deal);
    return html`<div><dt>${t("crm.total")}</dt><dd>${amount(b.total, deal)}</dd></div><div><dt>${t("crm.paid.sum")}</dt><dd>${amount(b.paid, deal)}</dd></div><div><dt>${t(b.due !== null && b.due < 0 ? "crm.over" : "crm.due")}</dt><dd>${amount(b.due && Math.abs(b.due), deal)}</dd></div>`;
  };
  const plan = () => html`${deal.payments.map((p) => html`<li>
    <label>${t("crm.plan.due")}<input type="date" data-pay="${p.id}" data-part="due" value="${p.due}" /></label>
    <label>${t("crm.plan.amount")}<input type="number" inputmode="decimal" min="0" step="0.01" data-pay="${p.id}" data-part="amount" value="${p.amount}" /></label>
    <label class="check"><input type="checkbox" data-pay="${p.id}" data-part="paid" ${p.paid && "checked"} />${t("crm.plan.done")}</label>
    <button type="button" class="icon-only" data-unpay="${p.id}" aria-label="${t("do.remove")}" title="${t("do.remove")}">${icon("cross")}</button></li>`)}`;
  const planIsOver = () => {
    const { due } = balance(deal);
    const ahead = deal.payments.reduce((sum, p) => sum + (p.paid ? 0 : (p.amount ?? 0)), 0);
    return due !== null && ahead > Math.max(due, 0) + 0.005;
  };
  const recount = () => {
    sheet.querySelector("[data-totals]")!.innerHTML = String(totals());
    sheet.querySelector<HTMLElement>("[data-over]")!.hidden = !planIsOver();
  };
  const sheet = openSheet(isNew ? t("crm.new") : deal.supplierName, html`<form class="stack">
    <div class="fields">
      <label>${t("crm.supplier")}<select name="supplier">${options([["", t("crm.supplier.other")], ...suppliers.toSorted((a, b) => a.name.localeCompare(b.name)).map((s): [string, string] => [s.id, s.name])], deal.supplier ?? "")}</select></label>
      <label data-other ${deal.supplier && "hidden"}>${t("crm.supplier.name")}<input name="supplierName" value="${deal.supplierName}" maxlength="120" /></label>
      <label>${t("crm.stage")}<select name="stage">${options(STAGES.map((s): [string, string] => [s, t(`stage.${s}`)]), deal.stage)}</select></label>
      <label>${t("crm.contact")}<input name="contact" value="${deal.contact}" dir="auto" /></label>
      <label>${t("crm.followup")}<input type="date" name="followUpOn" value="${deal.followUpOn}" /></label>
    </div>
    <h3>${t("crm.section.goods")}</h3>
    <div class="fields">
      <label>${t("filter.product")}<select name="product">${options(products.map((p): [string, string] => [p.id, `${p.code ? `${p.code} ` : ""}${p.name}, ${languageName(p.language)}`]), deal.product)}</select></label>
      <label>${t("inquiry.unit")}<select name="unit">${options(unitsOf(deal.product).map((u): [string, string] => [u, kindName(u)]), deal.unit)}</select></label>
      ${number("quantity", t("crm.quantity"))}${number("allocated", t("crm.allocated"))}
    </div>
    <h3>${t("crm.section.money")}</h3>
    <div class="fields">
      ${number("unitPrice", t("crm.price"), "0.01")}
      <label>${t("calc.currency")}<select name="currency">${options(CURRENCIES.map((c): [string, string] => [c, c]), deal.currency)}</select></label>
      ${number("deposit", t("crm.deposit"), "0.01")}${number("paid", t("crm.paid"), "0.01")}${number("refunded", t("crm.refunded"), "0.01")}
      <label>${t("crm.refundfor")}<select name="refundFor">${options([["", t("crm.refundfor.none")], ...REFUND_FOR.map((r): [string, string] => [r, t(`crm.refundfor.${r}`)])], deal.refundFor ?? "")}</select></label>
    </div>
    <dl class="facts big" data-totals>${totals()}</dl>
    <h3>${t("crm.plan")}</h3>
    <p class="muted">${t("crm.plan.help")}</p>
    <ul class="payments" data-plan>${plan()}</ul>
    <p class="warn" data-over ${!planIsOver() && "hidden"}>${t("crm.plan.over")}</p>
    <button type="button" data-add-payment>${icon("plus")}${t("crm.plan.add")}</button>
    <h3>${t("crm.section.delivery")}</h3>
    <div class="fields">
      <label>${t("crm.carrier")}<input name="carrier" value="${deal.carrier}" dir="auto" /></label>
      <label>${t("crm.tracking")}<input name="tracking" value="${deal.tracking}" dir="ltr" /></label>
      <label>${t("crm.arrives")}<input type="date" name="arrivesOn" value="${deal.arrivesOn}" /></label>
    </div>
    ${deal.supplier && !isNew && html`<h3>${t("allocation.confidence")}</h3><p class="tags">${allocationTag(allocationFor({ supplier: deal.supplier, product: deal.product, state: offers.find((o) => o.supplier === deal.supplier && o.product === deal.product)?.state ?? "unknown" }))}<a href="#/suppliers?id=${deal.supplier}">${t("allocation.why")}</a></p>
      ${evidenceBox({ supplier: deal.supplier, product: deal.product, unit: deal.unit })}`}
    <h3>${t("crm.section.log")}</h3>
    <label>${t("crm.log.add")}<textarea name="log" rows="2" dir="auto"></textarea></label>
    <button type="button" data-log>${icon("plus")}${t("crm.log.save")}</button>
    <ul class="log" data-entries>${log()}</ul>
    <div class="actions sticky">
      <button type="button" class="primary" data-save>${t("do.save")}</button>
      <button type="button" data-inquire="${deal.supplier ?? ""}" data-product="${deal.product}">${icon("mail")}${t("do.inquiry")}</button>
      ${!isNew && html`<button type="button" class="danger" data-delete>${t("do.delete")}</button>`}
    </div>
  </form>`);
  const form = sheet.querySelector("form")!;
  const note = form.querySelector<HTMLTextAreaElement>("[name=log]")!;
  const addNote = () => {
    if (!note.value.trim()) return;
    deal.log.push({ at: new Date().toISOString(), text: note.value.trim() });
    note.value = "";
    sheet.querySelector("[data-entries]")!.innerHTML = String(log());
  };
  form.addEventListener("input", (event) => {
    const field = event.target as HTMLInputElement;
    const payment = deal.payments.find((p) => p.id === field.dataset.pay);
    if (payment) {
      const part = field.dataset.part as "due" | "amount" | "paid";
      Object.assign(payment, { [part]: part === "paid" ? field.checked : part === "due" ? field.value : field.value === "" ? null : Math.max(0, Number(field.value)) });
      return recount();
    }
    const name = field.name as keyof Deal | "log";
    if (name === "log" || !name) return;
    const value = name === "refundFor" ? field.value || null : field.type === "number" ? (field.value === "" ? null : Math.max(0, Number(field.value))) : field.value;
    if (name === "supplier") {
      deal.supplier = field.value || null;
      deal.supplierName = supplierById.get(field.value)?.name ?? "";
      form.querySelector<HTMLElement>("[data-other]")!.hidden = Boolean(deal.supplier);
      form.querySelector<HTMLInputElement>("[name=supplierName]")!.value = deal.supplierName;
      form.querySelector<HTMLElement>("[data-inquire]")!.dataset.inquire = field.value;
      return;
    }
    if (name === "stage" && field.value !== deal.stage) deal.log.push({ at: new Date().toISOString(), text: t("crm.log.stage", { stage: t(`stage.${field.value as Stage}`) }) });
    Object.assign(deal, { [name]: value });
    if (name === "product") {
      deal.unit = unitsOf(field.value)[0]!;
      form.querySelector("[name=unit]")!.innerHTML = String(options(unitsOf(field.value).map((u): [string, string] => [u, kindName(u)]), deal.unit));
      form.querySelector<HTMLElement>("[data-inquire]")!.dataset.product = field.value;
    }
    recount();
    sheet.querySelector("[data-entries]")!.innerHTML = String(log());
  });
  sheet.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLElement>("button");
    if (!button) return;
    if ("log" in button.dataset) addNote();
    if ("addPayment" in button.dataset || button.dataset.unpay) {
      if (button.dataset.unpay) deal.payments = deal.payments.filter((p) => p.id !== button.dataset.unpay);
      else deal.payments.push({ id: crypto.randomUUID(), due: "", amount: null, paid: false });
      sheet.querySelector("[data-plan]")!.innerHTML = String(plan());
      recount();
    }
    if ("save" in button.dataset) {
      addNote();
      if (!deal.supplierName.trim()) return toast(t("crm.name.needed"));
      kept(putDeal(deal), "crm.saved");
      sheet.close();
    }
    if ("delete" in button.dataset) {
      const old = structuredClone(deals.find((d) => d.id === deal.id)!);
      kept(removeDeal(deal.id));
      sheet.close();
      toast(t("crm.deleted"), { label: t("do.undo"), run: () => { putDeal(old); rerender(); } });
    }
  });
  sheet.addEventListener("close", () => {
    const next = link("crm", current(), { id: "", new: "", supplier: "", offer: "" });
    if (current().has("id") || current().has("new")) location.hash = next;
  });
}

export const crmView: View = {
  render(params) {
    const view = params.get("view") ?? "";
    return html`
      ${header(t("nav.crm"), t("crm.lead"), html`<a class="button" href="#/orders">${icon("lock")}${t("nav.orders")}</a> <a class="button primary" href="${link("crm", params, { new: "1" })}">${icon("plus")}${t("crm.new")}</a>`)}
      <p class="fine">${t("crm.private")} ${outside(PRIVATE_PAGE, t("crm.private.open"))}</p>
      ${deals.length
        ? html`${sums()}
          ${tabs(t("crm.tabs"), [
            { text: t("crm.tab.board"), hash: link("crm", params, { view: "" }), on: view === "" },
            { text: t("crm.tab.table"), hash: link("crm", params, { view: "table" }), on: view === "table" },
          ])}
          ${view === "table" ? table() : board()}
          <p class="fine">${t("crm.backup")} <a href="#/settings">${t("nav.settings")}</a>. <button type="button" class="small" data-csv>${t("do.export")}</button></p>`
        : empty(t("crm.none"), { text: t("nav.suppliers"), hash: "#/suppliers" }, "note")}
    `;
  },
  mount(root) {
    const params = current();
    const wanted = deals.find((d) => d.id === params.get("id"));
    if (wanted) edit(structuredClone(wanted), false);
    else if (params.has("new")) {
      const supplier = supplierById.get(params.get("supplier") ?? "");
      const offer = supplier && offers.find((o) => o.supplier === supplier.id);
      edit(newDeal({
        supplier: supplier?.id ?? null, supplierName: supplier?.name ?? "", contact: supplier?.contacts[0]?.value ?? "",
        ...(offer && { product: offer.product, unit: offer.unit, unitPrice: offer.price?.amount ?? null, currency: offer.price?.currency ?? "EUR" }),
      }), true);
    }
    root.addEventListener("click", (event) => {
      const button = (event.target as Element).closest<HTMLElement>("button");
      const deal = deals.find((d) => d.id === button?.dataset.advance);
      if (deal) {
        deal.stage = nextStage(deal.stage)!;
        deal.log.push({ at: new Date().toISOString(), text: t("crm.log.stage", { stage: t(`stage.${deal.stage}`) }) });
        kept(putDeal(deal));
        rerender();
      } else if (button && "csv" in button.dataset) {
        download("nt-deals.csv", "text/csv", toCsv([
          [t("crm.supplier"), t("filter.product"), t("filter.language"), t("inquiry.unit"), t("crm.stage"), t("crm.quantity"), t("crm.allocated"), t("crm.price"), t("calc.currency"), t("crm.total"), t("crm.paid.sum"), t("crm.due"), t("crm.followup"), t("crm.tracking")],
          ...deals.map((d) => { const b = balance(d); const p = productOf(d); return [d.supplierName, p.code ?? p.name, languageName(p.language), kindName(d.unit), t(`stage.${d.stage}`), d.quantity, d.allocated, d.unitPrice, d.currency, b.total, b.paid, b.due, d.followUpOn, d.tracking]; }),
        ]));
      }
    });
  },
};
