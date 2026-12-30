/** The screen that says, store by store, whether an order could be placed the minute it opens. */
import { supplierById, suppliers } from "../src/data";
import { today } from "../src/dates";
import { html, type Html } from "../src/html";
import { formatNumber, t as site } from "../src/i18n";
import { accountOf } from "../src/accounts";
import { base, choose, day, dropdown, fact, pill, rows, scores, shelf, supplierList } from "./state";
import { guard, keep, show } from "./forms";
import { important, inOrder, marksIn, NO_MARKS, readiness, WAYS, walletIn, type Check, type Marks, type Readiness, type Records, type State } from "./ready";
import { w, type Word } from "./text";
import { band, button, nothing, ui } from "./views";

const SITE_ANSWERS = "https://almogma.github.io/NT/#/orders?view=stores";
const PAGE = 24;
const TONE: Record<State, string> = { ready: "good", missing: "bad", unknown: "warn" };
const score = (id: string): number | null => scores(id).score;
const records = (): Records => ({ settings: rows.settings, accounts: rows.accounts, addresses: rows.addresses, relation: shelf().relation });
const ways = (list: readonly string[]): string => list.map((k) => site(`pay.${k as "paypal"}`)).join(", ");
const YES_NO = (yes: Word = "yes", no: Word = "no", none: Word = "v.notchecked"): [string, string][] => [["", w(none)], ["yes", w(yes)], ["no", w(no)]];
const link = (url: string | null | undefined, label: string, go = false): Html | null => (url && /^https:/.test(url) ? html`<a class="btn ${go && "go"}" href="${url}" target="_blank" rel="noopener">${label}</a>` : null);

const line = (label: Word, check: Check, text: string): Html => html`<div class="k-check3"><dt>${w(label)}</dt><dd>${pill(w(`v.state.${check.state}`), TONE[check.state])}<span>${text}</span></dd></div>`;
const lines = (r: Readiness): Html => html`<dl class="k-checks">${line("v.address", r.address, w(`v.${r.address.why}` as Word, { to: r.address.use ? w(`v.to.${r.address.use}`) : "" }))}${line("v.account", r.account, w(`v.${r.account.why}` as Word))}${line("v.pay", r.pay, w(`v.${r.pay.why}` as Word, { ways: ways(r.pay.ways) }))}</dl>`;

function card(r: Readiness, all: Records): Html {
  const s = supplierById.get(r.id)!;
  const seen = r.open.map((o) => o.checked_at).toSorted().at(-1);
  const register = r.account.why === "account.open" ? accountOf(r.id)?.register_url : null;
  return html`<article class="card k-shop" data-shop="${r.id}"><div class="row between"><h3><bdi>${s.name}</bdi></h3>${score(r.id) !== null && html`<b title="${w("g.score")}">${score(r.id)}/100</b>`}</div>
    <div class="row k-pills">${pill(w(`v.state.${r.state}`), TONE[r.state])}${seen && pill(w("v.openon", { on: day(seen.slice(0, 10)) }), "good")}${all.relation(r.id).bought > 0 && pill(w("v.bought"))}</div>
    ${lines(r)}
    <div class="foot">${button("ready", w("v.edit"), r.id)}${link(register, w("v.account"))}${link(r.open[0]?.url ?? s.website, w("v.shop"))}</div></article>`;
}

export function prepare(): Html {
  const all = records();
  const list = inOrder(important(suppliers, all, score).map((s) => readiness(s, all)), score);
  const wallet = walletIn(all.settings);
  const filters: [typeof ui.ready.state, string, number][] = [["", w("v.all"), list.length], ["open", w("v.open"), list.filter((r) => r.open.length).length], ...(["ready", "missing", "unknown"] as const).map((x): [State, string, number] => [x, w(`v.state.${x}`), list.filter((r) => r.state === x).length])];
  const shown = list.filter((r) => !ui.ready.state || (ui.ready.state === "open" ? r.open.length > 0 : r.state === ui.ready.state));
  const marks = marksIn(all.settings);
  const out = [...marks].filter(([id, m]) => m.list === "out" && supplierById.has(id));
  const listed = new Set(list.map((r) => r.id));
  return html`<section class="band k-first"><div class="in"><h2>${w("v.title")}</h2><p>${w("v.lead")}</p>
      <div class="k-figures">${filters.map(([value, label, n]) => html`<button type="button" class="k-figure" data-do="readyshow" data-value="${value}" aria-pressed="${String(ui.ready.state === value)}"><span>${label}</span><b>${formatNumber(n)}</b></button>`)}</div></div></section>
    ${band(w("v.wallet"), html`<div class="k-wallet">${WAYS.map((k) => html`<label><span>${site(`pay.${k}`)}${["bank_transfer", "wise", "crypto"].includes(k) && html` <small class="muted">(${w("v.nosafe")})</small>`}</span><select id="k-way-${k}" data-way="${k}">${choose(YES_NO("v.have", "v.havenot", "v.unsaid"), wallet[k] ?? "")}</select></label>`)}</div>`, { lead: w("v.wallet.lead") })}
    ${band(w("v.stores"), html`<p class="muted">${w("v.how")}</p>
      ${shown.length ? html`<div class="cards">${shown.slice(0, ui.ready.shown).map((r) => card(r, all))}</div>` : nothing(w("v.none"))}
      ${shown.length > ui.ready.shown && html`<div class="row">${button("readymore", w("more", { n: shown.length - ui.ready.shown }))}</div>`}
      <div class="pair k-narrow">${html`<label>${w("v.add")}<select id="k-readyadd">${choose([["", w("g.pick")], ...supplierList().filter(([id]) => !listed.has(id))], "")}</select></label>`}</div>
      ${out.length > 0 && html`<details><summary>${w("v.takenout", { n: out.length })}</summary><ul class="k-in">${out.map(([id]) => html`<li><bdi>${supplierById.get(id)!.name}</bdi>${button("readyback", w("v.back"), id)}</li>`)}</ul></details>`}`, { lead: w("v.stores.lead"), button: html`<a class="btn" href="${SITE_ANSWERS}" target="_blank" rel="noopener">${w("v.answers")}</a>` })}`;
}

