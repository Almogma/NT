/** The purchasing part of the private page. The page itself, with the store accounts, is account-desk/index.html. */
import "./desk.css";
import { productById } from "../src/data";
import { today } from "../src/dates";
import { html } from "../src/html";
import { setLang, t } from "../src/i18n";
import { balance, type Deal } from "../src/mine";
import { toCsv } from "../src/view";
import { baselineOf, confirmedUnits, dues, exposure, money, progress, purchaseOf } from "./calc";
import { approve, editInstalment, editLimits, editOrder, editPlan, editQuote, editScenario, editTarget, guard, keep, notice, open, scenarioById, sure } from "./forms";
import { receive } from "./inbox";
import { newOrder, type Channel, type Order, type SavedScenario } from "./model";
import { editReady, readyActions, readyField } from "./prepare";
import { blankScenario, fill, forwarderOf, reroute } from "./scenario";
import { editSet, editShop, filterField, shopActions } from "./shops";
import { joinCollection, joinNote, readCollections } from "./shelf";
import { toXlsx, type Cell } from "./sheets";
import { app, base, forTheSite, fromSite, gameOf, he, instalments, loaded, notes, orders, plan, productName, quotes, rates, rows, scenarios, scores, shelf, short, stageName, targets, unitName } from "./state";
import { w } from "./text";
import { history, PAGES, ui, VIEWS, waiting, current, type Page } from "./views";
import { checkBackup, dealsIn, isLocked, joinSettings, KEEP_VERSIONS, KEPT, lock, readSiteFile, siteFile, unlock, Vault, type Backup, type Data, type Db } from "./vault";

type Tab = Page | "accounts";
interface Claude {
  use(name: string): Promise<unknown>;
}
const claude = (window as unknown as { claude?: Claude }).claude;
const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const root = $("desk");
const accounts = $("accounts");
let tab: Tab = "home";

// ---------- Drawing ----------

const wanted = (): Tab => {
  const name = location.hash.replace("#desk-", "");
  return name === "accounts" || (PAGES as readonly string[]).includes(name) ? (name as Tab) : "home";
};
function nav(): void {
  const counts: Partial<Record<Tab, number>> = { quotes: waiting().length, risk: current().length };
  $("desk-nav").setAttribute("aria-label", w("nav"));
  $("desk-nav").innerHTML = String(html`${([...PAGES, "accounts"] as const).map((p) => html`<a href="#desk-${p}" ${p === tab && "aria-current=page"}>${w(`p.${p}`)}${counts[p] ? html` <b>${counts[p]}</b>` : null}</a>`)}${tab !== "accounts" && html`<button type="button" data-do="language">${w("language")}</button>`}`);
}
/** What is being typed on the page itself must live through a redraw, which another device can cause at any moment. */
function draw(): void {
  nav();
  accounts.hidden = tab !== "accounts";
  root.hidden = tab === "accounts";
  document.documentElement.classList.remove("desk-wait");
  if (tab === "accounts") return;
  const typed = new Map([...root.querySelectorAll<HTMLInputElement>("input:not([type=file]),textarea,select:not([data-way])")].map((f) => [f.id, f.value]));
  const files = new Map([...root.querySelectorAll<HTMLInputElement>("input[type=file]")].map((f) => [f.id, f]));
  const opened = new Set([...root.querySelectorAll("details")].flatMap((d, i) => (d.open ? [i] : [])));
  const same = root.dataset.tab === tab;
  const at = document.activeElement as HTMLInputElement | null;
  const caret = at && root.contains(at) && "selectionStart" in at && at.type !== "file" ? at.selectionStart : null;
  const page = String(app.failed && !loaded() ? html`<section class="band"><div class="in"><p class="note warn" role="status">${w("offline")}</p></div></section>` : loaded() ? VIEWS[tab]() : html`<section class="band"><div class="in"><p role="status">${w("loading")}</p></div></section>`);
  root.innerHTML = `<h1 class="k-sr">${w(`p.${tab}`)}</h1>${page}`;
  root.dataset.tab = tab;
  if (!same) return;
  for (const [id, value] of typed) if (id && $(id)) ($(id) as HTMLInputElement).value = value;
  // The same field stays, because its file window may be open: a new one would never hear what was chosen.
  for (const [id, f] of files) $(id)?.replaceWith(f);
  root.querySelectorAll("details").forEach((d, i) => (d.open = d.open || opened.has(i)));
  if (at?.id && $(at.id) && root.contains($(at.id))) {
    $(at.id).focus({ preventScroll: true });
    if (caret !== null) ($(at.id) as HTMLInputElement).setSelectionRange(caret, caret);
  }
}
let queued = 0;
const soon = (): void => {
  cancelAnimationFrame(queued);
  queued = requestAnimationFrame(draw);
};
function go(next: Tab): void {
  tab = next;
  if (location.hash !== `#desk-${next}`) history_(`#desk-${next}`);
  draw();
  scrollTo(0, 0);
}
const history_ = (hash: string): void => {
  try {
    window.history.pushState(null, "", hash);
  } catch {
    location.hash = hash;
  }
};

