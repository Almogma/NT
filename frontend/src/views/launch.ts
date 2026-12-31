/** One release, from today to the day it is out: when orders open, who takes them, and what is still to prepare. */
import { accountOf } from "../accounts";
import { productArt } from "../art";
import { offerName, place, trustLink } from "../cards";
import { productById, setOfProduct, type CalendarEvent, type Supplier } from "../data";
import { englishFirst } from "../offers";
import { clockIn, formatDate, formatIn, ISRAEL, today } from "../dates";
import { targets } from "../hotprefs";
import { html, type Html } from "../html";
import { formatNumber, own, t, tn, tr } from "../i18n";
import { icon } from "../icons";
import { flag, language, languageName, seal, state, supplierStatus } from "../labels";
import {
  ahead, chooseStore, clockOf, daysTo, entrants, isChosen, isRated, left, myStores, progress, readiness, releases, reminder, setBudget, setStep, stepsOf, STORE_STEPS, timing, windowsOf,
  CHECKS, type CheckId, type Entry, type Release, type StoreStep,
} from "../launch";
import { live, liveSummary } from "../live";
import { balance, deals } from "../mine";
import { formatMoney, formatPrice, showPrice } from "../money";
import { newsSince } from "../news";
import { state as pushState } from "../push";
import { research } from "../research";
import { ring } from "../signs";
import { download, empty, header, kept, link, outside, params as current, rerender, section, sourceLink, tabs, type View } from "../view";
import { allocationFor, allocationTag } from "./allocation";
import { newsRow } from "./news";
import { isHot, opportunityCard, passedCount } from "./oppcard";
import { purchaseLine } from "./purchase";

/** Asked once per visit: the browser answers only after a moment. */
let push = false;

const SHOWN = 6;
/** Opens on the nearest release that can already be ordered. */
const chosenRelease = (params: URLSearchParams): Release | undefined => {
  const all = releases();
  return all.find((r) => r.event.id === params.get("release")) ?? all.find((r) => entrants(r).length > 0) ?? all[0];
};

const UNITS = ["launch.days", "launch.hours", "launch.minutes", "launch.seconds"] as const;
/** Runs down to the second for a known hour. The seconds are kept from screen readers, which would read out every one. */
const clock = (at: string): Html => html`<p class="ticker" data-until="${at}" role="timer" aria-live="off">${left(at).map((n, i) => html`<span><b>${String(n).padStart(2, "0")}</b><small>${t(UNITS[i]!)}</small></span>`)}</p>`;
const dayCount = (days: number): Html => html`<p class="ticker"><span class="wide"><b>${formatNumber(Math.max(days, 0))}</b><small>${tn("launch.day", days)}</small></span></p>`;

function hero(release: Release): Html {
  const { event } = release;
  const days = daysTo(event.start);
  const { done, total } = progress(release, push);
  const main = release.products[0]!;
  const pictured = Boolean(setOfProduct.get(main.id)?.picture);
  return html`<section class="launch-hero launch-${event.language}">
    <div>
      <p class="tags">${language(event.language)} ${seal(event.status)}</p>
      <h2>${tr(event.title)}</h2>
      ${days > 0 ? html`${dayCount(days)}<p>${t("launch.until", { date: formatDate(event.start) })}</p>` : html`<p class="launch-now">${days === 0 ? t("launch.today") : t("launch.out", { date: formatDate(event.start) })}</p>`}
      <p class="launch-ready">${ring(Math.round((100 * done) / total), done === total ? "high" : "promising", t("launch.ready", { done, total }))}<span>${t("launch.ready", { done, total })}<br /><a href="#launch-check" data-to="launch-check">${t("launch.ready.see")}</a></span></p>
      ${sourceLink(event.source)}
    </div>
    <div class="launch-art ${pictured && "launch-picture"}" aria-hidden="true">${!pictured && productArt(main, main.units[0]?.kind)}${productArt(main)}</div>
  </section>`;
}

