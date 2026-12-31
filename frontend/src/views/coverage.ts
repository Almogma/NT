/** Which records were checked, and exactly which were not and why. */
import { FRESHNESS, TOPICS, type CheckCount, type Topic } from "../agent";
import { productById, supplierById } from "../data";
import { formatDate, formatStamp } from "../dates";
import { html, type Html } from "../html";
import { formatNumber, pick, t } from "../i18n";
import { isDue, lifecycle, statusNow } from "../lifecycle";
import { empty, outside, select, waiting } from "../view";
import { freshBadge, whyNot } from "./fresh";

const share = (part: number, all: number): number => (all ? Math.floor((100 * part) / all) : 0);

/** Checks of one day by topic. A failed check is never counted as a good one. */
export const dayChecks = (topics: Partial<Record<Topic, CheckCount>>): Html => {
  const columns = (["total", "checked", "verified", "failed", "pending", "unauthorized", "manual"] as const).filter((k) => k !== "unauthorized" || Object.values(topics).some((x) => x.unauthorized !== undefined));
  return html`<div class="table-wrap" tabindex="0" role="group" aria-label="${t("report.coverage")}"><table>
  <thead><tr><th scope="col">${t("cover.topic")}</th>${columns.map((k) => html`<th scope="col" class="num">${t(`cover.${k}`)}</th>`)}</tr></thead>
  <tbody>${TOPICS.flatMap((k) => (topics[k] ? [html`<tr><th scope="row">${t(`topic.${k}`)}</th>${columns.map((x) => html`<td class="num">${formatNumber(topics[k]![x] ?? 0)}</td>`)}</tr>`] : []))}</tbody></table></div>`;
};

const SHOWN = 80;
export function coverage(params: URLSearchParams): Html {
  const file = lifecycle.file;
  if (!file) return lifecycle.state === "waiting" ? waiting(t("agent.loading"), 9) : empty(t(lifecycle.state === "failed" ? "agent.failed" : "fresh.none"), undefined, "clock");
  const live = file.records.filter((r) => statusNow(r) !== "archived");
  const current = live.filter((r) => statusNow(r) === "fresh" || statusNow(r) === "expiring").length;
  const [topic, status] = [params.get("topic") ?? "", params.get("status") ?? ""];
  const open = live.filter((r) => statusNow(r) !== "fresh");
  const rows = file.records.filter((r) => (!topic || r.topic === topic) && (status ? statusNow(r) === status : statusNow(r) !== "fresh" && statusNow(r) !== "archived"))
    .toSorted((a, b) => b.failures - a.failures || (a.verified_at ?? "").localeCompare(b.verified_at ?? ""));
  const all: [string, string] = ["", t("filter.all")];
  return html`
    <p class="lead-number"><strong>${share(current, live.length)}%</strong> ${t("cover.lead", { n: formatNumber(current), total: formatNumber(live.length) })}</p>
    <h2 class="sr">${t("cover.topic")}</h2>
    <ul class="cover-cards">${TOPICS.map((k) => {
      const mine = live.filter((r) => r.topic === k);
      const good = mine.filter((r) => statusNow(r) === "fresh" || statusNow(r) === "expiring").length;
      const day = file.today.topics[k];
      return html`<li class="cover-card"><div class="fresh-head"><h3>${t(`topic.${k}`)}</h3><b>${mine.length ? `${share(good, mine.length)}%` : "–"}</b></div>
        <span class="meter" aria-hidden="true"><i style="width:${share(good, mine.length)}%"></i></span>
        <p>${t("cover.current", { n: formatNumber(good), total: formatNumber(mine.length) })}</p>
        <p class="muted">${t("cover.day", { checked: formatNumber(day.checked), verified: formatNumber(day.verified) })}${day.failed > 0 && ` ${t("cover.day.failed", { n: formatNumber(day.failed) })}`}</p>
        ${mine.length > good && html`<a href="#/agents?tab=coverage&topic=${k}">${t("cover.which", { n: formatNumber(mine.length - good) })}</a>`}</li>`;
    })}</ul>
    <h2 class="group-title">${t("cover.missing")} <span class="tab-count">${formatNumber(open.length)}</span></h2>
    <p class="muted">${t("cover.missing.lead")}</p>
    <form class="filters" data-filters><input type="hidden" name="tab" value="coverage" />
      ${select(t("cover.topic"), "topic", [all, ...TOPICS.map((k): [string, string] => [k, t(`topic.${k}`)])], params)}
      ${select(t("cover.status"), "status", [["", t("cover.status.open")], ...FRESHNESS.map((k): [string, string] => [k, t(`fresh.${k}`)])], params)}</form>
    <p><output>${t("filter.count", { n: formatNumber(rows.length), total: formatNumber(file.records.length) })}</output></p>
    ${rows.length ? html`<div class="table-wrap" tabindex="0" role="region" aria-label="${t("cover.missing")}"><table class="price-table">
      <thead><tr><th>${t("cover.record")}</th><th>${t("cover.topic")}</th><th>${t("cover.status")}</th><th>${t("cover.why")}</th><th>${t("fresh.verified")}</th><th>${t("fresh.next")}</th></tr></thead>
      <tbody>${rows.slice(0, SHOWN).map((r) => {
        const hash = r.record === "supplier" && supplierById.has(r.ref) ? `#/suppliers?id=${r.ref}` : r.record === "opportunity" ? `#/opportunities?id=${encodeURIComponent(r.ref)}` : r.record === "product" && productById.has(r.ref) ? `#/products?id=${r.ref}` : null;
        return html`<tr><td>${hash ? html`<a href="${hash}">${pick(r.title)}</a>` : outside(r.url, pick(r.title))}</td><td data-label="${t("cover.topic")}">${t(`topic.${r.topic}`)}</td><td>${freshBadge(statusNow(r))}</td><td data-label="${t("cover.why")}">${whyNot(r) ?? "–"}</td>
          <td data-label="${t("fresh.verified")}">${r.verified_at ? formatStamp(r.verified_at) : t("fresh.never")}</td><td data-label="${t("fresh.next")}">${statusNow(r) === "manual" || statusNow(r) === "archived" ? "–" : isDue(r) ? t("fresh.next.now") : formatStamp(r.next_check_at)}</td></tr>`;
      })}</tbody></table></div>${rows.length > SHOWN && html`<p class="fine">${t("cover.more", { n: formatNumber(rows.length - SHOWN) })}</p>`}` : html`<p class="quiet">${t("cover.none")}</p>`}
    <h2 class="group-title">${t("cover.today", { date: formatDate(file.today.date) })}</h2>
    ${dayChecks(file.today.topics)}
    ${file.days.slice(0, 14).map((d) => html`<details><summary>${formatDate(d.date)}</summary>${dayChecks(d.topics)}</details>`)}
    <p class="fine">${t("cover.updated", { when: formatStamp(file.generated_at) })}</p>`;
}