// ---------- Files that leave the page ----------

const headings = (en: string[], heb: string[]): string[] => (he() ? heb : en);
function orderRows(): Cell[][] {
  return [
    headings(["Supplier", "Product", "Unit", "Stage", "Asked", "Allocated", "Received", "Unit price", "Currency", "Total", "Paid", "Still to pay", "Allocation", "Refundable", "Expected arrival", "Tracking", "Cancelled"], ["ספק", "מוצר", "יחידה", "שלב", "כמות מבוקשת", "הוקצה", "התקבל", "מחיר ליחידה", "מטבע", "סך הכול", "שולם", "נותר לשלם", "הקצאה", "ניתן להחזר", "הגעה צפויה", "מעקב", "בוטלה"]),
    ...orders().map((o): Cell[] => {
      const b = balance(o);
      return [o.supplierName, productName(o.product), unitName(o.unit), stageName(o.stage), o.quantity, o.allocated, o.received, o.unitPrice, o.currency, b.total, b.paid, b.due, w(`al.${o.allocation}` as "al.null"), o.refundable === null ? w("unknown") : w(o.refundable ? "yes" : "no"), o.arrivesOn, o.tracking, o.cancelled ? w("yes") : ""];
    }),
  ];
}
function workbook(): Uint8Array<ArrayBuffer> {
  const r = (n: number) => Math.round(n * 100) / 100;
  const b = money(orders(), instalments(), plan(), rates());
  return toXlsx([
    { name: w("o.title"), rows: orderRows() },
    { name: w("pay.title"), rows: [headings(["Date", "Supplier", "Amount", "Currency", "Paid", "Kind"], ["תאריך", "ספק", "סכום", "מטבע", "שולם", "סוג"]), ...dues(orders(), instalments()).map((d): Cell[] => [d.on, d.who, d.amount, d.currency, w(d.paid ? "yes" : "no"), w(d.order ? "kind.orders" : "pay.plan")])] },
    { name: w("t.title"), rows: [[w("t.product"), w("t.unit"), w("t.quantity"), w("t.requested"), w("t.confirmed"), w("t.bought"), w("t.received"), w("t.missing")], ...targets().map((t): Cell[] => { const p = progress(t, orders()); return [productName(t.product), unitName(t.unit), t.quantity, r(p.requested), r(p.confirmed), r(p.bought), r(p.received), r(p.missing)]; })] },
    { name: w("p.risk"), rows: [[w("o.supplier"), `${w("m.risk")} (ILS)`, `${w("m.due")} (ILS)`, `${w("e.nonref")} (ILS)`, `${w("e.refunk")} (ILS)`, w("e.open")], ...exposure(orders(), rates()).map((e): Cell[] => [e.name, r(e.atRisk.known), r(e.due.known), r(e.nonRefundable.known), r(e.refundUnknown.known), e.open])] },
    { name: w("m.budget"), rows: [["", "ILS"], ...([["m.budget", b.budget], ["m.orders", b.orders.known], ["m.shipping", b.shipping.known], ["m.planned", b.planned.known], ["m.left", b.left]] as const).map(([k, v]): Cell[] => [w(k), v === null ? w("unknown") : r(v)])] },
    { name: w("q.title"), rows: [[w("pay.on"), w("f.supplier"), w("f.code"), w("f.language"), w("f.unit"), w("f.quantity"), w("f.boxPrice"), w("f.casePrice"), w("f.currency"), w("f.deposit"), w("f.shipping"), w("f.expires")], ...quotes().flatMap((q) => q.lines.map((l): Cell[] => [q.at.slice(0, 10), ...(["supplier", "code", "language", "unit"] as const).map((f) => l[f]?.value ?? ""), ...(["quantity", "boxPrice", "casePrice"] as const).map((f) => (l[f] ? Number(l[f].value) : null)), ...(["currency", "deposit", "shipping", "expires"] as const).map((f) => l[f]?.value ?? "")]))] },
  ], he());
}
async function send(name: string, content: string | Uint8Array<ArrayBuffer>): Promise<void> {
  try {
    await app.save!(name, content);
  } catch (error) {
    if ((error as { code?: string }).code !== "declined") (console.error(error), notice(w("d.nodownload")));
  }
}

