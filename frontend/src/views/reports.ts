import { REPORT_SECTIONS, fetchReport, type Report, type ReportItem, type ReportSection } from "../agent";
import { supplierById } from "../data";
import { formatDate, formatStamp } from "../dates";
import { html, type Html } from "../html";
import { formatNumber, list, pick, t, tn } from "../i18n";
import { changeText } from "./changes";
import { research } from "../research";
import { empty, header, outside, section, type View } from "../view";

/** Reports never change once their day has passed, so each is read once. */
const read = new Map<string, Report | null | "failed">();

const row = (item: ReportItem): Html => html`<li>
  ${item.url ? outside(item.url, pick(item.title)) : pick(item.title)}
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
    ${nothing.length > 0 && html`<p class="quiet">${t("report.nothing", { list: list(nothing.map((s) => t(`report.${s}`))) })}</p>`}
  `;
}

function shown(date: string): Html {
  const report = read.get(date);
  if (report === "failed") return html`<p class="warn">${t("agent.failed")}</p>`;
  return report ? body(report) : html`<p class="quiet">${t(report === undefined ? "agent.loading" : "report.missing")}</p>`;
}

export const reportsView: View = {
  render(params) {
    const head = header(t("nav.reports"), t("report.lead"));
    const reports = research.reports?.reports ?? [];
    if (!reports.length) return html`${head}${empty(t(!research.loaded ? "agent.loading" : research.failed ? "agent.failed" : "report.none"), { text: t("nav.agents"), hash: "#/agents" })}`;
    const date = params.get("date") ?? reports[0]!.date;
    return html`
      ${head}
      <div class="report-split">
        <nav aria-label="${t("report.archive")}"><h2>${t("report.archive")}</h2><ul class="archive">${reports.map((r) => {
          const news = REPORT_SECTIONS.reduce((sum, s) => sum + (r.counts[s] ?? 0), 0);
          return html`<li><a href="#/reports?date=${r.date}" ${r.date === date && "aria-current=page"}><b>${formatDate(r.date)}</b><small>${news ? tn("report.items", news) : t("report.quiet")}</small></a></li>`;
        })}</ul></nav>
        <article data-report="${date}">${shown(date)}</article>
      </div>`;
  },
  mount(root) {
    const box = root.querySelector<HTMLElement>("[data-report]");
    const date = box?.dataset.report;
    if (!box || !date || (read.has(date) && read.get(date) !== "failed" && date !== research.reports!.reports[0]!.date)) return;
    // The newest report may still be written again today, so it is read each time.
    void fetchReport(date).then((r) => read.set(date, r), () => read.get(date) || read.set(date, "failed")).then(() => {
      if (box.isConnected) box.innerHTML = String(shown(date));
    });
  },
};
