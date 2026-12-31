/** The hot section of the home page. When nothing earns the name, it says what is missing and what comes closest. */
import { agentHealth, HOT_TIERS, TIERS, type Opportunity, type Tier } from "../agent";
import { productById } from "../data";
import { ago, formatStamp, today } from "../dates";
import { fitsPrefs, generalPrefs, productsWithPrefs } from "../hotprefs";
import { html, type Html } from "../html";
import { formatNumber, t, tn, type CountKey } from "../i18n";
import { icon, type Icon } from "../icons";
import type { Grade } from "../intel";
import { live } from "../live";
import { englishFirst } from "../offers";
import { research } from "../research";
import { onShelf, SHELVES, type Shelf } from "../shelves";
import { waiting } from "../view";
import { rulesSet } from "./hotprefs";
import { evidenceStrip, gateText, isHot, opportunityCard, opportunityHash, opportunityName, opportunityRow, passedCount, tierTag } from "./oppcard";

export const SHELF_ICON: Record<Shelf, Icon> = { drops: "down", restocks: "box", cases: "layers", preorders: "clock", targets: "target", saved: "star", promising: "shield" };
/** Always shown, also when empty. The rest appear when they hold something. */
const FIXED: Shelf[] = ["drops", "restocks", "cases", "preorders"];

const all = (query: string): string => `#/opportunities${query && `?${query}`}`;

/** Says the monitoring is active only while its planned checks really arrive. A pass started by hand proves no schedule. */
function monitoring(): Html {
  if (live.ranAt === null) return html`<p class="live-line live-bad">${t("hot.live.off")}</p>`;
  const when = { when: ago(live.ranAt) };
  const { agents = [], runs = [] } = research.runs ?? {};
  const monitor = agents.find((a) => a.id === "monitor");
  const health = monitor && agentHealth(monitor, runs);
  if (live.trusted && health === "running") return html`<p class="live-line live-ok">${t("hot.live.on", when)}</p>`;
  return html`<p class="live-line live-bad">${t(health === "manual" ? "hot.live.manual" : "hot.live.late", when)}</p>`;
}

const count = (n: number, tier: Tier): Html => html`<a class="hot-count tier-${tier} ${n > 0 && "on"}" href="${all(`tier=${tier}`)}"><strong>${formatNumber(n)}</strong><span>${t(`opp.tier.${tier}`)}</span></a>`;

const gradeCount = (n: number, grade: Grade): Html => html`<a class="hot-count grade-${grade} ${n > 0 && "on"}" href="${all(`tier=${grade}`)}"><strong>${formatNumber(n)}</strong><span>${t(`grade.${grade}`)}</span></a>`;

const shelf = (id: Shelf, items: Opportunity[]): Html => html`<section class="hot-shelf ${!items.length && "hot-shelf-empty"}">
  <h3>${icon(SHELF_ICON[id])}<span>${t(`hot.shelf.${id}`)}</span><b class="tab-count">${formatNumber(items.length)}</b></h3>
  ${items.length ? html`<ul class="rows">${items.slice(0, 3).map(opportunityRow)}</ul>${items.length > 3 && html`<a href="${all(`show=${id}${id === "promising" ? "&view=check" : ""}`)}">${t("filter.all")}</a>`}` : html`<p>${t(`hot.shelf.${id}.none`)}</p>`}
</section>`;

/** The offers that pass the most checks, whatever their score. */
const nearest = (items: Opportunity[]): Opportunity[] =>
  items.filter((i) => i.tier !== "expired" && !isHot(i) && i.checks.length > 0).toSorted((a, b) => passedCount(b) - passedCount(a) || b.score - a.score).slice(0, 3);