// ---------- Files that come in ----------

async function takeSite(file: File): Promise<void> {
  let site: ReturnType<typeof readSiteFile>;
  try {
    site = readSiteFile(JSON.parse(await file.text()));
  } catch {
    return notice(w("d.bad"));
  }
  const { deals, rest: { collections, notes: written, ...rest } } = dealsIn(site.data);
  let n = 0;
  for (const deal of deals as unknown as Deal[]) {
    if (typeof deal?.id !== "string" || !/^[\w.-]{1,150}$/.test(deal.id)) continue;
    const now = base("orders", deal.id);
    // The later edit wins. What it replaces stays in the history.
    if (now && String(now.updatedAt ?? "") >= String(deal.updatedAt ?? "")) continue;
    const next: Order = { ...newOrder(), ...(now as Partial<Order> | null), ...deal, payments: deal.payments ?? [], arrivesOn: deal.arrivesOn ?? "" };
    if (next.supplier && !next.baseline && balance(next).paid > 0) next.baseline = baselineOf(next.supplier, scores, new Date().toISOString());
    if (await keep("orders", deal.id, next, now, true)) n += 1;
  }
  const old = rows.settings.find((r) => r.id === "siteMeta")?.data as { exported_at?: string } | undefined;
  const joined = joinSettings(old ? { data: fromSite(), exported_at: old.exported_at ?? "" } : null, { data: rest, exported_at: site.exported_at });
  let [k, c, m] = [0, 0, 0];
  for (const [key, value] of Object.entries(joined.data)) {
    if (!/^[\w-]{1,40}(?:\.[\w-]{1,60})?$/.test(key) || JSON.stringify(value).length > 100_000) continue;
    const id = `site.${key}`;
    const now = base("settings", id);
    if (JSON.stringify(now?.value) === JSON.stringify(value)) continue;
    if (await keep("settings", id, { value }, now, true)) k += 1;
  }
  const here = shelf().collections;
  for (const theirs of readCollections(collections)) {
    const mine = here.find((c) => c.id === theirs.id) ?? null;
    const next = joinCollection(mine, theirs);
    if (JSON.stringify(next) !== JSON.stringify(mine) && (await keep("settings", `col.${theirs.id}`, next, undefined, true))) c += 1;
  }
  for (const [id, said] of Object.entries((written ?? {}) as Record<string, unknown>)) {
    if (typeof said !== "string" || !said.trim() || !/^[\w-]{1,80}$/.test(id)) continue;
    const mine = notes().get(id) ?? null;
    const next = joinNote(mine, said, site.exported_at);
    if (next !== mine && (await keep("settings", `note.${id}`, next, undefined, true))) m += 1;
  }
  await keep("settings", "siteMeta", { exported_at: joined.exported_at }, base("settings", "siteMeta"), true);
  notice(w("d.site.done", { n, k, c, m }));
}
async function takeBackup(file: File): Promise<void> {
  let backup: Backup;
  try {
    let content: unknown = JSON.parse(await file.text());
    if (isLocked(content)) content = JSON.parse(await unlock(content, $<HTMLInputElement>("k-lock")?.value ?? ""));
    backup = checkBackup(content);
  } catch {
    return notice(w("d.bad"));
  }
  notice(w("d.restored", { n: await app.vault!.restore(backup) }));
}

// ---------- Actions ----------

