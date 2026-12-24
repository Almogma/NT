/** The collection: what is held, what was sold and how its estimated value moved. */
import { productArt } from "../art";
import { stepLine } from "../charts";
import {
  BASES, CONDITIONS, FORMS, GRADERS, fromDeal, gain, history, holdings, left, newHolding, putHolding, rememberToday, removeHolding, sold, totals, worth,
  type Form, type Holding, type Worth,
} from "../collection";
import { EDITIONS, productById, products, suppliers, supplierById, unitsOf } from "../data";
import { formatDate, today } from "../dates";
import { html, type Html } from "../html";
import { formatNumber, t, term, tn } from "../i18n";
import { icon } from "../icons";
import { kindInText, kindName, language, languageName } from "../labels";
import { deals } from "../mine";
import { convert, CURRENCIES, formatMoney, formatPrice, rates } from "../money";
import { displayCurrency } from "../offers";
import { openSheet } from "../sheet";
import { stage } from "../signs";
import { download, empty, header, kept, layoutOf, link, options, outside, params as current, rerender, resultBar, section, select, tabs, toast, toCsv, type View } from "../view";

const productOf = (h: Holding) => productById.get(h.product) ?? products[0]!;
const about = (amount: number): string => formatMoney(Math.round(amount), displayCurrency());
const gapText = (amount: number): Html => html`<bdi dir="ltr" class="${amount < 0 ? "bad-text" : amount > 0 ? "good-text" : ""}">${amount > 0 ? "+" : ""}${about(amount)}</bdi>`;

export function holdingName(h: Holding): string {
  const product = productOf(h);
  const code = product.code ?? product.name;
  return h.form === "sealed" ? `${code} ${kindInText(h.unit)}` : [h.card, h.number].filter(Boolean).join(", ");
}
const conditionOf = (h: Holding): string => (h.form === "graded" ? [h.grader, h.grade].filter(Boolean).join(" ") : term("condition", h.condition));
const sellerOf = (h: Holding): string => (h.supplier ? (supplierById.get(h.supplier)?.name ?? h.supplierName) : h.supplierName);

const basisText = (w: Worth): string => (w.listings !== null ? tn("col.basis.listings", w.listings) : t(`col.basis.${w.basis}`));
function worthBlock(h: Holding): Html {
  const found = worth(h);
  if (!found) return html`<p class="muted">${t("col.value.unknown")}</p>`;
  const each = convert(found.unit, displayCurrency());
  return html`<div class="card-price"><strong>${each === null ? formatPrice(found.unit) : about(each * Math.max(left(h), 1))}</strong>${left(h) > 1 && each !== null && html`<span>${t("col.value.each", { price: about(each) })}</span>`}</div>
    <p class="basis basis-${found.basis}">${found.url ? outside(found.url, basisText(found)) : basisText(found)}, ${formatDate(found.on)}</p>`;
}

function card(h: Holding): Html {
  const product = productOf(h);
  const held = left(h);
  const seller = sellerOf(h);
  return html`<li class="holding card ${!held && "gone"}">
    ${stage(h.language, html`<span class="lead-art">${productArt(product, h.form === "sealed" ? h.unit : h.form)}</span>`, { start: language(h.language), end: html`<span class="count-badge">× ${formatNumber(held)}</span>` })}
    <div class="card-body">
      <p class="tags"><span class="tag">${conditionOf(h)}</span>${h.promo && html`<span class="tag strong">${t("col.promo")}</span>`}${!held && html`<span class="tag">${t("col.sold.out")}</span>`}</p>
      <h3 class="card-title"><a href="${link("collection", current(), { id: h.id })}">${holdingName(h)}</a>${h.form !== "sealed" && html`<small class="block muted">${product.code ?? product.name}</small>`}</h3>
      ${worthBlock(h)}
      <dl class="facts tight">
        <div><dt>${t("col.cost")}</dt><dd>${h.cost === null ? t("unknown") : formatMoney(h.cost, h.currency)}</dd></div>
        ${h.boughtOn && html`<div><dt>${t("col.bought")}</dt><dd>${formatDate(h.boughtOn)}</dd></div>`}
        ${seller && html`<div><dt>${t("col.supplier")}</dt><dd>${h.supplier ? html`<a href="#/suppliers?id=${h.supplier}">${seller}</a>` : html`<bdi>${seller}</bdi>`}</dd></div>`}
        ${h.location && html`<div><dt>${t("col.location")}</dt><dd><bdi>${h.location}</bdi></dd></div>`}
      </dl>
    </div></li>`;
}

