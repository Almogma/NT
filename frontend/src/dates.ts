import { locale, t } from "./i18n";

const DAY = 86_400_000;

/** Calendar dates are plain YYYY-MM-DD strings, compared in UTC to avoid time zone drift. */
const utc = (iso: string): number => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);

export const daysBetween = (from: string, to: string): number => Math.round((utc(to) - utc(from)) / DAY);

export const addDays = (iso: string, days: number): string =>
  new Date(utc(iso) + days * DAY).toISOString().slice(0, 10);

/** Today where the user is, not in UTC. */
export function today(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const formats = new Map<string, Intl.DateTimeFormat>();
function format(value: number | Date, options: Intl.DateTimeFormatOptions): string {
  const key = locale() + JSON.stringify(options);
  if (!formats.has(key)) formats.set(key, new Intl.DateTimeFormat(locale(), options));
  return formats.get(key)!.format(value);
}

export const formatDate = (iso: string): string =>
  format(utc(iso), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
export const formatShortDate = (iso: string): string =>
  format(utc(iso), { day: "numeric", month: "short", timeZone: "UTC" });
export const formatMonth = (iso: string, month: "long" | "short" = "long"): string =>
  format(utc(iso), month === "long" ? { month, year: "numeric", timeZone: "UTC" } : { month, timeZone: "UTC" });
export const formatWeekday = (iso: string): string => format(utc(iso), { weekday: "short", timeZone: "UTC" });
/** A moment, in the reader's own time zone. */
export const formatStamp = (iso: string): string =>
  format(new Date(iso), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function formatRange(start: string, end: string | null): string {
  return end ? t("date.range", { from: formatShortDate(start), to: formatDate(end) }) : formatDate(start);
}

/** "today", "tomorrow", "in 5 days", "5 days ago". */
export function relativeDays(from: string, to: string): string {
  const days = daysBetween(from, to);
  const numeric = Math.abs(days) > 1 ? "always" : "auto";
  return new Intl.RelativeTimeFormat(locale(), { numeric }).format(days, "day");
}

/** "3 hours ago", for how old a reading is. */
export function ago(iso: string, now = Date.now()): string {
  const minutes = Math.round((Date.parse(iso) - now) / 60_000);
  const relative = new Intl.RelativeTimeFormat(locale(), { numeric: "auto" });
  if (Math.abs(minutes) < 60) return relative.format(Math.min(minutes, 0), "minute");
  if (Math.abs(minutes) < 48 * 60) return relative.format(Math.round(minutes / 60), "hour");
  return relative.format(Math.round(minutes / 1440), "day");
}
