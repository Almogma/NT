import { offerName } from "../cards";
import { events, monitoring, offers, productById, products, researchBacklog, supplierById, suppliers, watch, type MonitoringSource, type Watch } from "../data";
import { formatDate, formatStamp } from "../dates";
import { html, type Html } from "../html";
import { formatNumber, lang, t, term, tn, tr } from "../i18n";
import { age, countryName, flag } from "../labels";
import { live, liveSummary } from "../live";
import { freshness, toLead, type Freshness } from "../offers";
import { reason } from "./health";
import { firstOf, header, link, outside, params, rerender, section, sourceLink, tabs, type View } from "../view";
import { shippingStatus } from "../stores";
import { loadVault, vault } from "./evidence";

const GROUPS = ["ready", "permission", "paid", "manual"] as const;

const method = (m: MonitoringSource): Html => html`<li>
  <h3>${tr(m.name)}</h3>
  <p><span class="tag ${m.state === "connected" && "strong"}">${t(m.state === "connected" ? "sources.connected" : "sources.notconnected")}</span></p>
  <p>${tr(m.method)}</p>
  <dl class="facts">
    <div><dt>${t("sources.limits")}</dt><dd>${tr(m.limits)}</dd></div>
    <div><dt>${t("sources.ai")}</dt><dd>${t(`sources.ai.${m.ai_allowed}`)}</dd></div>
    ${m.needs_from_you && html`<div><dt>${t("sources.needed")}</dt><dd>${tr(m.needs_from_you)}</dd></div>`}
  </dl>
  ${m.terms_url && outside(m.terms_url, t("sources.origin"), "source")}
</li>`;

const every = (minutes: number): string =>
  minutes < 60 ? t("sources.every.minutes", { n: minutes }) : minutes === 60 ? t("sources.every.hour") : t("sources.every.hours", { n: minutes / 60 });

function health(w: Watch): Html {
  const source = live.sources.find((s) => s.watch === w.id);
  if (!source) return html`<p class="health">${every(w.every_minutes)}</p>`;
  const minutes = source.measured_minutes;
  const pace = minutes !== undefined && html`. ${minutes < 90 ? t("sources.measured.minutes", { n: minutes }) : t("sources.measured.hours", { n: Math.round(minutes / 60) })}`;
  if (source.health === "failing")
    return html`<p class="health health-failing">${t("sources.failing", { error: reason(source.last_error), n: source.failures })}${source.last_checked_at && html`, ${t("sources.lastread", { when: formatStamp(source.last_checked_at) })}`}${pace}</p>`;
  if (source.health === "waiting") return html`<p class="health">${t("sources.waiting")}</p>`;
  // "Working" is claimed only while checks keep arriving, for this page too.
  const works = live.trusted && Date.now() - Date.parse(source.last_checked_at!) < 86_400_000;
  return html`<p class="health ${works && "health-ok"}">${t(works ? "sources.working" : "sources.lastok", { when: formatStamp(source.last_checked_at!) })}${pace}</p>`;
}

const watched = (w: Watch): Html => html`<li>
  <h3>${outside(w.url, tr(w.name))}</h3>
  ${w.allowed && health(w)}
  <p>${tr(w.terms_note)}</p>
  ${sourceLink({ url: w.terms_url, checked_at: w.terms_checked_at }, t("sources.terms"))}
</li>`;

/** What a problem is about, by name. A record is an offer, a watched page or an event. */
function recordName(record: string): string {
  const [supplier, product, unit] = record.split("/");
  const [s, p] = [supplierById.get(supplier!), productById.get(product ?? "")];
  if (s && p && unit) return `${offerName(p, unit)}, ${s.name}`;
  const [page, event] = [watch.find((w) => w.id === record), events.find((e) => e.id === record)];
  return page ? tr(page.name) : event ? tr(event.title) : (s?.name ?? record);
}