function windowCard(e: CalendarEvent): Html {
  const now = timing(e);
  const row = (name: string, at: string | null | undefined, day: string) => html`<div><dt>${name}</dt><dd>
    ${at && e.time_zone
      ? html`<b>${formatIn(at, ISRAEL)}</b> <small>${t("launch.time.israel")}</small><span class="block muted">${formatIn(at, e.time_zone)} <small>${t("launch.time.shop")}</small></span>`
      : html`<b>${formatDate(day)}</b><span class="block muted small-text">${t("launch.hour.none")}</span>`}</dd></div>`;
  return html`<li class="window card window-${now.phase}">
    <div class="card-body">
      <p class="tags"><span class="phase phase-${now.phase}">${t(`launch.phase.${now.phase}`)}</span><span class="key key-${e.kind}">${t(`event.${e.kind}`)}</span>${seal(e.status)}</p>
      <h3 class="card-title">${tr(e.title)}</h3>
      ${now.next && html`<div class="window-clock"><p class="muted">${t(`launch.${now.next}.in`)}</p>${now.at ? clock(now.at) : dayCount(daysTo(now.day!))}</div>`}
      <dl class="facts">${e.kind !== "deadline" && row(t("launch.opens"), e.opens_at, e.start)}${row(t("launch.closes"), e.closes_at, e.end ?? e.start)}</dl>
      ${e.note && html`<p class="note">${tr(e.note)}</p>`}
      <div class="card-foot"><button type="button" class="small" data-remind="${e.id}">${icon("bell")}${t("launch.remind")}</button>${sourceLink(e.source)}</div>
    </div>
  </li>`;
}

function storeCard({ supplier: s, offers }: Entry): Html {
  const zone = clockOf(s.country);
  const account = accountOf(s.id);
  const promise = s.terms.find((x) => x.topic === "allocation");
  return html`<li class="entrant card">
    <div class="card-body">
      <div class="card-store"><div><h3 class="card-title"><a href="#/suppliers?id=${s.id}">${s.name}</a></h3><p class="muted">${flag(s.country)} ${place(s)}</p></div>${trustLink(s)}</div>
      <p class="tags">${supplierStatus(s.status)}${zone && html`<span class="tag">${icon("clock")}<span data-clock="${zone}">${t("launch.clock", { time: clockIn(zone) })}</span></span>`}${account && account.to_buy !== "unknown" && html`<span class="tag">${icon("card")}${t(account.to_buy === "optional" ? "launch.guest" : "accounts.buy.required")}</span>`}</p>
      <ul class="entrant-offers">${offers.map((o) => html`<li>${outside(o.url, offerName(productById.get(o.product)!, o.unit, o), "lead-name")}<b>${o.price ? showPrice(o.price) : t("price.none")}</b>
        <span class="tags">${state(o.state)}<span class="tag">${o.max_per_customer === null ? t("launch.limit.none") : t("offer.max", { n: o.max_per_customer })}</span>${allocationTag(allocationFor(o))}</span>${purchaseLine(o)}</li>`)}</ul>
      ${promise && html`<p class="fine">${own(promise)} ${sourceLink(promise)}</p>`}
      ${s.risks[0] && html`<p class="warn clamp">${icon("question")}<span>${own(s.risks[0])}</span></p>`}
      <div class="card-foot"><button type="button" class="small" data-prepare="${s.id}" aria-pressed="${String(isChosen(s.id))}">${icon(isChosen(s.id) ? "check" : "plus")}${t(isChosen(s.id) ? "launch.prepared" : "launch.prepare")}</button>
        ${account?.register_url && outside(account.register_url, html`${icon("link")}${t("accounts.register")}`, "button small")}</div>
    </div>
  </li>`;
}

const FIX: Record<CheckId, (r: Release) => string> = {
  msrp: () => "#/prices?tab=msrp", watch: (r) => `#/products?id=${r.products[0]!.id}`, budget: () => "", push: () => "#/alerts?tab=channels", store: () => "",
};
/** Ticked by the site when it can see the answer, with the way to do it when it is not done. */
const seen = (done: boolean, name: string, extra?: Html | null | false): Html => html`<li class="step ${done && "step-done"}">${icon(done ? "check" : "question")}<div><b>${name}</b><span class="sr">: ${t(done ? "yes" : "no")}</span>${extra}</div></li>`;
const ticked = (done: boolean, name: string, data: string): Html => html`<li class="step ${done && "step-done"}"><label class="check"><input type="checkbox" data-tick="${data}" ${done && "checked"} />${name}</label></li>`;

