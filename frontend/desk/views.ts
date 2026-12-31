import { productById, supplierById } from "../src/data";
import { relativeDays, formatMonth, today } from "../src/dates";
import { href, html, type Html } from "../src/html";
import { formatNumber, t } from "../src/i18n";
import { balance } from "../src/mine";
import { active, alerts, committed, delivered, dues, exposure, firmness, logOf, money, owedBack, progress, purchases, stillDue, timeline, totals, unscheduled, type Alert, type Budget, type Exposure } from "./calc";
import { CHANNELS, QUOTE_FIELDS, type Order, type Quote, type QuoteLine, type SavedScenario } from "./model";
import { atLeast, missingText, outcomeCard, percent } from "./parts";
import { findingText } from "../src/identity";
import { doubts, earlier, priceOf, problems, productOf, supplierOf } from "./quotes";
import { above, otherWays, outcome, reroute } from "./scenario";
import { app, bar, cash, cashOf, choose, country, day, fact, FACTS_ON, forTheSite, fromSite, he, ils, instalments, lastRelease, limits, orders, pill, plan, productName, quotes, rates, rows, say, scenarios, scores, shelf, short, stageName, sum, targets, unitName } from "./state";
import { text } from "./forms";
import { prepare } from "./prepare";
import type { State } from "./ready";
import { shops } from "./shops";
import { w, type Word } from "./text";
import { t as site } from "../src/i18n";
import type { Data } from "./vault";

export const PAGES = ["home", "ready", "orders", "quotes", "plan", "compare", "suppliers", "risk", "data"] as const;
export type Page = (typeof PAGES)[number];
export const ui = { by: "supplier" as "supplier" | "country", done: false, history: 8, reading: false, file: null as File | null, shops: { by: "", to: "", q: "", shown: 24 }, ready: { state: "" as State | "" | "open", shown: 24 } };

export const band = (title: string, body: Html, more: { lead?: string; button?: Html } = {}): Html =>
  html`<section class="band"><div class="in"><div class="row between"><h2>${title}</h2>${more.button}</div>${more.lead && html`<p class="muted">${more.lead}</p>`}${body}</div></section>`;
export const button = (action: string, label: string, value = "", go = false): Html => html`<button type="button" class="${go && "go"}" data-do="${action}" data-value="${value}">${label}</button>`;
export const nothing = (words: string): Html => html`<p class="muted">${words}</p>`;
export const current = (): Alert[] => alerts(orders(), limits(), scores, rates(), today());
export const waiting = (): Quote[] => quotes().filter((q) => q.state === "waiting");
const budget = () => money(orders(), instalments(), plan(), rates());

/** What is left is a maximum while an amount of an order is not known. */
const left = (b: Budget): Html => html`<b class="${b.left !== null && b.left < 0 && "k-over"}">${b.left === null ? w("m.nobudget") : b.leftOpen ? w("c.atmost", { amount: ils(b.left) }) : ils(b.left)}</b>${b.left !== null && html`<small class="muted">${w("m.left.note")}</small>`}`;
const footnote = (): Html => {
  const r = rates();
  return html`<p class="muted small">${w("facts", { on: day(FACTS_ON) })} ${r ? r.date && w("facts.rates", { on: day(r.date) }) : w("facts.norates")}</p>`;
};

// ---------- Alerts ----------

function sentence(a: Alert): string {
  const f: Alert["facts"] = { ...a.facts, limit: limits().share };
  for (const k of ["on", "checked"]) if (k in f) f[k] = f[k] ? day(String(f[k])) : w("undated");
  if (a.kind === "payment_overdue") f.amount = f.amount === "" ? w("unknown") : cash(Number(f.amount), String(f.currency));
  if (a.kind === "refund_due" || a.kind === "overpaid") f.amount = cash(Number(f.amount), String(f.currency));
  if (a.kind.startsWith("share_")) f.amount = ils(Number(f.amount));
  if (f.topic) f.topic = w(`topic.${f.topic}` as Word);
  if (f.status) f.status = site(`vendor.${f.status as "high_risk"}`);
  return w(`k.${a.kind}`, { ...f, name: a.kind === "share_country" ? country(a.name) : `\u2068${a.name}\u2069` });
}
const alertCard = (a: Alert): Html => html`<li class="card k-alert"><div class="row">${pill(w(`a.${a.level}`), a.level === "act" ? "bad" : "warn")}<strong>${sentence(a)}</strong></div>
  ${(a.before.length > 0 || a.now.length > 0) && html`<details><summary>${w("a.why")}</summary>${a.kind === "policy_changed" ? html`<div class="pair k-versus"><div><small class="muted">${w("a.before")}</small>${a.before.length ? a.before.map((s) => html`<p>${say(s)}</p>`) : html`<p>${w("unknown")}</p>`}</div><div><small class="muted">${w("a.now")}</small>${a.now.length ? a.now.map((s) => html`<p>${say(s)}</p>`) : html`<p>${w("a.gone")}</p>`}</div></div>` : a.now.map((s) => html`<p>${say(s)}</p>`)}
    ${a.links.map((l) => html`<a href="${href(l)}" target="_blank" rel="noopener">${w("source")}</a> `)}</details>`}
  <div class="row">${a.order && button("order", w("a.open"), a.order)}${["score_drop", "status_worse", "new_risk", "policy_changed"].includes(a.kind) && button("seen", w("a.seen"), a.order!)}</div></li>`;

