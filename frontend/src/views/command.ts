import { events, lastChecked, offers, type CalendarEvent } from "../data";
import { daysBetween, formatDate, formatRange, formatShortDate, formatStamp, relativeDays, today } from "../dates";
import { href, html, type Html } from "../html";
import { countryName, flag, kindName, language, seal } from "../labels";
import { live } from "../live";
import { formatMoney, formatPrice, rates } from "../money";
import { displayCurrency, openLeads } from "../offers";
import type { View } from "../view";
import { liveSummary } from "./feed";

const launch = events.find((e) => e.id === "launch-en")!;
const limitedSet = events.find((e) => e.id === "limited-en")!;
const launchJa = events.find((e) => e.id === "launch-ja")!;

function road(now: string): Html {
  const ahead = events.filter((e) => (e.end ?? e.start) >= now);
  const last = events.at(-1)!.start;
  const span = Math.max(daysBetween(now, last), 1);
  const at = (date: string) => (Math.max(daysBetween(now, date), 0) / span) * 100;

  const months: Html[] = [];
  for (let d = new Date(`${now.slice(0, 7)}-01T00:00:00Z`); ; ) {
    d.setUTCMonth(d.getUTCMonth() + 1);
    const iso = d.toISOString().slice(0, 10);
    if (iso > last) break;
    months.push(
      html`<li style="left:${at(iso)}%">${d.toLocaleString("en", { month: "short", timeZone: "UTC" })}</li>`,
    );
  }
  const mark = (e: CalendarEvent) =>
    html`<li
      class="mark mark-${e.kind} mark-${e.language}"
      style="left:${at(e.start)}%;width:${e.end ? at(e.end) - at(e.start) : 0}%"
    >
      <span class="sr">${languageLabel(e)} ${e.title}, ${formatRange(e.start, e.end)}</span>
    </li>`;
  const milestone = (e: CalendarEvent, label: string) =>
    html`<div class="milestone" style="left:${at(e.start)}%"><b>${label}</b> ${formatShortDate(e.start)}</div>`;

  return html`<div class="road" aria-label="Dates between today and the last announced release" role="group">
    <div class="milestones" aria-hidden="true">
      <div class="milestone start" style="left:0"><b>Today</b> ${formatShortDate(now)}</div>
      ${now < limitedSet.start && milestone(limitedSet, "Limited set")}
      ${now < launch.start && milestone(launch, "Launch")}
    </div>
    <ul class="track">
      ${ahead.map(mark)}
    </ul>
    <ol class="months" aria-hidden="true">
      ${months}
    </ol>
    <p class="legend">
      <span class="key key-release">Release</span><span class="key key-sale">Sale window</span
      ><span class="key key-event">Demo event</span><span class="key key-deadline">Deadline</span>
    </p>
  </div>`;
}

const languageLabel = (e: CalendarEvent) => (e.language === "en" ? "English:" : "Japanese:");

function countdown(now: string): Html {
  const days = daysBetween(now, launch.start);
  if (days < 0) return html`<p class="count"><strong>Out now</strong><span>since ${formatDate(launch.start)}</span></p>`;
  return html`<p class="count">
    <strong>${days}</strong>
    <span>days to the English launch on ${formatDate(launch.start)}. Japan follows on ${formatDate(launchJa.start)}.</span>
  </p>`;
}

export const command: View = {
  title: "Command Center",
  render() {
    const now = today();
    const next = events.filter((e) => (e.end ?? e.start) >= now).slice(0, 5);
    const leads = openLeads(offers).slice(0, 6);
    const currency = displayCurrency();

    return html`
      <section class="launch">
        <h1 tabindex="-1" class="sr">Command Center</h1>
        ${countdown(now)} ${road(now)}
      </section>

      <div class="split">
        <section>
          <div class="section-head">
            <h2>Open pre-orders</h2>
            <a href="#/prices">Compare all prices</a>
          </div>
          <ul class="leads">
            ${leads.map(
              ({ offer, product, supplier, converted }) => html`<li>
                <div class="lead-main">
                  <p><a class="lead-name" href="${href(offer.url)}" target="_blank" rel="noopener noreferrer"
                    >${product.code ?? product.name} ${kindName(offer.unit).toLowerCase()}</a
                  >
                  ${language(product.language)}</p>
                  <p>
                    ${flag(supplier.country)}
                    <a href="#/suppliers?id=${supplier.id}">${supplier.name}</a>, ${countryName(supplier.country)}
                    ${offer.quantity !== null && html`<span class="qty">${offer.quantity} listed</span>`}
                  </p>
                  ${offer.note && html`<p class="note">${offer.note}</p>`}
                  ${supplier.risks[0] && html`<p class="warn">${supplier.risks[0].text}</p>`}
                </div>
                <div class="lead-price">
                  <strong>${offer.price ? formatPrice(offer.price) : "No price"}</strong>
                  ${converted !== null &&
                  offer.price?.currency !== currency &&
                  html`<span>about ${formatMoney(converted, currency)}</span>`}
                  <span>checked ${formatStamp(offer.checked_at)}</span>
                </div>
              </li>`,
            )}
          </ul>
          <p class="fine">
            Prices are what each shop showed when it was checked. No shop here has been vetted, and none has confirmed
            shipping to Israel.
            ${!rates() && html`Exchange rates are not loaded, so leads are not sorted by converted price.`}
          </p>
        </section>

        <section>
          <div class="section-head">
            <h2>Next dates</h2>
            <a href="#/calendar">Full calendar</a>
          </div>
          <ol class="next">
            ${next.map(
              (e) => html`<li>
                <time datetime="${e.start}">${e.start < now ? "now" : relativeDays(now, e.start)}</time>
                <div>
                  <b>${e.title}</b>
                  <p>${formatRange(e.start, e.end)} ${language(e.language)} ${seal(e.status)}</p>
                </div>
              </li>`,
            )}
          </ol>
          <div class="live-state">
            <h2>Monitoring</h2>
            ${live.connected
              ? html`<p>${liveSummary()} <a href="#/sources">Source health</a></p>
                  ${live.feed.length > 0 &&
                  html`<ul class="latest">${live.feed.slice(0, 3).map((i) => html`<li>${i.title} <time>${formatStamp(i.discovered_at)}</time></li>`)}</ul>`}
                  <p><a href="#/feed">Open the live feed</a></p>`
              : html`<p>
                  This copy of the site is not monitored live. It shows research last checked on
                  ${formatStamp(lastChecked)}, so confirm a price on the shop's page before you act.
                  <a href="#/sources">See what can be monitored</a>
                </p>`}
          </div>
        </section>
      </div>
    `;
  },
};

