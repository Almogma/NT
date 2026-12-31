/** What is known about a record itself: when it was found, checked, confirmed and changed. */
import type { FreshRecord, Opportunity } from "../agent";
import { ago, formatStamp } from "../dates";
import { html, type Html } from "../html";
import { formatNumber, pick, t, term, tn } from "../i18n";
import { icon, type Icon } from "../icons";
import { isDue, lifecycle, statusNow } from "../lifecycle";
import { formatMoney } from "../money";
import { formatDate } from "../dates";
import { outside, section } from "../view";

const ICON: Record<FreshRecord["status"], Icon> = { fresh: "check", expiring: "clock", stale: "clock", unreachable: "question", manual: "note", archived: "box" };
export const freshBadge = (status: FreshRecord["status"]): Html => html`<span class="fresh fresh-${status}">${icon(ICON[status])}${t(`fresh.${status}`)}</span>`;

const when = (at: string | null): Html | string => (at ? html`${formatStamp(at)} <small class="muted">${ago(at)}</small>` : t("fresh.never"));

/** Why a record is not confirmed right now, in one line. Null when there is nothing to explain. */
export function whyNot(r: FreshRecord): string | null {
  if (r.status === "manual") return t("fresh.why.manual");
  if (r.failures > 0) return `${tn("fresh.why.failed", r.failures)}${r.reason ? ` ${term("fresh.reason", r.reason)}.` : ""}`;
  if (r.verified_at === null) return t("fresh.why.never");
  if (r.reason) return `${term("fresh.reason", r.reason)}.`;
  return isDue(r) ? t("fresh.why.due", { when: formatStamp(r.next_check_at) }) : null;
}

const card = (r: FreshRecord, named: boolean): Html => {
  const why = whyNot(r);
  return html`<li class="fresh-card">
    <div class="fresh-head"><h3>${t(`topic.${r.topic}`)}</h3>${freshBadge(statusNow(r))}</div>
    ${named && html`<p>${outside(r.url, pick(r.title))}</p>`}
    <dl class="facts">
      <div><dt>${t("fresh.verified")}</dt><dd>${when(r.verified_at)}</dd></div>
      <div><dt>${t("fresh.attempted")}</dt><dd>${when(r.attempted_at)}</dd></div>
      <div><dt>${t("fresh.changed")}</dt><dd>${r.changed_at ? when(r.changed_at) : t("fresh.unchanged")}</dd></div>
      <div><dt>${t("fresh.found")}</dt><dd>${r.discovered_at ? formatStamp(r.discovered_at) : t("unknown")}</dd></div>
      ${r.status !== "archived" && r.status !== "manual" && html`<div><dt>${t("fresh.next")}</dt><dd>${isDue(r) ? t("fresh.next.now") : formatStamp(r.next_check_at)}</dd></div>`}
      ${r.failures > 0 && html`<div><dt>${t("fresh.failures")}</dt><dd>${formatNumber(r.failures)}</dd></div>`}
      <div><dt>${t("fresh.by")}</dt><dd>${t(`fresh.by.${r.by}`)}</dd></div>
    </dl>
    ${why && html`<p class="fine">${why}</p>`}
  </li>`;
};

/** The block for one supplier, product or opportunity. */
export function freshSection(records: FreshRecord[], named = false): Html {
  const body = records.length
    ? html`<p class="muted">${t("fresh.lead")}</p><ul class="fresh-cards">${records.map((r) => card(r, named))}</ul>`
    : html`<p class="quiet">${t(lifecycle.state === "waiting" ? "agent.loading" : lifecycle.state === "failed" ? "agent.failed" : lifecycle.state === "none" ? "fresh.none" : "fresh.none.record")}</p>`;
  return section(t("fresh.title"), body, { text: t("cover.title"), hash: "#/agents?tab=coverage" }, "freshness");
}

const conflictValue = (field: string, value: string): string => {
  const money = /^([A-Z]{3}) (-?[\d.]+)$/.exec(value);
  return field === "deadline" ? formatDate(value.slice(0, 10)) : money ? formatMoney(Number(money[2]), money[1]!) : value;
};
/** Sources that disagree are shown side by side. None is chosen. */
export const conflictBox = (item: Opportunity): Html | false => item.conflicts.length > 0 && html`<div class="conflict">
  <p><b>${icon("question")}${t("conflict.title")}</b></p>
  ${item.conflicts.map((c) => html`<dl><dt>${t(`log.field.${c.field}`)}</dt>${c.values.map((v) => html`<dd><b>${conflictValue(c.field, v.value)}</b> ${outside(v.url, new URL(v.url).hostname.replace(/^www\./, ""), "source")}</dd>`)}</dl>`)}
  <p class="fine">${t("conflict.note")}</p></div>`;
