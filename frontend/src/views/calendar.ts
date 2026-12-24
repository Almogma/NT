import { EDITIONS } from "../data";
import { agenda, type Dated, type DateKind } from "../agenda";
import { addDays, formatMonth, formatRange, formatShortDate, formatWeekday, relativeDays, today } from "../dates";
import { html, type Html } from "../html";
import { t } from "../i18n";
import { icon } from "../icons";
import { language, languageName, seal } from "../labels";
import { download, empty, header, link, params as current, select, sourceLink, tabs, type View } from "../view";

const KINDS: DateKind[] = ["release", "sale", "deadline", "event", "reminder"];

function monthGrid(month: string, shown: Dated[], now: string): Html {
  const first = `${month}-01`;
  const start = addDays(first, -new Date(`${first}T00:00:00Z`).getUTCDay()); // Weeks start on Sunday, as in Israel.
  const cells: Html[] = [];
  for (let day = start, i = 0; i % 7 !== 0 || day.slice(0, 7) <= month; day = addDays(day, 1), i++) {
    const inMonth = day.slice(0, 7) === month;
    const here = inMonth ? shown.filter((e) => e.start <= day && (e.end ?? e.start) >= day) : [];
    cells.push(html`<li class="${!inMonth && "outside"} ${day === now && "now"}">
      ${inMonth && html`<span>${Number(day.slice(8))}</span>`}
      ${here.map((e) => html`<a class="chip chip-${e.kind}" href="#e-${e.id}" data-jump="${e.id}" title="${e.title}">${day === e.start || day.endsWith("-01") ? e.title : html`<span class="sr">${t("calendar.continued", { title: e.title })}</span>`}</a>`)}
    </li>`);
  }
  return html`<div class="month">
    <ol class="weekdays" aria-hidden="true">${[0, 1, 2, 3, 4, 5, 6].map((d) => html`<li>${formatWeekday(addDays("2026-12-20", d))}</li>`)}</ol>
    <ol class="days">${cells}</ol>
  </div>`;
}

const row = (e: Dated, now: string): Html => html`<li id="e-${e.id}" class="date-card chip-${e.kind} ${(e.end ?? e.start) < now && "past"}">
  <time class="date-tile" datetime="${e.start}" aria-hidden="true"><b>${Number(e.start.slice(8))}</b>${formatMonth(e.start, "short")}</time>
  <div>
    <p class="date-when"><time datetime="${e.start}">${formatRange(e.start, e.end)}</time> <span class="countdown">${icon("clock")}${relativeDays(now, e.start)}</span></p>
    <h3 class="card-title">${e.hash ? html`<a href="${e.hash}">${e.title}</a>` : e.title}</h3>
    <p class="tags"><span class="key key-${e.kind}">${t(`event.${e.kind}`)}</span> <span class="tag">${t("calendar.origin")}: ${t(`calendar.origin.${e.origin}`)}</span> ${e.language && language(e.language)} ${e.status && seal(e.status)}</p>
    ${e.note && html`<p class="note">${e.note}</p>`}
    ${e.source && sourceLink(e.source)}
  </div>
</li>`;

/** English and Japanese side by side along one line of months, the way the two releases run. */
function timeline(shown: Dated[], now: string): Html {
  const months = [...Map.groupBy(shown.filter((e) => (e.end ?? e.start) >= now), (e) => (e.start < now ? now : e.start).slice(0, 7))];
  const lanes = ["en", "ja", null] as const;
  return html`<ol class="lanes">
    <li class="lane-head" aria-hidden="true"><span></span>${lanes.map((l) => html`<b>${l ? languageName(l) : t("calendar.origin.personal")}</b>`)}</li>
    ${months.map(([month, group]) => html`<li><h2>${formatMonth(`${month}-01`)}</h2>${lanes.map((lane) => html`<div>${group.filter((e) => e.language === lane).map((e) => html`<a class="lane-item chip-${e.kind}" href="${link("calendar", current(), { view: "list" })}" data-jump="${e.id}"><time>${formatShortDate(e.start)}</time>${e.title}</a>`)}</div>`)}</li>`)}
  </ol>`;
}

const icsDate = (iso: string): string => iso.replaceAll("-", "");

