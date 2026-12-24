/** The owner's own supplier screen: collections, notes, and what they already have with each store. */
import { supplierById, suppliers, type Supplier } from "../src/data";
import { games } from "../src/game";
import { html, type Html } from "../src/html";
import { formatNumber, t as site } from "../src/i18n";
import { shippingStatus } from "../src/stores";
import { committed } from "./calc";
import { guard, keep, notice, show } from "./forms";
import { app, base, choose, country, day, dropdown, fromSite, input, notes, orders, pill, rates, rows, say, scores, shelf, short, stageName, supplierList, views } from "./state";
import { find, GROUPS, IDEAS, reaches, REACH, storesFor, type Collection, type Idea, type Relation, type SavedView, type Shelf } from "./shelf";
import { w, type Word } from "./text";
import { band, button, nothing, ui } from "./views";

const SITE = "https://almogma.github.io/NT/";
const PAGE = 24;
const out = (hash: string, label: string): Html => html`<a class="btn" href="${SITE}${hash}" target="_blank" rel="noopener">${label}</a>`;
const alive = (s: Shelf): Collection[] => s.collections.filter((c) => !c.deleted);
/** What a search looks through: the store's name and place, in the language on screen, and the owner's note. */
const words = (s: Supplier): string => `${s.name} ${s.country ?? ""} ${country(s.country)} ${s.city ?? ""}`;
const groups = (s: Shelf): [string, string][] => [["", w("g.all")], ...GROUPS.map((g): [string, string] => [g, w(`g.${g}`)]), ...alive(s).map((c): [string, string] => [`col.${c.id}`, c.name])];
const reach = (): [string, string][] => [["", w("to.any")], ...REACH.map((r): [string, string] => [r, w(`to.${r}`)])];

const TONE = { yes: "good", no: "bad", unknown: "", reverify: "warn" } as const;
function pills(s: Supplier, r: Relation, saved: boolean): Html {
  const [israel, usa] = [reaches(s, "israel", r), reaches(s, "shipmycards", r)];
  return html`<div class="row k-pills">${pill(r.answered !== null ? w(r.answered ? "g.told.yes" : "g.told.no") : israel === "reverify" ? w("g.israel.reverify") : site(`ship.${shippingStatus(s)}`), TONE[israel])}${pill(w(`g.usa.${usa}`), TONE[usa])}
    ${r.account && pill(`${w("g.state")}: ${w(`as.${r.account}`)}`, r.account === "active" ? "good" : r.hasAccount ? "warn" : "")}${!r.hasAccount && r.required && pill(w("g.required"), "warn")}
    ${r.bought > 0 && pill(w("g.bought"), "good")}${r.talking > 0 && pill(w("g.talking"))}${saved && pill(w("g.saved"))}</div>`;
}
function card(s: Supplier, all: Shelf, inside: Collection | undefined): Html {
  const r = all.relation(s.id);
  const note = all.notes.get(s.id)?.text;
  const { score } = scores(s.id);
  const mine = alive(all).filter((c) => c.stores.includes(s.id));
  return html`<article class="card k-shop"><div class="row between"><h3><bdi>${s.name}</bdi></h3>${score === null ? html`<small class="muted">${w("g.unrated")}</small>` : html`<b title="${w("g.score")}">${score}/100</b>`}</div>
    <p class="muted">${country(s.country)}${s.city && html`, <bdi>${s.city}</bdi>`}</p>${pills(s, r, all.saved.includes(s.id))}
    ${note && html`<p class="k-note" dir="auto">${note.length > 220 ? `${note.slice(0, 220)}…` : note}</p>`}
    ${mine.length > 0 && html`<p class="muted small">${w("g.in")}: ${mine.map((c, i) => html`${i > 0 && ", "}<bdi>${c.name}</bdi>`)}</p>`}
    <div class="row">${button("shop", w("g.edit"), s.id)}${inside && button("leave", w("g.leave"), `${inside.id}:${s.id}`)}${out(`#/suppliers?id=${s.id}`, w("g.open"))}</div></article>`;
}

