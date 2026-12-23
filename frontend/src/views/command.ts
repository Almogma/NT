import { REPORT_SECTIONS } from "../agent";
import { officialPrices } from "../msrp";
import { previousVisit, sinceLastVisit } from "../activity";
import { heroScene, productArt } from "../art";
import { changeRow, eventRow, leadCard } from "../cards";
import { events, lastChecked, offers, productById, products, supplierById, suppliers, type CalendarEvent } from "../data";
import { addDays, ago, daysBetween, formatDate, formatMonth, formatRange, formatShortDate, formatStamp, relativeDays, today } from "../dates";
import { html, type Html } from "../html";
import { formatNumber, pick, t, term, tn, tr, type Key } from "../i18n";
import { flag, kindInText, language, languageName, seal } from "../labels";
import { live, liveSummary } from "../live";
import { deals, followed } from "../mine";
import { formatAbout, rates } from "../money";
import { displayCurrency, openLeads } from "../offers";
import { agenda } from "../agenda";
import { allPosts } from "../finds";
import { icon } from "../icons";
import { lists } from "../lists";
import { research } from "../research";
import { openSheet } from "../sheet";
import { load, save } from "../store";
import { listRow } from "./listrow";
import { opportunityCard } from "./opportunities";
import { kept, link, outside, rerender, section as plainSection, type View } from "../view";

const byId = (id: string) => events.find((e) => e.id === id)!;
const launch = byId("launch-en");
const launchJa = byId("launch-ja");
const limitedSet = byId("limited-en");

function road(now: string): Html {
  const ahead = events.filter((e) => (e.end ?? e.start) >= now);
  const last = events.at(-1)!.start;
  const span = Math.max(daysBetween(now, last), 1);
  const at = (date: string) => (Math.max(daysBetween(now, date), 0) / span) * 100;
  const months: Html[] = [];
  for (let month = `${now.slice(0, 7)}-01`; ; ) {
    month = `${addDays(month, 32).slice(0, 7)}-01`;
    if (month > last) break;
    months.push(html`<li style="inset-inline-start:${at(month)}%">${formatMonth(month, "short")}</li>`);
  }
  const mark = (e: CalendarEvent) =>
    html`<li class="mark mark-${e.kind} mark-${e.language}" style="inset-inline-start:${at(e.start)}%;width:${e.end ? at(e.end) - at(e.start) : 0}%" title="${tr(e.title)}, ${formatRange(e.start, e.end)}">
      <span class="sr">${languageName(e.language)}: ${tr(e.title)}, ${formatRange(e.start, e.end)}</span>
    </li>`;
  const milestone = (date: string, label: string) =>
    html`<div class="milestone" style="inset-inline-start:${at(date)}%"><b>${label}</b> ${formatShortDate(date)}</div>`;
  return html`<div class="road" aria-label="${t("command.road")}" role="group">
    <div class="milestones" aria-hidden="true">
      ${milestone(now, t("command.today"))}
      ${now < limitedSet.start && milestone(limitedSet.start, t("command.limited"))}
      ${now < launch.start && milestone(launch.start, t("command.launch"))}
    </div>
    <ul class="track">${ahead.map(mark)}</ul>
    <ol class="months" aria-hidden="true">${months}</ol>
    <p class="legend">${(["release", "sale", "event", "deadline"] as const).map((k) => html`<span class="key key-${k}">${t(`event.${k}`)}</span>`)}</p>
  </div>`;
}

function count(now: string, event: CalendarEvent): Html {
  const days = daysBetween(now, event.start);
  return html`<p class="count count-${event.language}">
    <strong>${days < 0 ? t("command.out") : formatNumber(days)}</strong>
    <span>${days >= 0 && html`<b>${t("command.days")}</b> `}${t(`command.count.${event.language}`, { date: formatDate(event.start) })}</span>
  </p>`;
}

