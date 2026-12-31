import settingsFile from "../../../data/agent.json";
import {
  AGENTS, FACTORS, INTERVALS, WORKERS, MONITOR_URL, RESEARCH_URL, SETTINGS_EDIT_URL, SOURCE_KINDS, TOPICS, agentHealth, settingsProblems, settingsText, total,
  type AgentId, type AgentInfo, type AgentRun, type AgentSettings, type FactorId,
} from "../agent";
import { copy } from "../actions";
import { ago, formatStamp } from "../dates";
import { html, type Html } from "../html";
import { formatNumber, pick, t, tn } from "../i18n";
import { icon } from "../icons";
import { countryName, languageName } from "../labels";
import { changeLog } from "./changes";
import { coverage } from "./coverage";
import { reason } from "./health";
import { mountReviews, reviewTab } from "./review";
import { healthTab } from "./health";
import { opportunityName } from "./oppcard";
import { needFreshness } from "../lifecycle";
import { research } from "../research";
import { load, save } from "../store";
import { empty, firstOf, header, kept, link, outside, params as current, rerender, section, tabs, type View, waiting } from "../view";

const saved = settingsFile as AgentSettings;
const URLS: Record<AgentId, string> = { monitor: MONITOR_URL, research: RESEARCH_URL };
const GOOD = ["running"];
const COUNTS = ["sources_checked", "searches", "new_suppliers", "new_opportunities", "records_updated", "duplicates_prevented"] as const;

function duration(run: AgentRun): string {
  const seconds = Math.max(1, Math.round((Date.parse(run.finished_at) - Date.parse(run.started_at)) / 1000));
  return seconds < 60 ? tn("agent.seconds", seconds) : tn("agent.minutes", Math.round(seconds / 60));
}

const errors = (run: AgentRun): Html | null =>
  run.errors.length > 0 ? html`<details class="run-errors"><summary>${tn("agent.errors", run.errors.length)}</summary><ul class="claims">${run.errors.map((e) => html`<li>${e.url ? outside(e.url, e.source) : html`<b>${e.source}</b>`} <bdi>${reason(e.message)}</bdi></li>`)}</ul></details>` : null;

/** "Every day at 00:23, 06:23, 12:23, 18:23, Israel time". */
function planned(clock: string, every: number): string {
  const [hour, minute] = clock.split(":");
  const times = Array.from({ length: 24 / every }, (_, i) => `${String((Number(hour) % every) + i * every).padStart(2, "0")}:${minute}`);
  return t("agent.daily", { time: times.join(", ") });
}

function agentCard(info: AgentInfo, runs: AgentRun[]): Html {
  const mine = runs.filter((r) => r.agent === info.id);
  const last = mine[0];
  const success = mine.find((r) => r.status !== "failed");
  const health = agentHealth(info, runs);
  const week = mine.filter((r) => Date.now() - Date.parse(r.started_at) < 7 * 86_400_000);
  const fact = (label: string, value: Html | string) => html`<div><dt>${label}</dt><dd>${value}</dd></div>`;
  return html`<li class="agent">
    <h2>${t(`agent.${info.id}`)}</h2>
    <p>${t(`agent.${info.id}.what`)}</p>
    <p class="live-line ${GOOD.includes(health) ? "live-ok" : health === "never" || health === "manual" ? "" : "live-bad"}">${t(`agent.health.${health}`)}</p>
    <dl class="facts">
      ${fact(t("agent.last"), success ? html`${formatStamp(success.finished_at)} <small class="muted">${ago(success.finished_at)}</small>` : t("agent.never"))}
      ${fact(t("agent.next"), info.paused ? t("agent.health.paused") : info.next_run_at ? formatStamp(info.next_run_at) : t("unknown"))}
      ${fact(t("agent.schedule"), info.every_minutes ? t("agent.every", { n: info.every_minutes }) : info.daily_at ? planned(info.daily_at, info.every_hours ?? 24) : t("unknown"))}
      ${last && fact(t("agent.duration"), duration(last))}
    </dl>
    ${last && last.errors.length > 0 && html`<p class="muted">${t("agent.lastrun")}</p>${errors(last)}`}
    ${week.length > 0 && html`<h3>${tn("agent.week", week.length)}</h3>
      <dl class="facts">${COUNTS.map((k) => fact(t(`agent.count.${k}`), formatNumber(week.reduce((sum, r) => sum + r[k], 0))))}
        ${fact(t("agent.count.sources_failed"), formatNumber(week.reduce((sum, r) => sum + r.sources_failed, 0)))}</dl>`}
    <div class="actions">${outside(URLS[info.id], html`${icon("link")}${t("agent.control")}`, "button")}</div>
    <p class="fine">${t(`agent.${info.id}.control`)}</p>
  </li>`;
}

