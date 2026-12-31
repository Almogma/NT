/** What each value rests on, and how it changed. Read only when somebody opens it. */
import { EVIDENCE_KINDS, evidenceFile, evidenceOf, evidenceRefs, fetchEvidence, fetchEvidenceIndex, type EvidenceIndex, type EvidenceRecord, type FactEvidence, type Reading, type Step } from "../evidence";
import type { Change } from "../agent";
import type { AllocationClass } from "../allocation";
import { productById } from "../data";
import { formatDate, formatStamp } from "../dates";
import { html, type Html } from "../html";
import { formatNumber, lang, pick, t, term, tn, type Key } from "../i18n";
import { icon } from "../icons";
import { kindName } from "../labels";
import { formatMoney } from "../money";
import { empty, outside, select, waiting } from "../view";
import { value } from "./changes";

type About = Parameters<typeof evidenceRefs>[0] & { field?: string };

/** A closed panel. Its content is fetched by `openEvidence`, called from main.ts on any page. */
export const evidenceBox = (about: About, title = t("evidence.open")): Html =>
  html`<details class="evidence" data-evidence="${JSON.stringify(about)}"><summary>${icon("shield")}${title}</summary><div data-evidence-body></div></details>`;

const host = (url: string): string => new URL(url).hostname.replace(/^www\./, "");
const minor = (a: NonNullable<Reading["amount"]>): string => formatMoney(a.minor / (a.currency === "JPY" || a.currency === "KRW" ? 1 : 100), a.currency);

function said(f: Pick<FactEvidence, "field" | "detail">, r: Reading): string {
  if (r.value === null) return t("evidence.gone");
  if (r.amount) return minor(r.amount);
  if (/^\d{4}-\d{2}-\d{2}$/.test(r.value)) return formatDate(r.value);
  if (f.field === "allocation_terms") return t(f.detail === "basis" ? `allocation.kind.${r.value as AllocationClass}` : (`allocation.answer.${f.detail}.${r.value}` as Key));
  if (f.field === "checkout" && (r.value === "yes" || r.value === "no")) return t(r.value);
  return value(f.field as Change["field"], (lang() === "he" && r.he) || r.value);
}
const DETAIL: Partial<Record<FactEvidence["field"], string>> = { allocation_terms: "allocation.question", checkout: "co.fact", payments: "pay", reviews: "platform", review_summary: "platform" };
const nameOf = (f: FactEvidence): string => {
  const main = t(`log.field.${f.field}`);
  if (f.field === "allocation_terms") return `${f.detail === "basis" ? t("evidence.basis") : term(DETAIL[f.field]!, f.detail!)}${f.product ? `, ${productById.get(f.product)?.code ?? f.product}` : ""}`;
  // The rule behind a risk sign has no name of its own. The words of the sign say what it is.
  if (!f.detail || f.field === "risks") return main;
  return `${main}: ${f.field === "packaging" ? kindName(f.detail) : term(DETAIL[f.field]!, f.detail)}`;
};

const proof = (r: Reading): Html => html`
  <dl class="facts">
    <div><dt>${t("evidence.first")}</dt><dd>${formatStamp(r.first_at)}</dd></div>
    <div><dt>${t("evidence.last")}</dt><dd>${formatStamp(r.last_at)} <small class="muted">${tn("evidence.times", r.times)}</small></dd></div>
    <div><dt>${t("evidence.method")}</dt><dd>${t(r.seen_in ? `co.method.${r.seen_in}` : `evidence.method.${r.method}`)}${r.connector && html` <small class="muted">${term("evidence.connector", r.connector)}</small>`}</dd></div>
    <div><dt>${t("evidence.confidence")}</dt><dd><span class="trust-level trust-level-${r.confidence}" title="${t(`evidence.confidence.${r.confidence}.help`)}">${t(`evidence.confidence.${r.confidence}`)}</span></dd></div>
    <div><dt>${t("evidence.run")}</dt><dd>${r.last_run ?? r.run ? html`<code>${r.last_run ?? r.run}</code>` : t("evidence.run.none")}</dd></div>
    <div><dt>${t("evidence.fingerprint")}</dt><dd><code>${r.fingerprint}</code></dd></div>
  </dl>
  ${r.excerpt && html`<blockquote dir="auto">${r.excerpt}</blockquote>`}
  ${r.url && outside(r.url, html`<bdi>${host(r.url)}</bdi>`, "source")}`;

const step = (f: FactEvidence, s: Step): Html => html`<div class="before-after">
  <div><small>${t("news.before")}, ${formatStamp(s.before.last_at)}</small><b>${said(f, s.before)}</b></div>
  <span class="arrow" aria-hidden="true"></span>
  <div><small>${t("news.after")}, ${formatStamp(s.after.first_at)}</small><b>${said(f, s.after)}</b></div>
  ${s.percent !== null && s.percent !== 0 && html`<span class="move move-${s.percent < 0 ? "down" : "up"}">${icon(s.percent < 0 ? "down" : "up")}${formatNumber(Math.abs(s.percent))}%</span>`}
</div>`;