/** The one thing worth doing first: a reminder you set, then a closing window, then the best open price. */
function nextStep(now: string): Html | null {
  const step = (title: string, why: string, button: string, hash: string) => html`<section class="next-step">
    <div><p class="eyebrow">${t("command.next")}</p><h2>${title.split(/(NT\w*-\d+)/).map((part, i) => (i % 2 ? html`<span class="nowrap">${part}</span>` : part))}</h2><p>${why}</p></div>
    <a class="button primary" href="${hash}">${button}</a>
  </section>`;
  const due = deals.filter((d) => d.followUpOn && d.followUpOn <= now && d.stage !== "delivered").toSorted((a, b) => a.followUpOn.localeCompare(b.followUpOn))[0];
  if (due) return step(t("command.next.followup", { name: due.supplierName }), t("command.next.followup.why", { date: formatDate(due.followUpOn) }), t("command.next.deal"), `#/crm?id=${due.id}`);
  const closing = events.find((e) => e.kind === "deadline" && e.start >= now && daysBetween(now, e.start) <= 14);
  if (closing)
    return step(
      tr(closing.title),
      `${t("command.next.deadline.why", { when: relativeDays(now, closing.start), date: formatDate(closing.start) })} ${closing.note ? tr(closing.note) : ""}`,
      t("command.next.deadline.do"),
      `#/calendar?month=${closing.start.slice(0, 7)}&id=${closing.id}`,
    );
  const best = openLeads(offers).find((l) => l.perBox !== null);
  if (!best) return null;
  return step(
    t("command.next.price"),
    t("command.next.price.why", { shop: best.supplier.name, price: formatAbout(best.converted!, displayCurrency()), unit: kindInText(best.offer.unit) }),
    t("command.next.price.do"),
    "#/hunter",
  );
}

const stat = (label: string, value: Html | string, sub: string, hash: string): Html =>
  html`<a class="stat" href="${hash}"><span>${label}</span><strong>${value}</strong><small>${sub}</small></a>`;

function changesBlock(): Html {
  const previous = previousVisit();
  const fresh = sinceLastVisit().map(changeRow).filter((c) => c !== null);
  if (!previous && !fresh.length) return html`<p class="quiet">${t("command.changes.first")}</p>`;
  return html`${previous && html`<p class="muted">${t("command.changes.when", { when: ago(previous) })}</p>`}
    ${fresh.length ? html`<ul class="changes">${fresh.slice(0, 6)}</ul>` : html`<p class="quiet">${t("command.changes.none")}</p>`}`;
}

/** The blocks a reader can switch off, in the order they appear. */
const BLOCKS = { changes: "command.changes", top: "command.top", report: "command.report", best: "command.best", dates: "command.dates", mine: "home.mine", lists: "lists.title", watch: "command.watch", monitoring: "command.monitoring", road: "command.road", products: "command.products", official: "command.official", social: "command.social" } as const satisfies Record<string, Key>;
type Block = keyof typeof BLOCKS;
const hidden = (): string[] => load("homeHidden", []);

const section = (block: Block, ...rest: Parameters<typeof plainSection>): Html | null => (hidden().includes(block) ? null : plainSection(...rest));

function customise(): void {
  const off = hidden();
  const sheet = openSheet(t("home.edit"), html`<form><p class="muted">${t("home.edit.lead")}</p>
    ${Object.entries(BLOCKS).map(([block, title]) => html`<label class="check"><input type="checkbox" name="${block}" ${!off.includes(block) && "checked"} />${t(title)}</label>`)}</form>`);
  sheet.addEventListener("change", () => {
    kept(save("homeHidden", [...sheet.querySelectorAll<HTMLInputElement>("input")].filter((i) => !i.checked).map((i) => i.name)));
    rerender();
  });
}