const DONE = ["verified", "new", "updated", "unchanged", "failed", "skipped"] as const;
/** What each part did in the last run that had work for it. */
function workers(runs: AgentRun[]): Html {
  return section(t("worker.title"), html`<p class="muted">${t("worker.lead")}</p><ul class="workers">${WORKERS.map((id) => {
    const run = runs.find((r) => r.workers?.some((w) => w.id === id));
    const work = run?.workers?.find((w) => w.id === id);
    return html`<li class="worker ${!work && "worker-idle"}"><h3>${t(`worker.${id}`)}</h3>
      ${run && work ? html`<p class="worker-count"><strong>${formatNumber(work.checked)}</strong> ${t("worker.checked")}</p>
        <p class="tags">${DONE.filter((k) => work[k] > 0).map((k) => html`<span class="tag ${k === "failed" && "tag-bad"}">${t(`worker.${k}`)}: ${formatNumber(work[k])}</span>`)}</p>
        <p class="fine">${t(`agent.${run.agent}`)}. ${t("worker.last", { when: ago(run.finished_at) })}${work.seconds !== null && work.seconds >= 1 && `, ${tn("agent.seconds", Math.round(work.seconds))}`}</p>` : html`<p class="fine">${t("worker.never")}</p>`}</li>`;
  })}</ul><p class="fine">${t("worker.cost")}</p>`, { text: t("cover.title"), hash: "#/agents?tab=coverage" });
}

function overview(): Html {
  const file = research.runs!;
  return html`<ul class="agents">${file.agents.map((a) => agentCard(a, file.runs))}</ul>
    ${workers(file.runs)}
    ${section(t("agent.where"), html`<p>${t("agent.where.text")}</p><p>${t("agent.where.missing")} <a href="#/sources?tab=methods">${t("sources.tab.methods")}</a></p>`)}`;
}

function history(params: URLSearchParams): Html {
  const runs = research.runs!.runs.filter((r) => !params.get("agent") || r.agent === params.get("agent"));
  return html`
    <p class="chip-links">${[["", t("filter.all")], ...AGENTS.map((a) => [a, t(`agent.${a}`)])].map(([value, text]) => html`<a class="chip-link" href="${link("agents", params, { agent: value! })}" ${(params.get("agent") ?? "") === value && "aria-current=true"}>${text}</a>`)}</p>
    ${runs.length ? firstOf(runs, 20, (some) => html`<ol class="runs">${some.map((r) => html`<li>
      <div class="run-head"><b>${t(`agent.${r.agent}`)}</b> <span class="run run-${r.status}">${t(`agent.status.${r.status}`)}</span> <time datetime="${r.started_at}">${formatStamp(r.started_at)}</time></div>
      <p class="muted">${t(`agent.trigger.${r.trigger}`)}, ${duration(r)}. ${tn("agent.sources", r.sources_checked)}${r.sources_failed > 0 && html`, ${tn("agent.failures", r.sources_failed)}`}.
        ${r.published !== null && t(r.published ? "agent.published" : "agent.unpublished")}</p>
      <p class="tags">${COUNTS.filter((k) => k !== "sources_checked" && r[k] > 0).map((k) => html`<span class="tag">${t(`agent.count.${k}`)}: ${formatNumber(r[k])}</span>`)}</p>
      ${r.note && html`<p>${pick(r.note)}</p>`}
      ${errors(r)}
      ${r.url && outside(r.url, t("agent.run.open"), "source")}
    </li>`)}</ol>`, (n) => tn("agent.runs.more", n)) : html`<p class="quiet">${t("agent.runs.none")}</p>`}`;
}

