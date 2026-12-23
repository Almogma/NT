import { events, type CalendarEvent } from "../data";
import { addDays, formatRange, relativeDays, today } from "../dates";
import { html, type Html } from "../html";
import { language, seal } from "../labels";
import { download, header, options, sourceLink, type View } from "../view";

const KINDS: Record<CalendarEvent["kind"], string> = {
  release: "Release",
  sale: "Sale window",
  deadline: "Deadline",
  event: "Demo event",
};

const monthTitle = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleString("en", { month: "long", year: "numeric", timeZone: "UTC" });

function monthGrid(month: string, shown: CalendarEvent[], now: string): Html {
  const first = `${month}-01`;
  const start = addDays(first, -new Date(`${first}T00:00:00Z`).getUTCDay()); // Weeks start on Sunday, as in Israel.
  const cells: Html[] = [];
  for (let day = start, i = 0; i % 7 !== 0 || day.slice(0, 7) <= month; day = addDays(day, 1), i++) {
    const inMonth = day.slice(0, 7) === month;
    const here = inMonth ? shown.filter((e) => e.start <= day && (e.end ?? e.start) >= day) : [];
    cells.push(html`<li class="${!inMonth && "outside"} ${day === now && "now"}">
      ${inMonth && html`<span>${Number(day.slice(8))}</span>`}
      ${here.map((e) => html`<a class="chip chip-${e.kind}" href="#e-${e.id}" data-jump="${e.id}" title="${e.title}">${day === e.start || day.endsWith("-01") ? e.title : html`<span class="sr">${e.title}, continued</span>`}</a>`)}
    </li>`);
  }
  return html`<div class="month">
    <ol class="weekdays" aria-hidden="true">${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => html`<li>${d}</li>`)}</ol>
    <ol class="days">${cells}</ol>
  </div>`;
}

function icsDate(iso: string): string {
  return iso.replaceAll("-", "");
}

/** All-day events. The end date in this format is the day after the last one. */
function toIcs(list: CalendarEvent[]): string {
  const text = (s: string) => s.replace(/[\\;,]/g, "\\$&").replaceAll("\n", "\\n");
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, "");
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//NT Command Center//EN",
    ...list.flatMap((e) => [
      "BEGIN:VEVENT", `UID:${e.id}@nt-command-center`, `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${icsDate(e.start)}`, `DTEND;VALUE=DATE:${icsDate(addDays(e.end ?? e.start, 1))}`,
      `SUMMARY:${text(`${e.title} (${e.language === "en" ? "English" : "Japanese"})`)}`,
      `DESCRIPTION:${text([e.note, e.source.url].filter(Boolean).join("\n"))}`,
      "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-P2D", `DESCRIPTION:${text(e.title)}`, "END:VALARM", "END:VEVENT",
    ]),
    "END:VCALENDAR", "",
  ].join("\r\n");
}

function matching(params: URLSearchParams): CalendarEvent[] {
  const lang = params.get("language");
  const kind = params.get("kind");
  return events.filter((e) => (!lang || e.language === lang) && (!kind || e.kind === kind));
}

export const calendarView: View = {
  title: "Calendar",
  render(params) {
    const now = today();
    const shown = matching(params);
    const month = /^\d{4}-\d{2}$/.test(params.get("month") ?? "") ? params.get("month")! : now.slice(0, 7);
    const step = (by: number) => {
      const next = new URLSearchParams(params);
      next.set("month", addDays(`${month}-15`, by * 30).slice(0, 7));
      return `#/calendar?${next}`;
    };
    return html`
      ${header("Calendar", "Releases, sale windows, demo events and deadlines, each with the page it came from.")}
      <form class="filters" data-filters>
        <input type="hidden" name="month" value="${month}" />
        <label>Language <select name="language">${options([["", "All"], ["en", "English"], ["ja", "Japanese"]], params.get("language") ?? "")}</select></label>
        <label>Type <select name="kind">${options([["", "All"], ...Object.entries(KINDS)], params.get("kind") ?? "")}</select></label>
        <button type="button" data-ics>Add to my calendar</button>
      </form>
      <div class="month-nav">
        <a href="${step(-1)}" aria-label="Previous month">‹</a>
        <h2>${monthTitle(month)}</h2>
        <a href="${step(1)}" aria-label="Next month">›</a>
      </div>
      ${monthGrid(month, shown, now)}
      <h2>All dates</h2>
      ${shown.length
        ? html`<ol class="agenda">
            ${shown.map(
              (e) => html`<li id="e-${e.id}" class="${(e.end ?? e.start) < now && "past"}">
                <time datetime="${e.start}">${formatRange(e.start, e.end)}<small>${relativeDays(now, e.start)}</small></time>
                <div>
                  <b>${e.title}</b>
                  <p class="tags"><span class="key key-${e.kind}">${KINDS[e.kind]}</span> ${language(e.language)} ${seal(e.status)}</p>
                  ${e.note && html`<p class="note">${e.note}</p>`}
                  ${sourceLink(e.source)}
                </div>
              </li>`,
            )}
          </ol>`
        : html`<p class="empty">No date matches. Clear a filter to see more.</p>`}
    `;
  },
  mount(root) {
    root.addEventListener("click", (event) => {
      const target = (event.target as Element).closest<HTMLElement>("[data-jump],[data-ics]");
      if (!target) return;
      if (target.dataset.jump) {
        event.preventDefault();
        root.querySelector(`#e-${target.dataset.jump}`)?.scrollIntoView({ block: "center" });
      } else {
        const params = new URLSearchParams(location.hash.split("?")[1]);
        download("nt-calendar.ics", "text/calendar", toIcs(matching(params)));
      }
    });
  },
};