const table = (all: Holding[]): Html => html`<div class="table-wrap" tabindex="0" role="region" aria-label="${t("nav.collection")}"><table class="price-table">
  <thead><tr><th>${t("filter.product")}</th><th>${t("filter.language")}</th><th>${t("col.condition")}</th><th class="num">${t("col.left")}</th><th class="num">${t("col.cost")}</th><th class="num">${t("col.total.value")}</th><th>${t("col.values.basis")}</th><th>${t("col.location")}</th></tr></thead>
  <tbody>${all.map((h) => {
    const found = worth(h);
    const each = found && convert(found.unit, displayCurrency());
    return html`<tr><td><a href="${link("collection", current(), { id: h.id })}">${holdingName(h)}</a></td><td>${language(h.language)}</td><td>${conditionOf(h)}</td><td class="num" data-label="${t("col.left")}">${t("col.left.of", { n: formatNumber(left(h)), total: formatNumber(h.quantity) })}</td><td class="num" data-label="${t("col.cost")}">${h.cost === null ? "–" : formatMoney(h.cost, h.currency)}</td><td class="num" data-label="${t("col.total.value")}">${each === null ? "–" : about(each * left(h))}</td><td data-label="${t("col.values.basis")}">${found ? basisText(found) : "–"}</td><td data-label="${t("col.location")}"><bdi>${h.location || "–"}</bdi></td></tr>`;
  })}</tbody></table></div>`;

function stats(): Html {
  const sum = totals(holdings, displayCurrency());
  const missing = (n: number) => n > 0 && html`<small>${tn("col.partial", n)}</small>`;
  const gains = holdings.flatMap((h) => h.sales.map((s) => gain(h, s, displayCurrency())));
  const known = gains.filter((x) => x !== null);
  return html`<div class="stats">
    <div class="stat"><span>${t("col.units")}</span><strong>${formatNumber(sum.units)}</strong></div>
    <div class="stat"><span>${t("col.total.cost")}</span><strong class="long">${about(sum.cost)}</strong>${missing(sum.noCost)}</div>
    <div class="stat"><span>${t("col.total.value")}</span><strong class="long">${sum.noValue && !sum.value ? "–" : about(sum.value)}</strong>${missing(sum.noValue)}</div>
    ${sum.comparableCost > 0 && html`<div class="stat"><span>${t("col.total.gap")}</span><strong class="long">${gapText(sum.comparableValue - sum.comparableCost)}</strong>${(sum.noCost > 0 || sum.noValue > 0) && html`<small>${t("col.gap.note")}</small>`}</div>`}
    ${gains.length > 0 && html`<div class="stat"><span>${t("col.total.gain")}</span><strong class="long">${known.length ? gapText(known.reduce((a, b) => a + b, 0)) : "–"}</strong>${missing(gains.length - known.length)}</div>`}
  </div>
  <p class="fine">${rates() ? t("col.today") : t("price.norates")} ${t("col.asking.note")}</p>`;
}

/** Deals that arrived and were not added yet. */
const arrived = () => deals.filter((d) => d.stage === "delivered" && !holdings.some((h) => h.deal === d.id));

function sales(): Html {
  const all = holdings.flatMap((h) => h.sales.map((s) => ({ h, s }))).toSorted((a, b) => b.s.on.localeCompare(a.s.on));
  if (!all.length) return html`<p class="quiet">${t("col.sales.none")}</p>`;
  return html`<div class="table-wrap" tabindex="0" role="region" aria-label="${t("col.sales")}"><table class="price-table">
    <thead><tr><th>${t("col.date")}</th><th>${t("filter.product")}</th><th class="num">${t("col.sales.count")}</th><th class="num">${t("col.sales.each")}</th><th class="num">${t("col.sales.fees")}</th><th class="num">${t("col.sales.income")}</th><th class="num">${t("col.sales.gain")}</th></tr></thead>
    <tbody>${all.map(({ h, s }) => {
      const kept = gain(h, s, displayCurrency());
      return html`<tr><td>${s.on ? formatDate(s.on) : "–"}</td><td><a href="${link("collection", current(), { id: h.id })}">${holdingName(h)}</a></td><td class="num" data-label="${t("col.sales.count")}">${formatNumber(s.quantity)}</td><td class="num" data-label="${t("col.sales.each")}">${formatMoney(s.price, s.currency)}</td><td class="num" data-label="${t("col.sales.fees")}">${s.fees === null ? "–" : formatMoney(s.fees, s.currency)}</td><td class="num" data-label="${t("col.sales.income")}">${formatMoney(s.price * s.quantity - (s.fees ?? 0), s.currency)}</td><td class="num" data-label="${t("col.sales.gain")}">${kept === null ? t("unknown") : gapText(kept)}</td></tr>`;
    })}</tbody></table></div>`;
}