// ---------- Overview ----------

const targetRow = (): Html => html`<div class="k-targets">${targets().map((t) => {
  const p = progress(t, orders());
  const n = (x: number) => formatNumber(Math.round(x * 100) / 100);
  const share = (x: number) => (100 * x) / Math.max(t.quantity, p.requested);
  return html`<article class="k-target"><div class="row between"><h3><bdi>${productName(t.product)}</bdi></h3>${button("target", w("edit"), t.id)}</div>
    <p class="k-count"><b>${n(p.confirmed)}</b> <span>/ ${n(t.quantity)} ${unitName(t.unit)}</span></p>
    ${bar([{ share: share(p.confirmed), tone: "a" }, { share: share(Math.max(0, p.requested - p.confirmed)), tone: "b" }], `${w("t.confirmed")}: ${n(p.confirmed)}, ${w("t.requested")}: ${n(p.requested)}`)}
    <dl class="k-four">${fact(w("t.requested"), n(p.requested))}${fact(w("t.confirmed"), n(p.confirmed))}${fact(w("t.bought"), n(p.bought))}${fact(w("t.received"), n(p.received))}${fact(w("t.missing"), html`<b>${n(p.missing)}</b>`)}</dl>
    ${p.uncounted.length > 0 && html`<p class="note warn">${w("t.uncounted", { n: p.uncounted.length })}</p>`}${!p.sizeSure && html`<p class="small muted">${w("t.size")}</p>`}</article>`;
})}</div>`;

function home(): Html {
  const all = orders();
  if (!all.length && !targets().length && !quotes().length && !instalments().length)
    return html`<section class="band k-first"><div class="in"><h2>${w("home.empty")}</h2><p>${w("home.empty.text")}</p><div class="row">${button("target", w("home.start.target"), "", true)}${button("go", w("home.start.import"), "data")}${button("go", w("home.start.quote"), "quotes")}</div></div></section>`;
  const b = budget();
  const risk = exposure(all, rates());
  const atRisk = { known: risk.reduce((n, e) => n + e.atRisk.known, 0), unknown: risk.reduce((n, e) => n + e.atRisk.unknown, 0) };
  const next = dues(all, instalments()).filter((d) => !d.paid && d.on).slice(0, 5);
  const found = current();
  const quotesNow = waiting().length;
  return html`<section class="band k-first"><div class="in"><div class="row between"><h2>${w("home.title")}</h2>${button("target", w("t.add"))}</div>
      ${targets().length ? targetRow() : nothing(w("t.none"))}
      <div class="k-figures"><div><span>${w("m.risk")}</span>${sum(atRisk)}</div><div><span>${w("m.due")}</span>${sum(b.due)}</div><div><span>${w("m.left")}</span>${left(b)}</div><div><span>${w("home.waiting")}</span><b><a href="#desk-quotes" data-do="go" data-value="quotes">${quotesNow}</a></b></div></div></div></section>
    <section class="band"><div class="in two"><div><h2>${w("home.next")}</h2>${next.length ? html`<ul class="k-list">${next.map((d) => html`<li><button type="button" class="k-row" data-do="${d.order ? "order" : "instalment"}" data-value="${d.order ?? d.instalment}"><span><bdi>${d.who}</bdi> ${!d.order && html`<small class="muted">${w("pay.plan")}</small>`}<small class="muted">${day(d.on)}, ${relativeDays(today(), d.on)}</small></span><b>${cash(d.amount, d.currency)}</b></button></li>`)}</ul>` : nothing(w("home.next.none"))}</div>
      <div><h2>${w("home.alerts")}</h2>${found.length ? html`<ul class="k-list">${found.slice(0, 3).map(alertCard)}</ul>${found.length > 3 && button("go", w("more", { n: found.length - 3 }), "risk")}` : nothing(w("home.alerts.none"))}</div></div></section>
    <section class="band"><div class="in">${footnote()}</div></section>`;
}

