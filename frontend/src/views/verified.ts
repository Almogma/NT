/** Only stores that passed every condition. The rule itself is in backend/ntintel/sites.py, so the page and the agent cannot disagree. */
import { byStockGroup, storeCard } from "./storecard";
import { factsOf } from "../explorer";
import { RULES } from "../credibility";
import { shownSuppliers, type Supplier } from "../data";
import { formatDate } from "../dates";
import { html, type Html } from "../html";
import { formatNumber, own, t } from "../i18n";
import { icon } from "../icons";
import { countryName, flag } from "../labels";
import { research } from "../research";
import { storeHas } from "../stock";
import { CONDITIONS, EXTRAS, isListed, type ConditionId, type SiteCheck, type SiteRecord } from "../sites";
import { reachesIsrael, takesPaypal } from "../stores";
import { empty, header, outside, section, select, stockToggle, type View, waiting } from "../view";

const MARK = { passed: "check", failed: "cross", unknown: "question" } as const;
const condition = (id: ConditionId): string => t(`listing.${id}`, { n: RULES.listing.score });
const checkRow = (c: SiteCheck): Html => html`<li class="check-${c.result}">${icon(MARK[c.result])}<span><b>${t(`sitecheck.${c.id}`)}: ${t(`siteresult.${c.result}`)}</b> ${own(c)} ${c.url && outside(c.url, new URL(c.url).hostname.replace(/^www\./, ""))}</span></li>`;

const proof = (r: SiteRecord): Html => html`<div class="proof"><b>${icon("shield")}${t("ver.site", { when: formatDate(r.checked_at!) })}</b>
  <details><summary>${t("ver.site.more")}</summary><ul class="checks">${r.checks.map(checkRow)}</ul></details></div>`;

/** The fewest conditions missing come first. A store that sells only to businesses is not on its way here. */
function near(records: Record<string, SiteRecord>): { s: Supplier; r: SiteRecord }[] {
  return shownSuppliers.flatMap((s) => {
    const r = records[s.id];
    const passed = (id: ConditionId) => r?.conditions.find((c) => c.id === id)?.result === "passed";
    return r && !r.listed && passed("score") && passed("consumer") ? [{ s, r }] : [];
  }).toSorted((a, b) => open(a.r).length - open(b.r).length || a.s.name.localeCompare(b.s.name));
}
const open = (r: SiteRecord) => [...r.conditions, ...(r.extra ?? [])].filter((c) => c.result !== "passed");

export const verifiedView: View = {
  render(params) {
    const file = research.sites;
    const all = shownSuppliers.filter((s) => isListed(file, s.id));
    const country = params.get("country") ?? "";
    const shown = all.filter((s) => (!country || s.country === country) && (!params.has("instock") || storeHas(s.id)) && (!params.has("israel") || reachesIsrael(s)) && (!params.has("paypal") || takesPaypal(s) === true) && (!params.has("naruto") || s.naruto_listed));
    const close = file ? near(file.suppliers) : [];
    const toggle = (name: string, text: string) => html`<label class="toggle"><input type="checkbox" name="${name}" value="1" ${params.has(name) && "checked"} /><span>${text}</span></label>`;
    const codes = [...new Set(all.map((s) => s.country).filter((c) => c !== null))];
    // An older file was written before these were checked, so nobody passed them.
    const asked = Object.values(file?.suppliers ?? {}).some((r) => r.extra?.length) || !file ? [...CONDITIONS, ...EXTRAS] : CONDITIONS;
    const old = file && Date.now() - Date.parse(file.generated_at) > 3 * 86_400_000;
    return html`
      ${header(t("nav.verified"), t("ver.lead"))}
      <details class="card how" ${!all.length && "open"}><summary>${t("ver.how")}</summary>
        <ul class="checks">${asked.map((id) => html`<li>${icon("check")}<span>${condition(id)}</span></li>`)}</ul>
        <p class="fine">${t("siteresult.note")} ${t("ver.pay")}</p></details>
      ${all.length > 0 && html`<form class="filters" data-filters>
        ${select(t("filter.country"), "country", [["", t("filter.all")], ...codes.map((c): [string, string] => [c, countryName(c)])], params)}
        ${stockToggle(params)}${toggle("israel", t("suppliers.israel"))}${toggle("paypal", t("card.paypal"))}${toggle("naruto", t("ver.naruto"))}
      </form>`}
      ${!research.loaded ? waiting(t("agent.loading"), 3)
        : !all.length ? empty(t(!file ? (research.failed ? "agent.failed" : "ver.notyet") : old ? "ver.old" : "ver.none"), undefined, "shield")
        : shown.length ? byStockGroup(shown, (s) => factsOf(s).stock, (some) => html`<ul class="suppliers verified">${some.map((s) => storeCard(s, null, proof(file!.suppliers[s.id]!)))}</ul>`)
        : empty(t("ver.none.filter"), { text: t("ver.clear"), hash: "#/verified" }, "shield")}
      ${close.length > 0 && section(`${t("ver.near")} (${formatNumber(close.length)})`, html`<p class="muted">${t("ver.near.lead")}</p>
        <ul class="lines to-verify">${close.map(({ s, r }) => {
          const failed = r.checks.filter((c) => c.result === "failed");
          return html`<li><span>${flag(s.country)} <a href="#/suppliers?report=${s.id}">${s.name}</a></span>
            <div><p class="tags">${open(r).map((c) => html`<span class="tag">${icon(MARK[c.result])}${condition(c.id)}: ${t(`siteresult.${c.result}`)}</span>`)}</p>
            ${failed.length > 0 && html`<details><summary>${t("ver.suspicion")}</summary><ul class="checks">${failed.map(checkRow)}</ul></details>`}</div></li>`;
        })}</ul>`)}
    `;
  },
};
