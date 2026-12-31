/** Every window that changes a record, and what happens when it is saved. */
import { forwarders, importRules, productById, products, unitsOf, type Money } from "../src/data";
import { addDays, today } from "../src/dates";
import { html, type Html } from "../src/html";
import { t } from "../src/i18n";
import { balance, REFUND_FOR, STAGES, type Payment, type RefundFor } from "../src/mine";
import { CURRENCIES } from "../src/money";
import { plansOf, warehousesOf } from "../src/routes";
import { baselineOf, committed, type Budget } from "./calc";
import { dueFacts } from "./views";
import { ALLOCATIONS, LIMITS, newOrder, QUOTE_FIELDS, type Allocation, type Instalment, type Limits, type Order, type Quote, type QuoteLine, type SavedScenario, type ScenarioLine, type Target } from "./model";
import { priceOf, problems, productOf, supplierOf, tidy, toOrder } from "./quotes";
import { forwarderOf, outcome } from "./scenario";
import { app, base, cash, choose, dropdown, fact, input, orders, plan, productName, quotes, rates, scenarios, scores, setting, stageName, supplierList, targets, unitName } from "./state";
import { outcomeCard } from "./parts";
import { w, type Word } from "./text";
import { Clash, type Data, type Kept } from "./vault";

const box = (): HTMLDialogElement => document.querySelector("#k-box")!;
export function notice(text: string): void {
  const at = document.querySelector("#k-say")!;
  at.textContent = text;
  clearTimeout(Number((at as HTMLElement).dataset.timer));
  (at as HTMLElement).dataset.timer = String(setTimeout(() => (at.textContent = ""), 5000));
}

export interface Open {
  kind: string;
  id: string;
}
/** What is open now, so an update of the page can bring it back. */
export let open: (Open & { draft: unknown }) | null = null;
interface Form<T> extends Open {
  title: string;
  draft: T;
  body(draft: T): Html;
  /** Puts one changed field into the draft. Return true to draw the form again. */
  change?(draft: T, name: string, value: string, field: HTMLInputElement): boolean | void;
  press?(draft: T, action: string, value: string): boolean | void;
  /** Returns false to keep the window open. */
  submit?(draft: T): Promise<boolean | void> | boolean | void;
  remove?: () => Promise<void>;
  saveText?: string;
}
export function show<T>(form: Form<T>): void {
  // A fresh element each time, without the last form's listeners.
  const old = box();
  const dialog = old.cloneNode(false) as HTMLDialogElement;
  dialog.removeAttribute("open");
  old.replaceWith(dialog);
  open = { kind: form.kind, id: form.id, draft: form.draft };
  const draw = () => {
    const [at, scroll] = [document.activeElement?.id, dialog.scrollTop];
    dialog.innerHTML = String(html`<form id="k-form"><div class="row between"><h2>${form.title}</h2><button type="button" data-do="close">${w("close")}</button></div>${form.body(form.draft)}
      <div class="row k-end">${form.submit && html`<button class="go">${form.saveText ?? w("save")}</button>`}${form.remove && html`<button type="button" data-do="remove">${w("remove")}</button>`}</div></form>`);
    if (at) dialog.querySelector<HTMLElement>(`#${CSS.escape(at)}`)?.focus();
    dialog.scrollTop = scroll;
  };
  draw();
  dialog.addEventListener("input", (e) => {
    const f = e.target as HTMLInputElement;
    if (!f.name || !form.change) return;
    if (form.change(form.draft, f.name, f.type === "checkbox" ? String(f.checked) : f.value, f)) draw();
  });
  dialog.addEventListener("click", async (e) => {
    const b = (e.target as Element).closest<HTMLElement>("[data-do]");
    if (!b) return;
    const [action, value] = [b.dataset.do!, b.dataset.value ?? ""];
    if (action === "close") return dialog.close();
    if (action === "remove") {
      if (!sure(b)) return;
      if (await guard(form.remove!)) (dialog.close(), notice(w("removed")));
      return;
    }
    if (form.press?.(form.draft, action, value)) draw();
  });
  dialog.addEventListener("submit", async (e) => {
    e.preventDefault();
    const button = dialog.querySelector<HTMLButtonElement>(".go");
    if (!button || button.disabled) return;
    button.disabled = true;
    let fine = false;
    await guard(async () => void (fine = (await form.submit!(form.draft)) !== false));
    button.disabled = false;
    if (fine && dialog.isConnected) dialog.close();
  });
  dialog.addEventListener("close", () => dialog === box() && (open = null));
  dialog.showModal();
}
/** The first press asks, the second does it. */
export function sure(button: HTMLElement, text = w("sure")): boolean {
  if (button.dataset.sure) return true;
  button.dataset.sure = "1";
  button.textContent = text;
  button.classList.add("bad");
  return false;
}
export async function guard(work: () => Promise<void>): Promise<boolean> {
  try {
    await work();
    return true;
  } catch (error) {
    console.error(error);
    notice(w("failed"));
    return false;
  }
}

