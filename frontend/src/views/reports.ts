import { REPORT_SECTIONS, TOPICS, fetchReport, fetchWeekly, type Report, type ReportItem, type ReportSection, type Weekly } from "../agent";
import { supplierById } from "../data";
import { formatDate, formatStamp } from "../dates";
import { html, type Html } from "../html";
import { formatNumber, list, pick, t, tn } from "../i18n";
import { countryName, flag } from "../labels";
import { changeText } from "./changes";
import { dayChecks } from "./coverage";
import { research } from "../research";
import { empty, header, outside, section, tabs, type View, waiting } from "../view";

/** Reports never change once their day has passed, so each is read once. */
const read = new Map<string, Report | null | "failed">();

const row = (item: ReportItem): Html => html`<li>
  ${item.url ? outside(item.url, pick(item.title)) : pick(item.title)}
  ${item.importance && (item.importance === "critical" || item.importance === "high") && html` <span class="level level-${item.importance}">${t(`news.level.${item.importance}`)}</span>`}
  ${item.change && html`<span>${changeText(item.change)}</span>`}
  <span class="link-row">${item.supplier && supplierById.has(item.supplier) && html`<a href="#/suppliers?id=${item.supplier}">${t("report.store")}</a>`}
  ${item.opportunity && html`<a href="#/opportunities?id=${encodeURIComponent(item.opportunity)}">${t("report.opportunity")}</a>`}</span>
</li>`;

const FIRST = 12;
function part(name: ReportSection, items: ReportItem[]): Html {
  const more = items.slice(FIRST);
  return section(`${t(`report.${name}`)} (${formatNumber(items.length)})`, html`${name === "top" && html`<p class="fine">${t("report.top.help")}</p>`}<ul class="claims report-items">${items.slice(0, FIRST).map(row)}</ul>
    ${more.length > 0 && html`<details><summary>${tn("report.more", more.length)}</summary><ul class="claims report-items">${more.map(row)}</ul></details>`}`);
}

function body(report: Report): Html {
  const full = REPORT_SECTIONS.filter((s) => report.sections[s]?.length);
  const nothing = REPORT_SECTIONS.filter((s) => !report.sections[s]?.length);
  return html`
    <h2>${t("report.title", { date: formatDate(report.date) })}</h2>
    <p class="muted">${t("report.covers", { from: formatStamp(report.since), to: formatStamp(report.generated_at) })}
      ${t("report.runs", { monitor: report.runs.monitor, research: report.runs.research })}
      ${report.runs.failed > 0 && html`<a href="#/agents?tab=history">${tn("report.failed", report.runs.failed)}</a>`}</p>
    ${full.map((s) => part(s, report.sections[s]))}
    ${report.coverage && Object.keys(report.coverage).length > 0 && section(t("report.coverage"), dayChecks(report.coverage), { text: t("cover.title"), hash: "#/agents?tab=coverage" })}
    ${nothing.length > 0 && html`<p class="quiet">${t("report.nothing", { list: list(nothing.map((s) => t(`report.${s}`))) })}</p>`}
  `;
}

const weeks = new Map<string, Weekly | null | "failed">();
const items = (title: string, all: ReportItem[]): Html => section(`${title} (${formatNumber(all.length)})`, all.length ? html`<ul class="claims report-items">${all.slice(0, FIRST).map(row)}</ul>${all.length > FIRST && html`<details><summary>${tn("report.more", all.length - FIRST)}</summary><ul class="claims report-items">${all.slice(FIRST).map(row)}</ul></details>`}` : html`<p class="quiet">${t("week.none")}</p>`);

