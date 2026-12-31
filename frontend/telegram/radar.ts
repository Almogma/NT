/** Optional fast stock notices use the same event IDs and delivery queue as ordinary news. */
import type { Message } from "./render";
import type { Store } from "./store";
import { isBlister, trusted, whole } from "./trust";
import type { Event } from "./types";

export const RADAR = "radar_since";
export const EXTRA = "radar-only";
const AGE = 15 * 60_000;
const UNITS = new Set(["booster_box", "booster_case", "blister", "blister_case"]);

/** Only the paired owner reaches this command. Opening a link alone never enables it. */
export async function radarCommand(store: Store, enabled: boolean, option: string, now: number, language: "he" | "en", pirates = true): Promise<Message> {
  if (option === "on" && !enabled) await store.put(RADAR, String(now));
  if (option === "off") await store.drop(RADAR);
  const on = option === "on" || (enabled && option !== "off");
  const text = language === "he"
    ? `📡 ניטור מלאי • ${on ? "פעיל" : "כבוי"}\nהתראות מיידיות על חזרה למלאי ופתיחת הזמנות מוקדמות בחנויות אמינות. כולל בוקסים, קייסים ובליסטרים של נארוטו ווואן פיס. שעות השקט והמסננים נשמרים.\n\n${on ? "לכיבוי" : "להפעלה"} <code>/radar ${on ? "off" : "on"}</code>`
    : `📡 Stock radar • ${on ? "on" : "off"}\nImmediate restocks and preorder openings at trusted shops for Naruto and One Piece boxes, cases and blisters. Quiet hours and filters still apply.\n\n<code>/radar ${on ? "off" : "on"}</code>`;
  const without = language === "he" ? "וואן פיס כבוי ב-/settings, ולכן לא יגיע גם מכאן." : "One Piece is switched off in /settings, so it does not come this way either.";
  return { text: on && !pirates ? `${text}\n\n${without}` : text, photo: null, buttons: [] };
}

/** A newer release date, a first sighting or an expired observation cannot prove a restock. */
export function opening(event: Event, since: number, now: number): "restock" | "new_preorder" | null {
  const card = event.card;
  if (!card?.active || !trusted(card) || !UNITS.has(card.product.unit ?? "") || !card.url.startsWith("https://")) return null;
  if (card.verification.conflicts || card.purchase.quantity === 0 || event.tags?.includes("test")) return null;
  const at = Date.parse(event.at);
  const checked = Date.parse(card.verification.verified_at);
  if (!(at >= since && at <= now && now - at <= AGE && checked <= now && Math.abs(checked - at) < 1000)) return null;
  const state = card.purchase.state;
  const move = event.changes?.find((c) => c.field === "state" && c.after === state);
  if (state === "in_stock" && move?.before === "sold_out") return "restock";
  if (state === "preorder" && ["sold_out", "announced", "interest_list"].includes(String(move?.before))) return "new_preorder";
  return null;
}

/** The latest opening of each offer from the secondary outbox, unless the offer closed after it. */
export function extraOffers(events: Event[], since: number, now: number): Event[] {
  const latest = new Map<string, Event>();
  const later = (a: Event, b: Event | undefined): boolean => !b || Date.parse(a.at) > Date.parse(b.at);
  for (const e of events) {
    if (e.game !== "one-piece" || !whole(e.card)) continue;
    if ((!e.card.active || opening(e, since, now)) && later(e, latest.get(e.key))) latest.set(e.key, e);
  }
  return [...latest.values()].filter((e) => e.card!.active && !(e.tags?.includes("push") && isBlister(e.card!))).map((e) => ({ ...e, tags: [...(e.tags ?? []), EXTRA] }));
}