export function shops(): Html {
  const all = shelf();
  const mine = alive(all);
  const filter = ui.shops;
  const inside = mine.find((c) => filter.by === `col.${c.id}`);
  const found = find(all, filter, words);
  const lists = games.flatMap((g) => {
    const kept = fromSite()[g.path ? `${g.id}.lists` : "lists"];
    return (Array.isArray(kept) ? (kept as { name: string; page: string; query: string }[]) : []).filter((l) => /^[a-z]+$/.test(l?.page)).map((l) => ({ ...l, path: g.path }));
  });
  const ideas = IDEAS.filter((i) => !mine.some((c) => c.id === `idea-${i}`));
  return html`${band(w("g.title"), html`${mine.length ? html`<div class="cards k-cols">${mine.map((c) => html`<article class="card"><div class="row between"><h3><bdi>${c.name}</bdi></h3><b>${formatNumber(c.stores.length)}</b></div>
      <p class="muted">${c.stores.length ? html`${c.stores.slice(0, 3).map((id, i) => html`${i > 0 && ", "}<bdi>${supplierById.get(id)?.name ?? id}</bdi>`)}${c.stores.length > 3 && ` ${w("g.more", { n: c.stores.length - 3 })}`}` : w("g.empty")}</p>
      <div class="row">${button("openset", w("g.show"), c.id)}${button("set", w("edit"), c.id)}</div></article>`)}</div>` : nothing(w("g.none"))}
    ${ideas.length > 0 && html`<h3>${w("g.ideas")}</h3><p class="muted">${w("g.ideas.text")}</p><div class="row">${ideas.map((i) => button("idea", w(`i.${i}`), i))}</div>`}`, { lead: w("g.lead"), button: button("set", w("g.new"), "", true) })}
    ${band(w("g.stores"), html`<div class="pair k-find">${html`<label>${w("g.find")}<input id="k-find" type="search" value="${filter.q}" autocomplete="off" maxlength="80" /></label>`}
        <label>${w("g.group")}<select id="k-by">${choose(groups(all), filter.by)}</select></label><label>${w("g.to")}<select id="k-to">${choose(reach(), filter.to)}</select></label></div>
      <div class="row">${views().map((v) => html`<span class="k-view">${button("view", v.name, v.id)}${html`<button type="button" data-do="unview" data-value="${v.id}" aria-label="${w("g.view.remove", { name: v.name })}">×</button>`}</span>`)}${(filter.by || filter.to || filter.q) && html`${button("saveview", w("g.view.save"))}${button("allshops", w("g.clear"))}`}</div>
      <p role="status">${w("g.count", { n: formatNumber(found.length), all: formatNumber(suppliers.length) })}</p>
      ${found.length ? html`<div class="cards">${found.slice(0, filter.shown).map((s) => card(s, all, inside))}</div>` : nothing(w("g.nofound"))}
      ${found.length > filter.shown && html`<div class="row">${button("moreshops", w("more", { n: found.length - filter.shown }))}</div>`}`, { lead: w("g.stores.lead") })}
    ${lists.length > 0 && band(w("g.lists"), html`<div class="row">${lists.map((l) => out(`${l.path}#/${l.page}${l.query ? `?${l.query}` : ""}`, l.name))}</div>`, { lead: w("g.lists.lead") })}`;
}

// ---------- Changes ----------

