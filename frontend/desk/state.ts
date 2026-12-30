/** The records as they are now, on this device and on every other. Views read them, and only the vault writes. */
import { events, products, supplierById, suppliers, type Money } from "../src/data";
import { formatDate, today } from "../src/dates";
import { html, type Html } from "../src/html";
import { lang, own, t as site, term } from "../src/i18n";
import { formatMoney, formatPrice, type Rates } from "../src/money";
import { assess, openRisks, recordOf } from "../src/credibility";
import type { Scores, Sum } from "./calc";
import { LIMITS, newOrder, NO_PLAN, type Instalment, type Limits, type Order, type Plan, type Quote, type Said, type SavedScenario, type Target } from "./model";
import { collectionsIn, forSite, notesIn, relation, viewsIn, type Note, type Shelf } from "./shelf";
import { w } from "./text";
import { KEPT, type Data, type Kept, type Row, type Vault } from "./vault";

declare const __RATES__: Rates | null;
declare const __FACTS__: string;
export const FACTS_ON = __FACTS__;

export const rows: Record<Kept | "history" | "backups" | "accounts" | "addresses" | "replies", Row[]> = { orders: [], targets: [], instalments: [], scenarios: [], quotes: [], settings: [], history: [], backups: [], accounts: [], addresses: [], replies: [] };
export const app: { vault: Vault | null; ready: Set<string>; failed: boolean; claude: { ask: ((prompt: string, images: Blob[]) => Promise<unknown>) | null; images: boolean }; save: ((name: string, data: string | Uint8Array<ArrayBuffer>) => Promise<void>) | null; upload: ((file: Blob) => Promise<string>) | null } = {
  vault: null, ready: new Set(), failed: false, claude: { ask: null, images: false }, save: null, upload: null,
};
export const loaded = (): boolean => KEPT.every((k) => app.ready.has(k));

const list = <T>(kind: Kept): T[] => rows[kind].map((r) => ({ ...r.data, id: r.id }) as T);
export const orders = (): Order[] => list<Order>("orders").map((o) => ({ ...newOrder(), ...o, payments: o.payments ?? [], log: o.log ?? [] })).toSorted((a, b) => b.createdAt.localeCompare(a.createdAt));
export const targets = (): Target[] => list<Target>("targets");
export const instalments = (): Instalment[] => list<Instalment>("instalments");
export const scenarios = (): SavedScenario[] => list<SavedScenario>("scenarios");
export const quotes = (): Quote[] => list<Quote>("quotes").toSorted((a, b) => b.at.localeCompare(a.at));
export const setting = <T extends object>(id: string, fallback: T): T => ({ ...fallback, ...(rows.settings.find((r) => r.id === id)?.data as Partial<T> | undefined) });
export const plan = (): Plan => setting("plan", NO_PLAN);
export const limits = (): Limits => setting("limits", LIMITS);
/** What came from the public site's backup, one record for each kind. */
export const fromSite = (): Data => Object.fromEntries(rows.settings.filter((r) => r.id.startsWith("site.")).map((r) => [r.id.slice(5), r.data.value]));
export const shelf = (): Shelf => {
  const [mine, saved] = [orders(), fromSite().bookmarks];
  return { collections: collectionsIn(rows.settings), notes: notes(), saved: Array.isArray(saved) ? (saved as string[]) : [], relation: (id) => relation(id, mine, rows.accounts, rows.replies) };
};
export const views = () => viewsIn(rows.settings);
/** Notes brought before each had a record of its own stand under one key, and any record of its own wins. */
export const notes = (): Shelf["notes"] => {
  const early = Object.entries((fromSite().notes ?? {}) as Record<string, string>).map(([id, text]): [string, Note] => [id, { text, seen: [text], from: "" }]);
  return new Map([...early, ...notesIn(rows.settings)]);
};
/** Everything the site keeps, in the site's own shape, for its backup file. */
export const forTheSite = (): Data => ({ ...fromSite(), collections: forSite(collectionsIn(rows.settings)), notes: Object.fromEntries([...notes()].filter(([, n]) => n.text).map(([id, n]) => [id, n.text])) });
export const base = (kind: Kept, id: string): Data | null => rows[kind].find((r) => r.id === id)?.data ?? null;

