/** The command center: whether everything works, what the last day brought, and every event with what it rests on. */
import { formatDate, formatStamp, ago, relativeDays, today } from "../dates";
import { html, type Html } from "../html";
import { formatNumber, pick, t, term, tr, type Key } from "../i18n";
import { icon, type Icon } from "../icons";
import { EVENT_GROUPS, groupOf, openReviews, ordered, type Deadline, type EventGroup, type Intel, type IntelEvent, type StepState } from "../intel";
import { countryName, flag, language } from "../labels";
import { followed } from "../mine";
import { formatMoney, showPrice } from "../money";
import { minorToMoney } from "../hotprefs";
import { supplierById } from "../data";
import { research } from "../research";
import { value } from "./changes";
import { signalName } from "./dimensions";
import { link, outside, section, segments } from "../view";

const n = formatNumber;
const DAY = 86_400_000;

/** A verdict from an old pass says nothing about now, so it turns into "not measured". */
const TOO_OLD = 3 * 3_600_000;
export const verdictOf = (file: Intel, now = Date.now()): StepState => (now - Date.parse(file.operations.at) > TOO_OLD ? "unknown" : file.operations.state);
export const verdictTag = (state: StepState): Html => html`<span class="verdict verdict-${state}">${icon(state === "ok" ? "check" : state === "unknown" ? "question" : state === "down" ? "cross" : "bell")}${t(`ops.state.${state}`)}</span>`;

const EVENT_ICON: Record<EventGroup, Icon> = { stock: "box", price: "tag", store: "store", risk: "shield", release: "rocket" };

/** "USD 230.00" from the change log, or a value as the site calls it elsewhere. */
function said(e: IntelEvent, raw: string): string {
  const price = /^([A-Z]{3}) ([\d.]+)$/.exec(raw);
  return price ? formatMoney(Number(price[2]), price[1]!) : e.kind === "risk" && e.field === "risks" ? raw.split(/,\s*/).map((x) => signalName(x)).join(", ") : e.field ? value(e.field, raw) : raw;
}
/** These say nothing beyond their kind. */
const PLAIN = new Set<IntelEvent["kind"]>(["new_supplier", "restock", "preorder_opened", "sold_out"]);

function change(e: IntelEvent): Html | null {
  if (!e.after || PLAIN.has(e.kind)) return null;
  if (e.kind === "new_listing") return html`${term("state", e.after)}`;
  const about = e.kind.startsWith("shipping") && e.field && `${t(`log.field.${e.field}`)}: `;
  return html`${about}${e.before && html`<s><span class="sr">${t("news.before")}: </span>${said(e, e.before)}</s> `}<b>${said(e, e.after)}</b>${e.percent !== undefined && Math.round(e.percent) !== 0 && html` <span class="move move-${e.percent < 0 ? "down" : "up"}">${icon(e.percent < 0 ? "down" : "up")}${n(Math.abs(Math.round(e.percent)))}%</span>`}`;
}

export function eventCard(e: IntelEvent): Html {
  const group = groupOf(e.kind);
  const price = minorToMoney(e.price_minor ?? null, e.currency ?? null);
  const store = e.supplier ? supplierById.get(e.supplier) : undefined;
  const to = e.offer ? `#/opportunities?id=${encodeURIComponent(e.offer)}` : e.supplier ? `#/suppliers?id=${e.supplier}` : e.product ? `#/products?id=${e.product}` : null;
  const name = pick(e.title);
  const line = change(e);
  return html`<li class="event-card event-${group}">
    <span class="event-icon">${icon(EVENT_ICON[group])}</span>
    <div class="event-main">
      <p class="tags"><b class="event-kind">${t(`event.kind.${e.kind}`)}</b><time datetime="${e.detected_at}" title="${t("event.found")}: ${formatStamp(e.detected_at)}">${ago(e.detected_at)}</time></p>
      <h4>${to ? html`<a href="${to}">${name}</a>` : name}</h4>
      <p class="event-line">${store && !name.includes(store.name) && html`<bdi>${store.name}</bdi>, `}${e.country && html`${flag(e.country)} ${countryName(e.country)}`}${e.country && line && ". "}${line}</p>
    </div>
    ${price && html`<strong class="event-price">${showPrice(price)}</strong>`}
    <p class="event-next">${icon("target")}<span class="sr">${t("event.step")}: </span>${term("event.step", e.next)}</p>
    <details><summary>${t("event.sure")}: ${t(`event.sure.${e.confidence}`)}</summary><p class="fine">${t(`event.basis.${e.evidence}`)}. ${t("event.found")} ${formatStamp(e.detected_at)}. ${e.verified_at ? `${t("event.read")} ${formatStamp(e.verified_at)}` : t("event.unread")}. ${outside(e.url, t("event.source"), "source")}</p></details>
  </li>`;
}