// ---------- Quotes ----------

const show = (field: string, value: string): string => {
  if (field === "unit") return w(`u.${value}` as Word);
  if (field === "language") return w(`lang.${value}` as Word);
  if (field === "allocation") return w(`al.${value}` as Word);
  if (field === "payBy" || field === "expires") return day(value);
  return /Price|quantity/.test(field) ? formatNumber(Number(value)) : value;
};
function premiumPill(a: ReturnType<typeof above>): Html | null {
  if (!a) return null;
  const over = a.percent >= 0;
  const most = plan().maxPremium;
  const tooMuch = most !== null && a.percent > most;
  return html`${pill(w(`${over ? "above" : "below"}.${a.basis}`, { p: percent(Math.abs(a.percent)) }), tooMuch ? "bad" : "")}${tooMuch && pill(w("above.limit"), "bad")}`;
}
function quoteLine(q: Quote, line: QuoteLine, i: number): Html {
  const product = productOf(line);
  const lacks = problems(line, product);
  const approved = q.orders.includes(`q-${q.id}-${i}`);
  const price = priceOf(line);
  const before = earlier(line, quotes().filter((x) => x.id !== q.id && x.at < q.at));
  const supplier = line.supplier ? supplierOf(line.supplier.value) : null;
  return html`<div class="k-quote"><div class="row between"><h3>${line.supplier ? html`<bdi>${line.supplier.value}</bdi>` : w("unknown")}</h3><span class="k-price">${price === null ? w("unknown") : line.currency ? cash(price, line.currency.value) : formatNumber(price)}</span></div>
    <div class="row">${line.supplier && pill(w(supplier ? "q.linked" : "q.new"), supplier ? "good" : "")}${product && pill(short(product))}${product && line.currency && line.unit && premiumPill(above({ product, unit: orderUnit(product, line) ?? "", price, currency: line.currency.value, supplier }, rates()))}${line.expires && line.expires.value < today() && pill(w("q.expired", { on: day(line.expires.value) }), "bad")}${approved && pill(w("q.state.approved"), "good")}</div>
    ${before && html`<p class="small">${w("q.before", { price: cash(before.price, before.currency), on: day(before.at.slice(0, 10)) })}</p>`}
    <dl class="f">${QUOTE_FIELDS.filter((f) => line[f] && f !== "supplier").map((f) => {
      const v = line[f]!;
      return fact(w(`f.${f}`), html`<span dir="auto">${show(f, v.value)}</span>${v.said && v.said !== v.value && html`<small class="k-said" dir="auto">“${v.said}”</small>`}${!v.found && html`<small class="k-check">${w(q.text ? "q.notfound" : "q.picture")}</small>`}`);
    })}</dl>
    ${!approved && doubts(line).map((f) => html`<p class="note warn">${findingText(f)}</p>`)}
    ${!approved && lacks.length > 0 && html`<p class="note warn">${w("q.missing", { what: lacks.map((p) => w(`f.${p}`)).join(", ") })}</p>`}
    ${!approved && q.state === "waiting" && html`<div class="row"><button type="button" class="go" data-do="approve" data-value="${q.id}:${i}" ${lacks.length > 0 && "disabled"}>${w("q.approve")}</button>${button("quote", w("q.fix"), `${q.id}:${i}`)}</div>`}</div>`;
}
const orderUnit = (product: string, line: QuoteLine): string | null => {
  const p = product && line.unit?.value;
  return p === "case" ? "booster_case" : p === "box" ? "booster_box" : (p ?? null);
};
const quoteCard = (q: Quote): Html => html`<article class="card"><div class="row between"><div class="row">${pill(w(`ch.${q.channel}`))}${pill(w(`q.by.${q.by}`))}${q.state !== "waiting" && pill(w(`q.state.${q.state}`), q.state === "approved" ? "good" : "")}</div><small class="muted">${day(q.at.slice(0, 10))}</small></div>
  ${q.lines.map((l, i) => quoteLine(q, l, i))}
  ${(q.text || q.asset || q.file) && html`<details><summary>${w("q.original")}${q.file && html` <bdi class="muted">${q.file}</bdi>`}</summary>${q.asset && html`<p><a href="/_blob/${encodeURIComponent(q.asset)}" target="_blank" rel="noopener">${w("q.openfile")}</a></p>`}${q.text && html`<pre dir="auto">${q.text}</pre>`}</details>`}
  <div class="row k-end">${q.state === "waiting" ? button("reject", w("q.reject"), q.id) : q.state === "rejected" ? button("reopen", w("q.back"), q.id) : null}${button("drop", w("remove"), q.id)}</div></article>`;