/** The rates of the last publish, with the owner's own rates from the site on top. */
export function rates(): Rates | null {
  const mine = fromSite().rateOverrides as Record<string, number> | undefined;
  return __RATES__ || (mine && Object.keys(mine).length) ? { ilsPer: { ILS: 1, ...__RATES__?.ilsPer, ...mine }, date: __RATES__?.date ?? "", source: __RATES__?.source ?? "" } : null;
}
export const scores: Scores = (id) => {
  const s = supplierById.get(id)!;
  const record = recordOf.get(id);
  return { score: assess(s, record, today()).score, risks: openRisks(s, record).map((r): Said => ({ text: r.text, text_he: r.text_he ?? null })) };
};

// ---------- Small pieces every view uses ----------

export const he = (): boolean => lang() === "he";
export const say = (s: Said): string => own(s);
export const ils = (n: number): string => formatMoney(Math.round(n), "ILS");
export const cash = (n: number | null, currency: string): string => (n === null ? w("unknown") : formatPrice({ amount: n, currency }));
export const cashOf = (m: Money | null): string => (m ? cash(m.amount, m.currency) : w("unknown"));
export const day = (iso: string): string => (iso ? formatDate(iso) : w("undated"));
export const country = (code: string | null): string => {
  try {
    return code ? new Intl.DisplayNames([he() ? "he" : "en"], { type: "region" }).of(code)! : w("e.country.null");
  } catch {
    return code!;
  }
};
export const unitName = (kind: string): string => term("kind", kind);
export const productName = (id: string): string => {
  const p = products.find((x) => x.id === id);
  return p ? `${p.code ? `${p.code} ` : ""}${p.name}, ${w(`lang.${p.language}`)}` : id;
};
/** The build of this page writes on each product which game it is of. */
export const gameOf = (id: string): string => (products.find((x) => x.id === id) as { game?: string } | undefined)?.game ?? "naruto";
export const short = (id: string): string => {
  const p = products.find((x) => x.id === id);
  return p ? `${p.code ?? p.name} ${w(`lang.${p.language}`)}` : id;
};
export const stageName = (stage: Order["stage"]): string => site(`stage.${stage}`);
export const supplierList = (): [string, string][] => suppliers.toSorted((a, b) => a.name.localeCompare(b.name)).map((s) => [s.id, s.name]);
export const lastRelease = (): string => events.filter((e) => e.kind === "release").map((e) => e.start).concat(products.flatMap((p) => p.release_date ?? [])).toSorted().at(-1) ?? today();
/** A sum, and how many amounts it is missing. */
export const sum = (s: Sum): Html => html`<b>${s.known || !s.unknown ? ils(s.known) : w("unknown")}</b>${s.unknown > 0 && html`<small class="muted">${w("unknown.count", { n: s.unknown })}</small>`}`;
export const pill = (text: string, tone = ""): Html => html`<span class="pill ${tone}">${text}</span>`;
export const choose = (entries: [string, string][], now: string | string[]): Html => html`${entries.map(([v, text]) => html`<option value="${v}" ${(Array.isArray(now) ? now.includes(v) : v === now) && "selected"}>${text}</option>`)}`;
export const input = (name: string, label: string, value: string | number | null, type = "text", more: { min?: number; max?: number; required?: boolean; dir?: string } = {}): Html =>
  html`<label>${label}<input id="k-${name}" name="${name}" type="${type}" value="${value}" ${type === "number" && "step=any inputmode=decimal"} ${type === "number" && `min=${more.min ?? 0}`} ${more.max !== undefined && `max=${more.max}`} ${more.required && "required"} maxlength="300" autocomplete="off" dir="${more.dir ?? "auto"}" /></label>`;
export const dropdown = (name: string, label: string, entries: [string, string][], now: string): Html => html`<label>${label}<select id="k-${name}" name="${name}">${choose(entries, now)}</select></label>`;
export const fact = (label: string, value: Html | string | number): Html => html`<div><dt>${label}</dt><dd>${value}</dd></div>`;
export const bar = (parts: { share: number; tone: string }[], label: string): Html => html`<span class="k-bar" role="img" aria-label="${label}">${parts.map((p) => html`<i class="${p.tone}" style="width:${Math.max(0, Math.min(100, p.share))}%"></i>`)}</span>`;
