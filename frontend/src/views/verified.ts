/** Only stores that passed every condition, and why. */
import { storeCard } from "../cards";
import { credibilityOf, RULES } from "../credibility";
import type { Supplier } from "../data";
import { formatDate } from "../dates";
import { html, type Html } from "../html";
import { formatNumber, own, t } from "../i18n";
import { icon } from "../icons";
import { countryName, flag } from "../labels";
import { reachesIsrael, takesPaypal } from "../stores";
import { identityProof, missing, nearlyVerified, siteCheck, verifiedStores } from "../verified";
import { empty, header, section, select, sourceLink, type View } from "../view";

function proof(s: Supplier): Html {
  const found = identityProof(s.id)!;
  const site = siteCheck(s.id)!;
  return html`<div class="proof"><b>${icon("shield")}${t(found.kind === "official_statement" ? "ver.proof.official" : "ver.proof.outside")}</b><p>${own(found)} ${sourceLink(found)}</p>
    <b>${icon("shield")}${t("ver.site", { when: formatDate(site.checked_at) })}</b>
    <details><summary>${t("ver.site.more")}</summary><ul class="claims">${site.checks.map((c) => html`<li>${icon(c.result === "passed" ? "check" : c.result === "failed" ? "cross" : "question")} ${own(c)} ${sourceLink(c)}</li>`)}</ul></details></div>`;
}

export const verifiedView: View = {
  render(params) {
    const all = verifiedStores();
    const country = params.get("country") ?? "";
    const shown = all.filter((s) => (!country || s.country === country) && (!params.has("israel") || reachesIsrael(s)) && (!params.has("paypal") || takesPaypal(s) === true) && (!params.has("naruto") || s.naruto_listed));
    const near = nearlyVerified();
    const toggle = (name: string, text: string) => html`<label class="toggle"><input type="checkbox" name="${name}" value="1" ${params.has(name) && "checked"} /><span>${text}</span></label>`;
    const codes = [...new Set(all.map((s) => s.country).filter((c) => c !== null))];
    return html`
      ${header(t("nav.verified"), t("ver.lead"))}
      <details class="card how" ${!all.length && "open"}><summary>${t("ver.how")}</summary>
        <ul class="checks">${[t("ver.how.sells"), t("ver.how.business"), t("ver.how.site"), t("ver.how.score", { n: RULES.bands.credible }), t("ver.how.risk")].map((x) => html`<li>${icon("check")}<span>${x}</span></li>`)}</ul>
        <p class="fine">${t("ver.how.note")}</p></details>
      ${all.length > 0 && html`<form class="filters" data-filters>
        ${select(t("filter.country"), "country", [["", t("filter.all")], ...codes.map((c): [string, string] => [c, countryName(c)])], params)}
        ${toggle("israel", t("suppliers.israel"))}${toggle("paypal", t("card.paypal"))}${toggle("naruto", t("ver.naruto"))}
      </form>`}
      ${!all.length ? empty(t("ver.none"), undefined, "shield") : shown.length ? html`<ul class="suppliers verified">${shown.map((s) => storeCard(s, null, proof(s)))}</ul>` : empty(t("ver.none.filter"), { text: t("ver.clear"), hash: "#/verified" }, "shield")}
      ${near.length > 0 && section(t("ver.near"), html`<p class="muted">${t("ver.near.lead")}</p>
        <ul class="lines to-verify">${near.map((s) => html`<li><span>${flag(s.country)} <a href="#/suppliers?report=${s.id}">${s.name}</a></span><span class="muted">${missing(s)!.map((m) => t(`ver.missing.${m}`)).join(". ")}</span><b>${formatNumber(credibilityOf(s.id).score!)}</b></li>`)}</ul>`)}
    `;
  },
};
