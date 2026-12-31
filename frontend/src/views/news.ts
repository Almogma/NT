/** One change, whoever noticed it, and the "what changed" block of the Command Center. */
import { changeRow, offerName } from "../cards";
import { previousVisit } from "../activity";
import { events, offers, productById, supplierById } from "../data";
import { ago, formatDate, formatStamp } from "../dates";
import { html, type Html } from "../html";
import { EVIDENCE_FIELDS } from "../evidence";
import { formatNumber, pick, t, term, tn, tr } from "../i18n";
import { icon } from "../icons";
import { formatMoney } from "../money";
import { allNews, newsSince, periodName, PERIODS, TOPIC_ICON, TOPICS, type News, type Period } from "../news";
import { offerKey } from "../offers";
import { languageName, seal } from "../labels";
import { link, outside, section } from "../view";
import { changeText, sides } from "./changes";
import { evidenceBox } from "./evidence";

const badges = (n: News): Html => html`<span class="tags">${(n.importance === "critical" || n.importance === "high") && html`<span class="level level-${n.importance}">${t(`news.level.${n.importance}`)}</span>`}${n.mine && html`<span class="tag strong">${icon("star")}${t("news.mine")}</span>`}</span>`;

const fromMinor = (value: number, currency: string): string => formatMoney(value / (currency === "JPY" || currency === "KRW" ? 1 : 100), currency);

export interface Facts {
  title: string;
  /** A page of this site. */
  hash: string | null;
  /** What changed, in words. */
  text: string;
  before: string | null;
  after: string | null;
  percent: number | null;
  url: string | null;
}
/** One change in the same shape, whoever noticed it. Null when its listing has since left the data. */
export function factsOf(n: News): Facts | null {
  if (n.published) {
    const c = n.published;
    const store = c.supplier && supplierById.has(c.supplier) ? `#/suppliers?id=${c.supplier}` : null;
    const hash = c.record === "opportunity" && c.field !== "removed" ? `#/opportunities?id=${encodeURIComponent(c.ref)}` : c.record === "event" ? "#/calendar?view=list" : (store ?? (c.product && productById.has(c.product) ? `#/products?id=${c.product}` : null));
    const whole = { title: pick(c.title), hash, url: c.url || null };
    if (c.price) return { ...whole, text: t("log.field.price"), before: fromMinor(c.price.before_minor, c.price.currency), after: fromMinor(c.price.after_minor, c.price.currency), percent: c.price.percent };
    if (c.field === "added" || c.field === "removed" || c.field === "flag") return { ...whole, text: changeText(c), before: null, after: null, percent: null };
    return { ...whole, text: t(`log.field.${c.field}`), ...sides(c), percent: null };
  }
  const c = n.seen;
  const [supplierId, productId, unit] = c.id.split("~");
  const value = (x: string | number | undefined) => (x === undefined ? null : typeof x === "number" ? formatMoney(x, c.currency!) : x ? formatDate(x) : t("date.none"));
  const percent = typeof c.before === "number" && typeof c.after === "number" && c.before ? (c.after / c.before - 1) * 100 : null;
  const whole = { text: term("change", c.kind), before: value(c.before), after: value(c.after), percent };
  if (unit) {
    const product = productById.get(productId!);
    const supplier = supplierById.get(supplierId!);
    return product && supplier ? { ...whole, title: t("change.offer", { item: offerName(product, unit), shop: supplier.name }), hash: `#/suppliers?id=${supplier.id}`, url: offers.find((o) => offerKey(o) === c.id)?.url ?? null } : null;
  }
  const supplier = supplierById.get(c.id);
  if (supplier) return { ...whole, title: supplier.name, hash: `#/suppliers?id=${supplier.id}`, url: supplier.website };
  const event = events.find((e) => e.id === c.id);
  if (event) return { ...whole, title: tr(event.title), hash: `#/calendar?month=${event.start.slice(0, 7)}`, url: event.source.url };
  const product = productById.get(c.id);
  return product ? { ...whole, title: `${product.code ?? ""} ${product.name}, ${languageName(product.language)}`.trim(), hash: `#/products?id=${product.id}`, url: product.sources[0]?.url ?? null } : null;
}

const percentBadge = (f: Facts): Html | false => f.percent !== null && Math.round(f.percent * 10) !== 0 && html`<span class="move move-${f.percent < 0 ? "down" : "up"}">${icon(f.percent < 0 ? "down" : "up")}${formatNumber(Math.abs(Math.round(f.percent * 10) / 10))}%</span>`;
const versus = (f: Facts): Html | false => f.after !== null && html`<p class="versus-line"><s><span class="sr">${t("news.before")}: </span>${f.before ?? t("unknown")}</s><span aria-hidden="true" class="arrow"></span><b><span class="sr">${t("news.after")}: </span>${f.after}</b>${percentBadge(f)}</p>`;
const premiums = (n: News): Html | false => {
  const p = n.published?.price;
  return p != null && p.premium_before !== null && p.premium_after !== null && html`<p class="fine">${t("news.premium", { before: `${formatNumber(Math.round(p.premium_before))}%`, after: `${formatNumber(Math.round(p.premium_after))}%` })}</p>`;
};
const named = (f: Facts): Html | string => (f.hash ? html`<a href="${f.hash}">${f.title}</a>` : f.title);

/** Changes that are not about one stored fact, such as a new listing, open the whole record. */
const fieldIn = (field: string): string | undefined => (field === "paypal" || EVIDENCE_FIELDS.some((f) => f === field) ? field : undefined);