/** Saves, and asks which version stays when another device changed the same thing. Returns false when the owner closed that question. */
export async function keep(kind: Kept, id: string, data: object, from: Data | null = base(kind, id), quiet = false): Promise<boolean> {
  const { id: _, ...rest } = data as Data;
  if (!app.vault) throw new Error("No store");
  try {
    await app.vault.save(kind, id, rest, from);
  } catch (error) {
    if (!(error instanceof Clash)) throw error;
    const mine = await ask(error, rest);
    if (mine === null) return false;
    if (mine) await app.vault.force(kind, id, rest);
  }
  if (!quiet) notice(w("saved"));
  return true;
}
export const text = (v: unknown): string => (v === null || v === undefined || v === "" ? w("none") : typeof v === "object" ? JSON.stringify(v) : String(v));
function ask(clash: Clash, mine: Data): Promise<boolean | null> {
  const dialog = document.querySelector<HTMLDialogElement>("#k-ask")!;
  const theirs = clash.theirs;
  dialog.innerHTML = String(html`<h2>${w("clash.title")}</h2><p>${w(theirs ? "clash.text" : "clash.gone")}</p>
    ${theirs && html`<div class="scroll"><table><thead><tr><th>${w("d.field")}</th><th>${w("clash.mine")}</th><th>${w("clash.theirs")}</th></tr></thead><tbody>${clash.fields.map((f) => html`<tr><td>${f}</td><td>${text(mine[f])}</td><td>${text(theirs[f])}</td></tr>`)}</tbody></table></div>`}
    <div class="row k-end"><button type="button" class="go" value="mine">${w(theirs ? "clash.mine" : "clash.again")}</button><button type="button" value="theirs">${w(theirs ? "clash.theirs" : "clash.leave")}</button></div>`);
  return new Promise((done) => {
    let answer: boolean | null = null;
    dialog.onclick = (e) => {
      const b = (e.target as Element).closest("button");
      if (b) ((answer = b.value === "mine"), dialog.close());
    };
    dialog.onclose = () => done(answer);
    dialog.showModal();
  });
}

// ---------- Fields shared by several forms ----------

const num = (v: string): number | null => (v === "" || !(Number(v) >= 0) ? null : Number(v));
const currencies = CURRENCIES.map((c): [string, string] => [c, c]);
const productsList = products.map((p): [string, string] => [p.id, productName(p.id)]);
const unitList = (product: string): [string, string][] => unitsOf(productById.get(product)!).map((u) => [u, unitName(u)]);
const allocationList = (): [string, string][] => [["", w("al.null")], ...ALLOCATIONS.map((a): [string, string] => [a, w(`al.${a}`)])];
const who = (d: { supplier: string | null; supplierName: string }): Html => html`${dropdown("supplier", w("o.supplier"), [["", w("o.other")], ...supplierList()], d.supplier ?? "")}${!d.supplier && input("supplierName", w("o.name"), d.supplierName)}`;
function setWho(d: { supplier: string | null; supplierName: string }, id: string): true {
  d.supplier = id || null;
  d.supplierName = id ? (supplierList().find(([s]) => s === id)?.[1] ?? "") : "";
  return true;
}
const named = (d: { supplierName: string }): boolean => (d.supplierName.trim() ? true : (notice(w("o.needname")), false));
const setMoney = (now: Money | null, amount: string | null, currency: string | null): Money | null => {
  const n = amount === null ? (now?.amount ?? null) : num(amount);
  return n === null ? null : { amount: n, currency: currency ?? now?.currency ?? "USD" };
};

