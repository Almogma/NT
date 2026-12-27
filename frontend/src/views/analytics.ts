/** Charts that answer a question. Each opens with what it says in words, and links to the records behind it. */
import { TOPICS } from "../agent";
import { bars, type Bar } from "../charts";
import { BANDS } from "../credibility";
import { products, watch } from "../data";
import { ago, formatDate, formatMonth, formatShortDate, today } from "../dates";
import { html, type Html } from "../html";
import { formatNumber, list, t, tn } from "../i18n";
import { icon } from "../icons";
import { availability, byBand, byCountry, days, money, myNumbers, payments, pricesByCountry, type Day } from "../insights";
import { countryName, flag, languageName } from "../labels";
import { live } from "../live";
import { lifecycle, needFreshness } from "../lifecycle";
import { deals } from "../mine";
import { formatAbout, formatMoney } from "../money";
import { displayCurrency } from "../offers";
import { research } from "../research";
import { empty, header, link, select, stockToggle, tabs, type View, waiting } from "../view";
import { inStock } from "../stock";

const n = formatNumber;
const card = (title: string, say: string | null, body: Html, more?: { text: string; hash: string } | null, note?: string | null): Html =>
  html`<article class="card insight"><h2>${title}</h2>${say && html`<p class="insight-say">${say}</p>`}${body}${note && html`<p class="fine">${note}</p>`}${more && html`<p><a href="${more.hash}">${more.text}</a></p>`}</article>`;
const bar = (label: Html | string, value: number, text = n(value), title = "", quiet = false): Bar => ({ label, value, text, title, quiet });

/** One small column for every day, on its own scale. Nothing to draw before three days, or when nothing happened. */
function columns(all: Day[], of: (d: Day) => number, name: string): Html | null {
  const most = Math.max(...all.map(of));
  if (all.length < 3 || !most) return null;
  return html`<figure class="day-columns"><figcaption>${name} <b>${n(all.reduce((sum, d) => sum + of(d), 0))}</b></figcaption>
    <ol>${all.map((d, i) => html`<li title="${formatDate(d.on)}: ${n(of(d))}"><span class="day-value">${of(d) > 0 && n(of(d))}</span><span class="day-fill" style="height:${(of(d) / most) * 72}px"></span><small class="${i > 0 && i < all.length - 1 && "between"}">${formatShortDate(d.on)}</small></li>`)}</ol></figure>`;
}