function inbox(): Html {
  const [now, done] = [waiting(), quotes().filter((q) => q.state !== "waiting")];
  return html`${band(w("q.title"), html`<form id="k-inbox" class="k-drop"><label>${w("q.paste")}<textarea id="k-text" name="text" rows="7" dir="auto"></textarea></label>
      <div class="k-side"><label>${w("q.channel")}<select id="k-channel" name="channel">${choose(CHANNELS.map((c) => [c, w(`ch.${c}`)]), "email")}</select></label>
      <label class="btn k-file"><span data-file>${ui.file?.name ?? w("q.file")}</span><input type="file" id="k-file" accept=".pdf,.png,.jpg,.jpeg,.webp,.xlsx,.csv,.tsv,.eml,.txt,.zip,image/*" /></label><small class="muted">${w("q.kinds")}</small>
      <div class="row"><button type="button" class="go" data-do="read" data-value="claude" ${ui.reading && "disabled"}>${w(ui.reading ? "q.reading" : "q.read")}</button><button type="button" data-do="read" data-value="rules" ${ui.reading && "disabled"}>${w("q.rules")}</button>${button("typed", w("q.manual"))}</div>
      <small class="muted">${w("q.claude.note")}</small></div></form>`, { lead: w("q.lead") })}
    ${band(w("q.waiting"), now.length ? html`<div class="cards k-wide">${now.map(quoteCard)}</div>` : nothing(w("q.none")))}
    ${done.length > 0 && band(w("q.done"), html`<details ${ui.done && "open"}><summary>${done.length}</summary><div class="cards k-wide">${done.slice(0, 60).map(quoteCard)}</div></details>`)}`;
}

// ---------- Planning ----------

