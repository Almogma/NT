/** Optional one-shot reminder for a single delivered stock alert. */
import { send, type Sender } from "./deliver";
import { opening, RADAR } from "./radar";
import { renderEvent, type Message } from "./render";
import { decide } from "./settings";
import { reconfirm } from "./stock";
import { matchesTracking } from "./tracking";
import type { Store } from "./store";
import type { Event } from "./types";

export const REMINDERS = "reminders_since";
type Memory = Awaited<ReturnType<Store["memory"]>>;

export async function reminderCommand(store: Store, memory: Memory, option: string, now: number): Promise<Message> {
  let on = memory.meta.has(REMINDERS);
  if (option === "on" && memory.meta.has(RADAR) && !on) {
    await store.put(REMINDERS, String(now));
    on = true;
  } else if (option === "off") {
    await store.drop(REMINDERS);
    on = false;
  }
  const text = memory.settings.language === "he"
    ? `תזכורת מלאי • ${on ? "פעילה" : "כבויה"}\nתזכורת אחת אחרי שתי דקות לפחות, רק לאחר בדיקת זמינות חדשה. לחצו ״ראיתי״ או השיבו להודעה עם /ack לביטול.\n${on ? "/reminders off" : "/radar on → /reminders on"}`
    : `Stock reminder • ${on ? "on" : "off"}\nOne reminder after at least two minutes and a fresh check. Tap Seen or reply with /ack to dismiss.\n${on ? "/reminders off" : "/radar on → /reminders on"}`;
  return { text, photo: null, buttons: [] };
}

export async function remind(to: Sender, memory: Memory, now: number, load: (path: string) => Promise<unknown>) {
  const since = Number(memory.meta.get(REMINDERS));
  const radar = Number(memory.meta.get(RADAR));
  if (!Number.isFinite(since) || !Number.isFinite(radar) || to.resting?.()) return;
  const cache = new Map<string, Promise<unknown[]>>();
  let sent = 0;
  for (const row of await to.store.reminders(now)) {
    if (sent >= 3) break;
    const event = JSON.parse(row.json) as Event;
    const kind = opening(event, Math.max(since, radar), now);
    if (!kind || !event.card || !matchesTracking(event, memory.meta)) continue;
    const prefix = (event.game ?? event.card.game) === "one-piece" ? "one-piece/" : "";
    if (!cache.has(prefix)) cache.set(prefix, Promise.all([load(prefix + "cards"), load(prefix + "live")]));
    const [cards, live] = await cache.get(prefix)!;
    const card = reconfirm(event.card, row.sent_at, now, cards, live);
    if (!card || await to.store.superseded(event)) continue;
    const updated = { ...event, category: kind, card };
    const { settings, marks, meta } = await to.store.memory();
    if (!matchesTracking(event, meta)) continue;
    if (decide(updated, settings, marks, now, true, true).send !== "now") continue;
    const message = renderEvent(updated, { ...settings, images: false }, { marks });
    message.text = (settings.language === "he" ? "🔔 תזכורת מלאי\n" : "🔔 Stock reminder\n") + message.text;
    if (await to.store.claimReminder(row.id, since, to.chat)) {
      await send(to, message, row.message_id);
      sent++;
    }
  }
}