// ---------- Targets, budget, planned payments ----------

export function editTarget(id = "", draft?: Target): void {
  const old = targets().find((x) => x.id === id);
  const from = base("targets", id);
  show<Target>({
    kind: "target", id, title: w(old ? "t.title" : "t.add"), draft: draft ?? (old ? { ...old } : { id: crypto.randomUUID(), product: products[0]!.id, unit: unitsOf(products[0]!)[1] ?? unitsOf(products[0]!)[0]!, quantity: 1 }),
    body: (d) => html`<div class="pair">${dropdown("product", w("t.product"), productsList, d.product)}${dropdown("unit", w("t.unit"), unitList(d.product), d.unit)}${input("quantity", w("t.quantity"), d.quantity, "number", { min: 1, required: true })}</div>`,
    change(d, name, value) {
      if (name === "quantity") d.quantity = num(value) ?? 0;
      if (name === "unit") d.unit = value;
      if (name === "product") return ((d.product = value), (d.unit = unitList(value)[0]![0]), true);
    },
    submit: (d) => d.quantity > 0 && keep("targets", d.id, d, from),
    ...(old && { remove: () => app.vault!.remove("targets", id) }),
  });
}
export function editPlan(draft?: ReturnType<typeof plan>): void {
  const from = base("settings", "plan");
  show({
    kind: "plan", id: "", title: w("plan.settings"), draft: draft ?? structuredClone(plan()),
    body: (d) => html`<div class="pair">${input("budget", w("plan.budget"), d.budget?.amount ?? null, "number")}${dropdown("currency", w("pay.currency"), currencies, d.budget?.currency ?? "ILS")}${input("maxPremium", w("plan.premium"), d.maxPremium, "number")}</div>
      <fieldset><legend>${w("plan.dest")}</legend>${(["israel", "us"] as const).map((x) => html`<label class="check"><input type="checkbox" id="k-dest-${x}" name="dest" value="${x}" ${d.destinations.includes(x) && "checked"} />${w(`plan.dest.${x}`)}</label>`)}</fieldset>
      <label>${w("plan.suppliers")}<select id="k-suppliers" name="suppliers" multiple size="7">${choose(supplierList(), d.suppliers)}</select><small>${w("plan.many")}</small></label>`,
    change(d, name, value, field) {
      if (name === "budget") d.budget = setMoney(d.budget ?? { amount: 0, currency: box().querySelector<HTMLSelectElement>("#k-currency")!.value }, value, null);
      if (name === "currency") d.budget = setMoney(d.budget, null, value);
      if (name === "maxPremium") d.maxPremium = num(value);
      if (name === "dest") d.destinations = field.checked ? [...d.destinations, field.value] : d.destinations.filter((x) => x !== field.value);
      if (name === "suppliers") d.suppliers = [...(field as unknown as HTMLSelectElement).selectedOptions].map((o) => o.value);
    },
    submit: (d) => keep("settings", "plan", d, from),
  });
}
export function editLimits(draft?: Limits): void {
  const from = base("settings", "limits");
  show({
    kind: "limits", id: "", title: w("a.limits"), draft: draft ?? setting("limits", LIMITS),
    body: (d) => html`<div class="pair">${(Object.keys(LIMITS) as (keyof Limits)[]).map((k) => input(k, w(`l.${k}`), d[k], "number", { required: true }))}</div>`,
    change(d, name, value) {
      const n = num(value);
      if (n !== null) d[name as keyof Limits] = n;
    },
    submit: (d) => keep("settings", "limits", d, from),
  });
}
export function editInstalment(id = "", draft?: Instalment & { times: number }): void {
  const old = base("instalments", id);
  show({
    kind: "instalment", id, title: w("pay.add"),
    draft: draft ?? { times: 1, ...(old ? { ...(old as unknown as Instalment), id } : { id: crypto.randomUUID(), supplier: null, supplierName: "", due: `${today().slice(0, 7)}-01` < today() ? addDays(`${today().slice(0, 7)}-28`, 4).slice(0, 8) + "01" : today(), amount: 0, currency: "USD", paid: false }) },
    body: (d) => html`<div class="pair">${who(d)}${input("due", w("pay.on"), d.due, "date", { required: true })}${input("amount", w("pay.amount"), d.amount || null, "number", { required: true })}${dropdown("currency", w("pay.currency"), currencies, d.currency)}${!old && input("times", w("pay.every"), d.times, "number", { min: 1, max: 24 })}</div>
      <label class="check"><input id="k-paid" type="checkbox" name="paid" ${d.paid && "checked"} />${w("pay.done")}</label>`,
    change(d, name, value) {
      if (name === "supplier") return setWho(d, value);
      if (name === "supplierName" || name === "due" || name === "currency") d[name] = value;
      if (name === "amount") d.amount = num(value) ?? 0;
      if (name === "times") d.times = Math.max(1, Math.min(24, Math.round(num(value) ?? 1)));
      if (name === "paid") d.paid = value === "true";
    },
    async submit({ times, ...d }) {
      if (!named(d) || !d.due || !d.amount) return false;
      if (old) return keep("instalments", id, d, old);
      const [y, m, dayOf] = d.due.split("-").map(Number) as [number, number, number];
      for (let i = 0; i < times; i++) {
        // The 31st becomes the last day of a shorter month.
        const last = new Date(Date.UTC(y, m + i, 0)).getUTCDate();
        const due = new Date(Date.UTC(y, m - 1 + i, Math.min(dayOf, last))).toISOString().slice(0, 10);
        await keep("instalments", i ? `${d.id}-${i}` : d.id, { ...d, due }, null, true);
      }
      notice(w("saved"));
    },
    ...(old && { remove: () => app.vault!.remove("instalments", id) }),
  });
}