function months(): Html {
  const list = timeline(orders(), instalments(), today(), lastRelease(), rates());
  const most = Math.max(1, ...list.map((m) => m.open.known + m.paid.known));
  return html`<div class="row k-key"><span><i class="a"></i>${w("pay.open")}</span><span><i class="b"></i>${w("pay.paid")}</span></div>
    <ol class="k-months">${list.map((m) => html`<li><details ${m.month === today().slice(0, 7) && m.dues.length > 0 && "open"}><summary><span class="k-when">${formatMonth(`${m.month}-01`)}</span>${bar([{ share: (100 * m.open.known) / most, tone: "a" }, { share: (100 * m.paid.known) / most, tone: "b" }], `${w("pay.open")}: ${ils(m.open.known)}, ${w("pay.paid")}: ${ils(m.paid.known)}`)}${m.dues.length ? html`<span class="k-sum">${sum(m.open)}</span>` : html`<b>${w("pay.empty")}</b>`}</summary>
      ${m.dues.length > 0 && html`<ul class="k-list">${m.dues.map((d) => html`<li><button type="button" class="k-row" data-do="${d.order ? "order" : "instalment"}" data-value="${d.order ?? d.instalment}"><span><bdi>${d.who}</bdi><small class="muted">${day(d.on)}${!d.order && `, ${w("pay.plan")}`}${d.paid && `, ${w("pay.paid")}`}</small></span><b>${cash(d.amount, d.currency)}</b></button></li>`)}</ul>`}${m.open.unknown + m.paid.unknown > 0 && html`<small class="muted">${w("unknown.count", { n: m.open.unknown + m.paid.unknown })}</small>`}</details></li>`)}</ol>
    ${orders().filter((o) => committed(o) && !delivered(o) && (unscheduled(o) ?? 0) > 0.005).map((o) => html`<p class="note warn">${w("pay.unscheduled")}: <bdi>${o.supplierName}</bdi>, ${cash(unscheduled(o), o.currency)}</p>`)}`;
}
/** What is still to pay, or what has to come back. */
export const dueFacts = (o: Order): Html => {
  const back = owedBack(o);
  return html`${!o.cancelled && !back.length && fact(w("o.due"), html`<b>${cash(stillDue(o), o.currency)}</b>`)}${back.length > 0 && fact(w("o.back"), html`<b>${back.map(cashOf).join(" + ")}</b>`)}`;
};
function orderCard(o: Order): Html {
  const b = balance(o);
  return html`<article class="card ${o.cancelled && "k-off"}"><div class="row between"><h3><bdi>${o.supplierName}</bdi></h3>${pill(o.cancelled ? w("o.cancelled") : stageName(o.stage))}</div>
    <p>${o.quantity !== null && `${formatNumber(o.quantity)} × `}${unitName(o.unit)}, <bdi>${short(o.product)}</bdi></p>
    <div class="row">${pill(`${w("o.allocation")}: ${w(`al.${o.allocation}` as Word)}`, { firm: "good", soft: "warn", unknown: "" }[firmness(o.allocation)])}${premiumPill(above({ product: o.product, unit: o.unit, price: o.unitPrice, currency: o.currency, supplier: o.supplier }, rates()))}${o.followUpOn && active(o) && !delivered(o) && pill(w("o.followup", { when: relativeDays(today(), o.followUpOn) }), o.followUpOn <= today() ? "warn" : "")}</div>
    <dl class="f">${fact(w("o.total"), cash(b.total, o.currency))}${fact(w("pay.paid"), cash(b.paid, o.currency))}${dueFacts(o)}${o.allocated !== null && fact(w("o.allocated"), `${formatNumber(o.allocated)}${o.quantity !== null ? ` / ${formatNumber(o.quantity)}` : ""}`)}${o.arrivesOn && fact(w("o.arrives"), day(o.arrivesOn))}${fact(w("o.shipping"), cashOf(o.shipping))}</dl>
    <div class="foot">${button("order", w("edit"), o.id)}</div></article>`;
}
/** Several things bought together from one store, under one order number. */
function purchaseCard(all: Order[]): Html {
  if (all.length === 1 && !all[0]!.number) return orderCard(all[0]!);
  const [o, live] = [all[0]!, all.filter(active)];
  const same = <T,>(of: (o: Order) => T): T | null => (new Set(all.map(of)).size === 1 ? of(o) : null);
  const sums = totals(all);
  const [stage, allocation, arrives, dispute] = [same((x) => x.stage), same((x) => x.allocation), same((x) => x.arrivesOn), same((x) => x.disputeBy)];
  const log = logOf(all);
  return html`<article class="card k-purchase ${!live.length && "k-off"}"><div class="row between"><h3><bdi>${o.supplierName}</bdi></h3>${pill(live.length ? (stage ? stageName(stage) : w("o.title")) : w("o.cancelled"), stage && live.length ? "good" : "")}</div>
    <p class="muted">${w("o.number")}: <bdi>${o.number}</bdi></p>
    <ul class="k-list">${all.map((x) => html`<li><button type="button" class="k-row" data-do="order" data-value="${x.id}"><span><bdi>${productName(x.product)}</bdi><small class="muted">${x.quantity !== null && `${formatNumber(x.quantity)} × `}${unitName(x.unit)}${x.cancelled && `, ${w("o.cancelled")}`}${!stage && `, ${stageName(x.stage)}`}${productById.get(x.product)?.release_date && `, ${w("o.release", { on: day(productById.get(x.product)!.release_date!) })}`}</small></span><b>${cash(balance(x).total, x.currency)}</b></button></li>`)}</ul>
    <dl class="f">${fact(w("o.goods"), cashOf(sums.goods))}${fact(w("o.postage"), cashOf(sums.shipping))}${fact(w("o.total"), html`<b>${cashOf(sums.total)}</b>`)}${fact(w("pay.paid"), cashOf(sums.paid))}${all.some((x) => owedBack(x).length) && fact(w("o.back"), html`<b>${all.flatMap(owedBack).map(cashOf).join(" + ")}</b>`)}${arrives && fact(w("o.arrives"), day(arrives))}${dispute && fact(w("o.dispute"), day(dispute))}</dl>
    ${live.length > 0 && allocation !== null && html`<div class="row">${pill(`${w("o.allocation")}: ${w(`al.${allocation}` as Word)}`, firmness(allocation) === "firm" ? "good" : "warn")}</div>`}
    ${log.length > 0 && html`<details><summary>${w("o.log")}</summary><ul>${log.slice(0, 12).map((l) => html`<li><small class="muted">${l.at.slice(0, 10)}</small> <span dir="auto">${l.text}</span></li>`)}</ul></details>`}</article>`;
}
function ordering(): Html {
  const all = purchases(orders());
  const made = all.filter((g) => g.some((o) => committed(o) || (o.cancelled && balance(o).paid > 0)));
  const rest = all.filter((g) => !made.includes(g));
  return html`${band(w("o.made"), made.length ? html`<div class="cards k-wide">${made.map(purchaseCard)}</div>` : nothing(w("o.made.none")), { button: button("order", w("o.add"), "", true) })}
    ${rest.length > 0 && band(w("o.open"), html`<div class="cards">${rest.map(purchaseCard)}</div>`, { lead: w("o.open.lead") })}`;
}
function planning(): Html {
  const b = budget();
  const p = plan();
  return html`${band(w("t.title"), targets().length ? targetRow() : nothing(w("t.none")), { button: button("target", w("t.add"), "", true) })}
    ${band(w("m.budget"), html`<div class="k-figures k-plain"><div><span>${w("m.budget")}</span><b>${p.budget ? cashOf(p.budget) : w("m.nobudget")}</b></div><div><span>${w("m.orders")}</span>${sum(b.orders)}</div><div><span>${w("m.deposits")}</span>${sum(b.deposits)}</div><div><span>${w("m.due")}</span>${sum(b.due)}</div><div><span>${w("m.shipping")}</span>${sum(b.shipping)}</div>${(b.refund.known > 0 || b.refund.unknown > 0) && html`<div><span>${w("m.refund")}</span>${sum(b.refund)}</div>`}<div><span>${w("m.planned")}</span>${sum(b.planned)}</div><div><span>${w("m.left")}</span>${left(b)}</div></div>
      ${(b.possible.known > 0 || b.possible.unknown > 0) && html`<p class="k-maybe"><span>${w("m.possible")}</span> ${sum(b.possible)} <small class="muted">${w("m.possible.note")}</small></p>`}
      <p class="muted small">${[p.maxPremium !== null && `${w("plan.premium")}: ${formatNumber(p.maxPremium)}`, p.suppliers.length > 0 && `${w("plan.suppliers")}: ${p.suppliers.map((s) => supplierById.get(s)?.name ?? s).join(", ")}`, p.destinations.length > 0 && `${w("plan.dest")}: ${p.destinations.map((d) => w(`plan.dest.${d}` as Word)).join(", ")}`].filter(Boolean).join(" · ")}</p>`, { button: button("plan", w("plan.settings")) })}
    ${band(w("pay.title"), months(), { lead: w("pay.lead"), button: button("instalment", w("pay.add")) })}
    <section class="band"><div class="in">${footnote()}</div></section>`;
}