const now = (): string => new Date().toISOString();
/** Every change starts from the record as it is now, so two devices that add different stores both keep theirs. */
async function change(id: string, edit: (c: Collection) => Partial<Collection>, quiet = false): Promise<boolean> {
  const from = base("settings", `col.${id}`);
  const c = shelf().collections.find((x) => x.id === id) ?? { id, name: "", stores: [], createdAt: now(), changedAt: "", deleted: false };
  return keep("settings", `col.${id}`, { ...c, ...edit(c), changedAt: now() }, from, quiet);
}
export function editShop(id: string, draft?: { text: string; sets: string[] }): void {
  const s = supplierById.get(id);
  if (!s) return;
  const all = shelf();
  const before = alive(all).filter((c) => c.stores.includes(id)).map((c) => c.id);
  const from = base("settings", `note.${id}`);
  const old = notes().get(id);
  const r = all.relation(id);
  const mine = orders().filter((o) => o.supplier === id && !o.cancelled);
  const answer = rows.replies.find((x) => x.id === id)?.data;
  show({
    kind: "shop", id, title: s.name, draft: draft ?? { text: old?.text ?? "", sets: before },
    body: (d) => html`${pills(s, r, all.saved.includes(id))}
      <label>${w("n.title")}<textarea id="k-note" name="text" rows="5" maxlength="4000" dir="auto">${d.text}</textarea><small>${w("n.private")}</small></label>
      <fieldset><legend>${w("g.title")}</legend>${alive(shelf()).map((c) => html`<label class="check"><input type="checkbox" id="k-set-${c.id}" name="set" value="${c.id}" ${d.sets.includes(c.id) && "checked"} /><bdi>${c.name}</bdi></label>`)}${input("fresh", w("g.fresh"), "")}</fieldset>
      ${mine.length > 0 && html`<h3>${w("o.title")}</h3><ul>${mine.map((o) => html`<li>${stageName(o.stage)}: ${short(o.product)}${committed(o) && html` ${pill(w("g.bought"), "good")}`}</li>`)}</ul>`}
      ${Boolean(answer?.text) && html`<h3>${w("g.reply")}</h3><details><summary>${answer?.at ? day(String(answer.at).slice(0, 10)) : w("undated")}</summary><pre dir="auto">${String(answer!.text)}</pre></details>`}
      ${scores(id).risks.length > 0 && html`<h3>${w("g.risks")}</h3><ul>${scores(id).risks.map((x) => html`<li>${say(x)}</li>`)}</ul>`}
      <div class="row"><a class="btn" data-do="close" href="#desk-accounts">${w("p.accounts")}</a>${s.website && html`<a class="btn" href="${/^https:/.test(s.website) ? s.website : "#"}" target="_blank" rel="noopener">${w("g.website")}</a>`}</div>`,
    change(d, name, value, field) {
      if (name === "text") d.text = value;
      if (name === "set") d.sets = field.checked ? [...d.sets, field.value] : d.sets.filter((x) => x !== field.value);
      if (name === "fresh") (d as { fresh?: string }).fresh = value;
    },
    async submit(d) {
      if (d.text.trim() !== (old?.text ?? "") && !(await keep("settings", `note.${id}`, { text: d.text.trim(), seen: old ? [...new Set([...old.seen, old.text])].filter(Boolean).slice(-20) : [], from: old?.from ?? "" }, from, true))) return false;
      for (const c of d.sets.filter((x) => !before.includes(x))) if (!(await change(c, ({ stores }) => ({ stores: [...new Set([...stores, id])] }), true))) return false;
      for (const c of before.filter((x) => !d.sets.includes(x))) if (!(await change(c, ({ stores }) => ({ stores: stores.filter((x) => x !== id) }), true))) return false;
      const fresh = (d as { fresh?: string }).fresh?.trim();
      if (fresh) await change(crypto.randomUUID(), () => ({ name: fresh.slice(0, 80), stores: [id] }), true);
      notice(w("saved"));
    },
  });
}
export function editSet(id = "", draft?: { id: string; name: string; stores: string[] }): void {
  const old = shelf().collections.find((c) => c.id === id && !c.deleted);
  const before = old?.stores ?? [];
  show({
    kind: "set", id, title: w(old ? "g.one" : "g.new"), draft: draft ?? { id: id || crypto.randomUUID(), name: old?.name ?? "", stores: [...before] },
    body: (d) => html`${input("name", w("g.name"), d.name, "text", { required: true })}
      ${dropdown("add", w("g.add"), [["", w("g.pick")], ...supplierList().filter(([s]) => !d.stores.includes(s))], "")}
      <ul class="k-in">${d.stores.map((s) => html`<li><bdi>${supplierById.get(s)?.name ?? s}</bdi><button type="button" data-do="out" data-value="${s}" aria-label="${w("g.out", { name: supplierById.get(s)?.name ?? s })}">×</button></li>`)}</ul>${!d.stores.length && nothing(w("g.empty"))}`,
    change(d, name, value) {
      if (name === "name") d.name = value;
      if (name === "add" && value) return ((d.stores = [...d.stores, value]), true);
    },
    press: (d, action, value) => action === "out" && ((d.stores = d.stores.filter((s) => s !== value)), true),
    submit: (d) => d.name.trim() !== "" && change(d.id, ({ stores }) => ({ name: d.name.trim().slice(0, 80), stores: [...stores.filter((s) => d.stores.includes(s) || !before.includes(s)), ...d.stores.filter((s) => !stores.includes(s) && !before.includes(s))] })),
    ...(old && { remove: async () => void (await change(id, () => ({ name: "", stores: [], deleted: true }), true)) }),
  });
}