const budget = () => money(orders(), instalments(), plan(), rates());
/** Ready scenarios. Those built from listings cover only what is still missing, because confirmed orders are already paid from the budget. */
function preset(kind: string): void {
  if (kind === "new") return editScenario(blankScenario(w("s.new")), budget());
  if (kind === "one" || kind === "split") {
    if (!targets().length) return notice(w("s.needtarget"));
    const missing = targets().map((t) => ({ ...t, quantity: progress(t, orders()).missing })).filter((t) => t.quantity > 0);
    if (!missing.length) return notice(w("s.covered"));
    const { lines, short: gap } = fill(missing, rates(), kind === "one" ? 1 : 3);
    if (!lines.length) return notice(w("s.nothing"));
    if (gap.length) notice(w("s.short", { what: gap.map((g) => `${Math.ceil(g.by * 100) / 100} × ${unitName(g.target.unit)} ${short(g.target.product)}`).join(", ") }));
    return editScenario(blankScenario(w(`s.${kind}`), lines), budget());
  }
  const mine = orders().filter((o) => !o.cancelled && o.stage !== "delivered" && (kind === "orders" || (confirmedUnits(o) ?? 0) > 0));
  if (!mine.length) return notice(w("s.nothing"));
  editScenario({ ...blankScenario(w(kind === "firm" ? "s.firm" : "s.orders"), mine.map((o) => ({ id: crypto.randomUUID(), supplier: o.supplier, supplierName: o.supplierName, product: o.product, unit: o.unit, quantity: o.allocated ?? o.quantity ?? 0, price: o.unitPrice, currency: o.currency, shipping: o.shipping, allocation: o.allocation, route: null, depositPercent: null }))), own: true }, budget());
}
/** A copy that comes another way, to compare with. */
const another = (value: string): SavedScenario => {
  const [id, forwarder] = value.split(":") as [string, string];
  const s = scenarioById(id)!;
  const next = reroute(s, forwarder || null);
  return { ...next, id: crypto.randomUUID(), name: `${s.name}, ${forwarder ? t("routes.name.forwarder", { name: forwarderOf(next).name }) : w("r.israel")}`, lines: next.lines.map((l) => ({ ...l, id: crypto.randomUUID() })) };
};
async function read(how: string): Promise<void> {
  if (ui.reading) return;
  ui.reading = true;
  draw();
  const [text, channel] = [$<HTMLTextAreaElement>("k-text"), $<HTMLSelectElement>("k-channel")];
  let kept = false;
  await guard(async () => void (kept = await receive(text.value, ui.file, channel.value as Channel, how === "claude")));
  ui.reading = false;
  if (kept) {
    ui.file = null;
    if ($("k-text")) $<HTMLTextAreaElement>("k-text").value = "";
    if ($("k-file")) $<HTMLInputElement>("k-file").value = "";
  }
  draw();
}
const actions: Record<string, (value: string, button: HTMLElement) => unknown> = {
  go: (v) => go(v as Tab), language: () => $("lang").click(),
  target: (v) => editTarget(v), plan: () => editPlan(), limits: () => editLimits(), order: (v) => editOrder(v), instalment: (v) => editInstalment(v),
  scenario: (v) => editScenario(scenarioById(v)!, budget()), preset,
  copy: (v) => { const s = scenarioById(v)!; editScenario({ ...structuredClone(s), id: crypto.randomUUID(), name: `${s.name} 2` }, budget()); },
  reroute: (v) => editScenario(another(v), budget()),
  by: (v) => { ui.by = v as typeof ui.by; draw(); }, older: () => { ui.history += 40; draw(); },
  read, quote: (v) => editQuote(v.split(":")[0]!, Number(v.split(":")[1])),
  approve: (v, b) => { b.setAttribute("disabled", ""); return guard(() => approve(v.split(":")[0]!, Number(v.split(":")[1]))).finally(soon); },
  typed: () => guard(async () => {
    const id = crypto.randomUUID();
    await keep("quotes", id, { at: new Date().toISOString(), channel: "manual", file: "", text: "", asset: null, print: id, by: "owner", lines: [{}], state: "waiting", orders: [] }, null, true);
    editQuote(id, 0);
  }),
  reject: (v) => guard(async () => void (await keep("quotes", v, { ...base("quotes", v)!, state: "rejected" }))),
  reopen: (v) => guard(async () => void (await keep("quotes", v, { ...base("quotes", v)!, state: "waiting" }))),
  drop: (v, b) => sure(b) && guard(async () => (await app.vault!.remove("quotes", v), notice(w("removed")))),
  seen: (v) => guard(async () => {
    const o = orders().find((x) => x.id === v);
    if (!o?.supplier) return;
    for (const x of orders().filter((y) => purchaseOf(y) === purchaseOf(o))) await keep("orders", x.id, { ...x, baseline: baselineOf(o.supplier, scores, new Date().toISOString()) }, undefined, true);
    notice(w("saved"));
  }),
  undo: (v, b) => sure(b, w("d.restore.sure")) && guard(async () => {
    const e = history().find((x) => x.id === v)!;
    const [kind, id] = e.path.split("/") as [(typeof KEPT)[number], string];
    await app.vault!.force(kind, id, e.before!);
    notice(w("saved"));
  }),
  restore: (v, b) => sure(b, w("d.restore.sure")) && guard(async () => notice(w("d.restored", { n: await app.vault!.restore(await app.vault!.readBackup(v)) }))),
  excel: () => send(`tcg-ma-private-${today()}.xlsx`, workbook()), csv: () => send(`tcg-ma-orders-${today()}.csv`, toCsv(orderRows())),
  json: () => guard(async () => {
    const password = $<HTMLInputElement>("k-lock").value;
    const text = JSON.stringify(await app.vault!.everything(), null, password ? 0 : 2);
    await send(`tcg-ma-private-${today()}.json`, password ? await lock(text, password) : text);
  }),
  ...shopActions(() => draw()),
  ...readyActions(() => draw()),
  sitefile: () => send(`tcg-ma-backup-${today()}.json`, siteFile(forTheSite(), orders(), gameOf)),
  wipe: () => ($<HTMLInputElement>("k-wipe").value.trim() !== w("d.wipe.key") ? notice(w("d.wipe.word")) : guard(async () => (await app.vault!.wipe(), notice(w("d.wiped"))))),
};
for (const area of [root, $("desk-nav")])
  area.addEventListener("click", (e) => {
    const link = (e.target as Element).closest<HTMLAnchorElement>("#desk-nav a");
    if (link) return (e.preventDefault(), go(link.hash.replace("#desk-", "") as Tab));
    const b = (e.target as Element).closest<HTMLElement>("[data-do]");
    if (b) (e.preventDefault(), void actions[b.dataset.do!]?.(b.dataset.value ?? "", b));
  });
