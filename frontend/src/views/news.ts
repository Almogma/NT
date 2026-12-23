/** One change, whoever noticed it, and the "what changed" block of the Command Center. */
import { changeRow } from "../cards";
import { previousVisit } from "../activity";
import { productById, supplierById } from "../data";
import { ago, formatStamp } from "../dates";
import { html, type Html } from "../html";
import { formatNumber, pick, t, tn } from "../i18n";
import { icon } from "../icons";
import { formatMoney } from "../money";
import { newsSince, periodName, PERIODS, TOPIC_ICON, TOPICS, type News, type Period } from "../news";
import { link, outside } from "../view";
import { changeText } from "./changes";

const badges = (n: News): Html => html`<span class="tags">${(n.importance === "critical" || n.importance === "high") && html`<span class="level level-${n.importance}">${t(`news.level.${n.importance}`)}</span>`}${n.mine && html`<span class="tag strong">${icon("star")}${t("news.mine")}</span>`}</span>`;

export function newsRow(n: News): Html | null {
  if (n.seen) return changeRow(n.seen, badges(n));
  const c = n.published;
  const store = c.supplier && supplierById.has(c.supplier) ? `#/suppliers?id=${c.supplier}` : null;
  const hash = c.record === "opportunity" && c.field !== "removed" ? `#/opportunities?id=${encodeURIComponent(c.ref)}` : (store ?? (c.product && productById.has(c.product) ? `#/products?id=${c.product}` : null));
  const p = c.price;
  const minor = (value: number) => formatMoney(value / (p!.currency === "JPY" || p!.currency === "KRW" ? 1 : 100), p!.currency);
  return html`<li class="change topic-${n.topic}">
    <span class="change-art"><span class="avatar">${icon(TOPIC_ICON[n.topic])}</span></span>
    <div><b>${t(`news.topic.${n.topic}`)}</b>${hash ? html`<a href="${hash}">${pick(c.title)}</a>` : pick(c.title)}
      <span>${p && p.before_minor !== null && p.after_minor !== null ? html`${t("change.fromto", { before: minor(p.before_minor), after: minor(p.after_minor) })}${p.percent !== null && ` (${p.percent > 0 ? "+" : ""}${formatNumber(Math.round(p.percent * 10) / 10)}%)`}` : changeText(c)}</span>
      ${badges(n)} ${c.url && outside(c.url, t("news.source"), "source")}</div>
    <time datetime="${n.at}">${formatStamp(n.at)}</time>
  </li>`;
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
