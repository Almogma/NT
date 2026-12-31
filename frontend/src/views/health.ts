/** Whether the monitoring works right now, and exactly what does not. Only what was measured is shown. */
import { agentHealth } from "../agent";
import { CHANNELS, type CloudSource } from "../cloud";
import { ago, formatStamp } from "../dates";
import { html, type Html } from "../html";
import { formatNumber, pick, t, term, tn } from "../i18n";
import { icon } from "../icons";
import { lifecycle } from "../lifecycle";
import { live, liveSummary } from "../live";
import { research } from "../research";
import { verdictOf } from "../intel";
import { verdictTag } from "./center";
import { empty, outside, section } from "../view";

/** The middle value, or null for none. */
export function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = values.toSorted((a, b) => a - b);
  const half = sorted.length >> 1;
  return sorted.length % 2 ? sorted[half]! : (sorted[half - 1]! + sorted[half]!) / 2;
}
const hours = (minutes: number): string => (minutes < 90 ? t("health.minutes", { n: formatNumber(Math.round(minutes)) }) : t("health.hours", { n: formatNumber(Math.round(minutes / 60)) }));

/** The monitoring writes why a page failed in English. The usual reasons have words here. */
function reason(error: string | null): string {
  if (!error) return "–";
  const status = Number(/answered (\d{3})/.exec(error)?.[1]);
  if (status === 429) return t("health.why.busy");
  if (status === 401 || status === 403) return t("health.why.refused");
  if (status === 404 || status === 410) return t("health.why.gone");
  if (status) return t("health.why.status", { n: String(status) });
  return error.includes("no price or availability") ? t("health.why.unread") : error;
}

const stat = (label: string, value: string, note: Html | string = ""): Html => html`<div class="stat"><span>${label}</span><strong class="${value.length > 6 && "long"}">${value}</strong><small>${note}</small></div>`;

function channel(name: (typeof CHANNELS)[number]): Html {
  const c = live.channels.find((x) => x.channel === name);
  const sent = c?.configured && live.health?.delivery?.find((x) => x.channel === name);
  const text = !c ? t("alerts.channel.unknown") : !c.configured ? t("alerts.channel.off") : c.last_error ? t("alerts.channel.error", { error: c.last_error })
    : [c.last_sent_at && t("alerts.channel.sent", { when: formatStamp(c.last_sent_at) }), c.last_test_at && t("alerts.channel.tested", { when: formatStamp(c.last_test_at) })].filter(Boolean).join(". ") || t("alerts.channel.ready");
  return html`<div><dt>${t(`alerts.channel.${name}`)}</dt><dd class="${c?.configured && (c.last_error ? "health-failing" : "health-ok")}">${text}${sent && html` <small class="muted">${t("health.sent", { sent: formatNumber(sent.sent_24h), failed: formatNumber(sent.failed_24h) })}</small>`}</dd></div>`;
}

/** The four parts of the work, each with what was measured. A page that opens is not proof that alerts arrive. */
function verdict(): Html | null {
  const file = research.intel;
  if (!file) return null;
  const now = verdictOf(file);
  return section(t("ops.title"), html`<p>${verdictTag(now)}</p><p class="muted">${t(now === "unknown" && file.operations.state !== "unknown" ? "ops.old" : "ops.lead")}</p>
    <ul class="ops-steps">${file.operations.steps.map((s) => html`<li class="card"><div class="card-body"><h3>${t(`ops.step.${s.id}`)}</h3><p>${verdictTag(s.state)}</p>
      <dl class="facts">${s.measures.map((m) => html`<div><dt>${term("ops.measure", m.id)}</dt><dd class="${(m.state === "degraded" || m.state === "down") && "bad-text"}">${m.state === "unknown" ? t("ops.state.unknown") : m.of === undefined ? formatNumber(m.value) : t("health.of", { n: formatNumber(m.value), total: formatNumber(m.of) })}</dd></div>`)}</dl></div></li>`)}</ul>`);
}