export const command: View = {
  render(params) {
    const now = today();
    const currency = displayCurrency();
    const leads = openLeads(offers);
    const best = leads.find((l) => l.perBox !== null);
    const next = events.filter((e) => (e.end ?? e.start) >= now);
    const toIsrael = suppliers.filter((s) => s.ships_to_israel || s.shipping.status === "confirmed").length;
    const forwarded = suppliers.filter((s) => s.shipping.status === "forwarder").length;
    const openDeals = deals.filter((d) => d.stage !== "delivered");
    const allocated = openDeals.reduce((sum, d) => sum + (d.allocated ?? 0), 0);
    const mine = agenda().filter((e) => e.origin === "personal").slice(0, 6);
    const official = live.feed.filter((i) => i.status === "verified").slice(0, 3);
    const latestPosts = allPosts().toSorted((a, b) => (b.published_on ?? b.discovered_at).localeCompare(a.published_on ?? a.discovered_at)).slice(0, 4);
    const watched = [
      ...followed("product").map((id) => productById.get(id)).filter((p) => p !== undefined).map((p) => html`<a class="chip-link" href="#/products?id=${p.id}">${productArt(p)}<span>${p.code ?? p.name}<small>${languageName(p.language)}</small></span></a>`),
      ...followed("supplier").map((id) => supplierById.get(id)).filter((s) => s !== undefined).map((s) => html`<a class="chip-link" href="#/suppliers?id=${s.id}">${flag(s.country)}<span>${s.name}</span></a>`),
    ];
    const ranking = research.opportunities;
    const ranked = ranking?.items.filter((i) => i.tier === "hot" || i.tier === "good") ?? [];
    const unverified = ranking?.items.filter((i) => i.tier === "needs_verification").length ?? 0;
    const report = research.reports?.reports[0];
    const reported = report ? REPORT_SECTIONS.filter((s) => report.counts[s] > 0) : [];
    const priced = products.filter((p) => officialPrices(p.id).some((r) => r.price)).length;
    const first = products.filter((p) => p.language === "en" && p.release_date !== null).toSorted((a, b) => a.release_date!.localeCompare(b.release_date!));

    return html`
      <section class="hero">
        ${heroScene()}
        <div class="hero-text">
          <p class="eyebrow">${t("command.eyebrow")}</p>
          <h1 tabindex="-1">${t("command.headline")}</h1>
          <div class="counts">${count(now, launch)}${count(now, launchJa)}</div>
        </div>
      </section>
      ${nextStep(now)}
      <div class="stats">
        ${stat(t("command.stat.open"), formatNumber(leads.length), t("command.stat.open.sub", { n: new Set(leads.map((l) => l.supplier.id)).size }), "#/hunter")}
        ${stat(t("command.stat.best"), best ? formatAbout(best.perBox!, currency) : "–", best ? best.supplier.name : rates() ? t("command.stat.best.none") : t("price.norates"), "#/prices?only=open")}
        ${stat(t("command.stat.suppliers"), formatNumber(suppliers.length), t("command.stat.suppliers.sub", { n: suppliers.filter((s) => s.naruto_listed).length }), "#/suppliers")}
        ${stat(t("command.stat.israel"), formatNumber(toIsrael), t("command.stat.israel.sub", { n: forwarded }), "#/suppliers?israel=1")}
        ${stat(t("msrp.official.title"), formatNumber(priced), t("command.stat.msrp.sub", { total: products.length }), "#/prices?tab=official")}
        ${openDeals.length > 0 && stat(t("command.stat.deals"), formatNumber(openDeals.length), t("command.stat.deals.sub", { n: allocated }), "#/crm")}
      </div>

      ${section("changes", t("command.changes"), changesBlock(), { text: t("command.changes.all"), hash: "#/alerts?tab=history" }, "since")}

      ${ranking && section("top", t("command.top"), html`${ranked.length ? html`<ul class="opportunities">${ranked.slice(0, 3).map((i) => opportunityCard(i, now))}</ul>` : html`<p class="quiet">${t("command.top.none")}</p>`}
        ${unverified > 0 && html`<p><a href="#/opportunities?view=check">${tn("command.top.waiting", unverified)}</a></p>`}`, { text: t("nav.opportunities"), hash: "#/opportunities" })}

      <div class="split">
        ${section(
          "best",
          t("command.best"),
          html`<ul class="leads">${leads.slice(0, 5).map((l) => leadCard(l))}</ul>
            <p class="fine">${t("command.best.fine")} ${!rates() && `${t("price.norates")}.`}</p>`,
          { text: t("command.best.all"), hash: "#/hunter" },
        )}
        <div>
          ${report && section("report", t("command.report"), html`<p><a href="#/reports?date=${report.date}"><b>${t("report.title", { date: formatDate(report.date) })}</b></a></p>
            ${reported.length ? html`<ul class="plain">${reported.slice(0, 5).map((s) => html`<li>${t(`report.${s}`)} <b>${formatNumber(report.counts[s])}</b></li>`)}</ul>` : html`<p class="quiet">${t("report.quiet")}</p>`}`, { text: t("report.archive"), hash: "#/reports" })}
          ${section("dates", t("command.dates"), html`<ol class="next">${next.slice(0, 5).map((e) => eventRow(e, now))}</ol>`, { text: t("command.dates.all"), hash: "#/calendar" })}
          ${mine.length > 0 && section("mine", t("home.mine"), html`<ul class="plain">${mine.map((e) => html`<li><a href="${e.hash ?? "#/calendar"}">${e.title}</a> <span class="${e.start < now ? "tag urgent" : "muted"}">${relativeDays(now, e.start)}${e.start < now && `, ${t("home.late")}`}</span></li>`)}</ul>`, { text: t("command.dates.all"), hash: "#/calendar?origin=personal" })}
          ${lists.length > 0 && section("lists", t("lists.title"), html`<ul class="lists">${lists.slice(0, 6).map((l) => listRow(l))}</ul>`, { text: t("lists.all"), hash: "#/watchlist" })}
          ${section(
            "watch",
            t("command.watch"),
            watched.length ? html`<div class="chip-links">${watched.slice(0, 8)}</div>` : html`<p class="quiet">${t("command.watch.none")}</p>`,
            { text: t("nav.watchlist"), hash: "#/watchlist" },
          )}
          ${section(
            "monitoring",
            t("command.monitoring"),
            html`<p>${live.connected ? liveSummary() : t("command.monitoring.off", { when: formatStamp(lastChecked) })}</p>`,
            { text: t("command.monitoring.health"), hash: "#/sources" },
          )}
        </div>
      </div>

      ${section("road", t("command.road"), road(now), null, "road-block")}

      ${section(
        "products",
        t("command.products"),
        html`<div class="shelf">${first.map((p) => html`<a class="shelf-item" href="#/products?id=${p.id}">${productArt(p)}<b>${p.code ?? term("kind", p.kind)}</b><span><bdi>${p.name}</bdi></span><small>${formatDate(p.release_date!)}</small></a>`)}</div>
          <p class="fine">${t("art.note")}</p>`,
        { text: t("command.products.all"), hash: "#/products" },
      )}

      ${official.length > 0 && section("official", t("command.official"), html`<ul class="plain">${official.map((i) => html`<li>${outside(i.url, pick(i.title))} ${seal(i.status)} <time class="muted">${formatStamp(i.discovered_at)}</time></li>`)}</ul>`, { text: t("nav.feed"), hash: "#/feed" })}
      ${latestPosts.length > 0 && section("social", t("command.social"), html`<ul class="plain posts-brief">${latestPosts.map((p) => html`<li>${p.url ? outside(p.url, pick(p.summary)) : pick(p.summary)} ${language(p.language)}</li>`)}</ul>`, { text: t("nav.feed"), hash: link("feed", params, {}) })}
      <p class="home-edit"><button type="button" data-customise>${icon("menu")}${t("home.edit")}</button></p>
    `;
  },
  mount(root) {
    root.querySelector("[data-customise]")!.addEventListener("click", customise);
  },
};