export function newsCard(n: News): Html | null {
  const f = factsOf(n);
  return f && html`<li class="news-card card level-edge-${n.importance}">
    <div class="card-body">
      <div class="news-head"><span class="avatar">${icon(TOPIC_ICON[n.topic])}</span><div><b>${t(`news.topic.${n.topic}`)}</b><time class="muted" datetime="${n.at}">${formatStamp(n.at)}</time></div><span class="level level-${n.importance}">${t(`news.level.${n.importance}`)}</span></div>
      <h3 class="card-title">${named(f)}</h3>
      <div><p class="news-what">${f.text}</p>${versus(f)}${premiums(n)}</div>
      <p class="tags">${n.mine && html`<span class="tag strong">${icon("star")}${t("news.mine")}</span>`}${n.published?.evidence && seal(n.published.evidence)}</p>
      ${n.published && n.published.field !== "removed" && html`<div>${evidenceBox({ ...n.published, field: fieldIn(n.published.field) })}</div>`}
      <div class="card-foot">${f.url && outside(f.url, html`${icon("link")}${t("news.source")}`, "button small")}<span class="card-checked">${n.published ? n.published.method && t(`news.method.${n.published.rules ? "rules" : n.published.method}`) : t("news.method.browser")}</span></div>
    </div>
  </li>`;
}

export const newsTable = (items: News[]): Html => html`<div class="table-wrap" tabindex="0" role="region" aria-label="${t("nav.changes")}"><table class="price-table">
  <thead><tr><th>${t("news.when")}</th><th>${t("news.what")}</th><th>${t("news.field")}</th><th>${t("news.before")}</th><th>${t("news.after")}</th><th>${t("news.level")}</th><th>${t("news.source")}</th></tr></thead>
  <tbody>${items.map((n) => {
    const f = factsOf(n);
    return f && html`<tr><td class="checked">${formatStamp(n.at)}</td><td>${named(f)}</td><td data-label="${t("news.field")}">${f.text}</td><td data-label="${t("news.before")}">${f.before ?? "–"}</td><td data-label="${t("news.after")}">${f.after ?? "–"} ${percentBadge(f)}</td><td><span class="level level-${n.importance}">${t(`news.level.${n.importance}`)}</span></td><td>${f.url && outside(f.url, t("news.source"), "source")}</td></tr>`;
  })}</tbody></table></div>`;

export function newsRow(n: News): Html | null {
  if (n.seen) return changeRow(n.seen, badges(n));
  const f = factsOf(n)!;
  return html`<li class="change topic-${n.topic}">
    <span class="change-art"><span class="avatar">${icon(TOPIC_ICON[n.topic])}</span></span>
    <div><b>${t(`news.topic.${n.topic}`)}</b>${named(f)}
      <span>${f.after === null ? f.text : `${f.text}: ${t("change.fromto", { before: f.before ?? t("unknown"), after: f.after })}`}</span> ${percentBadge(f)}
      ${badges(n)} ${f.url && outside(f.url, t("news.source"), "source")}</div>
    <time datetime="${n.at}">${formatStamp(n.at)}</time>
  </li>`;
}

/** What changed about one supplier, product or offer, for its own page. */
export function historySection(about: { supplier?: string; product?: string; ref?: string }): Html {
  const items = allNews().filter((n) => (about.ref ? n.published?.ref === about.ref : about.supplier ? n.supplier === about.supplier : n.product === about.product));
  const rows = items.slice(0, 8).map(newsRow).filter((r) => r !== null);
  const query = about.supplier ? `supplier=${about.supplier}` : `product=${about.product}`;
  return section(t("news.history"), rows.length ? html`<ul class="changes">${rows}</ul>` : html`<p class="quiet">${t("news.history.none")}</p>`,
    items.length > rows.length && !about.ref ? { text: t("news.history.all", { n: formatNumber(items.length) }), hash: `#/changes?${query}` } : null, "history-log");
}

const SHOWN = 6;
export function newsBlock(params: URLSearchParams): Html {
  const previous = previousVisit();
  const asked = params.get("since") as Period | null;
  const period: Period = asked && PERIODS.includes(asked) ? asked : previous ? "visit" : "7";
  const items = newsSince(period);
  const rows = items.map(newsRow).filter((r) => r !== null);
  const counts = TOPICS.map((topic) => [topic, items.filter((n) => n.topic === topic).length] as const).filter(([, n]) => n > 0);
  return html`<p class="segments" role="group" aria-label="${t("news.period")}">${PERIODS.map((p) => html`<a href="${link("command", params, { since: p })}" ${p === period && "aria-current=true"}>${periodName(p)}</a>`)}</p>
    ${previous ? period === "visit" && html`<p class="muted">${t("command.changes.when", { when: ago(previous) })}</p>` : html`<p class="quiet">${t("command.changes.first")}</p>`}
    ${counts.length > 0 && html`<p class="tags">${counts.map(([topic, n]) => html`<span class="tag">${icon(TOPIC_ICON[topic])}${t(`news.topic.${topic}`)} <b>${formatNumber(n)}</b></span>`)}</p>`}
    ${rows.length ? html`<ul class="changes">${rows.slice(0, SHOWN)}</ul>` : (previous || period !== "7") && html`<p class="quiet">${t("news.none")}</p>`}
    ${rows.length > SHOWN && html`<details><summary>${tn("news.more", rows.length - SHOWN)}</summary><ul class="changes">${rows.slice(SHOWN, SHOWN + 60)}</ul></details>`}`;
}