const changeTab = (): Html => {
  const items = research.changes?.items ?? [];
  return items.length ? html`<p class="muted">${t("agent.changes.lead")}</p>${changeLog(items.slice(0, 20))}<p><a class="button" href="#/changes?since=30">${t("nav.changes")}</a></p>` : html`<p class="quiet">${t("agent.changes.none")}</p>`;
};

// ---------- Settings ----------

/** Kept in this browser until the owner saves it in the repository, and dropped once the two match. */
// A draft kept by an older version of this page may lack what was added since.
const draft = (): AgentSettings => {
  const kept = load<Partial<AgentSettings> | null>("agentDraft", null);
  // One made for the weights before 24 December 2026 means nothing for these.
  if (!kept?.thresholds || !("super_hot" in kept.thresholds)) return structuredClone(saved);
  return { ...structuredClone(saved), ...kept, thresholds: { ...saved.thresholds, ...kept.thresholds }, research: { ...saved.research, ...kept.research } };
};
const LIMITS = { super_hot: 100, hot: 100, interesting: 100, min_credibility: 100, min_reviews: 10_000, min_rating: 5, max_premium: 500, max_age_hours: 720, min_coverage: 100, stale_days: 60 } as const;
type Limit = keyof typeof LIMITS;
const CEILINGS = ["interesting", "hot", "super_hot"] as const;
const lines = (text: string): string[] => [...new Set(text.split("\n").map((l) => l.trim()).filter(Boolean))];
const codes = (text: string): string[] => [...new Set(text.split(/[\s,]+/).filter(Boolean))];

function preview(now: AgentSettings): Html {
  const items = research.opportunities?.items.filter((i) => i.tier !== "expired") ?? [];
  if (!items.length) return html`<p class="quiet">${t("agent.preview.none")}</p>`;
  const ranked = items.map((item) => ({ item, ...total(item.factors, now.weights) })).toSorted((a, b) => b.score - a.score).slice(0, 6);
  return html`<ol class="preview">${ranked.map((r) => html`<li><a href="#/opportunities?id=${encodeURIComponent(r.item.id)}">${opportunityName(r.item)}, <bdi>${r.item.supplier_name}</bdi></a> <b>${formatNumber(r.score)}</b><small class="muted">${r.score === r.item.score ? t("agent.preview.same") : t("agent.preview.was", { n: formatNumber(r.item.score) })}</small></li>`)}</ol>`;
}

const NAMES: Record<string, () => string> = {
  weights: () => t("agent.weights"), thresholds: () => t("agent.thresholds"), alerts: () => t("agent.cooldown"), intervals: () => t("agent.intervals"), freshness: () => t("agent.freshness"), countries: () => t("agent.countries"), languages: () => t("agent.languages"),
  keywords: () => t("agent.keywords"), sources: () => t("agent.kinds"), research: () => t("agent.research.time"), report: () => t("agent.report.time"),
};

function applyBox(now: AgentSettings): Html {
  const wrong = [...new Set(settingsProblems(now).map((p) => NAMES[p.split(".")[0]!]?.() ?? p))];
  const same = settingsText(now) === settingsText(saved);
  return html`<p class="${wrong.length ? "warn" : same ? "ok" : "warn"}">${wrong.length ? t("agent.apply.wrong", { list: wrong.join(", ") }) : t(same ? "agent.apply.same" : "agent.apply.changed")}</p>
    <div class="actions"><button type="button" class="primary" data-copy-settings ${(wrong.length > 0 || same) && "disabled"}>${icon("copy")}${t("agent.apply.copy")}</button>
      ${outside(SETTINGS_EDIT_URL, html`${icon("link")}${t("agent.apply.open")}`, "button")}
      ${!same && html`<button type="button" data-discard>${t("agent.apply.discard")}</button>`}</div>`;
}