function quality(): Html {
  const by = Object.groupBy(offers, (o) => freshness(o.checked_at));
  const old = offers.filter((o) => freshness(o.checked_at) !== "fresh").toSorted((a, b) => a.checked_at.localeCompare(b.checked_at));
  const gap = (label: string, items: { id: string; name: string }[], page: string) =>
    items.length > 0 && html`<details class="group"><summary>${label} <span class="tab-count">${items.length}</span></summary><p class="chip-links">${items.map((x) => html`<a class="chip-link" href="#/${page}?id=${x.id}">${x.name}</a>`)}</p></details>`;
  return html`
    <p class="muted">${t("quality.lead")}</p>
    <div class="stats">${(["fresh", "aging", "stale"] as Freshness[]).map((f) => html`<div class="stat"><span>${t(`quality.${f}`)}</span><strong>${formatNumber(by[f]?.length ?? 0)}</strong><small>${t(`quality.${f}.help`)}</small></div>`)}</div>
    ${section(t("quality.recheck"), old.length ? firstOf(old, 20, (some) => html`<ul class="claims">${some.map((o) => { const l = toLead(o); return html`<li>${outside(o.url, `${offerName(l.product, o.unit, o)}, ${l.supplier.name}`)} ${age(o.checked_at)} <span class="muted">${t("date.checked", { when: formatStamp(o.checked_at) })}</span></li>`; })}</ul>`, (n) => tn("deal.more", n)) : html`<p class="quiet">${t("quality.recheck.none")}</p>`)}
    ${live.connected && section(t("quality.problems"), live.problems.length ? html`<ul class="claims">${live.problems.map((p) => html`<li><b>${term("quality.problem", p.kind)}</b> ${outside(p.url, html`<bdi>${recordName(p.record)}</bdi>`)} <span class="muted">${formatDate(p.since)}</span></li>`)}</ul>` : html`<p class="quiet">${t("quality.problems.none")}</p>`)}
    ${section(t("quality.gaps"), html`
      ${gap(t("quality.gap.shipping"), suppliers.filter((s) => !["confirmed", "no", "forwarder"].includes(shippingStatus(s))), "suppliers")}
      ${gap(t("quality.gap.payment"), suppliers.filter((s) => !s.payments.length && s.accepts_paypal === null), "suppliers")}
      ${gap(t("quality.gap.country"), suppliers.filter((s) => !s.country), "suppliers")}
      ${gap(t("quality.gap.packaging"), products.filter((p) => !p.units.length && ["booster_pack", "starter_deck", "double_pack"].includes(p.kind)).map((p) => ({ id: p.id, name: `${p.code ?? p.name} ${term("lang", p.language)}` })), "products")}
      ${gap(t("quality.gap.price"), offers.filter((o) => !o.price).map((o) => toLead(o)).map((l) => ({ id: l.supplier.id, name: `${l.supplier.name}, ${offerName(l.product, l.offer.unit, l.offer)}` })), "suppliers")}`)}
  `;
}

const backlog = (): Html => html`<p class="muted">${t("backlog.lead")}</p>
  ${researchBacklog.length
    ? html`<ul class="monitoring">${researchBacklog.map((b) => html`<li>
        <h3>${flag(b.country)} ${b.website ? outside(b.website, b.name) : b.name}</h3><p class="muted">${countryName(b.country)}, ${t("post.found", { date: formatDate(b.found_at) })}</p>
        <p>${lang() === "he" ? b.reason_he : b.reason}</p><p><b>${t("backlog.next")}:</b> ${lang() === "he" ? b.next_step_he : b.next_step}</p></li>`)}</ul>`
    : html`<p class="quiet">${t("backlog.none")}</p>`}`;

export const sourcesView: View = {
  render(params) {
    const tab = params.get("tab") ?? "";
    const view = (value: string, text: string, count?: number) => ({ text, hash: link("sources", params, { tab: value }), on: tab === value, count });
    return html`
      ${header(t("nav.sources"), t("sources.lead"))}
      <p class="live-line ${live.trusted ? "live-ok" : "live-bad"}">${liveSummary()}</p>
      ${tabs(t("sources.tabs"), [view("", t("sources.tab.health")), view("evidence", t("evidence.vault")), view("quality", t("sources.tab.quality")), view("backlog", t("sources.tab.backlog"), researchBacklog.length), view("methods", t("sources.tab.methods"))])}
      ${tab === "evidence"
        ? vault(params)
        : tab === "quality"
        ? quality()
        : tab === "backlog"
          ? backlog()
          : tab === "methods"
            ? GROUPS.map((key) => section(t(`sources.${key}`), html`<p>${t(`sources.${key}.lead`)}</p><ul class="monitoring">${monitoring.filter((m) => m.feasibility === key).map(method)}</ul>`))
            : html`${section(t("sources.pages"), html`<p>${t("sources.pages.lead")}</p><ul class="monitoring">${watch.filter((w) => w.allowed).map(watched)}</ul>`)}
                ${section(t("sources.barred"), html`<p>${t("sources.barred.lead")}</p><ul class="monitoring">${watch.filter((w) => !w.allowed).map(watched)}</ul>`)}`}
    `;
  },
  mount() {
    if (params().get("tab") === "evidence") void loadVault(rerender);
  },
};