export function healthTab(): Html {
  if (live.from !== "cloud") return empty(liveSummary(), { text: t("sources.tab.health"), hash: "#/sources" }, "clock");
  const now = Date.now();
  const age = (iso: string) => Math.max(0, (now - Date.parse(iso)) / 60_000);
  const sources = live.sources as CloudSource[];
  const shops = sources.filter((s) => s.kind === "retailer");
  const read = sources.filter((s) => s.last_checked_at);
  const bad = sources.filter((s) => s.health === "failing").toSorted((a, b) => b.failures - a.failures);
  const { queue, usage, incidents } = live.health ?? {};
  const good = sources.filter((s) => s.health === "ok").length;
  const middle = median(read.map((s) => age(s.last_checked_at!)));
  const agents = research.runs?.agents ?? [];
  const day = lifecycle.file?.today;
  const waiting = day && Object.values(day.topics).reduce((sum, x) => sum + x.pending, 0);
  const runs = research.runs?.runs.filter((r) => r.agent === "monitor" && age(r.started_at) < 1440) ?? [];
  return html`
    ${verdict()}
    <p class="live-line ${live.trusted ? "live-ok" : "live-bad"}">${t(live.trusted ? "health.on" : "health.off")}</p>
    <p>${liveSummary()}</p>
    <div class="stats">
      ${live.ranAt && stat(t("health.last"), ago(live.ranAt), formatStamp(live.ranAt))}
      ${agents.map((a) => stat(t(`agent.${a.id}`), t(`agent.health.${agentHealth(a, research.runs!.runs)}`), a.next_run_at && !a.paused ? `${t("agent.next")}: ${formatStamp(a.next_run_at)}` : ""))}
      ${stat(t("health.shops"), formatNumber(new Set(shops.map((s) => new URL(s.url).hostname)).size), t("health.pages", { n: formatNumber(sources.length) }))}
      ${stat(t("health.offers"), formatNumber(live.history.length), t("health.offers.note"))}
      ${stat(t("health.good"), t("health.of", { n: formatNumber(good), total: formatNumber(sources.length) }), tn("health.bad", bad.length))}
      ${middle !== null && stat(t("health.age"), hours(middle), t("health.age.note"))}
      ${runs.length > 0 && stat(t("health.passes"), formatNumber(runs.length), t("health.passes.note", { n: formatNumber(runs.filter((r) => r.status === "failed").length) }))}
      ${waiting !== undefined && stat(t("health.waiting"), formatNumber(waiting), html`<a href="#/agents?tab=coverage">${t("cover.title")}</a>`)}
      ${queue && stat(t("health.queue"), formatNumber(queue.waiting + queue.retrying), t("health.queue.note", { n: formatNumber(queue.dead) }))}
    </div>
    <p class="fine">${t("health.how", { n: live.everyMinutes ?? 30 })}</p>
    ${section(t("health.failing"), bad.length ? html`<p class="muted">${t("health.failing.lead")}</p><div class="table-wrap" tabindex="0" role="region" aria-label="${t("health.failing")}"><table class="price-table">
      <thead><tr><th>${t("health.page")}</th><th>${t("cover.why")}</th><th class="num">${t("fresh.failures")}</th><th>${t("health.lastgood")}</th><th>${t("fresh.next")}</th></tr></thead>
      <tbody>${bad.map((s) => html`<tr><td>${outside(s.url, html`<bdi>${s.name}</bdi>`)}</td><td data-label="${t("cover.why")}">${reason(s.last_error)}</td><td class="num" data-label="${t("fresh.failures")}">${formatNumber(s.failures)}</td>
        <td data-label="${t("health.lastgood")}">${s.last_checked_at ? formatStamp(s.last_checked_at) : t("fresh.never")}</td><td data-label="${t("fresh.next")}">${s.next_run_at ? (Date.parse(s.next_run_at) <= now ? t("fresh.next.now") : formatStamp(s.next_run_at)) : "–"}</td></tr>`)}</tbody></table></div>` : html`<p class="quiet">${icon("check")} ${t("health.failing.none")}</p>`, { text: t("sources.tab.health"), hash: "#/sources" })}
    ${section(t("health.delivery"), html`<dl class="facts">${CHANNELS.map(channel)}</dl>`, { text: t("alerts.tab.channels"), hash: "#/alerts?tab=channels" })}
    ${incidents && section(t("health.incidents"), incidents.length ? html`<ul class="claims">${incidents.map((i) => html`<li><b>${pick(i.what)}</b> <span class="muted">${formatStamp(i.at)}. ${i.ended_at ? t("health.ended", { when: formatStamp(i.ended_at) }) : t("health.open")}</span></li>`)}</ul>` : html`<p class="quiet">${t("health.incidents.none")}</p>`)}
    ${usage && usage.length > 0 && section(t("health.usage"), html`<dl class="facts">${usage.filter((u) => u.period === "day").map((u) => html`<div><dt>${term("health.usage", u.name)}</dt><dd>${u.limit === null ? formatNumber(u.used) : t("health.of", { n: formatNumber(u.used), total: formatNumber(u.limit) })}</dd></div>`)}</dl>`)}
  `;
}