function overTime(): Html {
  const days = history();
  if (days.length < 2) return empty(t("col.history.none"), undefined, "trend");
  return html`<p class="muted">${t("col.history.lead")}</p>${stepLine(days.map((d) => ({ at: d.on, value: d.value })), (v) => formatMoney(v, "ILS"), t("col.tab.value"), { steps: [{ from: null, amount: days.at(-1)!.cost }], label: `${t("col.history.cost")}: ${formatMoney(days.at(-1)!.cost, "ILS")}` })}
    <div class="table-wrap"><table><thead><tr><th>${t("col.date")}</th><th class="num">${t("col.total.value")}</th><th class="num">${t("col.total.cost")}</th></tr></thead><tbody>${days.toReversed().slice(0, 60).map((d) => html`<tr><td>${formatDate(d.on)}</td><td class="num">${formatMoney(d.value, "ILS")}</td><td class="num">${formatMoney(d.cost, "ILS")}</td></tr>`)}</tbody></table></div>`;
}

function edit(h: Holding, isNew: boolean): void {
  const money = (name: string, label: string, value: number | null) => html`<label>${label}<input type="number" inputmode="decimal" min="0" step="0.01" name="${name}" value="${value}" /></label>`;
  const currencies = (name: string, value: string) => html`<label>${t("calc.currency")}<select name="${name}">${options(CURRENCIES.map((c): [string, string] => [c, c]), value)}</select></label>`;
  const conditions = (form: Form): [string, string][] => CONDITIONS[form].map((c) => [c, term("condition", c)]);
  const units = (): [string, string][] => unitsOf(productOf(h)).map((u) => [u, kindName(u)]);
  const valueRows = () => html`${h.values.toSorted((a, b) => b.on.localeCompare(a.on)).map((v) => html`<li><span><b>${formatMoney(v.amount, v.currency)}</b> <small class="basis-${v.basis}">${t(`col.basis.${v.basis}`)}</small></span><time>${formatDate(v.on)}</time>${v.url && outside(v.url, icon("link"), "icon-only")}<button type="button" class="icon-only" data-unvalue="${v.id}" aria-label="${t("do.remove")}">${icon("cross")}</button></li>`)}`;
  const saleRows = () => html`${h.sales.map((s) => html`<li><span><b>${formatNumber(s.quantity)} × ${formatMoney(s.price, s.currency)}</b>${s.fees !== null && html` <small>${t("col.sales.fees")}: ${formatMoney(s.fees, s.currency)}</small>`}</span><time>${s.on && formatDate(s.on)}</time><button type="button" class="icon-only" data-unsell="${s.id}" aria-label="${t("do.remove")}">${icon("cross")}</button></li>`)}`;
  const sheet = openSheet(isNew ? t("col.new") : holdingName(h), html`<form class="stack">
    <div class="fields">
      <label>${t("col.form")}<select name="form">${options(FORMS.map((f): [string, string] => [f, t(`col.form.${f}`)]), h.form)}</select></label>
      <label><span data-as="sealed">${t("filter.product")}</span><span data-as="single graded">${t("col.set")}</span><select name="product">${options(products.map((p): [string, string] => [p.id, `${p.code ? `${p.code} ` : ""}${p.name}, ${languageName(p.language)}`]), h.product)}</select></label>
      <label data-as="sealed">${t("inquiry.unit")}<select name="unit">${options(units(), h.unit)}</select></label>
      <label data-as="single graded">${t("col.card")}<input name="card" value="${h.card}" maxlength="120" dir="auto" /></label>
      <label data-as="single graded">${t("col.number")}<input name="number" value="${h.number}" maxlength="40" dir="ltr" /></label>
      <label data-as="sealed single">${t("col.condition")}<select name="condition">${options(conditions(h.form), h.condition)}</select></label>
      <label data-as="graded">${t("col.grader")}<select name="grader">${options(GRADERS.map((g): [string, string] => [g, g]), h.grader)}</select></label>
      <label data-as="graded">${t("col.grade")}<input name="grade" value="${h.grade}" maxlength="10" dir="ltr" /></label>
      <label data-as="graded">${t("col.cert")}<input name="cert" value="${h.cert}" maxlength="40" dir="ltr" /></label>
      <label class="check" data-as="single graded"><input type="checkbox" name="promo" ${h.promo && "checked"} />${t("col.promo")}</label>
    </div>
    <div class="fields">
      <label>${t("col.quantity")}<input type="number" inputmode="numeric" min="1" step="1" name="quantity" value="${h.quantity}" /></label>
      ${money("cost", t("col.cost"), h.cost)}${currencies("currency", h.currency)}
      <label>${t("col.bought")}<input type="date" name="boughtOn" value="${h.boughtOn}" /></label>
      <label>${t("col.supplier")}<select name="supplier">${options([["", t("crm.supplier.other")], ...suppliers.toSorted((a, b) => a.name.localeCompare(b.name)).map((s): [string, string] => [s.id, s.name])], h.supplier ?? "")}</select></label>
      <label data-other ${h.supplier && "hidden"}>${t("crm.supplier.name")}<input name="supplierName" value="${h.supplierName}" maxlength="120" dir="auto" /></label>
      <label>${t("col.location")}<input name="location" value="${h.location}" maxlength="80" dir="auto" /></label>
    </div>
    <label>${t("col.note")}<textarea name="note" rows="2" dir="auto">${h.note}</textarea></label>
    <h3>${t("col.values")}</h3>
    <p class="muted">${t("col.values.help")} ${t("col.asking.note")}</p>
    <ul class="lines" data-values>${valueRows()}</ul>
    <div class="fields adder" data-adder="value">
      ${money("v.amount", t("col.sales.each"), null)}${currencies("v.currency", h.currency)}
      <label>${t("col.values.basis")}<select name="v.basis">${options(BASES.map((b): [string, string] => [b, t(`col.basis.${b}`)]), "sold")}</select></label>
      <label>${t("col.date")}<input type="date" name="v.on" value="${today()}" /></label>
      <label>${t("col.values.url")}<input type="url" name="v.url" dir="ltr" placeholder="https://" /></label>
      <button type="button" data-add-value>${icon("plus")}${t("col.values.add")}</button></div>
    <h3>${t("col.sales")}</h3>
    <ul class="lines" data-sales>${saleRows()}</ul>
    <p class="warn" data-over ${sold(h) <= h.quantity && "hidden"}>${t("col.sales.over")}</p>
    <div class="fields adder" data-adder="sale">
      <label>${t("col.sales.count")}<input type="number" inputmode="numeric" min="1" step="1" name="s.quantity" value="1" /></label>
      ${money("s.price", t("col.sales.each"), null)}${currencies("s.currency", h.currency)}${money("s.fees", t("col.sales.fees"), null)}
      <label>${t("col.date")}<input type="date" name="s.on" value="${today()}" /></label>
      <button type="button" data-add-sale>${icon("plus")}${t("col.sales.add")}</button></div>
    <div class="actions sticky"><button type="button" class="primary" data-save>${t("do.save")}</button>${!isNew && html`<button type="button" class="danger" data-delete>${t("do.delete")}</button>`}</div>
  </form>`);
  const form = sheet.querySelector("form")!;
  const field = <T extends HTMLInputElement | HTMLSelectElement>(name: string): T => form.elements.namedItem(name) as T;
  const numberIn = (name: string): number | null => { const value = field<HTMLInputElement>(name).value; return value === "" ? null : Math.max(0, Number(value)); };
  const fit = () => {
    for (const part of form.querySelectorAll<HTMLElement>("[data-as]")) part.hidden = !part.dataset.as!.split(" ").includes(h.form);
  };
  const redraw = () => {
    form.querySelector("[data-values]")!.innerHTML = String(valueRows());
    form.querySelector("[data-sales]")!.innerHTML = String(saleRows());
    form.querySelector<HTMLElement>("[data-over]")!.hidden = sold(h) <= h.quantity;
  };
  fit();
  form.addEventListener("input", (event) => {
    const { name, value, type, checked } = event.target as HTMLInputElement;
    if (!name || name.includes(".")) return;
    if (name === "form") {
      h.form = value as Form;
      h.condition = CONDITIONS[h.form][0] ?? "";
      field("condition").innerHTML = String(options(conditions(h.form), h.condition));
      return fit();
    }
    if (name === "supplier") {
      h.supplier = value || null;
      h.supplierName = supplierById.get(value)?.name ?? "";
      form.querySelector<HTMLElement>("[data-other]")!.hidden = Boolean(value);
      field<HTMLInputElement>("supplierName").value = h.supplierName;
      return;
    }
    Object.assign(h, { [name]: type === "checkbox" ? checked : type === "number" ? (value === "" ? (name === "quantity" ? 1 : null) : Math.max(name === "quantity" ? 1 : 0, Number(value))) : value });
    if (name === "product") {
      h.language = productOf(h).language;
      h.unit = units()[0]![0];
      field("unit").innerHTML = String(options(units(), h.unit));
    }
    if (name === "quantity") redraw();
  });
  const addValue = () => {
    const amount = numberIn("v.amount");
    const url = field<HTMLInputElement>("v.url");
    if (!amount || !url.reportValidity()) return;
    h.values.push({ id: crypto.randomUUID(), on: field("v.on").value || today(), amount, currency: field("v.currency").value, basis: field("v.basis").value as Worth["basis"], url: /^https?:/.test(url.value) ? url.value : "" });
    field("v.amount").value = url.value = "";
    redraw();
  };
  const addSale = () => {
    const price = numberIn("s.price");
    if (price === null) return;
    h.sales.push({ id: crypto.randomUUID(), on: field("s.on").value, quantity: Math.max(1, Math.round(numberIn("s.quantity") ?? 1)), price, currency: field("s.currency").value, fees: numberIn("s.fees"), note: "" });
    field("s.price").value = field("s.fees").value = "";
    redraw();
  };
  sheet.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLElement>("button");
    if (!button) return;
    const data = button.dataset;
    if ("addValue" in data) addValue();
    if ("addSale" in data) addSale();
    if (data.unvalue || data.unsell) {
      h.values = h.values.filter((v) => v.id !== data.unvalue);
      h.sales = h.sales.filter((s) => s.id !== data.unsell);
      redraw();
    }
    if ("save" in data) {
      if (h.form !== "sealed" && !h.card.trim()) return toast(t("col.card.needed"));
      // A price typed in and not added yet is not lost.
      addValue();
      addSale();
      kept(putHolding(h), "col.saved");
      sheet.close();
    }
    if ("delete" in data) {
      const old = structuredClone(holdings.find((x) => x.id === h.id)!);
      kept(removeHolding(h.id));
      sheet.close();
      toast(t("col.deleted"), { label: t("do.undo"), run: () => { putHolding(old); rerender(); } });
    }
  });
  sheet.addEventListener("close", () => {
    const now = current();
    if (["id", "new", "deal"].some((k) => now.has(k))) location.hash = link("collection", now, { id: "", new: "", deal: "" });
  });
}