root.addEventListener("submit", (e) => e.preventDefault());
root.addEventListener("input", (e) => {
  const f = e.target as HTMLInputElement;
  if (filterField(f.id, f.value)) soon();
});
root.addEventListener("change", (e) => {
  const f = e.target as HTMLInputElement;
  if (f instanceof HTMLSelectElement && readyField(f)) return;
  const file = f.files?.[0];
  if (f.id === "k-file") ((ui.file = file ?? null), (root.querySelector("[data-file]")!.textContent = file?.name ?? w("q.file")));
  if (!file || (f.id !== "k-site" && f.id !== "k-restore")) return;
  void guard(() => (f.id === "k-site" ? takeSite(file) : takeBackup(file))).finally(() => (f.value = ""));
});
root.addEventListener("dragover", (e) => (e.target as Element).closest("#k-inbox") && e.preventDefault());
root.addEventListener("drop", (e) => {
  const file = (e.target as Element).closest("#k-inbox") && e.dataTransfer?.files[0];
  if (!file) return;
  e.preventDefault();
  ui.file = file;
  root.querySelector("[data-file]")!.textContent = file.name;
});
root.addEventListener("paste", (e) => {
  const image = tab === "quotes" ? [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith("image/")) : undefined;
  if (!image) return;
  e.preventDefault();
  ui.file = image;
  root.querySelector("[data-file]")!.textContent = image.name;
});
addEventListener("hashchange", () => ((tab = wanted()), draw()));
addEventListener("popstate", () => ((tab = wanted()), draw()));

// ---------- Language: the accounts screens own it, and it is kept with the records ----------

const pageLang = (): "en" | "he" => (document.documentElement.lang === "en" ? "en" : "he");
let shownLang = pageLang();
setLang(shownLang);
new MutationObserver(() => {
  if (pageLang() === shownLang) return;
  shownLang = pageLang();
  setLang(shownLang);
  draw();
  if (loaded() && base("settings", "prefs")?.language !== shownLang) void guard(async () => void (await keep("settings", "prefs", { ...base("settings", "prefs"), language: shownLang }, base("settings", "prefs"), true)));
}).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
/** A new device opens in the language chosen on another one. */
function followLanguage(): void {
  let here: string | null = null;
  try {
    here = localStorage.getItem("desk.lang");
  } catch {}
  const chosen = base("settings", "prefs")?.language;
  if (!here && (chosen === "en" || chosen === "he") && chosen !== shownLang) $("lang").click();
}