function nothingHot(items: Opportunity[], hiddenByRules: number): Html {
  const blockers = (research.opportunities!.blockers ?? []).slice(0, 4);
  const most = blockers[0]?.count ?? 1;
  const near = nearest(items);
  return html`<div class="hot-none">
    <div class="hot-none-text">${hiddenByRules > 0 && html`<p><a href="${all("view=rules")}">${tn("hot.none.rules", hiddenByRules)}</a></p>`}
      ${blockers.length > 0 && html`<h4>${t("hot.blockers")}</h4><ul class="blockers">${blockers.map((b) => html`<li><span>${gateText(b.gate)}</span><b>${formatNumber(b.count)}</b><i aria-hidden="true"><i style="width:${Math.round((100 * b.count) / most)}%"></i></i></li>`)}</ul>`}</div>
    ${near.length > 0 && html`<div><h4>${t("hot.near")}</h4><ul class="near">${near.map((i) => html`<li>
      <p class="tags">${tierTag(i)}</p><a href="${opportunityHash(i)}"><b>${opportunityName(i)}</b></a><span class="muted">${i.supplier_name}</span>
      ${evidenceStrip(i)}
      <p class="fine">${t("hot.missing")} ${i.checks.filter((c) => c.passed !== true).slice(0, 3).map((c) => t(`hot.check.${c.id}`)).join(", ")}</p></li>`)}</ul></div>`}
  </div>`;
}

export function hotZone(board: Html | null = null): Html {
  const file = research.opportunities;
  const rules = rulesSet(generalPrefs()) + productsWithPrefs().length;
  const head = html`<div class="hot-head">
    <div><h2 id="hot-title">${icon("flame")}${t("hot.title")}</h2><p>${t("hot.lead")}</p></div>
    <div class="actions"><a class="button" href="${all("view=rules")}">${icon("sliders")}${t("hot.prefs")}${rules > 0 && html`<span class="tab-count">${formatNumber(rules)}</span>`}</a><a class="button primary" href="${all("")}">${t("hot.all")}</a></div>
  </div>`;
  const frame = (body: Html) => html`<section class="hot-zone" aria-labelledby="hot-title">${head}${body}</section>`;
  if (!file) return frame(html`${!research.loaded ? waiting(t("agent.loading"), 2) : html`<p class="quiet">${t(research.failed ? "agent.failed" : "opp.none.yet")}</p>`}${board}`);
  const earned = file.items.filter(isHot);
  const mine = earned.filter(fitsPrefs).toSorted((a, b) => TIERS.indexOf(a.tier) - TIERS.indexOf(b.tier) || englishFirst(productById.get(a.product), productById.get(b.product)) || b.score - a.score);
  const [first, ...others] = mine;
  const now = today();
  const shelves = SHELVES.map((id) => [id, file.items.filter(onShelf[id])] as const);
  const [fixed, extra] = [shelves.filter(([id]) => FIXED.includes(id)), shelves.filter(([id, items]) => !FIXED.includes(id) && items.length > 0)];
  return frame(html`
    <div class="hot-bar"><div class="hot-counts">${file.items.some((i) => i.grade) ? (["critical", "exceptional", "strong"] as const).map((g) => gradeCount(file.items.filter((i) => i.grade === g && fitsPrefs(i)).length, g)) : HOT_TIERS.map((tier) => count(mine.filter((i) => i.tier === tier).length, tier))}</div><div>${monitoring()}<p class="fine">${t("opp.updated", { when: formatStamp(file.generated_at) })}</p></div></div>
    ${first ? html`<ul class="opportunities hot-grid">${opportunityCard(first, now, true)}${others.slice(0, 6).map((i) => opportunityCard(i, now))}</ul>${earned.length > mine.length && html`<p class="fine"><a href="${all("view=rules")}">${tn("hot.none.rules" satisfies CountKey, earned.length - mine.length)}</a></p>`}` : html`<p class="hot-empty"><b>${t("hot.none")}</b> ${t("hot.none.why")}</p>`}
    ${board}
    <details class="hot-more"><summary>${t(first ? "hot.more" : "hot.more.why")}</summary>
    ${!first && nothingHot(file.items, earned.length)}
    <div class="shelves">${fixed.map(([id, items]) => shelf(id, items))}</div>
    ${extra.length > 0 && html`<div class="shelves">${extra.map(([id, items]) => shelf(id, items))}</div>`}</details>`);
}
