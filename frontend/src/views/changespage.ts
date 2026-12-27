/** Everything that changed, in one place, with what stood there before. */
import { IMPORTANCES } from "../agent";
import { previousVisit } from "../activity";
import { productById, supplierById } from "../data";
import { ago, formatDate, today } from "../dates";
import { html } from "../html";
import { formatNumber, t, tn } from "../i18n";
import { icon } from "../icons";
import { newsSince, periodName, PERIODS, TOPICS, type News, type Period } from "../news";
import { research } from "../research";
import { storeHas } from "../stock";
import { wanted } from "../watches";
import { empty, header, layoutOf, link, resultBar, select, stockToggle, type View, waiting } from "../view";
import { factsOf, newsCard, newsTable } from "./news";

const localDay = (at: string): string => today(new Date(at));
const DAILY = 60;

export const changesView: View = {
  render(params) {
    const previous = previousVisit();
    const asked = params.get("since") as Period | null;
    const period: Period = asked && PERIODS.includes(asked) ? asked : previous ? "visit" : "7";
    const [topic, level, supplier, product] = ["topic", "level", "supplier", "product"].map((k) => params.get(k) ?? "");
    const words = (params.get("q") ?? "").toLowerCase().split(/\s+/).filter(Boolean);
    const all = newsSince(supplier || product ? "all" : period).map((n) => ({ n, facts: factsOf(n) })).filter((x) => x.facts !== null) as { n: News; facts: NonNullable<ReturnType<typeof factsOf>> }[];
    const pool = all.filter(({ n }) => (!supplier || n.supplier === supplier) && (!product || n.product === product));
    const shown = pool.filter(({ n, facts }) => (!topic || n.topic === topic) && (!level || IMPORTANCES.indexOf(n.importance) <= IMPORTANCES.indexOf(level as News["importance"])) && (!params.has("instock") || storeHas(n.supplier, n.product ? [n.product] : [])) && (!params.has("mine") || wanted(n))
      && words.every((w) => `${facts.title} ${facts.text}`.toLowerCase().includes(w)));
    const days = Object.entries(Object.groupBy(shown.slice(0, params.has("all") ? undefined : DAILY), ({ n }) => localDay(n.at)));
    const about = supplier ? supplierById.get(supplier)?.name : product ? productById.get(product)?.name : null;
    const none: [string, string] = ["", t("filter.all")];
    return html`
      ${header(t("nav.changes"), t("news.lead"))}
      ${about ? html`<p class="notice">${t("news.about", { name: about })} <a href="#/changes">${t("news.about.all")}</a></p>` : html`
        <p class="segments" role="group" aria-label="${t("news.period")}">${PERIODS.map((p) => html`<a href="${link("changes", params, { since: p, all: "" })}" ${p === period && "aria-current=true"}>${periodName(p)}</a>`)}</p>
        ${previous ? period === "visit" && html`<p class="muted">${t("command.changes.when", { when: ago(previous) })}</p>` : html`<p class="quiet">${t("command.changes.first")}</p>`}`}
      <form class="filters" data-filters>
        ${(["since", "supplier", "product"] as const).map((k) => params.get(k) && html`<input type="hidden" name="${k}" value="${params.get(k)}" />`)}
        <label class="grow">${t("filter.search")} <input type="search" name="q" value="${params.get("q")}" /></label>
        ${select(t("news.topic"), "topic", [none, ...TOPICS.map((x): [string, string] => [x, t(`news.topic.${x}`)])], params)}
        ${select(t("news.level"), "level", [none, ...(["critical", "high", "medium"] as const).map((x): [string, string] => [x, x === "critical" ? t("news.level.critical") : t("news.level.min", { level: t(`news.level.${x}`) })])], params)}
        ${stockToggle(params)}
        <label class="toggle"><input type="checkbox" name="mine" value="1" ${params.has("mine") && "checked"} /><span>${icon("star")}${t("news.only.mine")}</span></label>
      </form>
      ${resultBar("changes", shown.length, pool.length)}
      ${!shown.length
        ? !research.loaded ? waiting(t("agent.loading")) : empty(t(research.failed && !pool.length ? "agent.failed" : "news.none"), { text: t("news.wider"), hash: "#/changes?since=30" }, "clock")
        : layoutOf("changes") === "table"
          ? newsTable(shown.slice(0, params.has("all") ? undefined : DAILY).map((x) => x.n))
          : days.map(([day, items]) => html`<h2 class="group-title">${day === today() ? t("news.period.today") : formatDate(day)} <span class="tab-count">${formatNumber(items!.length)}</span></h2><ul class="news-cards">${items!.map(({ n }) => newsCard(n))}</ul>`)}
      ${shown.length > DAILY && !params.has("all") && html`<p><a class="button" href="${link("changes", params, { all: "1" })}">${tn("news.more", shown.length - DAILY)}</a></p>`}
      <p class="fine">${t("news.note")}</p>
    `;
  },
};