const GROUPS = Object.keys(EVENT_GROUPS) as EventGroup[];
const mine = (e: IntelEvent): boolean => (e.supplier !== undefined && followed("supplier").includes(e.supplier)) || (e.product !== undefined && followed("product").includes(e.product)) || (e.offer !== undefined && followed("opportunity").includes(e.offer));

function feed(file: Intel, params: URLSearchParams): Html {
  const asked = params.get("events") ?? "";
  const on = asked === "mine" || GROUPS.includes(asked as EventGroup) ? asked : "";
  const all = ordered(file.events);
  const shown = all.filter((e) => !on || (on === "mine" ? mine(e) : groupOf(e.kind) === on));
  const choices = ["", ...GROUPS.filter((g) => all.some((e) => groupOf(e.kind) === g)), "mine"];
  const list = (events: IntelEvent[]) => html`<ul class="event-cards">${events.map(eventCard)}</ul>`;
  return html`<div class="center-head"><h3>${t("center.events")}</h3>${segments(t("center.events.show"), choices.map((g) => ({ text: t(`event.group.${g || "all"}` as Key), hash: link("command", params, { events: g }), on: g === on })))}</div>
    ${shown.length ? html`${list(shown.slice(0, 6))}${shown.length > 6 && html`<details class="event-more"><summary>${t("center.events.more", { n: n(Math.min(shown.length, 36) - 6) })}</summary>${list(shown.slice(6, 36))}<p><a class="button" href="#/changes?since=7">${t("center.events.all")}</a></p></details>`}` : html`<p class="quiet">${t("center.events.none")}</p>`}`;
}

const dateRow = (d: Deadline, now: string): Html => html`<li><time datetime="${d.on}"><b>${relativeDays(now, d.on)}</b> <small class="muted">${formatDate(d.on)}</small></time>
  <span><a href="${d.event ? `#/calendar?id=${d.event}` : d.product ? `#/products?id=${d.product}` : "#/calendar"}">${d.title.he === d.title.en ? tr(d.title.en) : pick(d.title)}</a> ${d.language && language(d.language)}${!d.confirmed && html`<small class="block muted">${t("center.unconfirmed")}</small>`}</span></li>`;

const count = (label: string, value: number, hash: string, sub: string | null = null, loud = false): Html =>
  html`<a class="stat ${loud && value > 0 && "stat-loud"}" href="${hash}"><span>${label}</span><strong>${n(value)}</strong>${sub && html`<small>${sub}</small>`}</a>`;

/** Null while nothing was published, as in a game that no monitoring reads. */
export function centerBlock(params: URLSearchParams): Html | null {
  const file = research.intel;
  if (!file) return null;
  const c = file.counts;
  const now = today();
  const waiting = openReviews(file);
  const dates = file.deadlines.filter((d) => d.on >= now).slice(0, 5);
  const watched = file.events.filter((e) => Date.now() - Date.parse(e.detected_at) < DAY && mine(e)).length;
  return section(t("center.title"), html`
    <p class="center-state"><a href="#/agents?tab=health">${verdictTag(verdictOf(file))}</a> <span class="muted">${t("center.updated", { when: ago(file.generated_at) })}</span></p>
    <div class="stats center-stats">
      ${count(t("center.active"), c.suppliers_active, "#/hunter?state=open", t("center.active.of", { all: n(c.suppliers), verified: n(c.suppliers_verified) }))}
      ${count(t("center.preorders"), c.preorders, "#/hunter?state=open", t("center.preorders.sub", { n: n(c.in_stock) }))}
      ${count(t("center.waiting"), waiting.length, "#/agents?tab=review", null, true)}
      ${count(t("center.risks"), waiting.filter((r) => r.kind === "risk").length, "#/agents?tab=review&kind=risk", null, true)}
    </div>
    <h3>${t("center.day")}</h3>
    <ul class="day-counts">${([
      ["center.restocks", c.restocks_24h, "stock"], ["center.drops", c.price_drops_24h, "price"], ["center.stores", c.new_suppliers_24h, "store"],
      ["center.shipping", c.shipping_changes_24h, "store"], ["center.watch", watched, "mine"],
    ] as const).map(([label, value, group]) => html`<li><a href="${link("command", params, { events: group })}"><b>${n(value)}</b> ${t(label)}</a></li>`)}</ul>
    ${feed(file, params)}
    ${dates.length > 0 && html`<h3>${t("center.deadlines")}</h3><ul class="date-rows">${dates.map((d) => dateRow(d, now))}</ul>`}`, { text: t("nav.changes"), hash: "#/changes" }, "center-block");
}