// ---------- Scenarios ----------

function ways(s: SavedScenario, b: Budget): Html | null {
  const list = s.lines.length ? otherWays(s).map((way) => ({ way, o: outcome(reroute(s, way.forwarder), rates(), b) })) : [];
  return list.length ? html`<details><summary>${w("s.ways")}</summary><p class="muted small">${w("s.ways.text")}</p><ul class="k-list">${list.map(({ way, o }) => html`<li class="k-way"><div class="row between"><strong>${way.name ? html`<bdi>${way.name}</bdi>` : w("r.israel")}</strong><b>${o.total === null ? w("unknown") : atLeast(o.total, o.missing)}</b></div>
    ${o.warnings.length > 0 && html`<div class="row">${o.warnings.map((x) => pill(t(`route.warning.${x}`), "bad"))}</div>`}${o.missing.length > 0 && html`<small class="muted">${missingText(o.missing)}</small>`}<div>${button("reroute", w("s.ways.try"), `${s.id}:${way.forwarder ?? ""}`)}</div></li>`)}</ul></details>` : null;
}
function compare(): Html {
  const b = budget();
  const all = scenarios().map((s) => ({ s, o: outcome(s, rates(), b) }));
  const most = Math.max(1, ...all.map((x) => x.o.total ?? 0));
  return html`${band(w("s.title"), html`<div class="row">${(["one", "split", "orders", "firm"] as const).map((k) => button("preset", w(`s.${k}`), k))}${button("preset", w("s.new"), "new")}</div>
    ${all.length ? html`<div class="k-compare">${all.map(({ s, o }) => html`<article class="card"><h3 dir="auto">${s.name}</h3>${outcomeCard(s, o, most)}<div class="foot">${button("scenario", w("edit"), s.id)}${button("copy", w("s.copy"), s.id)}</div>${ways(s, b)}</article>`)}</div>` : nothing(w("s.none"))}`, { lead: w("s.lead") })}
    <section class="band"><div class="in">${footnote()}</div></section>`;
}

// ---------- Exposure ----------

