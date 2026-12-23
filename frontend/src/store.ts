/** Personal data stays in this browser. Nothing here is ever sent anywhere. */
export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`nt.${key}`);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

/** Returns false when the browser refused to store the value. */
export function save(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(`nt.${key}`, JSON.stringify(value));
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
