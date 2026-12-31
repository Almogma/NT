/** Notices from outside that the monitoring stopped, and says each stop and each return once. */
import { renderEvent } from "./render";
import { refused, send, type Sender } from "./deliver";
import type { Settings } from "./settings";
import type { Health, Words } from "./types";
import { Voice } from "./words";

const MINUTE = 60_000;
/** A whole pass keeps short ones waiting for up to 15 minutes, so a shorter time would be a false alarm. */
const SILENT = 30 * MINUTE;
/** What two sound clocks may differ by. */
const AHEAD = 10 * MINUTE;

/** What came of asking GitHub to start a workflow: its answer, or why nobody asked. 0 is no answer. */
export type Asked = "no key" | number;

export interface Seen {
  stopped: boolean;
  /** What is told once Telegram took it, and what is remembered from then on. */
  news: { title: (asked: Asked, at: (iso: string) => string, he: boolean) => string; at: string; set?: [key: string, value: string][]; drop?: string[] }[];
}

const restarted = (asked: Asked, he: boolean): string => {
  if (asked === "no key") return he ? "אין לבוט מפתח של GitHub, ולכן אי אפשר להפעיל מכאן מחדש." : "The bot has no key for GitHub, so it cannot be started again from here.";
  if (asked >= 200 && asked < 300) return he ? "ביקשתי מ-GitHub להפעיל מחדש." : "I asked GitHub to start it again.";
  if (asked === 401 || asked === 403) return he ? `GitHub דחה את הבקשה להפעיל מחדש (${asked}). ייתכן שהמפתח פג, ואז צריך מפתח חדש ב-Cloudflare בשם GITHUB_TOKEN.` : `GitHub refused to start it again (${asked}). The key may have ended, and then a new one is needed in Cloudflare as GITHUB_TOKEN.`;
  return he ? `לא הצלחתי להפעיל מחדש (${asked ? `GitHub ענה ${asked}` : "GitHub לא ענה"}). אנסה שוב.` : `It could not be started again (${asked ? `GitHub answered ${asked}` : "GitHub did not answer"}). I will try again.`;
};

/** Reads health.json against the Worker's own clock. Only the first time that the file is missing is written at once. */
export async function look({ store }: Sender, health: Health | null, meta: ReadonlyMap<string, string>, now: number): Promise<Seen> {
  const seen: Seen = { stopped: meta.has("stopped_since"), news: [] };
  const today = new Date(now).toISOString();
  const last = health?.worker?.last_ok_at;

  const unread = Number(meta.get("unread_since") ?? 0);
  if (!last) {
    if (!unread) await store.put("unread_since", String(now));
    else if (now - unread > SILENT && !meta.has("unread_told")) {
      const at = new Date(unread).toISOString();
      seen.news.push({ at, set: [["unread_told", at]], title: (_, when, he) => he ? `קובץ המצב של הניטור לא נקרא מאז ${when(at)}. לא ידוע אם הבדיקות ממשיכות.` : `The monitoring's status file could not be read since ${when(at)}. It is not known whether the checks go on.` });
    }
    return seen;
  }
  if (meta.has("unread_told")) seen.news.push({ at: today, drop: ["unread_since", "unread_told"], title: (_, __, he) => (he ? "קובץ המצב של הניטור נקרא שוב." : "The monitoring's status file can be read again.") });
  else if (unread) await store.drop("unread_since");

  // A time that has not come yet would hide a stop for as long as it is ahead. It says nothing of a stop either.
  const newest = [last, health.quick_ok_at].filter((at) => at).toSorted((a, b) => Date.parse(b!) - Date.parse(a!))[0]!;
  const ahead = Date.parse(newest) - now > AHEAD;
  if (ahead !== meta.has("ahead_since")) {
    seen.news.push(ahead
      ? { at: today, set: [["ahead_since", today]], title: (_, when, he) => he ? `השעון של הניטור מקדים: הבדיקה האחרונה רשומה ל-${when(newest)}. עד שיתוקן, אי אפשר לדעת אם הניטור נעצר.` : `The monitoring's clock is ahead: its last check is dated ${when(newest)}. Until that is right, a stop cannot be noticed.` }
      : { at: today, drop: ["ahead_since"], title: (_, __, he) => (he ? "השעון של הניטור שוב נכון." : "The monitoring's clock is right again.") });
  }
  if (ahead) return seen;

  seen.stopped = now - Date.parse(last) > (health.stopped_after_minutes ?? 90) * MINUTE;
  if (seen.stopped !== meta.has("stopped_since")) {
    seen.news.push(seen.stopped
      ? { at: last, set: [["stopped_since", last]], title: (asked, when, he) => (he ? `הניטור נעצר. הבדיקה המלאה האחרונה הסתיימה ב-${when(last)}. הצעות חדשות לא יגיעו עד שיחזור. ` : `The monitoring stopped. The last whole check ended at ${when(last)}. New offers will not arrive until it is back. `) + restarted(asked, he) }
      : { at: today, set: [["back_at", String(now)]], drop: ["stopped_since"], title: (_, __, he) => (he ? "הניטור חזר לפעול. מה שהתפספס נבדק עכשיו." : "The monitoring is back. What was missed is being checked now.") });
    // The short checks waited for the whole one, and get their time to begin again.
    return seen;
  }

  const quick = health.quick_ok_at;
  if (seen.stopped || !quick) return seen;
  const known = meta.has("quick_since");
  if (known && now - Date.parse(quick) <= SILENT) seen.news.push({ at: today, drop: ["quick_since"], title: (_, __, he) => (he ? "הבדיקות הקצרות חזרו לפעול." : "The short checks are back.") });
  else if (!known && now - Math.max(Date.parse(quick), Number(meta.get("back_at") ?? 0)) > SILENT) {
    seen.news.push({ at: quick, set: [["quick_since", quick]], title: (asked, when, he) => (he ? `הבדיקות הקצרות נעצרו. האחרונה הסתיימה ב-${when(quick)}. הבדיקות המלאות ממשיכות, אבל התראות על מלאי יגיעו מאוחר יותר. ` : `The short checks stopped. The last one ended at ${when(quick)}. The whole checks go on, but stock alerts will come later. `) + restarted(asked, he) });
  }
  return seen;
}