// ---------- Orders ----------

export function editOrder(id = "", draft?: Order & { note?: string }): void {
  const old = orders().find((o) => o.id === id);
  const from = base("orders", id);
  const nullable = ["quantity", "allocated", "received", "unitPrice", "deposit", "paid", "refunded"] as const;
  const plainText = ["supplierName", "contact", "currency", "confirmBy", "arrivesOn", "followUpOn", "disputeBy", "number", "tracking"] as const;
  show<Order & { note?: string }>({
    kind: "order", id, title: old?.supplierName || w("o.add"), draft: draft ?? (old ? structuredClone(old) : newOrder({ currency: "USD" })),
    body(d) {
      const b = balance(d);
      const quote = d.quote && quotes().find((q) => q.id === d.quote);
      return html`<div class="pair">${who(d)}${dropdown("stage", w("o.stage"), STAGES.map((s): [string, string] => [s, stageName(s)]), d.stage)}${input("number", w("o.number"), d.number, "text", { dir: "ltr" })}</div>
      <h3>${w("o.what")}</h3><div class="pair">${dropdown("product", w("t.product"), productsList, d.product)}${dropdown("unit", w("t.unit"), unitList(d.product), d.unit)}${input("quantity", w("o.asked"), d.quantity, "number")}${input("allocated", w("o.allocated"), d.allocated, "number")}${input("received", w("o.received"), d.received, "number")}</div>
      <h3>${w("o.money")}</h3><div class="pair">${input("unitPrice", w("o.price"), d.unitPrice, "number")}${dropdown("currency", w("pay.currency"), currencies, d.currency)}${input("deposit", w("o.deposit"), d.deposit, "number")}${input("paid", w("o.paid"), d.paid, "number")}${input("refunded", w("o.refunded"), d.refunded, "number")}${dropdown("refundFor", w("o.refundfor"), [["", w("o.refundfor.null")], ...REFUND_FOR.map((r): [string, string] => [r, w(`o.refundfor.${r}`)])], d.refundFor ?? "")}${input("shipping", w("o.shipping"), d.shipping?.amount ?? null, "number")}${dropdown("shipcur", w("o.shipcur"), currencies, d.shipping?.currency ?? d.currency)}</div>
      ${tick("shippingPaid", w("o.postage.paid"), d.shippingPaid)}
      <dl class="f" data-sums>${sums(d, b)}</dl>
      <h3>${w("o.payments")}</h3>${d.payments.map((p) => html`<div class="k-pay">${input(`due:${p.id}`, w("pay.on"), p.due, "date")}${input(`amount:${p.id}`, w("pay.amount"), p.amount, "number")}<label class="check"><input id="k-done-${p.id}" type="checkbox" name="done:${p.id}" ${p.paid && "checked"} />${w("pay.done")}</label><button type="button" data-do="unpay" data-value="${p.id}">${w("remove")}</button></div>`)}<div><button type="button" data-do="pay">${w("o.addpay")}</button></div>
      <h3>${w("o.safety")}</h3><div class="pair">${dropdown("allocation", w("o.allocation"), allocationList(), d.allocation ?? "")}${dropdown("refundable", w("o.refundable"), [["", w("al.null")], ["yes", w("yes")], ["no", w("no")]], d.refundable === null ? "" : d.refundable ? "yes" : "no")}${input("confirmBy", w("o.confirmby"), d.confirmBy, "date")}${input("arrivesOn", w("o.arrives"), d.arrivesOn, "date")}${input("followUpOn", w("o.follow"), d.followUpOn, "date")}${input("disputeBy", w("o.dispute"), d.disputeBy, "date")}${input("contact", w("o.contact"), d.contact)}${input("tracking", w("o.tracking"), d.tracking, "text", { dir: "ltr" })}</div>
      <label class="check"><input id="k-cancelled" type="checkbox" name="cancelled" ${d.cancelled && "checked"} />${w("o.cancelled")}</label>
      <label>${w("o.note")}<textarea id="k-note" name="note" rows="2" maxlength="2000" dir="auto">${d.note}</textarea></label>
      ${d.log.length > 0 && html`<ul class="k-log">${d.log.toReversed().slice(0, 30).map((l) => html`<li><small class="muted">${l.at.slice(0, 10)}</small> <span dir="auto">${l.text}</span></li>`)}</ul>`}
      ${quote && html`<details><summary>${w("o.quote")}</summary><pre dir="auto">${quote.text}</pre></details>`}`;
    },
    change(d, name, value) {
      const [part, pay] = name.split(":") as [string, string | undefined];
      const payment = d.payments.find((p) => p.id === pay);
      if (payment) Object.assign(payment, part === "due" ? { due: value } : part === "amount" ? { amount: num(value) } : { paid: value === "true" });
      else if (name === "supplier") return (setWho(d, value), (d.baseline = null), true);
      else if (name === "product") return ((d.product = value), (d.unit = unitList(value)[0]![0]), true);
      else if (name === "unit" || name === "stage" || name === "note") Object.assign(d, { [name]: value });
      else if ((plainText as readonly string[]).includes(name)) Object.assign(d, { [name]: value });
      else if ((nullable as readonly string[]).includes(name)) Object.assign(d, { [name]: num(value) });
      else if (name === "shipping") d.shipping = setMoney(d.shipping ?? { amount: 0, currency: box().querySelector<HTMLSelectElement>("#k-shipcur")!.value }, value, null);
      else if (name === "shipcur") d.shipping = setMoney(d.shipping, null, value);
      else if (name === "allocation") d.allocation = (value || null) as Allocation | null;
      else if (name === "refundFor") d.refundFor = (value || null) as RefundFor | null;
      else if (name === "refundable") d.refundable = value === "" ? null : value === "yes";
      else if (name === "shippingPaid") d.shippingPaid = value === "true";
      else if (name === "cancelled") d.cancelled = value === "true";
      if (name === "currency" && !d.shipping) box().querySelector<HTMLSelectElement>("#k-shipcur")!.value = value;
      box().querySelector("[data-sums]")!.innerHTML = String(sums(d, balance(d)));
    },
    press(d, action, value) {
      if (action === "pay") d.payments.push({ id: crypto.randomUUID(), due: "", amount: null, paid: false } satisfies Payment);
      if (action === "unpay") d.payments = d.payments.filter((p) => p.id !== value);
      return true;
    },
    async submit({ note, ...d }) {
      if (!named(d)) return false;
      const at = new Date().toISOString();
      if (old && old.stage !== d.stage) d.log.push({ at, text: `${w("o.stage")}: ${stageName(d.stage)}` });
      if (note?.trim()) d.log.push({ at, text: note.trim() });
      if (d.supplier && committed(d) && !d.baseline) d.baseline = baselineOf(d.supplier, scores, at);
      return keep("orders", d.id, d, from);
    },
    ...(old && { remove: () => app.vault!.remove("orders", id) }),
  });
}
const sums = (d: Order, b: ReturnType<typeof balance>): Html => html`${fact(w("o.total"), cash(b.total, d.currency))}${fact(w("pay.paid"), cash(b.paid, d.currency))}${dueFacts(d)}`;