function settings(): Html {
  const now = draft();
  const number = (name: string, label: string, value: number, max: number) => html`<label>${label}<input type="number" inputmode="numeric" min="${name === "threshold.max_premium" ? -90 : 0}" max="${max}" step="${name === "threshold.min_rating" ? 0.1 : 1}" name="${name}" value="${value}" /></label>`;
  return html`<form class="stack agent-settings">
    <p>${t("agent.settings.lead")}</p>
    ${section(t("agent.schedule"), html`<div class="fields">
      <label>${t("agent.research.time")}<input type="time" name="research.daily_at" value="${now.research.daily_at}" /></label>
      <label>${t("agent.research.every")}<select name="research.every_hours">${[6, 8, 12, 24].map((n) => html`<option value="${n}" ${now.research.every_hours === n && "selected"}>${t("agent.hours", { n })}</option>`)}</select></label>
      <label>${t("agent.report.time")}<input type="time" name="report.daily_at" value="${now.report.daily_at}" /></label></div>
      <label class="check"><input type="checkbox" name="monitor.paused" ${now.monitor.paused && "checked"} />${t("agent.pause.monitor")}</label>
      <label class="check"><input type="checkbox" name="research.paused" ${now.research.paused && "checked"} />${t("agent.pause.research")}</label>
      <label class="check"><input type="checkbox" name="report.send" ${now.report.send && "checked"} />${t("agent.report.send")}</label>`)}
    ${section(t("agent.weights"), html`<p class="muted">${t("agent.weights.help")}</p><div class="fields">${FACTORS.map((id) => number(`weight.${id}`, t(`opp.factor.${id}`), now.weights[id], 100))}</div>
      <h3>${t("agent.preview")}</h3><div data-preview>${preview(now)}</div>`)}
    ${section(t("agent.thresholds"), html`<div class="fields">${(Object.keys(LIMITS) as Limit[]).map((k) => number(`threshold.${k}`, t(`agent.threshold.${k}`), now.thresholds[k], LIMITS[k]))}
      <label>${t("agent.threshold.estimate_allows")}<select name="threshold.estimate_allows">${CEILINGS.map((k) => html`<option value="${k}" ${now.thresholds.estimate_allows === k && "selected"}>${t(`opp.tier.${k}`)}</option>`)}</select></label>
      ${number("alerts.cooldown_hours", t("agent.cooldown"), now.alerts.cooldown_hours, 720)}</div>`)}
    ${section(t("agent.intervals"), html`<p class="muted">${t("agent.intervals.help")}</p><div class="fields">${INTERVALS.map((k) => number(`interval.${k}`, t(`agent.interval.${k}`), now.intervals[k], 1440))}</div>`)}
    ${section(t("agent.freshness"), html`<p class="muted">${t("agent.freshness.help")}</p><div class="fields">${TOPICS.map((k) => number(`freshness.${k}`, t(`topic.${k}`), now.freshness[k], 8760))}</div>`)}
    ${section(t("agent.search"), html`
      <label>${t("agent.keywords")}<textarea name="keywords" rows="8" dir="auto">${now.keywords.join("\n")}</textarea></label>
      <label>${t("agent.countries")}<input name="countries" dir="ltr" value="${now.countries.join(", ")}" /><small>${now.countries.filter((c) => /^[A-Z]{2}$/.test(c)).map(countryName).join(", ")}</small></label>
      <label>${t("agent.languages")}<input name="languages" dir="ltr" value="${now.languages.join(", ")}" /><small>${now.languages.filter((c) => /^[a-z]{2}$/.test(c)).map(languageName).join(", ")}</small></label>
      <fieldset class="checks"><legend>${t("agent.kinds")}</legend>${SOURCE_KINDS.map((k) => html`<label><input type="checkbox" name="sources" value="${k}" ${now.sources.includes(k) && "checked"} />${t(`agent.kind.${k}`)}</label>`)}</fieldset>
      <p><a href="#/sources">${t("agent.pages")}</a></p>`)}
    ${section(t("agent.apply"), html`<p>${t("agent.apply.text")}</p><div data-apply>${applyBox(now)}</div>`)}
  </form>`;
}

