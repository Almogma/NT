import { AGENTS, REPORT_SECTIONS, agentHealth } from "../agent";
import { factsOf, goesTo } from "../explorer";
import { officialPrices } from "../msrp";
import { heroScene, productArt } from "../art";
import { cover } from "../cover";
import { eventRow, leadCard, productCard } from "../cards";
import { storeCard } from "./storecard";
import { credibilityOf } from "../credibility";
import { events, hasPictures, lastChecked, mainProduct, offers, productById, products, setOfProduct, shownSuppliers, supplierById, suppliers, type CalendarEvent } from "../data";
import { game } from "../game";
import { addDays, daysBetween, formatDate, formatMonth, formatRange, formatShortDate, formatStamp, relativeDays, today } from "../dates";
import { html, type Html } from "../html";
import { formatNumber, pick, t, tn, tr, type Key } from "../i18n";
import { flag, kindInText, language, languageName, seal } from "../labels";
import { live, liveSummary } from "../live";
import { deals, followed } from "../mine";
import { formatAbout, rates } from "../money";
import { holdOf } from "../held";
import { displayCurrency, isOpen, openLeads } from "../offers";
import { agenda } from "../agenda";
import { allPosts } from "../finds";
import { icon, type Icon } from "../icons";
import { lists } from "../lists";
import { newsSince } from "../news";
import { shippingStatus } from "../stores";
import { research } from "../research";
import { openSheet } from "../sheet";
import { load, save } from "../store";
import { listRow } from "./listrow";
import { newsBlock } from "./news";
import { openNow } from "./reliable";
import { hotZone } from "./hotzone";
import { centerBlock } from "./center";
import { dealBoard, gameNews, marketToday, setsBlock, storesBlock } from "./home";
import { kept, outside, rerender, section as plainSection, type View } from "../view";

const byId = (id: string) => events.find((e) => e.id === id);
/** The release to count down to: the one named for the game, or the next one in that language. */
const release = (language: CalendarEvent["language"]): CalendarEvent | undefined =>
  game.launch ? byId(game.launch[language]) : events.find((e) => e.kind === "release" && e.language === language && e.start >= today());
const launch = release("en");
const launchJa = release("ja");
const limitedSet = game.milestone ? byId(game.milestone) : undefined;