function exposureCard(e: Exposure): Html {
  const s = ui.by === "supplier" ? supplierById.get(e.key) : undefined;
  const now = s ? scores(s.id) : null;
  const note = s && (fromSite().notes as Record<string, string> | undefined)?.[s.id];
  return html`<article class="card"><div class="row between"><h3><bdi>${ui.by === "country" ? country(e.key || null) : e.name}</bdi></h3><div class="k-price">${sum(e.atRisk)}</div></div>
    ${bar([{ share: e.share, tone: "a" }], w("e.share", { n: Math.round(e.share) }))}<p class="small muted">${w("e.share", { n: Math.round(e.share) })}${ui.by === "supplier" && `, ${country(e.country)}`}</p>
    ${now && html`<p>${now.score === null ? w("e.noscore") : w("e.score", { n: now.score })}</p>`}
    <dl class="f">${fact(w("m.deposits"), sum(e.deposits))}${fact(w("m.due"), sum(e.due))}${(e.refund.known > 0 || e.refund.unknown > 0) && fact(w("m.refund"), sum(e.refund))}${fact(w("e.nonref"), sum(e.nonRefundable))}${fact(w("e.refunk"), sum(e.refundUnknown))}${fact(w("e.open"), e.open)}${fact(w("e.prepaid"), e.prepaid)}${fact(w("e.softs"), e.soft)}${e.units.length > 0 && fact(w("e.waiting"), e.units.map((u) => `${formatNumber(u.quantity)} × ${unitName(u.unit)} ${short(u.product)}`).join(", "))}</dl>
    ${now && now.risks.length > 0 && html`<details><summary>${w("e.risks")} (${now.risks.length})</summary><ul>${now.risks.map((r) => html`<li>${say(r)}</li>`)}</ul></details>`}
    ${note && html`<p class="note"><small class="muted">${w("e.note")}</small><br /><span dir="auto">${note}</span></p>`}
    <div class="foot">${e.orders.map((o) => button("order", `${short(o.product)}, ${stageName(o.stage)}`, o.id))}</div></article>`;
}
function risk(): Html {
  const all = exposure(orders(), rates(), ui.by);
  const found = current();
  const possible = budget().possible;
  return html`${band(w("e.title"), html`<div class="row" role="group">${(["supplier", "country"] as const).map((k) => html`<button type="button" data-do="by" data-value="${k}" aria-pressed="${String(ui.by === k)}">${w(`e.by.${k}`)}</button>`)}</div>
      ${all.length ? html`<div class="cards">${all.map(exposureCard)}</div>` : nothing(w("e.none"))}
      ${(possible.known > 0 || possible.unknown > 0) && html`<p class="k-maybe"><span>${w("m.possible")}</span> ${sum(possible)} <small class="muted">${w("m.possible.note")}</small></p>`}`, { lead: w("e.lead") })}
    ${band(w("a.title"), found.length ? html`<ul class="k-list">${found.map(alertCard)}</ul>` : nothing(w("a.none")), { lead: w("a.lead"), button: button("limits", w("a.limits")) })}
    <section class="band"><div class="in">${footnote()}</div></section>`;
}

// ---------- Backup and history ----------