const exportCsv = (): void => download(`nt-collection-${today()}.csv`, "text/csv", toCsv([
  [t("col.form"), t("filter.product"), t("filter.language"), t("inquiry.unit"), t("col.card"), t("col.number"), t("col.promo"), t("col.condition"), t("col.grader"), t("col.grade"), t("col.cert"), t("col.quantity"), t("col.left"), t("col.cost"), t("calc.currency"), t("col.bought"), t("col.supplier"), t("col.location"), t("col.value.one"), t("calc.currency"), t("col.values.basis"), t("col.date"), t("col.sales.count"), t("col.sales.income"), t("col.note")],
  ...holdings.map((h) => {
    const p = productOf(h);
    const w = worth(h);
    const graded = h.form === "graded";
    return [t(`col.form.${h.form}`), p.code ?? p.name, languageName(h.language), h.form === "sealed" ? kindName(h.unit) : "", h.card, h.number, h.promo ? t("yes") : "", graded ? "" : term("condition", h.condition), graded ? h.grader : "", graded ? h.grade : "", graded ? h.cert : "", h.quantity, left(h), h.cost, h.currency, h.boughtOn, sellerOf(h), h.location,
      w && Math.round(w.unit.amount * 100) / 100, w?.unit.currency ?? "", w ? basisText(w) : "", w?.on ?? "", sold(h), h.sales.map((s) => formatMoney(s.price * s.quantity - (s.fees ?? 0), s.currency)).join(" + "), h.note];
  }),
]));

