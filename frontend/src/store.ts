import { game } from "./game";
import { usable } from "./shapes";

/**
 * Settings, and what is about stores, are the same in every game. Purchases, lists, alerts and the rest belong to one game.
 * Naruto was first, so its keys carry no name and older data and backups keep working.
 */
const SHARED = new Set([
  "language", "theme", "currency", "rates", "rateOverrides", "railSlim", "filtersOpen", "destination", "msrpBands", "msrpCrossRegion", "credibilityWeights",
  "blocked", "bookmarks", "collections", "notes", "webPushLine",
]);
export const storeKey = (key: string): string => `nt.${game.id === "naruto" || SHARED.has(key) ? "" : `${game.id}.`}${key}`;

/** Personal data stays in this browser. Nothing here is ever sent anywhere. A damaged value counts as missing. */
export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(storeKey(key));
    if (raw === null) return fallback;
    const value = usable(key, JSON.parse(raw));
    return value === undefined ? fallback : (value as T);
  } catch {
    return fallback;
  }
}

/** Returns false when the browser refused to store the value. */
export function save(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(storeKey(key), JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/** Stores the user does not want to hear about. Their offers are left out when the page loads, so nothing can still show one. */
export const blocked: ReadonlySet<string> = new Set(load<string[]>("blocked", []));
export const setBlocked = (id: string, on: boolean): boolean => save("blocked", on ? [...blocked, id] : [...blocked].filter((x) => x !== id));

export const bookmarks = new Set(load<string[]>("bookmarks", []));

export function toggleBookmark(id: string): boolean {
  if (!bookmarks.delete(id)) bookmarks.add(id);
  return save("bookmarks", [...bookmarks]);
}