// ---------- Scenarios ----------

const forwarderList = forwarders.toSorted((a, b) => Number(Boolean(b.tariff?.length)) - Number(Boolean(a.tariff?.length)) || a.name.localeCompare(b.name)).map((f): [string, string] => [f.id, f.name]);
const carriers = [...new Set(importRules.flatMap((r) => r.carrier ?? []))];
const choices = (name: "plan" | "warehouse", all: string[], now: string | null | undefined) => all.length > 0 && dropdown(name, t(`routes.${name}`), [["", t("routes.choose")], ...all.map((v): [string, string] => [v, v])], now ?? "");
const tick = (name: string, label: string, on: boolean | undefined): Html => html`<label class="check"><input type="checkbox" id="k-${name}" name="${name}" ${on && "checked"} />${label}</label>`;
export function editScenario(start: SavedScenario, budget: Budget): void {
  const from = base("scenarios", start.id);
  const line = (d: SavedScenario, id: string | undefined) => d.lines.find((l) => l.id === id);
  show<SavedScenario>({
    kind: "scenario", id: start.id, title: w("s.title"), draft: structuredClone(start),
    body: (d) => html`${input("name", w("s.name"), d.name)}<div data-live>${outcomeCard(d, outcome(d, rates(), budget))}</div>
      ${d.lines.map((l) => html`<fieldset class="k-line"><div class="pair">
        ${dropdown(`supplier:${l.id}`, w("o.supplier"), [["", w("o.other")], ...supplierList()], l.supplier ?? "")}${!l.supplier && input(`supplierName:${l.id}`, w("o.name"), l.supplierName)}
        ${dropdown(`product:${l.id}`, w("t.product"), productsList, l.product)}${dropdown(`unit:${l.id}`, w("t.unit"), unitList(l.product), l.unit)}
        ${input(`quantity:${l.id}`, w("t.quantity"), l.quantity, "number")}${input(`price:${l.id}`, w("o.price"), l.price, "number")}${dropdown(`currency:${l.id}`, w("pay.currency"), currencies, l.currency)}
        ${input(`shipping:${l.id}`, w("s.shipping"), l.shipping?.amount ?? null, "number")}${dropdown(`shipcur:${l.id}`, w("o.shipcur"), currencies, l.shipping?.currency ?? l.currency)}
        ${dropdown(`route:${l.id}`, w("s.route"), [["", w("r.null")], ["israel", w("r.israel")], ["forwarder", w("r.forwarder")]], l.route ?? "")}${dropdown(`allocation:${l.id}`, w("o.allocation"), allocationList(), l.allocation ?? "")}${input(`depositPercent:${l.id}`, w("s.depositp"), l.depositPercent, "number", { max: 100 })}
      </div><button type="button" data-do="unline" data-value="${l.id}">${w("remove")}</button></fieldset>`)}
      <div><button type="button" data-do="line">${w("s.addline")}</button></div>
      ${d.lines.some((l) => l.route === "forwarder") && html`<h3>${w("r.forwarder")}</h3><div class="pair">
        ${dropdown("forwarder", t("routes.forwarder"), [["", t("routes.choose")], ...forwarderList], d.forwarder ?? "")}${choices("plan", plansOf(forwarderOf(d)), d.plan)}${choices("warehouse", warehousesOf(forwarderOf(d)), d.warehouse)}
        ${input("onward", w("s.onward"), d.onward?.amount ?? null, "number")}${dropdown("onwardcur", `${w("pay.currency")}, ${w("s.onward")}`, currencies, d.onward?.currency ?? "USD")}
        ${input("abroad", w("s.abroad"), d.abroad?.amount ?? null, "number")}${dropdown("abroadcur", `${w("pay.currency")}, ${w("s.abroad")}`, currencies, d.abroad?.currency ?? "USD")}
        ${input("forwarding", w("s.forwarding"), d.forwarding?.amount ?? null, "number")}${dropdown("forwardcur", `${w("pay.currency")}, ${t("routes.forwarder")}`, currencies, d.forwarding?.currency ?? "USD")}${input("storageDays", t("routes.storage"), d.storageDays ?? null, "number")}</div>
        ${tick("combine", w("s.combine"), d.combine)}${tick("insured", t("routes.insured"), d.insured)}`}
      <h3>${t("routes.terms")}</h3><div class="pair">${dropdown("purpose", t("routes.purpose"), (["personal", "resale"] as const).map((p) => [p, t(`routes.purpose.${p}`)]), d.purpose ?? "personal")}${dropdown("carrier", t("routes.carrier"), [["", t("routes.carrier.none")], ...carriers.map((c): [string, string] => [c, c.toUpperCase()])], d.carrier ?? "")}${input("paymentFeePercent", w("s.payfee"), d.paymentFeePercent, "number")}${input("conversionFeePercent", w("s.convfee"), d.conversionFeePercent, "number")}${input("dutyPercent", w("s.duty"), d.dutyPercent, "number")}</div>`,
    change(d, name, value) {
      const [part, id] = name.split(":") as [string, string | undefined];
      const l = line(d, id);
      let again = false;
      if (l) {
        if (part === "supplier") again = setWho(l, value);
        else if (part === "product") ((l.product = value), (l.unit = unitList(value)[0]![0]), (again = true));
        else if (part === "quantity") l.quantity = num(value) ?? 0;
        else if (part === "price" || part === "depositPercent") l[part] = num(value);
        else if (part === "shipping") l.shipping = setMoney(l.shipping ?? { amount: 0, currency: box().querySelector<HTMLSelectElement>(`[name="shipcur:${l.id}"]`)!.value }, value, null);
        else if (part === "shipcur") l.shipping = setMoney(l.shipping, null, value);
        else if (part === "route") {
          // The other fields of the form depend on it, and an amount for one way says nothing of the other.
          l.route = (value || null) as ScenarioLine["route"];
          l.shipping = null;
          again = true;
        } else if (part === "allocation") Object.assign(l, { [part]: value || null });
        else Object.assign(l, { [part]: value });
      } else if (name === "name") d.name = value;
      else if (name === "forwarder") (Object.assign(d, { forwarder: value || null, plan: null, warehouse: null }), (again = true));
      else if (name === "plan" || name === "warehouse" || name === "carrier" || name === "purpose") Object.assign(d, { [name]: value || null });
      else if (name === "combine" || name === "insured") d[name] = value === "true";
      else if (name === "onward") d.onward = setMoney(d.onward ?? { amount: 0, currency: box().querySelector<HTMLSelectElement>("#k-onwardcur")!.value }, value, null);
      else if (name === "onwardcur") d.onward = setMoney(d.onward ?? null, null, value);
      else if (name === "abroad") d.abroad = setMoney(d.abroad ?? { amount: 0, currency: box().querySelector<HTMLSelectElement>("#k-abroadcur")!.value }, value, null);
      else if (name === "abroadcur") d.abroad = setMoney(d.abroad ?? null, null, value);
      else if (name === "forwarding") d.forwarding = setMoney(d.forwarding ?? { amount: 0, currency: box().querySelector<HTMLSelectElement>("#k-forwardcur")!.value }, value, null);
      else if (name === "forwardcur") d.forwarding = setMoney(d.forwarding, null, value);
      else Object.assign(d, { [name]: num(value) });
      if (!again) box().querySelector("[data-live]")!.innerHTML = String(outcomeCard(d, outcome(d, rates(), budget)));
      return again;
    },
    press(d, action, value) {
      if (action === "line") d.lines.push({ id: crypto.randomUUID(), supplier: null, supplierName: "", product: d.lines.at(-1)?.product ?? products[0]!.id, unit: d.lines.at(-1)?.unit ?? unitsOf(products[0]!)[0]!, quantity: 1, price: null, currency: d.lines.at(-1)?.currency ?? "USD", shipping: null, allocation: null, route: null, depositPercent: null } satisfies ScenarioLine);
      if (action === "unline") d.lines = d.lines.filter((l) => l.id !== value);
      return true;
    },
    submit: (d) => keep("scenarios", d.id, { ...d, name: d.name.trim() || w("s.new") }, from),
    ...(from && { remove: () => app.vault!.remove("scenarios", start.id) }),
  });
}
export const scenarioById = (id: string): SavedScenario | undefined => scenarios().find((s) => s.id === id);