function market(params: URLSearchParams): Html {
  const countries = byCountry();
  const first = countries[0]!;
  const bands = byBand();
  const [en, ja] = [availability("en"), availability("ja")];
  const boxed = products.filter((p) => pricesByCountry(p.id, "booster_box", "ILS").length > 0);
  const product = boxed.find((p) => p.id === params.get("product")) ?? boxed[0];
  const currency = displayCurrency();
  const prices = product ? pricesByCountry(product.id, "booster_box", currency, params.has("instock") ? inStock : undefined) : [];
  const cheapest = prices[0];
  return html`<div class="insights">
    ${card(t("an.countries"), t("an.countries.say", { countries: list(countries.filter((c) => c.stores === first.stores).map((c) => countryName(c.country))), n: n(first.stores), total: n(countries.reduce((sum, c) => sum + c.israel, 0)) }),
      bars(countries.slice(0, 12).map((c) => bar(html`${flag(c.country)} <a href="#/suppliers?country=${c.country}">${countryName(c.country)}</a>`, c.stores, n(c.stores), t("an.countries.bar", { n: n(c.stores), israel: n(c.israel) }))), t("an.countries")), { text: t("nav.map"), hash: "#/map" })}
    ${card(t("an.prices"), !cheapest ? t("an.prices.none") : prices.length === 1 ? t("an.prices.one", { country: countryName(cheapest.country), price: formatAbout(cheapest.middle, currency) }) : t("an.prices.say", { country: countryName(cheapest.country), price: formatAbout(cheapest.middle, currency), n: tn("an.listings", cheapest.listings) }),
      html`${boxed.length > 0 && html`<form class="filters" data-filters><input type="hidden" name="view" value="${params.get("view") ?? ""}" />${stockToggle(params)}${boxed.length > 1 && select(t("filter.product"), "product", boxed.map((p): [string, string] => [p === boxed[0] ? "" : p.id, `${p.code ?? p.name}, ${languageName(p.language)}`]), params)}</form>`}
        ${prices.length > 0 && bars(prices.map((p) => bar(html`${flag(p.country)} ${countryName(p.country)} <small class="muted">${tn("an.listings", p.listings)}</small>`, p.middle, formatAbout(p.middle, currency), formatMoney(p.middle, currency))), t("an.prices"))}`,
      { text: t("nav.prices"), hash: `#/prices${product ? `?product=${product.id}` : ""}` }, t("an.prices.note"))}
    ${card(t("an.bands"), t("an.bands.say", { good: n((bands.get("high") ?? 0) + (bands.get("credible") ?? 0)), unrated: n(bands.get("unrated") ?? 0) }),
      bars([...BANDS, "unrated" as const].map((b) => bar(t(`band.${b}`), bands.get(b) ?? 0, undefined, "", b === "unrated")), t("an.bands")), { text: t("nav.suppliers"), hash: "#/suppliers" })}
    ${card(t("an.languages"), t("an.languages.say", { en: n(en.open), enshops: n(en.shops), ja: n(ja.open), jashops: n(ja.shops) }),
      html`${[en, ja].map((a) => html`<h3>${languageName(a.language)}</h3>${bars([bar(t("an.open"), a.open), bar(t("an.cases"), a.cases), bar(t("an.closed"), a.closed, undefined, "", true)], languageName(a.language), Math.max(en.open, en.closed, ja.open, ja.closed))}`)}`, { text: t("nav.hunter"), hash: "#/hunter" })}
  </div>`;
}

function moves(): Html {
  const all = days(research.changes?.items ?? [], today(), 14);
  const sum = (of: (d: Day) => number) => all.reduce((total, d) => total + of(d), 0);
  const span = tn("an.days", all.length);
  const topics = TOPICS.flatMap((x) => { const c = lifecycle.file?.today.topics[x]; return c && c.total > 0 ? [{ x, checked: c.checked, total: c.total }] : []; }).toSorted((a, b) => (b.total - b.checked) - (a.total - a.checked));
  const gap = topics[0];
  const sources = live.sources;
  const oldest = sources.flatMap((s) => s.last_checked_at ?? []).toSorted()[0];
  const runs = research.runs?.runs ?? [];
  const good = runs.filter((r) => r.status === "ok").length;
  return html`
    ${!research.loaded ? waiting(t("agent.loading"), 2) : !all.length ? empty(t(research.failed ? "agent.failed" : "an.moves.empty"), undefined, "clock") : html`
      ${all.length < 7 && html`<p class="notice">${t("an.young", { days: span })}</p>`}
      <div class="insights">
        ${card(t("an.found"), t("an.found.say", { days: span, offers: n(sum((d) => d.opportunities)), stores: n(sum((d) => d.stores)) }), html`${columns(all, (d) => d.opportunities, t("an.found.offers"))}${columns(all, (d) => d.stores, t("an.found.stores"))}`, { text: t("nav.changes"), hash: "#/changes?topic=new&since=30" })}
        ${card(t("an.stock"), t("an.stock.say", { days: span, back: n(sum((d) => d.restocks)), closed: n(sum((d) => d.closed)) }), html`${columns(all, (d) => d.restocks, t("an.stock.back"))}${columns(all, (d) => d.closed, t("an.stock.closed"))}`, { text: t("nav.changes"), hash: "#/changes?topic=stock&since=30" })}
        ${card(t("an.moves"), sum((d) => d.drops + d.rises) ? t("an.moves.say", { days: span, down: n(sum((d) => d.drops)), up: n(sum((d) => d.rises)) }) : t("an.moves.none", { days: span }), html`${columns(all, (d) => d.drops, t("an.moves.down"))}${columns(all, (d) => d.rises, t("an.moves.up"))}`, { text: t("an.moves.more"), hash: "#/prices?tab=history" })}
        ${runs.length > 0 && card(t("an.runs"), t("an.runs.say", { ok: n(good), all: n(runs.length) }), bars([bar(t("an.runs.ok"), good), bar(t("an.runs.bad"), runs.length - good, undefined, "", true)], t("an.runs")), { text: t("nav.agents"), hash: "#/agents?tab=history" })}
      </div>`}
    <div class="insights">
      ${gap && card(t("an.checked"), gap.total > gap.checked ? t("an.checked.say", { topic: t(`topic.${gap.x}`), n: n(gap.total - gap.checked) }) : t("an.checked.full"),
        html`<ul class="meters">${topics.map((c) => html`<li><span>${t(`topic.${c.x}`)}</span><span class="meter"><i style="width:${(c.checked / c.total) * 100}%"></i></span><b>${t("an.checked.bar", { n: n(c.checked), all: n(c.total) })}</b></li>`)}</ul>`, { text: t("nav.agents"), hash: "#/agents?tab=coverage" })}
      ${card(t("an.sources"), sources.length ? t("an.sources.say", { ok: n(sources.filter((s) => s.health === "ok").length), all: n(sources.length) }) : t("an.sources.none"),
        html`<ul class="lines">${sources.filter((s) => s.health !== "ok").map((s) => html`<li><span class="${s.health === "failing" ? "bad-text" : "muted"}">${icon(s.health === "failing" ? "cross" : "clock")}</span><span><b dir="auto">${watch.find((w) => w.id === s.watch)?.name ?? s.watch}</b> <small class="muted block">${s.health === "failing" ? tn("an.source.failing", s.failures) : t("an.source.waiting")}</small></span></li>`)}</ul>`, { text: t("nav.sources"), hash: "#/sources" }, oldest ? t("an.sources.oldest", { when: ago(oldest) }) : null)}
      ${live.channels.length > 0 && card(t("an.notify"), t("an.notify.say", { on: n(live.channels.filter((c) => c.configured).length), all: n(live.channels.length) }),
        html`<ul class="lines">${live.channels.map((c) => html`<li><span><b>${t(`alerts.channel.${c.channel}`)}</b> <small class="${c.last_error ? "bad-text" : "muted"} block">${!c.configured ? t("alerts.channel.off") : c.last_error ? t("alerts.channel.error", { error: c.last_error }) : c.last_sent_at ? t("alerts.channel.sent", { when: ago(c.last_sent_at) }) : c.last_test_at ? t("alerts.channel.tested", { when: ago(c.last_test_at) }) : t("alerts.channel.ready")}</small></span></li>`)}</ul>`, { text: t("nav.alerts"), hash: "#/alerts" }, t("an.notify.note"))}
    </div>`;
}

function mine(): Html {
  if (!deals.length) return empty(t("an.mine.none"), { text: t("nav.crm"), hash: "#/crm" }, "briefcase");
  const my = myNumbers(deals);
  const cash = money(deals);
  const ahead = payments(deals);
  return html`<div class="insights">
    ${my.asked > 0 && card(t("an.answers"), t("an.answers.say", { answered: n(my.answered), asked: n(my.asked) }),
      html`${bars([bar(t("an.answered"), my.answered), bar(t("an.waiting"), my.waiting.length, undefined, "", true)], t("an.answers"))}
        ${my.waiting.length > 0 && html`<ul class="lines">${my.waiting.toSorted((a, b) => a.updatedAt.localeCompare(b.updatedAt)).slice(0, 6).map((d) => html`<li><a href="#/crm?id=${d.id}"><bdi>${d.supplierName}</bdi></a><span class="muted">${t("an.since", { when: formatDate(d.updatedAt) })}</span></li>`)}</ul>`}`, { text: t("nav.crm"), hash: "#/crm" }, t("an.answers.note"))}
    ${my.requested > 0 && card(t("an.units"), t("an.units.say", { requested: n(my.requested), confirmed: n(my.confirmed), pending: n(my.pending) }),
      bars([bar(t("an.units.confirmed"), my.confirmed), bar(t("an.units.pending"), my.pending, undefined, "", true), bar(t("an.units.short"), my.short, undefined, "", true)], t("an.units")), null, t("an.units.note"))}
    ${(cash.rows.length > 0 || cash.unpriced > 0) && card(t("an.money"), null, html`${cash.rows.map((r) => html`<h3>${r.currency}</h3>${bars([bar(t("an.money.committed"), r.total, formatMoney(r.total, r.currency)), bar(t("an.money.deposits"), r.deposits, formatMoney(r.deposits, r.currency)), bar(t("an.money.paid"), Math.max(0, r.paid), formatMoney(r.paid, r.currency)), bar(t("an.money.due"), r.due, formatMoney(r.due, r.currency))], r.currency)}`)}`,
      null, [t("an.money.note"), cash.unpriced > 0 && tn("an.money.unpriced", cash.unpriced)].filter(Boolean).join(" "))}
    ${ahead.length > 0 && card(t("an.payments"), null, html`<ul class="lines">${ahead.map((p) => html`<li><span>${formatMonth(`${p.month}-01`)}</span><b>${formatMoney(p.amount, p.currency)}</b></li>`)}</ul>`, { text: t("nav.calendar"), hash: "#/calendar" })}
  </div>`;
}

export const analyticsView: View = {
  render(params) {
    const tab = params.get("view") ?? "";
    const view = (id: string, name: string) => ({ text: name, hash: link("analytics", new URLSearchParams(), { view: id }), on: tab === id });
    return html`${header(t("nav.analytics"), t("an.lead"))}
      ${tabs(t("an.tabs"), [view("", t("an.tab.market")), view("moves", t("an.tab.moves")), view("mine", t("an.tab.mine"))])}
      ${tab === "moves" ? moves() : tab === "mine" ? mine() : market(params)}`;
  },
  mount(root) {
    if (new URLSearchParams(location.hash.split("?")[1]).get("view") !== "moves") return;
    needFreshness(root);
  },
};