function road(now: string): Html {
  const ahead = events.filter((e) => (e.end ?? e.start) >= now);
  const last = events.at(-1)?.start ?? now;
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
      ${limitedSet && now < limitedSet.start && milestone(limitedSet.start, t("command.limited"))}
      ${launch && now < launch.start && milestone(launch.start, t("command.launch"))}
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

/** The one thing worth doing first. A reminder you set always shows, the rest only when asked for: a reminder you set, then a closing window, then the best open price. */
const host = (url: string): string => new URL(url).host.replace(/^www\./, "");
const staysHome = (url: string): boolean => suppliers.some((s) => s.website !== null && host(s.website) === host(url) && shippingStatus(s) === "no");

function nextStep(now: string, all: boolean): Html | null {
  const step = (title: string, why: string, button: string, hash: string) => html`<section class="next-step">
    <div><p class="eyebrow">${t("command.next")}</p><h2>${title.split(/([A-Z]{2,3}\w*-\d+)/).map((part, i) => (i % 2 ? html`<span class="nowrap">${part}</span>` : part))}</h2><p>${why}</p></div>
    <a class="button primary" href="${hash}">${button}</a>
  </section>`;
  const due = deals.filter((d) => d.followUpOn && d.followUpOn <= now && d.stage !== "delivered").toSorted((a, b) => a.followUpOn.localeCompare(b.followUpOn))[0];
  if (due) return step(t("command.next.followup", { name: due.supplierName }), t("command.next.followup.why", { date: formatDate(due.followUpOn) }), t("command.next.deal"), `#/crm?id=${due.id}`);
  if (!all) return null;
  // A shop that does not ship to Israel is no next step, though its deadline stays on the calendar.
  const closing = events.find((e) => e.kind === "deadline" && !staysHome(e.source.url) && e.start >= now && daysBetween(now, e.start) <= 14);
  if (closing)
    return step(
      tr(closing.title),
      `${t("command.next.deadline.why", { when: relativeDays(now, closing.start), date: formatDate(closing.start) })} ${closing.note ? tr(closing.note) : ""}`,
      t("command.next.deadline.do"),
      `#/calendar?month=${closing.start.slice(0, 7)}&id=${closing.id}`,
    );
  // Boxes of different sets are different goods, so the next set comes first, and the price names its set.
  const { code } = productById.get(mainProduct)!;
  const boxes = openLeads(offers).filter((l) => l.perBox !== null && !holdOf(l.offer));
  const best = boxes.find((l) => l.product.code === code) ?? boxes[0];
  if (!best) return null;
  return step(
    t("command.next.price"),
    t("command.next.price.why", { shop: best.supplier.name, price: formatAbout(best.converted!, displayCurrency()), unit: `${kindInText(best.offer.unit)} ${best.product.code ?? ""}`.trim() }),
    t("command.next.price.do"),
    `#/hunter?product=${best.offer.product}`,
  );
}

/** The stores found in the last month, those with the most behind them first. */
const radar = (): Html[] => shownSuppliers
  .filter((s) => s.discovered_at !== null && Date.now() - Date.parse(s.discovered_at) < 30 * 86_400_000)
  .map((s) => ({ s, trust: credibilityOf(s.id) }))
  .filter((x) => x.trust.score !== null)
  .toSorted((a, b) => b.trust.score! - a.trust.score! || b.trust.coverage - a.trust.coverage)
  .slice(0, 8)
  .map(({ s }) => storeCard(s));

/** The four places most visits are for. Each number is what its page shows. */
const doors = (open = openNow()): Html => html`<nav class="doors" aria-label="${t("home.doors")}">
  <a class="door-first" href="#/reliable">${icon("shield")}<b>${t("nav.reliable")}</b><small>${open ? tn("home.doors.now", open) : t("home.doors.now.none")}</small></a>
  <a href="#/products">${icon("cards")}<b>${t("nav.products")}</b><small>${tn("home.doors.products", products.length)}</small></a>
  <a href="#/hunter?state=open">${icon("target")}<b>${t("nav.hunter")}</b><small>${tn("home.doors.open", offers.filter(isOpen).length)}</small></a>
  <a href="#/radar">${icon("radar")}<b>${t("nav.radar")}</b><small>${t("home.doors.radar")}</small></a>
</nav>`;

const tile = (name: Icon, label: string, value: number, hash: string): Html =>
  html`<a class="tile ${value > 0 && "tile-on"}" href="${hash}">${icon(name)}<strong>${formatNumber(value)}</strong><span>${label}</span></a>`;

const stat = (label: string, value: Html | string, sub: string, hash: string): Html =>
  html`<a class="stat" href="${hash}"><span>${label}</span><strong>${value}</strong><small>${sub}</small></a>`;

/** What the page is for, in the order it appears. Each part can be switched off. */
const MAIN = { center: "center.title", market: "market.title", top: "hot.title", sets: "sets.title", stores: "home.reliable", news: "home.news" } as const satisfies Record<string, Key>;
/** Every one of these also has a page of its own, so they stand here only for a reader who asks for them. */
const EXTRA = { next: "command.next", today: "home.today", changes: "command.changes", report: "command.report", best: "command.best", radar: "home.radar", dates: "command.dates", mine: "home.mine", lists: "lists.title", watch: "command.watch", numbers: "home.numbers", monitoring: "command.monitoring", road: "command.road", products: "command.products", official: "command.official", social: "command.social" } as const satisfies Record<string, Key>;
type Block = keyof typeof MAIN | keyof typeof EXTRA;
const hidden = (): string[] => load("homeHidden", []);
const added = (): string[] => load("homeAdded", []);
const shows = (block: Block): boolean => (block in MAIN ? !hidden().includes(block) : added().includes(block));

const section = (block: Block, ...rest: Parameters<typeof plainSection>): Html | null => (shows(block) ? plainSection(...rest) : null);

function customise(): void {
  const box = ([block, title]: [string, Key]) => html`<label class="check"><input type="checkbox" name="${block}" ${shows(block as Block) && "checked"} />${t(title)}</label>`;
  const sheet = openSheet(t("home.edit"), html`<form><p class="muted">${t("home.edit.lead")}</p>
    ${Object.entries(MAIN).map(box)}<h3>${t("home.edit.more")}</h3>${Object.entries(EXTRA).map(box)}</form>`);
  sheet.addEventListener("change", () => {
    const boxes = [...sheet.querySelectorAll<HTMLInputElement>("input")];
    kept(save("homeHidden", boxes.filter((i) => i.name in MAIN && !i.checked).map((i) => i.name)) && save("homeAdded", boxes.filter((i) => i.name in EXTRA && i.checked).map((i) => i.name)));
    rerender();
  });
}

export const command: View = {
  render(params) {
    const now = today();
    const currency = displayCurrency();
    const leads = openLeads(offers);
    const best = leads.find((l) => l.perBox !== null && !holdOf(l.offer));
    const next = events.filter((e) => (e.end ?? e.start) >= now);
    const reached = suppliers.map(factsOf);
    const toIsrael = reached.filter((f) => goesTo(f, "israel")).length;
    const forwarded = reached.filter((f) => goesTo(f, "shipmycards") && !goesTo(f, "israel")).length;
    const openDeals = deals.filter((d) => d.stage !== "delivered");
    const allocated = openDeals.reduce((sum, d) => sum + (d.allocated ?? 0), 0);
    const mine = agenda().filter((e) => e.origin === "personal").slice(0, 6);
    const official = live.feed.filter((i) => i.status === "verified").slice(0, 3);
    const latestPosts = allPosts().toSorted((a, b) => (b.published_on ?? b.discovered_at).localeCompare(a.published_on ?? a.discovered_at)).slice(0, 4);
    const watched = [
      ...followed("product").map((id) => productById.get(id)).filter((p) => p !== undefined).map((p) => html`<a class="chip-link" href="#/products?id=${p.id}">${productArt(p)}<span>${p.code ?? p.name}<small>${languageName(p.language)}</small></span></a>`),
      ...followed("supplier").map((id) => supplierById.get(id)).filter((s) => s !== undefined).map((s) => html`<a class="chip-link" href="#/suppliers?id=${s.id}">${flag(s.country)}<span>${s.name}</span></a>`),
    ];
    const report = research.reports?.reports[0];
    const reported = report ? REPORT_SECTIONS.filter((s) => report.counts[s] > 0) : [];
    const priced = products.filter((p) => officialPrices(p.id).some((r) => r.price)).length;
    const first = products.filter((p) => p.language === "en" && p.release_date !== null).toSorted((a, b) => a.release_date!.localeCompare(b.release_date!));

    const fresh = newsSince("1");
    const got = (test: (n: (typeof fresh)[number]) => boolean) => fresh.filter(test).length;
    const closing = events.filter((e) => e.kind === "deadline" && e.start >= now && daysBetween(now, e.start) <= 14).length;
    const main = productById.get(mainProduct)!;
    const stores = radar();

    const picture = setOfProduct.get(main.id)?.picture;
    // The owner's poster, or the next set's own picture. A picture that was cut out has no frame of its own, so it stands in the drawn scene.
    const front = cover ?? (picture && !picture.cut_out ? { src: `./sets/${picture.file}`, width: 640, height: 480 } : null);
    return html`
      <section class="hero ${front && `marquee ${front.width > front.height ? "marquee-wide" : ""}`}">
        ${front ? html`<img class="marquee-back" src="${front.src}" alt="" aria-hidden="true" />` : heroScene()}
        <div class="hero-text">
          <div class="hero-head"><p class="eyebrow">${t(game.launch ? "command.eyebrow" : "command.eyebrow.next")}</p>
          <h1 tabindex="-1">${t(game.launch ? "command.headline" : "command.headline.next")}</h1></div>
          <div class="hero-body"><div class="counts">${launch && count(now, launch)}${launchJa && count(now, launchJa)}</div>
          <p class="hero-actions"><a class="button primary" href="#/products?id=${main.id}">${icon("cards")}${t("home.view")}</a><a class="button" href="#/launch">${icon("rocket")}${t("nav.launch")}</a><a class="button" href="#/alerts?product=${main.id}">${icon("bell")}${t("home.alert")}</a></p></div>
        </div>
        ${front
          ? html`<div class="marquee-card"><img class="cover" src="${front.src}" width="${front.width}" height="${front.height}" alt="${cover ? t("home.cover.alt") : ""}" fetchpriority="high" /></div>`
          : html`<div class="hero-art ${picture && "hero-picture"}" aria-hidden="true">${!picture && productArt(main, "booster_box")}${productArt(main)}</div>`}
      </section>
      ${cover && html`<p class="cover-credit">${t("home.cover.credit")} <bdi lang="ja" dir="ltr">${cover.credit}</bdi></p>`}
      ${doors()}
      ${nextStep(now, shows("next"))}
      ${shows("center") && centerBlock(params)}
      ${shows("market") && marketToday(params)}
      ${shows("top") && hotZone(dealBoard(params))}
      ${shows("sets") && setsBlock(now)}
      ${shows("stores") && storesBlock()}
      ${shows("news") && gameNews()}

      ${shows("today") && html`<h2 class="group-title">${t("home.today")}</h2>
      <div class="tiles">
        ${tile("sparkle", t("home.new"), got((n) => n.topic === "new" && (n.published ? n.published.record === "opportunity" : n.seen.kind === "offer_new")), "#/opportunities")}
        ${tile("down", t("home.drops"), got((n) => n.topic === "cheaper"), "#/changes?since=1&topic=cheaper")}
        ${tile("store", t("home.stores"), got((n) => (n.published ? n.published.record === "supplier" && (n.published.field === "added" || n.published.field === "status") : n.seen.kind === "supplier_new")), "#/suppliers?sort=trust")}
        ${tile("box", t("home.restocks"), got((n) => n.topic === "stock"), "#/changes?since=1&topic=stock")}
        ${tile("clock", t("home.deadlines"), closing, "#/calendar?view=list")}
      </div>`}

      ${section("best", t("command.best"), html`<ul class="leads row-scroll">${leads.slice(0, 8).map((l) => leadCard(l))}</ul>
        <p class="fine">${t("command.best.fine")} ${!rates() && `${t("price.norates")}.`}</p>`, { text: t("command.best.all"), hash: "#/hunter" }, "open-block")}

      <div class="split">
        ${section("changes", t("command.changes"), newsBlock(params), { text: t("command.changes.all"), hash: "#/changes" }, "since")}
        <div>
          ${report && section("report", t("command.report"), html`<p><a href="#/reports?date=${report.date}"><b>${t("report.title", { date: formatDate(report.date) })}</b></a></p>
            ${reported.length ? html`<ul class="plain">${reported.slice(0, 5).map((s) => html`<li>${t(`report.${s}`)} <b>${formatNumber(report.counts[s])}</b></li>`)}</ul>` : html`<p class="quiet">${t("report.quiet")}</p>`}`, { text: t("report.archive"), hash: "#/reports" })}
          ${section("dates", t("command.dates"), html`<ol class="next">${next.slice(0, 5).map((e) => eventRow(e, now))}</ol>`, { text: t("command.dates.all"), hash: "#/calendar" })}
          ${section("monitoring", t("home.agents"), html`
            <p>${live.connected ? liveSummary() : t("command.monitoring.off", { when: formatStamp(lastChecked) })}</p>
            ${research.runs && html`<ul class="plain">${AGENTS.map((id) => research.runs!.agents.find((a) => a.id === id)).filter((a) => a !== undefined).map((a) => {
              const health = agentHealth(a, research.runs!.runs);
              return html`<li><b>${t(`agent.${a.id}`)}</b><p class="live-line ${health === "running" ? "live-ok" : health === "never" || health === "manual" ? "" : "live-bad"}">${t(`agent.health.${health}`)}</p></li>`;
            })}</ul>`}`, { text: t("nav.agents"), hash: "#/agents" })}
        </div>
      </div>

      ${section("products", t("command.products"), html`<div class="products row-scroll">${first.map(productCard)}</div><p class="fine">${t(hasPictures ? "art.note.mixed" : "art.note")}.${game.picture_credit && html` <bdi dir="ltr">${game.picture_credit}</bdi>`}</p>`, { text: t("command.products.all"), hash: "#/products" }, "open-block")}

      ${stores.length > 0 && section("radar", t("home.radar"), html`<p class="muted">${t("home.radar.lead")}</p><ul class="suppliers row-scroll">${stores}</ul>`, { text: t("nav.suppliers"), hash: "#/suppliers" }, "open-block")}

      ${shows("numbers") && html`<h2 class="group-title">${t("home.numbers")}</h2>
      <div class="stats">
        ${stat(t("command.stat.open"), formatNumber(leads.length), t("command.stat.open.sub", { n: new Set(leads.map((l) => l.supplier.id)).size }), "#/hunter")}
        ${stat(t("command.stat.best"), best ? formatAbout(best.perBox!, currency) : "–", best ? best.supplier.name : rates() ? t("command.stat.best.none") : t("price.norates"), "#/prices?only=open")}
        ${stat(t("command.stat.suppliers"), formatNumber(suppliers.length), t("command.stat.suppliers.sub", { n: suppliers.filter((s) => s.naruto_listed).length }), "#/suppliers")}
        ${stat(t("command.stat.israel"), formatNumber(toIsrael), t("command.stat.israel.sub", { n: forwarded }), "#/suppliers?to=israel")}
        ${stat(t("msrp.official.title"), formatNumber(priced), t("command.stat.msrp.sub", { total: products.length }), "#/prices?tab=official")}
        ${openDeals.length > 0 && stat(t("command.stat.deals"), formatNumber(openDeals.length), t("command.stat.deals.sub", { n: allocated }), "#/crm")}
      </div>`}

      ${section("road", t("command.road"), road(now), null, "road-block")}

      <div class="split even">
        <div>
          ${mine.length > 0 && section("mine", t("home.mine"), html`<ul class="plain">${mine.map((e) => html`<li><a href="${e.hash ?? "#/calendar"}">${e.title}</a> <span class="${e.start < now ? "tag urgent" : "muted"}">${relativeDays(now, e.start)}${e.start < now && `, ${t("home.late")}`}</span></li>`)}</ul>`, { text: t("command.dates.all"), hash: "#/calendar?origin=personal" })}
          ${lists.length > 0 && section("lists", t("lists.title"), html`<ul class="lists">${lists.slice(0, 6).map((l) => listRow(l))}</ul>`, { text: t("lists.all"), hash: "#/watchlist" })}
          ${section("watch", t("command.watch"), watched.length ? html`<div class="chip-links">${watched.slice(0, 8)}</div>` : html`<p class="quiet">${t("command.watch.none")}</p>`, { text: t("nav.watchlist"), hash: "#/watchlist" })}
        </div>
        <div>
      ${official.length > 0 && section("official", t("command.official"), html`<ul class="plain">${official.map((i) => html`<li>${outside(i.url, pick(i.title))} ${seal(i.status)} <time class="muted">${formatStamp(i.discovered_at)}</time></li>`)}</ul>`, { text: t("nav.feed"), hash: "#/feed" })}
      ${latestPosts.length > 0 && section("social", t("command.social"), html`<ul class="plain posts-brief">${latestPosts.map((p) => html`<li>${p.url ? outside(p.url, pick(p.summary)) : pick(p.summary)} ${language(p.language)}</li>`)}</ul>`, { text: t("nav.feed"), hash: "#/feed" })}
        </div>
      </div>
      <p class="home-edit"><button type="button" data-customise>${icon("menu")}${t("home.edit")}</button></p>
    `;
  },
  mount(root) {
    root.querySelector("[data-customise]")!.addEventListener("click", customise);
  },
};