function read(form: HTMLFormElement): AgentSettings {
  const data = new FormData(form);
  const text = (name: string) => String(data.get(name) ?? "");
  // An empty field is a mistake to point out, not a zero.
  const number = (name: string) => (text(name) === "" ? NaN : Number(text(name)));
  return {
    version: 1,
    monitor: { paused: data.has("monitor.paused") },
    research: { paused: data.has("research.paused"), daily_at: text("research.daily_at"), every_hours: number("research.every_hours") as AgentSettings["research"]["every_hours"] },
    report: { daily_at: text("report.daily_at"), send: data.has("report.send") },
    weights: Object.fromEntries(FACTORS.map((id) => [id, number(`weight.${id}`)])) as Record<FactorId, number>,
    thresholds: {
      ...(Object.fromEntries((Object.keys(LIMITS) as Limit[]).map((k) => [k, number(`threshold.${k}`)])) as Record<Limit, number>),
      estimate_allows: text("threshold.estimate_allows") as AgentSettings["thresholds"]["estimate_allows"],
    },
    alerts: { cooldown_hours: number("alerts.cooldown_hours"), telegram: saved.alerts.telegram },
    intervals: Object.fromEntries(INTERVALS.map((k) => [k, number(`interval.${k}`)])) as AgentSettings["intervals"],
    freshness: Object.fromEntries(TOPICS.map((k) => [k, number(`freshness.${k}`)])) as AgentSettings["freshness"],
    countries: codes(text("countries").toUpperCase()),
    languages: codes(text("languages").toLowerCase()),
    keywords: lines(text("keywords")),
    sources: data.getAll("sources") as AgentSettings["sources"],
  };
}

export const agentsView: View = {
  render(params) {
    const tab = params.get("tab") ?? "";
    const view = (value: string, text: string) => ({ text, hash: link("agents", new URLSearchParams(), { tab: value }), on: tab === value });
    const nothing = (): Html => !research.loaded ? waiting(t("agent.loading"), 4) : empty(t(research.failed ? "agent.failed" : "agent.none"), { text: t("agent.control"), hash: MONITOR_URL });
    return html`
      ${header(t("nav.agents"), t("agent.lead"))}
      ${tabs(t("agent.tabs"), [view("", t("agent.tab.overview")), view("health", t("health.title")), view("review", t("center.waiting")), view("coverage", t("cover.title")), view("history", t("agent.tab.history")), view("changes", t("agent.tab.changes")), view("settings", t("agent.tab.settings"))])}
      ${tab === "health" ? healthTab() : tab === "review" ? reviewTab(params) : tab === "coverage" ? coverage(params) : tab === "settings" ? settings() : tab === "changes" ? changeTab() : !research.runs ? nothing() : tab === "history" ? history(params) : overview()}
    `;
  },
  mount(root) {
    if (current().get("tab") === "review") mountReviews(root);
    if (["coverage", "health"].includes(current().get("tab") ?? "")) needFreshness(root);
    const form = root.querySelector<HTMLFormElement>(".agent-settings");
    if (!form) return;
    form.addEventListener("input", () => {
      const now = read(form);
      const fine = !settingsProblems(now).length;
      if (fine) save("agentDraft", settingsText(now) === settingsText(saved) ? null : now);
      form.querySelector("[data-apply]")!.innerHTML = String(applyBox(now));
      if (fine) form.querySelector("[data-preview]")!.innerHTML = String(preview(now));
    });
    form.addEventListener("click", (event) => {
      const button = (event.target as Element).closest("button");
      if (button && "copySettings" in button.dataset) void copy(settingsText(read(form)));
      if (button && "discard" in button.dataset) {
        kept(save("agentDraft", null));
        rerender();
      }
    });
  },
};
