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

const long = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const short = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const stamp = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

export const formatDate = (iso: string): string => long.format(utc(iso));
export const formatShortDate = (iso: string): string => short.format(utc(iso));
export const formatStamp = (iso: string): string => stamp.format(new Date(iso));

export function formatRange(start: string, end: string | null): string {
  return end ? `${formatShortDate(start)} to ${formatDate(end)}` : formatDate(start);
}

export function relativeDays(from: string, to: string): string {
  const days = daysBetween(from, to);
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  return days > 0 ? `in ${days} days` : `${-days} days ago`;
}