const HIDE = new Set(["rev", "updatedAt", "id"]);
function difference(before: Data | null, after: Data | null): [string, unknown, unknown][] {
  const keys = new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]);
  return [...keys].filter((k) => !HIDE.has(k) && JSON.stringify(before?.[k]) !== JSON.stringify(after?.[k])).map((k) => [k, before?.[k], after?.[k]]);
}
const FIELD: Partial<Record<string, Word>> = { supplierName: "o.supplier", stage: "o.stage", quantity: "t.quantity", allocated: "o.allocated", received: "o.received", unitPrice: "o.price", currency: "pay.currency", deposit: "o.deposit", paid: "pay.paid", refunded: "o.refunded", refundFor: "o.refundfor", payments: "o.payments", shipping: "o.shipping", allocation: "o.allocation", refundable: "o.refundable", confirmBy: "o.confirmby", arrivesOn: "o.arrives", followUpOn: "o.follow", product: "t.product", unit: "t.unit", budget: "m.budget", maxPremium: "plan.premium", suppliers: "plan.suppliers", name: "s.name", amount: "pay.amount", due: "pay.on", cancelled: "o.cancelled", number: "o.number", disputeBy: "o.dispute", shippingPaid: "o.postage.paid", stores: "g.stores", text: "n.title" };
interface Entry { id: string; at: string; path: string; before: Data | null; deleted: boolean }
export const history = (): Entry[] => rows.history.map((r) => ({ id: r.id, ...(r.data as unknown as Omit<Entry, "id">) })).toSorted((a, b) => b.id.localeCompare(a.id));
/** What a record looked like after this change: what the next change replaced, or what is there now. */
function after(list: Entry[], i: number): Data | null {
  const e = list[i]!;
  if (e.deleted) return null;
  for (let j = i - 1; j >= 0; j--) if (list[j]!.path === e.path) return list[j]!.before;
  const [kind, id] = e.path.split("/") as [keyof typeof rows, string];
  return rows[kind]?.find((r) => r.id === id)?.data ?? null;
}
const settingName = (id: string): string => (id === "wallet" ? w("v.wallet") : id.startsWith("ready.") ? `${w("p.ready")}: ${supplierById.get(id.slice(6))?.name ?? id.slice(6)}` : id.startsWith("note.") ? `${w("n.title")}: ${supplierById.get(id.slice(5))?.name ?? id.slice(5)}` : id.replace(/^(site|col|view)\./, ""));
function changes(): Html {
  const list = history();
  if (!list.length) return nothing(w("d.history.none"));
  return html`<ul class="k-list">${list.slice(0, ui.history).map((e, i) => {
    const now = after(list, i);
    const [kind, id] = e.path.split("/") as [string, string];
    const who = String((e.before ?? now)?.supplierName || (e.before ?? now)?.name || (kind === "targets" ? short(String((e.before ?? now)?.product)) : kind === "settings" ? settingName(id) : ""));
    const rowsOf = difference(e.before, now);
    return html`<li class="card"><div class="row between"><span>${pill(w(e.deleted ? "d.deleted" : e.before ? "d.changed" : "d.created"), e.deleted ? "bad" : e.before ? "" : "good")} ${w(`kind.${kind}` as Word)} <bdi>${who}</bdi></span><small class="muted">${new Date(e.at).toLocaleString(he() ? "he-IL" : "en-GB", { dateStyle: "medium", timeStyle: "short" })}</small></div>
      ${e.before && kind !== "quotes" && html`<details><summary>${w("d.compare")}</summary><div class="scroll"><table><thead><tr><th>${w("d.field")}</th><th>${w("a.before").length > 0 && (he() ? "לפני" : "Before")}</th><th>${he() ? "אחרי" : "After"}</th></tr></thead><tbody>${rowsOf.slice(0, 40).map(([k, a, b]) => html`<tr><td>${FIELD[k] ? w(FIELD[k]) : k}</td><td dir="auto">${text(a).slice(0, 300)}</td><td dir="auto">${text(b).slice(0, 300)}${typeof a === "number" && typeof b === "number" && a > 0 && html` <small class="muted">(${percent((100 * (b - a)) / a)})</small>`}</td></tr>`)}</tbody></table></div></details>`}
      ${e.before && html`<div class="row">${button("undo", w("d.undo"), e.id)}</div>`}</li>`;
  })}</ul>${list.length > ui.history && button("older", w("more", { n: list.length - ui.history }))}`;
}
function data(): Html {
  const kept = fromSite();
  const size = (x: unknown) => (Array.isArray(x) ? x.length : x && typeof x === "object" ? Object.keys(x).length : 0);
  const days = [...new Set(rows.backups.map((r) => String(r.data.day)))].toSorted().toReversed();
  return html`${band(w("d.site"), html`<div class="row"><label class="btn go k-file"><span>${w("d.site.choose")}</span><input type="file" id="k-site" accept=".json,application/json" /></label>${app.save && button("sitefile", w("d.site.back"))}</div>${(Object.keys(kept).length > 0 || shelf().collections.length > 0) && html`<p class="muted">${w("d.site.kept")}: ${w("d.site.items", { b: size(kept.bookmarks), n: size(forTheSite().notes), h: size(kept.collection), c: shelf().collections.filter((c) => !c.deleted).length })}</p>`}`, { lead: w("d.site.text") })}
    ${band(w("d.export"), app.save ? html`<div class="row">${button("excel", w("d.excel"), "", true)}${button("csv", w("d.csv"))}${button("json", w("d.json"))}</div><label class="k-narrow">${w("d.password")}<input type="password" id="k-lock" autocomplete="new-password" /><small>${w("d.password.text")}</small></label>` : nothing(w("d.nodownload")), { lead: w("d.lead") })}
    ${band(w("d.restore"), html`<div class="row"><label class="btn k-file"><span>${w("d.restore.file")}</span><input type="file" id="k-restore" accept=".json,application/json" /></label></div><h3>${w("d.auto")}</h3><p class="muted">${w("d.auto.text")}</p>${days.length ? html`<div class="row">${days.slice(0, 24).map((d) => button("restore", w("d.restore.do", { on: day(d) }), d))}</div>` : nothing(w("d.auto.none"))}`)}
    ${band(w("d.history"), changes())}
    ${band(w("d.wipe"), html`<p>${w("d.wipe.text")}</p><div class="row"><label class="k-narrow">${w("d.wipe.word")}<input type="text" id="k-wipe" autocomplete="off" /></label>${button("wipe", w("d.wipe"))}</div>`)}`;
}

export const VIEWS: Record<Page, () => Html> = { home, ready: prepare, orders: ordering, quotes: inbox, plan: planning, compare, suppliers: shops, risk, data };