function weekBody(w: Weekly): Html {
  const figure = (label: string, value: number) => html`<div class="stat"><span>${label}</span><strong>${formatNumber(value)}</strong></div>`;
  const measured = TOPICS.filter((k) => w.coverage[k] !== null);
  return html`<h2>${t("report.week", { date: formatDate(w.since.slice(0, 10)) })}</h2>
    <p class="muted">${t("report.covers", { from: formatStamp(w.since), to: formatStamp(w.generated_at) })} ${t("report.runs", { monitor: w.runs.monitor, research: w.runs.research })}</p>
    <div class="stats">${figure(t("week.opened"), w.opened)}${figure(t("week.restocked"), w.restocked)}${figure(t("week.closed"), w.closed)}${figure(t("report.new_suppliers"), w.new_suppliers.length)}</div>
    <div class="split even">${(["en", "ja"] as const).map((k) => {
      const m = w.markets[k];
      return section(t(`lang.${k}`), html`<dl class="facts"><div><dt>${t("week.listings")}</dt><dd>${formatNumber(m.listings)}</dd></div><div><dt>${t("week.orderable")}</dt><dd>${formatNumber(m.orderable)}</dd></div>
        <div><dt>${t("week.premium")}</dt><dd>${m.average_premium === null ? t("unknown") : html`${m.average_premium > 0 ? "+" : ""}${formatNumber(Math.round(m.average_premium))}% <small class="muted">${tn("week.premium.of", m.measured)}</small>`}</dd></div></dl>`);
    })}</div>
    ${section(t("week.countries"), w.countries.length ? html`<p class="tags">${w.countries.map(([c, n]) => html`<span class="tag">${flag(c)} ${countryName(c)} <b>${formatNumber(n)}</b></span>`)}</p>` : html`<p class="quiet">${t("week.none")}</p>`)}
    ${items(t("week.moves"), w.price_moves)}${items(t("report.new_suppliers"), w.new_suppliers)}${items(t("report.credibility"), w.credibility)}
    ${section(t("week.launches"), w.launches.length ? html`<ul class="claims">${w.launches.map((l) => html`<li><b>${formatDate(l.date)}</b> <a href="#/products?id=${l.product}">${pick(l.title)}</a></li>`)}</ul>` : html`<p class="quiet">${t("week.none")}</p>`)}
    ${section(t("week.coverage"), measured.length ? html`<ul class="parts">${measured.map((k) => html`<li><div class="part-head"><b>${t(`topic.${k}`)}</b><span>${formatNumber(Math.round(w.coverage[k]!))}%</span></div><div class="part-bar" aria-hidden="true"><span style="width:${w.coverage[k]!}%"></span></div></li>`)}</ul>` : html`<p class="quiet">${t("week.coverage.none")}</p>`)}`;
}
function week(id: string): Html {
  const w = weeks.get(id);
  if (w === "failed") return html`<p class="warn">${t("agent.failed")}</p>`;
  return w ? weekBody(w) : w === undefined ? waiting(t("agent.loading")) : html`<p class="quiet">${t("report.missing")}</p>`;
}

function shown(date: string): Html {
  const report = read.get(date);
  if (report === "failed") return html`<p class="warn">${t("agent.failed")}</p>`;
  return report ? body(report) : report === undefined ? waiting(t("agent.loading")) : html`<p class="quiet">${t("report.missing")}</p>`;
}

export const reportsView: View = {
  render(params) {
    const head = header(t("nav.reports"), t("report.lead"));
    const reports = research.reports?.reports ?? [];
    if (!reports.length) return html`${head}${!research.loaded ? waiting(t("agent.loading")) : empty(t(research.failed ? "agent.failed" : "report.none"), { text: t("nav.agents"), hash: "#/agents" })}`;
    const weekly = research.reports?.weekly ?? [];
    const views = tabs(t("report.archive"), [{ text: t("report.daily"), hash: "#/reports", on: !params.has("week") }, { text: t("report.weekly"), hash: `#/reports?week=${weekly[0]?.week ?? "latest"}`, on: params.has("week"), count: weekly.length }]);
    if (params.has("week")) {
      const id = params.get("week")!;
      return html`${head}${views}${weekly.length ? html`<div class="report-split"><nav aria-label="${t("report.archive")}"><h2>${t("report.archive")}</h2><ul class="archive">${weekly.map((w) => html`<li><a href="#/reports?week=${w.week}" ${w.week === id && "aria-current=page"}><b>${t("report.week", { date: formatDate(w.since.slice(0, 10)) })}</b></a></li>`)}</ul></nav><article data-week="${id}">${week(id)}</article></div>` : empty(t("report.weekly.none"), { text: t("report.daily"), hash: "#/reports" }, "report")}`;
    }
    const date = params.get("date") ?? reports[0]!.date;
    return html`
      ${head}${views}
      <div class="report-split">
        <nav aria-label="${t("report.archive")}"><h2>${t("report.archive")}</h2><ul class="archive">${reports.map((r) => {
          const news = REPORT_SECTIONS.reduce((sum, s) => sum + (r.counts[s] ?? 0), 0);
          return html`<li><a href="#/reports?date=${r.date}" ${r.date === date && "aria-current=page"}><b>${formatDate(r.date)}</b><small>${news ? tn("report.items", news) : t("report.quiet")}</small></a></li>`;
        })}</ul></nav>
        <article data-report="${date}">${shown(date)}</article>
      </div>`;
  },
  mount(root) {
    const weekBox = root.querySelector<HTMLElement>("[data-week]");
    if (weekBox) {
      const id = weekBox.dataset.week!;
      if (weeks.get(id) && weeks.get(id) !== "failed" && id !== research.reports!.weekly[0]?.week) return;
      void fetchWeekly(id).then((w) => weeks.set(id, w), () => weeks.get(id) || weeks.set(id, "failed")).then(() => {
        if (weekBox.isConnected) weekBox.innerHTML = String(week(id));
      });
      return;
    }
    const box = root.querySelector<HTMLElement>("[data-report]");
    const date = box?.dataset.report;
    if (!box || !date || (read.has(date) && read.get(date) !== "failed" && date !== research.reports!.reports[0]!.date)) return;
    // The newest report may still be written again today, so it is read each time.
    void fetchReport(date).then((r) => read.set(date, r), () => read.get(date) || read.set(date, "failed")).then(() => {
      if (box.isConnected) box.innerHTML = String(shown(date));
    });
  },
};