/** Which notice Telegram did not answer to. */
const UNSURE = "notice_unsure";
/** What Telegram did not take is told again in the next run. It is noted first, and without an answer it is sent once more and no further. */
export async function tell(to: Sender, settings: Settings, { news }: Seen, asked: Asked, meta: ReadonlyMap<string, string>): Promise<void> {
  if (to.resting?.()) return;
  const v = new Voice(settings);
  for (const { title, at, set = [], drop = [] } of news) {
    for (const [key, value] of set) await to.store.put(key, value);
    for (const key of drop) await to.store.drop(key);
    if (!settings.categories.includes("health")) continue;
    const words: Words = { en: title(asked, (iso) => v.moment(iso), false), he: title(asked, (iso) => v.moment(iso), true) };
    const name = [...set.map(([key]) => key), ...drop].join();
    try {
      await send(to, renderEvent({ id: "watch", key: "health:monitor", at, category: "health", priority: 1, title: words }, settings));
      if (meta.has(UNSURE)) await to.store.drop(UNSURE);
    } catch (error) {
      const last = !refused(error) && meta.get(UNSURE) === name;
      if (last) await to.store.drop(UNSURE);
      else {
        for (const [key] of set) await (meta.has(key) ? to.store.put(key, meta.get(key)!) : to.store.drop(key));
        for (const key of drop) if (meta.has(key)) await to.store.put(key, meta.get(key)!);
        if (!refused(error)) await to.store.put(UNSURE, name);
      }
      throw error;
    }
  }
}

/** Remembers since when nothing reaches the owner, also what never was in the queue. One message that Telegram dislikes is no such fault. */
export function noticing(to: Sender, meta: ReadonlyMap<string, string>, now: number): Sender {
  let failing = meta.has("owner_failed_at");
  const call: Sender["call"] = async (method, body) => {
    try {
      const answer = await to.call<never>(method, body);
      if (failing && method.startsWith("send")) {
        failing = false;
        await to.store.drop("owner_failed_at");
      }
      return answer;
    } catch (error) {
      const code = (error as { code?: number }).code;
      if (!failing && method.startsWith("send") && code !== 400) {
        failing = true;
        await to.store.put("owner_failed_at", String(now));
      }
      throw error;
    }
  };
  return { ...to, call };
}