// ---------- Start ----------

async function daily(): Promise<void> {
  if (!app.vault || !app.ready.has("backups")) return;
  try {
    const ids = rows.backups.map((r) => r.id);
    await app.vault.daily(today(), ids);
    for (const id of Vault.old(ids)) await app.vault.db.doc(`backups/${id}`).delete();
    for (const e of history().slice(KEEP_VERSIONS)) await app.vault.db.doc(`history/${e.id}`).delete();
  } catch (error) {
    console.error(error); // The next visit tries again.
  }
}
async function start(): Promise<void> {
  tab = wanted();
  draw();
  void claude?.use("sample").then(async (s) => {
    const sample = s as { json(input: string, o: object): Promise<unknown>; limits(): Promise<{ images?: boolean }> } | null;
    if (!sample) return;
    app.claude = { ask: (prompt, images) => sample.json(prompt, { cache: false, modelTier: "default", ...(images.length && { images }) }), images: Boolean((await sample.limits().catch(() => ({ images: false }))).images) };
  });
  void claude?.use("downloads").then((d) => {
    const downloads = d as { save(r: { filename: string; data: unknown }): Promise<unknown> } | null;
    if (downloads) ((app.save = async (filename, data) => void (await downloads.save({ filename, data }))), soon());
  });
  void claude?.use("assets").then((a) => {
    const assets = a as { upload(b: Blob): Promise<{ id: string }> } | null;
    if (assets) app.upload = async (file) => (await assets.upload(file)).id;
  });
  const late = setTimeout(() => !loaded() && ((app.failed = true), draw()), 15_000);
  const db = ((await claude?.use("db")) ?? null) as Db | null;
  if (!db) return void ((app.failed = true), clearTimeout(late), draw());
  app.vault = new Vault(db);
  let begun = false;
  for (const kind of [...KEPT, "history", "backups", "accounts", "addresses", "replies"] as const)
    db.collection(kind).onSnapshot(
      (snap) => {
        rows[kind] = snap.docs.map((d) => ({ id: d.id, data: d.data() as Data }));
        if (!snap.metadata?.fromCache) app.ready.add(kind);
        if (loaded()) {
          app.failed = false;
          clearTimeout(late);
        }
        soon();
        if (!begun && loaded() && app.ready.has("history") && app.ready.has("backups")) {
          begun = true;
          followLanguage();
          setTimeout(() => void daily(), 4000);
        }
      },
      (error) => {
        console.error(error);
        app.failed = true;
        app.ready.delete(kind);
        soon();
      },
    );
}

/** For the page's own reload after an update: what is open and half typed. */
export interface Kept {
  text?: string;
  open: typeof open;
}
(window as unknown as { privateDesk: object }).privateDesk = {
  snapshot: (): Kept => ({ text: $<HTMLTextAreaElement>("k-text")?.value, open: structuredClone(open) }),
  restore(kept: Kept) {
    const wait = setInterval(() => {
      if (!loaded()) return;
      clearInterval(wait);
      if (kept.text && $("k-text")) $<HTMLTextAreaElement>("k-text").value = kept.text;
      const o = kept.open;
      if (!o) return;
      const d = o.draft as never;
      if (o.kind === "target") editTarget(o.id, d);
      if (o.kind === "plan") editPlan(d);
      if (o.kind === "limits") editLimits(d);
      if (o.kind === "instalment") editInstalment(o.id, d);
      if (o.kind === "order") editOrder(o.id, d);
      if (o.kind === "scenario") editScenario(d, budget());
      if (o.kind === "shop") editShop(o.id, d);
      if (o.kind === "set") editSet(o.id, d);
      if (o.kind === "ready") editReady(o.id, d);
      if (o.kind === "quote") editQuote(o.id.split(":")[0]!, Number(o.id.split(":")[1]), d);
    }, 200);
    setTimeout(() => clearInterval(wait), 30_000);
  },
};
void start();
export { productById, scenarios };