const factCard = (f: FactEvidence): Html => html`<li class="evidence-fact">
  <div class="fresh-head"><h4>${nameOf(f)}</h4><span class="trust-level trust-level-${f.now.confidence}">${t(`evidence.confidence.${f.now.confidence}`)}</span></div>
  <p class="evidence-now">${said(f, f.now)}</p>
  ${f.steps.map((s) => step(f, s))}
  <details><summary>${tn("evidence.readings", f.readings.length)}</summary><ol class="proofs">${f.readings.map((r) => html`<li><b>${said(f, r)}</b>${proof(r)}</li>`)}</ol></details>
</li>`;

export function evidenceList(record: EvidenceRecord, field?: string): Html {
  const facts = evidenceOf(record, field).toSorted((a, b) => Number(b.steps.length > 0) - Number(a.steps.length > 0));
  return facts.length ? html`<ul class="evidence-facts">${facts.map(factCard)}</ul>` : html`<p class="quiet">${t("evidence.none")}</p>`;
}

export async function openEvidence(box: HTMLDetailsElement): Promise<void> {
  const body = box.querySelector<HTMLElement>("[data-evidence-body]")!;
  if (body.dataset.state) return;
  body.dataset.state = "on its way";
  body.innerHTML = String(waiting(t("agent.loading"), 1));
  const { field, ...about } = JSON.parse(box.dataset.evidence!) as About;
  try {
    for (const at of evidenceRefs(about)) {
      const record = await fetchEvidence(at);
      if (record && evidenceOf(record, field).length) return void (body.innerHTML = String(evidenceList(record, field)));
    }
    body.innerHTML = String(html`<p class="quiet">${t("evidence.none")}</p>`);
  } catch {
    delete body.dataset.state; // Opening it again tries again.
    body.innerHTML = String(html`<p class="quiet">${t("agent.failed")}</p>`);
  }
}

let index: EvidenceIndex | null | "failed" | undefined;
const SHOWN = 60;
/** The vault as a page: every record that has evidence, those that changed first. */
export function vault(params: URLSearchParams): Html {
  if (index === undefined) return waiting(t("agent.loading"), 3);
  if (index === null || index === "failed") return empty(t(index ? "agent.failed" : "evidence.none.yet"), undefined, "shield");
  const words = (params.get("q") ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  const kind = params.get("record") ?? "";
  const shown = index.records
    .filter((r) => (!kind || r.record === kind) && (!params.has("changed") || r.changed > 0) && words.every((w) => `${r.title.en} ${r.title.he}`.toLowerCase().includes(w)))
    .toSorted((a, b) => b.changed - a.changed || b.updated_at.localeCompare(a.updated_at));
  return html`<p class="muted">${t("evidence.vault.lead")}</p>
    <form class="filters" data-filters><input type="hidden" name="tab" value="evidence" />
      <label class="wide">${t("evidence.search")}<input type="search" name="q" value="${params.get("q")}" /></label>
      ${select(t("evidence.kind"), "record", [["", t("filter.all")], ...EVIDENCE_KINDS.map((k): [string, string] => [k, t(`evidence.kind.${k}`)])], params)}
      <label class="toggle"><input type="checkbox" name="changed" value="1" ${params.has("changed") && "checked"} /><span>${icon("clock")}${t("evidence.only.changed")}</span></label></form>
    <p class="muted"><output>${t("filter.count", { n: formatNumber(shown.length), total: formatNumber(index.records.length) })}</output></p>
    ${shown.length ? html`<h2 class="sr">${t("evidence.kind")}</h2><ul class="vault">${shown.slice(0, SHOWN).map((r) => html`<li id="${evidenceFile(r)}"><div class="fresh-head"><div><h3>${pick(r.title)}</h3><p class="muted">${t(`evidence.kind.${r.record}`)}, ${tn("evidence.facts", r.facts)}, ${tn("evidence.readings", r.readings)}</p></div>${r.changed > 0 && html`<span class="tag strong">${tn("evidence.changed", r.changed)}</span>`}</div>${evidenceBox({ record: r.record, ref: r.ref })}</li>`)}</ul>${shown.length > SHOWN && html`<p class="fine">${t("evidence.more", { n: formatNumber(shown.length - SHOWN) })}</p>`}` : empty(t("evidence.nomatch"), { text: t("do.clear.filters"), hash: "#/sources?tab=evidence" })}`;
}
export async function loadVault(done: () => void): Promise<void> {
  if (index !== undefined && index !== "failed") return;
  index = await fetchEvidenceIndex().catch(() => "failed" as const);
  done();
}
