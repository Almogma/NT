import type { Source } from "./data";
import { formatStamp } from "./dates";
import { href, html, type Html } from "./html";
import { formatNumber, t, type Key } from "./i18n";
import { icon, type Icon } from "./icons";
import { isFollowed, type Followed } from "./mine";
import { load } from "./store";

/** One screen: its markup, and an optional hook that wires up events. */
export interface View {
  render(params: URLSearchParams): Html;
  mount?(root: HTMLElement): void;
}

export const params = (): URLSearchParams => new URLSearchParams(location.hash.split("?")[1]);
export const path = (): string => location.hash.replace(/^#\/?/, "").split("?")[0]!;

/** The address of a page with some of its current settings changed. An empty value drops the setting. */
export function link(page: string, now: URLSearchParams, change: Record<string, string>): string {
  const next = new URLSearchParams(now);
  for (const [key, value] of Object.entries(change)) {
    if (value) next.set(key, value);
    else next.delete(key);
  }
  return `#/${page}${next.size ? `?${next}` : ""}`;
}

/** Draws the page again after something it shows has changed. */
export const rerender = (): void => void window.dispatchEvent(new HashChangeEvent("hashchange"));

export function header(title: string, lead: Html | string, extra?: Html | null): Html {
  return html`<header class="page-head">
    <div><h1 tabindex="-1">${title}</h1><p>${lead}</p></div>
    ${extra}
  </header>`;
}

export const section = (title: string, body: Html, more?: { text: string; hash: string } | null, name = ""): Html =>
  html`<section class="block ${name}">
    <div class="section-head"><h2>${title}</h2>${more && html`<a href="${more.hash}">${more.text}</a>`}</div>
    ${body}
  </section>`;

/** Views of one page. They are links, so each has an address and the back button works. */
export const tabs = (label: string, items: { text: string; hash: string; on: boolean; count?: number }[]): Html =>
  html`<nav class="tabs" aria-label="${label}">
    ${items.map((i) => html`<a href="${i.hash}" ${i.on && "aria-current=page"}>${i.text}${i.count !== undefined && html`<span class="tab-count">${i.count}</span>`}</a>`)}
  </nav>`;

/** A few choices in one strip, for what is asked most. */
export const segments = (label: string, items: { text: string; hash: string; on: boolean }[]): Html =>
  html`<p class="segments" role="group" aria-label="${label}">${items.map((i) => html`<a href="${i.hash}" ${i.on && "aria-current=true"}>${i.text}</a>`)}</p>`;

/* What a fold holds is drawn when it is first opened, so a long list costs only what is looked at. */
const undrawn = new Map<string, () => Html>();
let parts = 0;
export function later(body: () => Html): Html {
  const id = String(++parts);
  undrawn.set(id, body);
  return html`<div data-later="${id}"></div>`;
}
export function drawFold(fold: HTMLDetailsElement): void {
  for (const place of fold.querySelectorAll<HTMLElement>(":scope > [data-later]")) {
    const body = undrawn.get(place.dataset.later!);
    undrawn.delete(place.dataset.later!);
    if (body) place.outerHTML = String(body());
  }
}
/** A page that is about to be drawn again leaves nothing behind. */
export const forgetFolds = (): void => undrawn.clear();
/** The first of a long list, and the rest behind one press. */
export const firstOf = <T>(all: T[], first: number, list: (some: T[]) => Html, more: (n: number) => string): Html =>
  html`${list(all.slice(0, first))}${all.length > first && html`<details class="orders-rest"><summary>${more(all.length - first)}</summary>${later(() => list(all.slice(first)))}</details>`}`;

export const empty = (text: string, action?: { text: string; hash: string }, name: Icon = "search"): Html =>
  html`<div class="empty">${icon(name)}<p>${text}</p>${action && html`<a class="button" href="${action.hash}">${action.text}</a>`}</div>`;

/** Grey shapes where cards are about to be. A screen reader hears the words instead. */
export const waiting = (text: string, cards = 6): Html =>
  html`<div class="waiting" role="status"><span class="sr">${text}</span>${Array.from({ length: cards }, () => html`<div class="ghost" aria-hidden="true"><i></i><i></i><i></i><i></i></div>`)}</div>`;

export function sourceLink(source: Pick<Source, "url" | "checked_at">, text?: string): Html {
  const host = new URL(source.url).hostname.replace(/^www\./, "");
  return html`<a class="source" href="${href(source.url)}" target="_blank" rel="noopener noreferrer"
    ><bdi>${text ?? host}</bdi><span class="checked"> ${t("date.checked", { when: formatStamp(source.checked_at) })}</span></a
  >`;
}

export const outside = (url: string, text: Html | string, className = ""): Html =>
  html`<a class="${className}" href="${href(url)}" target="_blank" rel="noopener noreferrer">${text}</a>`;

export function options(entries: [string, string][], selected: string): Html {
  return html`${entries.map(
    ([value, label]) => html`<option value="${value}" ${value === selected && "selected"}>${label}</option>`,
  )}`;
}

export const select = (label: string, name: string, entries: [string, string][], now: URLSearchParams): Html =>
  html`<label>${label} <select name="${name}">${options(entries, now.get(name) ?? "")}</select></label>`;

/** "In stock" also lets through open pre-orders of what is not out yet, so its number says which is which. */
export const readyCount = ({ shelf, preorder }: { shelf: number; preorder: number }): Html =>
  html` <b>${formatNumber(shelf)}</b>${preorder > 0 && html` <em class="ready-pre">${t("quick.ready.pre")} <b>${formatNumber(preorder)}</b></em>`}`;
/** The same switch on every page that lists goods or who sells them. `form` names the form when it stands outside it. */
export const stockToggle = (now: URLSearchParams, more: { form?: string; count?: { shelf: number; preorder: number } } = {}): Html =>
  html`<label class="toggle stock-toggle" title="${t("instock.why")}"><input type="checkbox" name="instock" value="1" ${more.form && html`form="${more.form}"`} ${now.has("instock") && "checked"} /><span>${icon("check")}${t("quick.ready")}${more.count && readyCount(more.count)}</span></label>`;

/** One offer is saved. A store, a product or a country is followed. */
export const followText = (kind: Followed, on: boolean): string => t(kind === "opportunity" ? (on ? "do.saved" : "do.save") : on ? "do.following" : "do.follow");
/** The click is handled in actions.ts, on any page. */
export function followButton(kind: Followed, id: string, name: string, small = false): Html {
  const on = isFollowed(kind, id);
  return html`<button type="button" class="follow ${small && "icon-only"}" data-follow="${kind}:${id}" aria-pressed="${String(on)}" ${small && html`aria-label="${t(kind === "opportunity" ? "do.save.name" : "do.follow.name", { name })}"`} title="${t(kind === "opportunity" ? "do.save.name" : "do.follow.name", { name })}">${icon("star")}${!small && html`<span>${followText(kind, on)}</span>`}</button>`;
}

/** Lists open as cards. Whoever compares many rows can switch a page to a table, and it stays that way. */
export type Layout = "cards" | "table" | "map";
export const layoutOf = (page: string): Layout => load<Record<string, Layout>>("layouts", {})[page] ?? "cards";
export const layoutSwitch = (page: string, kinds: readonly Layout[]): Html => html`<div class="switch" role="group" aria-label="${t("layout.label")}">
  ${kinds.map((kind) => html`<button type="button" data-layout="${page}:${kind}" aria-pressed="${String(layoutOf(page) === kind)}" title="${t(`layout.${kind}`)}">${icon(kind === "cards" ? "grid" : kind === "table" ? "rows" : "globe")}<span>${t(`layout.${kind}`)}</span></button>`)}
</div>`;

/** Above a list: how many fit, the filters in use, and cards or a table. The filters are filled in by filters.ts. */
export const resultBar = (page: string, shown: number, total: number, extra?: Html | null, kinds: readonly Layout[] = ["cards", "table"]): Html => html`<div class="result-bar">
  <output>${t("filter.count", { n: formatNumber(shown), total: formatNumber(total) })}</output><div class="chosen" data-chosen></div>${extra}${layoutSwitch(page, kinds)}
</div>`;

/** Saves the page with its filters as a named list. The click is handled in main.ts. */
export const saveListButton = (): Html => html`<button type="button" data-save-list>${icon("star")}${t("lists.save")}</button>`;

export function toast(message: string, action?: { label: string; run: () => void }): void {
  const region = document.querySelector("#toasts")!;
  const item = document.createElement("div");
  item.className = "toast";
  item.append(message);
  if (action) {
    const button = document.createElement("button");
    button.textContent = action.label;
    button.onclick = () => {
      item.remove();
      action.run();
    };
    item.append(button);
  } else {
    setTimeout(() => item.remove(), 4000);
  }
  region.append(item);
}

/** Says so when the browser refused to keep something. */
export function kept(stored: boolean, message?: Key): boolean {
  if (!stored) toast(t("storage.blocked"));
  else if (message) toast(t(message));
  return stored;
}

export function download(name: string, type: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Quotes every cell, and defuses text a spreadsheet would run as a formula. */
export function toCsv(rows: (string | number | null)[][]): string {
  const cell = (value: string | number | null): string => {
    const text = String(value ?? "");
    const safe = typeof value === "string" && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  return "\ufeff" + rows.map((row) => row.map(cell).join(",")).join("\r\n");
}