/** All-day events. The end date in this format is the day after the last one. */
function toIcs(list: Dated[]): string {
  const text = (s: string) => s.replace(/[\\;,]/g, "\\$&").replaceAll("\n", "\\n");
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, "");
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//TCG MA//EN",
    ...list.flatMap((e) => [
      "BEGIN:VEVENT", `UID:${e.id}@nt-command-center`, `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${icsDate(e.start)}`, `DTEND;VALUE=DATE:${icsDate(addDays(e.end ?? e.start, 1))}`,
      `SUMMARY:${text(e.language ? `${e.title} (${languageName(e.language)})` : e.title)}`,
      `DESCRIPTION:${text([e.note, e.source?.url].filter(Boolean).join("\n"))}`,
      "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-P2D", `DESCRIPTION:${text(e.title)}`, "END:VALARM", "END:VEVENT",
    ]),
    "END:VCALENDAR", "",
  ].join("\r\n");
}

function matching(params: URLSearchParams): Dated[] {
  const [lang, kind, origin] = ["language", "kind", "origin"].map((k) => params.get(k));
  return agenda().filter((e) => (!lang || e.language === lang || e.origin === "personal") && (!kind || e.kind === kind) && (!origin || e.origin === origin));
}

export const calendarView: View = {
  render(params) {
    const now = today();
    const shown = matching(params);
    const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(params.get("month") ?? "") ? params.get("month")! : now.slice(0, 7);
    const view = params.get("view") ?? "";
    const step = (by: number) => link("calendar", params, { month: addDays(`${month}-15`, by * 30).slice(0, 7) });
    const tab = (value: string, text: string) => ({ text, hash: link("calendar", params, { view: value }), on: view === value });
    const all: [string, string] = ["", t("filter.all")];
    return html`
      ${header(t("nav.calendar"), t("calendar.lead"), html`<button type="button" data-ics>${t("calendar.export")}</button>`)}
      ${tabs(t("calendar.tabs"), [tab("", t("calendar.tab.month")), tab("list", t("calendar.tab.list")), tab("timeline", t("calendar.tab.timeline"))])}
      <form class="filters" data-filters>
        <input type="hidden" name="month" value="${params.get("month")}" /><input type="hidden" name="view" value="${view}" />
        ${select(t("filter.language"), "language", [all, ...EDITIONS.map((l): [string, string] => [l, languageName(l)])], params)}
        ${select(t("filter.type"), "kind", [all, ...KINDS.map((k): [string, string] => [k, t(`event.${k}`)])], params)}
        ${select(t("calendar.origin"), "origin", [all, ...(["official", "retailer", "personal"] as const).map((o): [string, string] => [o, t(`calendar.origin.${o}`)])], params)}
      </form>
      ${view === "" && html`<div class="month-nav">
          <a class="button icon-only" href="${step(-1)}" aria-label="${t("calendar.previous")}"><span class="arrow back-arrow"></span></a>
          <h2>${formatMonth(`${month}-01`)}</h2>
          <a class="button icon-only" href="${step(1)}" aria-label="${t("calendar.next")}"><span class="arrow"></span></a>
          ${month !== now.slice(0, 7) && html`<a href="${link("calendar", params, { month: "" })}">${t("calendar.today")}</a>`}
        </div>
        ${monthGrid(month, shown, now)}
        <h2>${t("calendar.all")}</h2>`}
      ${!shown.length
        ? empty(t("calendar.none"), { text: t("do.clear.filters"), hash: "#/calendar" }, "clock")
        : view === "timeline"
          ? timeline(shown, now)
          : html`<ol class="agenda">${shown.map((e) => row(e, now))}</ol>`}
    `;
  },
  mount(root) {
    const jump = (id: string) => {
      const target = root.querySelector(`#e-${CSS.escape(id)}`);
      target?.scrollIntoView({ block: "center" });
      target?.classList.add("found");
    };
    const wanted = current().get("id");
    if (wanted) setTimeout(() => jump(wanted));
    root.addEventListener("click", (event) => {
      const target = (event.target as Element).closest<HTMLElement>("[data-jump],[data-ics]");
      if (!target) return;
      if (target.dataset.jump) {
        event.preventDefault();
        if (root.querySelector(".agenda")) jump(target.dataset.jump);
        else location.hash = link("calendar", current(), { view: "list", id: target.dataset.jump });
      } else {
        download("nt-calendar.ics", "text/calendar", toIcs(matching(current())));
      }
    });
  },
};