/** The fields hold what is on screen, and a redraw keeps them, so both move together. */
function filterBy(next: Partial<SavedView>): void {
  Object.assign(ui.shops, { shown: PAGE }, next);
  for (const [id, value] of [["k-by", ui.shops.by], ["k-to", ui.shops.to], ["k-find", ui.shops.q]] as const) {
    const field = document.getElementById(id) as HTMLInputElement | null;
    if (field) field.value = value;
  }
}
export function filterField(id: string, value: string): boolean {
  const key = ({ "k-by": "by", "k-to": "to", "k-find": "q" } as const)[id];
  if (key) Object.assign(ui.shops, { [key]: value, shown: PAGE });
  return key !== undefined;
}
/** `redraw` is for changes of what is shown. A change of a record draws the page by itself. */
export const shopActions = (redraw: () => void): Record<string, (value: string) => unknown> => ({
  shop: (v) => editShop(v),
  set: (v) => editSet(v),
  leave: (v) => guard(async () => void (await change(v.split(":")[0]!, ({ stores }) => ({ stores: stores.filter((s) => s !== v.split(":")[1]) })))),
  idea: (v) => guard(async () => {
    const saved = fromSite().blocked;
    const stores = storesFor(v as Idea, shelf(), scores, rates(), Array.isArray(saved) ? (saved as string[]) : []);
    if (await change(`idea-${v}`, () => ({ name: w(`i.${v}` as Word), stores: stores ?? [], deleted: false }), true)) notice(w("g.made", { n: stores?.length ?? 0 }));
  }),
  openset: (v) => { filterBy({ by: `col.${v}`, to: "", q: "" }); redraw(); document.getElementById("k-by")?.focus(); document.querySelector(".k-find")?.scrollIntoView({ block: "center" }); },
  allshops: () => (filterBy({ by: "", to: "", q: "" }), redraw()),
  moreshops: () => ((ui.shops.shown += PAGE), redraw()),
  view: (v) => { const x = views().find((y) => y.id === v); if (x) (filterBy(x), redraw()); },
  unview: (v) => guard(() => app.vault!.remove("settings", `view.${v}`)),
  saveview: () => {
    const { by, to, q } = ui.shops;
    show({
      kind: "view", id: "", title: w("g.view.save"), draft: { name: "" },
      body: (d) => input("name", w("g.view.name"), d.name, "text", { required: true }),
      change(d, _, value) { d.name = value; },
      submit: (d) => d.name.trim() !== "" && keep("settings", `view.${crypto.randomUUID()}`, { name: d.name.trim().slice(0, 80), by, to, q }, null),
    });
  },
});
