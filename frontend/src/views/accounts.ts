import { ACCOUNT_GROUPS, accountOf, groupOf, withAccounts, type AccountAccess } from "../accounts";
import { supplierHead } from "../cards";
import { credibilityOf } from "../credibility";
import { suppliers, type Claim, type Supplier } from "../data";
import { html, type Html } from "../html";
import { own, t, term } from "../i18n";
import { icon } from "../icons";
import { countryName, countryWords } from "../labels";
import { storeHas } from "../stock";
import { empty, header, outside, section, select, sourceLink, stockToggle, type View } from "../view";

const claims = (items: Claim[]): Html =>
  html`<ul class="claims">${items.map((c) => html`<li>${own(c)}${c.quote && html`<blockquote dir="auto">${c.quote}</blockquote>`} ${sourceLink(c)}</li>`)}</ul>`;

const cost = (free: boolean | null): string => t(free === null ? "accounts.free.unknown" : free ? "accounts.free" : "accounts.paid");

const facts = (a: AccountAccess): Html => html`<dl class="facts">
  <div><dt>${t("accounts.buy")}</dt><dd>${t(`accounts.buy.${a.to_buy}`)}</dd></div>
  <div><dt>${t("accounts.audience")}</dt><dd>${a.audience ? t(`accounts.audience.${a.audience}`) : t("accounts.buy.unknown")}</dd></div>
  ${a.sign_in && html`<div><dt>${t("accounts.signin")}</dt><dd>${t(`accounts.signin.${a.sign_in}`)}</dd></div>`}
  <div><dt>${t("accounts.auto")}</dt><dd>${t(`accounts.auto.${a.automation}`)}${a.automation_evidence && html` ${sourceLink(a.automation_evidence)}`}</dd></div>
</dl>`;

const register = (a: AccountAccess): Html | null =>
  a.register_url === null ? null : outside(a.register_url, html`${icon("link")}${t("accounts.register")}`, "button small");

/** The same facts on a store's own page. Nothing is shown for a store that was not checked. */
export function accountSection(s: Supplier): Html | null {
  const a = accountOf(s.id);
  if (!a) return null;
  return section(t("accounts.title"), html`
    ${facts(a)}
    ${a.benefits.length > 0 && html`<h3>${t("accounts.benefits")}</h3><ul class="claims">${a.benefits.map((b) => html`<li><b>${term("benefit", b.kind)}</b> <span class="tag">${cost(b.free)}</span> ${own(b.evidence)} ${sourceLink(b.evidence)}</li>`)}</ul>`}
    ${a.paid_membership && claims([a.paid_membership])}
    ${a.limits.length > 0 && html`<h3>${t("accounts.limits")}</h3>${claims(a.limits)}`}
    <h3>${t("accounts.evidence")}</h3>${claims(a.evidence)}
    <p>${register(a)}</p>`, { text: t("nav.accounts"), hash: "#/accounts" });
}

const card = (s: Supplier, a: AccountAccess): Html => html`<li class="supplier card">
  <div class="card-body">
    ${supplierHead(s)}
    <p class="tags"><span class="${a.to_buy === "required" ? "tag strong" : "tag"}">${t(`accounts.buy.${a.to_buy}`)}</span>${a.benefits.map((b) => html`<span class="tag">${term("benefit", b.kind)}: ${cost(b.free)}</span>`)}</p>
    ${a.benefits[0] ? html`<p>${own(a.benefits[0].evidence)}</p>` : html`<p>${own(a.evidence[0]!)}</p>`}
    ${a.limits[0] && html`<p class="warn">${icon("question")}<span>${own(a.limits[0])}</span></p>`}
    <details class="card-details"><summary>${t("card.more")}</summary>${facts(a)}</details>
    <div class="card-foot"><a class="button small primary" href="#/suppliers?id=${s.id}">${t("do.open")}</a>${register(a)}</div>
  </div>
</li>`;

export const accountsView: View = {
  render(params) {
    const words = (params.get("q") ?? "").toLowerCase().split(/\s+/).filter(Boolean);
    const benefit = params.get("benefit") ?? "";
    const all = withAccounts();
    const kinds = [...new Set(all.flatMap((x) => x.access.benefits.map((b) => b.kind)))];
    const shown = all
      .filter(({ store, access }) => words.every((w) => `${store.name} ${countryWords(store.country)}`.toLowerCase().includes(w)) && (!params.has("instock") || storeHas(store.id)) && (!benefit || access.benefits.some((b) => b.kind === benefit)))
      .toSorted((a, b) => Number(b.store.naruto_listed) - Number(a.store.naruto_listed) || (credibilityOf(b.store.id).score ?? -1) - (credibilityOf(a.store.id).score ?? -1) || countryName(a.store.country).localeCompare(countryName(b.store.country)));
    return html`
      ${header(t("nav.accounts"), t("accounts.lead"))}
      <form class="filters" data-filters>
        <label class="grow">${t("filter.search")} <input type="search" name="q" value="${params.get("q")}" /></label>
        ${select(t("accounts.filter.benefit"), "benefit", [["", t("filter.all")], ...kinds.map((k): [string, string] => [k, term("benefit", k)])], params)}
        ${stockToggle(params)}
        <output>${t("filter.count", { n: shown.length, total: all.length })}</output>
      </form>
      ${shown.length === 0 && empty(t("accounts.none"), { text: t("do.clear.filters"), hash: "#/accounts" })}
      ${ACCOUNT_GROUPS.map((name) => {
        const group = shown.filter((x) => groupOf(x.access) === name);
        return group.length > 0 && html`<h2 class="group-title">${t(`accounts.group.${name}`)} <span class="tab-count">${group.length}</span></h2>
          ${(name === "business" || name === "guest") && html`<p class="muted">${t(`accounts.group.${name}.note`)}</p>`}
          <ul class="suppliers">${group.map((x) => card(x.store, x.access))}</ul>`;
      })}
      <p class="fine">${t("accounts.unchecked", { n: suppliers.length - all.length })}</p>`;
  },
};