export const collectionView: View = {
  render(params) {
    rememberToday();
    const tab = params.get("view") ?? "";
    const waiting = arrived();
    const [form, lang, place, sort, text] = ["form", "language", "location", "sort", "q"].map((k) => params.get(k) ?? "");
    const shown = holdings.filter((h) => (params.has("sold") || left(h) > 0) && (!form || h.form === form) && (!lang || h.language === lang) && (!place || h.location === place)
      && (!text || `${holdingName(h)} ${productOf(h).name} ${sellerOf(h)} ${h.note} ${h.cert}`.toLowerCase().includes(text.toLowerCase())));
    const valueOf = (h: Holding) => { const w = worth(h); return (w && convert({ amount: w.unit.amount * left(h), currency: w.unit.currency }, "ILS")) ?? -1; };
    if (sort === "value") shown.sort((a, b) => valueOf(b) - valueOf(a));
    if (sort === "bought") shown.sort((a, b) => b.boughtOn.localeCompare(a.boughtOn));
    const any: [string, string] = ["", t("filter.all")];
    const places = [...new Set(holdings.map((h) => h.location).filter(Boolean))].toSorted();
    const view = (id: string, name: string, count?: number) => ({ text: name, hash: link("collection", new URLSearchParams(), { view: id }), on: tab === id, ...(count !== undefined && { count }) });
    return html`
      ${header(t("nav.collection"), t("col.lead"), html`<a class="button primary" href="${link("collection", params, { new: "1" })}">${icon("plus")}${t("col.new")}</a>`)}
      ${waiting.length > 0 && section(t("col.arrived"), html`<ul class="arrived">${waiting.map((d) => { const h = fromDeal(d); return html`<li>${productArt(productOf(h), h.unit)}<span><b>${holdingName(h)}</b><small class="muted">${d.supplierName}, × ${formatNumber(h.quantity)}</small></span><a class="button small" href="${link("collection", params, { deal: d.id })}">${t("col.arrived.add")}</a></li>`; })}</ul>`)}
      ${!holdings.length ? empty(t("col.none"), { text: t("col.new"), hash: "#/collection?new=1" }, "box") : html`
        ${stats()}
        ${tabs(t("col.tabs"), [view("", t("col.tab.items"), holdings.length), view("sales", t("col.tab.sales"), holdings.reduce((n, h) => n + h.sales.length, 0)), view("value", t("col.tab.value"))])}
        ${tab === "sales" ? sales() : tab === "value" ? overTime() : html`
          <form class="filters" data-filters>
            <label class="grow">${t("filter.search")}<input type="search" name="q" value="${text}" /></label>
            ${select(t("filter.sort"), "sort", [["", t("hot.sort.found")], ["value", t("col.total.value")], ["bought", t("col.bought")]], params)}
            ${select(t("col.form"), "form", [any, ...FORMS.map((f): [string, string] => [f, t(`col.form.${f}`)])], params)}
            ${select(t("filter.language"), "language", [any, ...EDITIONS.map((l): [string, string] => [l, languageName(l)])], params)}
            ${places.length > 0 && select(t("col.location"), "location", [any, ...places.map((p): [string, string] => [p, p])], params)}
            <label class="toggle"><input type="checkbox" name="sold" value="1" ${params.has("sold") && "checked"} /><span>${t("col.show.all")}</span></label>
          </form>
          ${resultBar("collection", shown.length, holdings.length)}
          ${layoutOf("collection") === "table" ? table(shown) : html`<ul class="holdings">${shown.map(card)}</ul>`}`}
        <p class="fine">${t("crm.backup")} <a href="#/settings">${t("nav.settings")}</a>. <button type="button" class="small" data-csv>${t("do.export")}</button></p>`}
    `;
  },
  mount(root) {
    const params = current();
    const wanted = holdings.find((h) => h.id === params.get("id"));
    const deal = deals.find((d) => d.id === params.get("deal"));
    if (wanted) edit(structuredClone(wanted), false);
    else if (deal) edit(fromDeal(deal), true);
    else if (params.has("new")) edit(newHolding(), true);
    root.querySelector("[data-csv]")?.addEventListener("click", exportCsv);
  },
};