function checklist(release: Release): Html {
  const ready = readiness(release, push);
  const mine = myStores(release);
  return html`<div id="launch-check">${section(t("launch.check"), html`<p class="muted">${t("launch.check.lead")}</p>
    <div class="ready-grid">
      <div class="ready-card"><h3>${t("launch.check.general")}</h3><ul>${CHECKS.map((id) =>
        id === "budget"
          ? ticked(ready.budget, t("launch.do.budget"), "budget")
          : seen(ready[id], t(`launch.do.${id}`), !ready[id] && html`${id === "msrp" && html`<p class="fine">${t("launch.do.msrp.why")}</p>`}${FIX[id](release) && html`<a href="${FIX[id](release)}">${t(id === "msrp" ? "msrp.tab" : "launch.step.fix")}</a>`}`),
      )}</ul></div>
      ${mine.map((s: Supplier) => {
        const steps = stepsOf(s.id);
        const account = accountOf(s.id);
        return html`<div class="ready-card"><div class="ready-head"><h3><a href="#/suppliers?id=${s.id}">${s.name}</a></h3>${isChosen(s.id) && html`<button type="button" class="icon-only small" data-prepare="${s.id}" aria-label="${t("launch.my.remove", { name: s.name })}" title="${t("launch.my.remove", { name: s.name })}">${icon("cross")}</button>`}</div>
          <span class="meter" aria-hidden="true"><i style="width:${Math.round((100 * (steps.length + Number(isRated(s.id)))) / (STORE_STEPS.length + 1))}%"></i></span>
          <ul>${seen(isRated(s.id), t("launch.step.rated"), html`<a href="#/suppliers?report=${s.id}">${t("cred.report")}</a>`)}${STORE_STEPS.map((step) => ticked(steps.includes(step), t(`launch.step.${step}`), `${s.id}:${step}`))}</ul>
          ${account?.to_buy === "optional" && html`<p class="fine">${t("launch.guest")}</p>`}</div>`;
      })}
      ${!mine.length && html`<p class="quiet">${t("launch.my.none")}</p>`}
    </div>`)}</div>`;
}

function goals(release: Release): Html {
  const ids = release.products.map((p) => p.id);
  const wanted = targets().filter((x) => ids.includes(x.product));
  const orders = deals.filter((d) => ids.includes(d.product) && d.stage !== "delivered");
  if (!wanted.length && !orders.length) return html`<p class="quiet">${t("launch.targets.none")}</p>`;
  return html`${wanted.length > 0 && html`<ul class="plain">${wanted.map((x) => html`<li>${offerName(productById.get(x.product)!, x.unit)} <b>${formatPrice(x.price)}</b></li>`)}</ul>`}
    ${orders.length > 0 && html`<h3>${t("launch.targets.deals")}</h3><ul class="plain">${orders.map((d) => {
      const { due } = balance(d);
      return html`<li><a href="#/crm?id=${d.id}">${d.supplierName}</a>, ${offerName(productById.get(d.product)!, d.unit)}. ${t("launch.targets.asked")}: ${d.quantity === null ? t("unknown") : formatNumber(d.quantity)}. ${t("launch.targets.allocated")}: ${d.allocated === null ? t("unknown") : formatNumber(d.allocated)}${due !== null && html`. ${t("crm.due")}: <b>${formatMoney(due, d.currency)}</b>`}</li>`;
    })}</ul>`}`;
}

/** Only offers that passed the ranking's own checks. The rest are listed with the stores. */
function best(release: Release): Html {
  const ids = release.products.map((p) => p.id);
  const items = (research.opportunities?.items ?? [])
    .filter((i) => ids.includes(i.product) && i.tier !== "expired" && i.tier !== "needs_verification")
    .toSorted((a, b) => Number(isHot(b)) - Number(isHot(a)) || englishFirst(productById.get(a.product), productById.get(b.product)) || passedCount(b) - passedCount(a) || b.score - a.score)
    .slice(0, 4);
  return items.length ? html`<ul class="opportunities">${items.map((i) => opportunityCard(i))}</ul>` : html`<p class="quiet">${t("launch.offers.none")}</p>`;
}

/** The two languages come out on days of their own, so neither one's dates stand in for the other's. */
const timelines = (): Html => html`<p class="muted">${t("timeline.lead")}</p><div class="timelines">${(["en", "ja"] as const).map((l) => {
  const all = ahead(l);
  return html`<div><h3>${language(l)}</h3>${all.length ? html`<ol class="timeline-dates">${all.map((e) => html`<li><time datetime="${e.start}">${formatDate(e.start)}${e.end && e.end !== e.start && html`<small class="block muted">${formatDate(e.end)}</small>`}</time><div><b>${tr(e.title)}</b><p class="tags"><span class="key key-${e.kind}">${t(`event.${e.kind}`)}</span>${seal(e.status)}${sourceLink(e.source)}</p></div></li>`)}</ol>` : html`<p class="quiet">${t("timeline.none")}</p>`}</div>`;
})}</div>`;