// ---------- Quotes ----------

const DROPS: Partial<Record<string, () => [string, string][]>> = {
  language: () => [["", w("unknown")], ["en", w("lang.en")], ["ja", w("lang.ja")]], unit: () => [["", w("unknown")], ...(["box", "case", "deck", "pack"] as const).map((u): [string, string] => [u, w(`u.${u}`)])],
  currency: () => [["", w("unknown")], ...currencies], allocation: allocationList,
};
export function editQuote(id: string, at: number, draft?: Record<string, string>): void {
  const quote = quotes().find((q) => q.id === id);
  if (!quote) return;
  const from = base("quotes", id);
  const line = quote.lines[at] ?? {};
  show<Record<string, string>>({
    kind: "quote", id: `${id}:${at}`, title: w("q.fix"), draft: draft ?? Object.fromEntries(QUOTE_FIELDS.map((f) => [f, line[f]?.value ?? ""])),
    body: (d) => html`<div class="pair">${QUOTE_FIELDS.map((f) => (DROPS[f] ? dropdown(f, w(`f.${f}`), DROPS[f](), d[f]!) : input(f, w(`f.${f}`), d[f]!, /Price|quantity/.test(f) ? "number" : /payBy|expires/.test(f) ? "date" : "text")))}</div>
      <datalist id="k-names">${supplierList().map(([, n]) => html`<option value="${n}"></option>`)}</datalist>${quote.text && html`<details open><summary>${w("q.original")}</summary><pre dir="auto">${quote.text}</pre></details>`}`,
    change: (d, name, value) => void (d[name] = value),
    submit(d) {
      const next: QuoteLine = {};
      for (const f of QUOTE_FIELDS) {
        const value = tidy(f, d[f] ?? "");
        // What the owner did not touch keeps the wording it came from.
        if (value) next[f] = value === line[f]?.value ? line[f] : { value, said: "", found: true };
      }
      const lines = [...quote.lines];
      lines[at] = next;
      return keep("quotes", id, { ...quote, lines }, from);
    },
  });
  box().querySelector("#k-supplier")?.setAttribute("list", "k-names");
}
export async function approve(id: string, at: number): Promise<void> {
  const quote = quotes().find((q) => q.id === id);
  const line = quote?.lines[at];
  const product = line && productOf(line);
  if (!quote || !line || !product || problems(line, product).length) return;
  const note = w("q.log", { what: [line.code?.value, cash(priceOf(line), line.currency!.value), line.quantity && `${w("f.quantity")}: ${line.quantity.value}`, line.deposit?.value, line.shipping?.value].filter(Boolean).join(", ") });
  // The id comes from the quote, so pressing twice, or on two devices, cannot make two orders.
  const orderId = `q-${id}-${at}`;
  const order = { ...toOrder(quote, line, product, note), id: orderId };
  if (!base("orders", orderId) && !(await keep("orders", orderId, order, null, true))) return;
  const made = [...new Set([...quote.orders, orderId])];
  const waiting = quote.lines.some((_, i) => !made.includes(`q-${id}-${i}`));
  if (await keep("quotes", id, { ...quote, orders: made, state: waiting ? "waiting" : "approved" } satisfies Quote, base("quotes", id), true)) notice(w("q.approved"));
}
export const known = (name: string | undefined): boolean => Boolean(name && supplierOf(name));
export type { Word };