// ---------- Changes ----------

const saveMarks = (id: string, next: Marks, from = base("settings", `ready.${id}`), quiet = false): Promise<boolean> => keep("settings", `ready.${id}`, next, from, quiet);
const marksOf = (id: string): Marks => marksIn(rows.settings).get(id) ?? NO_MARKS;
const FIELDS = ["name", "line1", "line2", "city", "state", "zip", "country", "phone", "email"] as const;

export function editReady(id: string, draft?: Marks): void {
  const s = supplierById.get(id);
  if (!s) return;
  const from = base("settings", `ready.${id}`);
  const before = marksOf(id);
  show({
    kind: "ready", id, title: s.name, draft: draft ?? { ...before },
    body: (d) => {
      const r = readiness(s, records(), d);
      const to = r.address.use;
      const address = to && rows.addresses.find((a) => a.id === to)?.data;
      return html`${lines(r)}<p class="muted">${w("v.how")}</p>
        <div class="pair">${dropdown("guest", w("v.q.guest"), YES_NO(), d.guest)}${dropdown("pay", w("v.q.pay"), YES_NO(), d.pay)}${dropdown("forwarder", w("v.q.forwarder"), YES_NO(), d.forwarder)}</div>
        ${before.on && html`<small class="muted">${w("v.checked", { on: day(before.on) })}</small>`}
        ${address && html`<details><summary>${w("v.copy")}: ${w(`v.to.${to!}`)}</summary>${to !== "israel" && html`<p class="small muted">${w("v.billing")}</p>`}<dl class="f">${FIELDS.filter((f) => address[f]).map((f) => fact(w(`v.f.${f}`), html`<bdi dir="ltr">${String(address[f])}</bdi> ${button("copyline", w("v.copybtn"), String(address[f]))}`))}</dl></details>`}
        <div class="row"><a class="btn" data-do="close" href="#desk-accounts">${w("v.accounts")}</a>${link(s.website, w("v.shop"))}</div>
        <label class="check"><input type="checkbox" id="k-out" name="out" ${d.list === "out" && "checked"} />${w("v.out")}</label>`;
    },
    change(d, name, value) {
      if (name === "out") return void (d.list = value === "true" ? "out" : before.list === "out" ? "" : before.list);
      Object.assign(d, { [name]: value });
      return true;
    },
    press(_, action, value) {
      // The answer goes on the button, because the page's own message line is behind the open window.
      const b = document.activeElement;
      const say = (word: Word) => b?.matches("[data-do=copyline]") && (b.textContent = w(word));
      if (action === "copyline") void navigator.clipboard.writeText(value).then(() => say("v.copied"), () => say("v.copyfail"));
    },
    submit(d) {
      const looked = (["guest", "pay", "forwarder"] as const).some((k) => d[k] !== before[k]);
      return saveMarks(id, { ...d, on: looked ? today() : d.on }, from);
    },
  });
}
/** Fields on the page itself that are saved the moment they change. */
export function readyField(field: HTMLSelectElement): boolean {
  const way = field.dataset.way;
  if (way) void guard(async () => void (await keep("settings", "wallet", { ...base("settings", "wallet"), [way]: field.value })));
  else if (field.id === "k-readyadd" && field.value) {
    const id = field.value;
    field.value = "";
    void guard(async () => void (await saveMarks(id, { ...marksOf(id), list: "in" })));
  } else return false;
  return true;
}
export const readyActions = (redraw: () => void): Record<string, (value: string) => unknown> => ({
  ready: (v) => editReady(v),
  readyshow: (v) => (Object.assign(ui.ready, { state: v, shown: PAGE }), redraw()),
  readymore: () => ((ui.ready.shown += PAGE), redraw()),
  readyback: (v) => guard(async () => void (await saveMarks(v, { ...marksOf(v), list: "" }))),
});