export const launchView: View = {
  render(params) {
    const release = chosenRelease(params);
    if (!release) return html`${header(t("nav.launch"), t("launch.lead"))}${empty(t("calendar.none"), { text: t("nav.calendar"), hash: "#/calendar" }, "clock")}`;
    const windows = windowsOf(release.event);
    const stores = entrants(release);
    const ids = release.products.map((p) => p.id);
    const rows = newsSince("7").filter((n) => n.product !== null && ids.includes(n.product)).map(newsRow).filter((r) => r !== null).slice(0, SHOWN);
    return html`
      ${header(t("nav.launch"), t("launch.lead"))}
      ${tabs(t("launch.releases"), releases().map((r) => ({ text: `${r.products[0]!.code ?? tr(r.event.title)}, ${languageName(r.event.language)}`, hash: link("launch", params, { release: r.event.id }), on: r === release || r.event.id === release.event.id })))}
      ${hero(release)}
      ${section(t("launch.windows"), html`<p class="muted">${t("launch.windows.lead")}</p>${windows.length ? html`<ul class="windows">${windows.map(windowCard)}</ul>` : html`<p class="quiet">${t("launch.windows.none")}</p>`}`, { text: t("nav.calendar"), hash: "#/calendar?view=list" }, "open-block")}
      ${section(t("timeline.title"), timelines(), { text: t("nav.calendar"), hash: "#/calendar" }, "open-block")}
      ${checklist(release)}
      ${section(t("launch.stores"), stores.length
        ? html`<p class="muted">${t("launch.stores.lead")}</p><ul class="entrants">${stores.slice(0, SHOWN).map(storeCard)}</ul>${stores.length > SHOWN && html`<details><summary>${tn("launch.stores.more", stores.length - SHOWN)}</summary><ul class="entrants">${stores.slice(SHOWN).map(storeCard)}</ul></details>`}`
        : html`<p class="quiet">${t("launch.stores.none")}</p>`, { text: t("launch.stores.all"), hash: `#/hunter?product=${ids[0]}` }, "open-block")}
      ${section(t("launch.offers"), best(release), { text: t("hot.all"), hash: "#/opportunities" }, "open-block")}
      <div class="split">
        ${section(t("launch.news"), rows.length ? html`<ul class="changes">${rows}</ul>` : html`<p class="quiet">${t("launch.news.none")}</p>`, { text: t("command.changes.all"), hash: `#/changes?since=7&product=${ids[0]}` })}
        <div>
          ${section(t("launch.targets"), goals(release), { text: t("hot.targets"), hash: "#/opportunities?view=rules" })}
          ${section(t("launch.monitoring"), html`<p class="live-line ${live.trusted ? "live-ok" : "live-bad"}">${liveSummary()}</p><p class="fine">${t("launch.monitoring.note")}</p>`, { text: t("nav.agents"), hash: "#/agents" })}
        </div>
      </div>`;
  },
  mount(root) {
    void pushState().then((s) => {
      if ((s === "on") === push || !root.isConnected) return;
      push = s === "on";
      rerender();
    });
    const day = today();
    const beat = setInterval(() => {
      if (!root.isConnected) return clearInterval(beat);
      if (document.hidden) return;
      for (const box of root.querySelectorAll<HTMLElement>("[data-until]")) {
        const parts = left(box.dataset.until!);
        box.querySelectorAll("b").forEach((b, i) => (b.textContent = String(parts[i]).padStart(2, "0")));
        if (parts.every((n) => n === 0)) return rerender(); // The window has just opened or closed.
      }
      for (const box of root.querySelectorAll<HTMLElement>("[data-clock]")) box.textContent = t("launch.clock", { time: clockIn(box.dataset.clock!) });
      if (today() !== day) rerender();
    }, 1000);
    const release = chosenRelease(current());
    if (!release) return;
    root.addEventListener("change", (event) => {
      const box = event.target as HTMLInputElement;
      if (!box.dataset.tick) return;
      const [store, step] = box.dataset.tick.split(":");
      kept(step ? setStep(store!, step as StoreStep, box.checked) : setBudget(release.event.id, box.checked));
      again(`[data-tick="${box.dataset.tick}"]`);
    });
    root.addEventListener("click", (event) => {
      const target = (event.target as Element).closest<HTMLElement>("[data-prepare],[data-remind],[data-to]");
      if (!target) return;
      if (target.dataset.to) {
        event.preventDefault();
        root.querySelector(`#${target.dataset.to}`)!.scrollIntoView();
      } else if (target.dataset.remind) {
        const e = windowsOf(release.event).find((x) => x.id === target.dataset.remind)!;
        const { next } = timing(e);
        download(`${e.id}.ics`, "text/calendar", reminder(e, `${tr(e.title)}${next ? `: ${t(`launch.${next}`)}` : ""}`, [e.note && tr(e.note), e.source.url].filter(Boolean).join("\n")));
      } else {
        const id = target.dataset.prepare!;
        kept(chooseStore(id, !isChosen(id)));
        again(`.entrant [data-prepare="${id}"]`);
      }
    });
  },
};

/** Draws the page again where the reader was, with the focus on the same control. */
function again(selector: string): void {
  const y = scrollY;
  rerender();
  setTimeout(() => {
    document.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
    scrollTo(0, y);
  }, 60);
}
