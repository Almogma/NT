/** How current each record is. A large file, so it is read only when a page that shows it opens. */
import { fetchFreshness, type Freshness, type FreshRecord } from "./agent";
import { tooOld } from "./freshness";
import { rerender } from "./view";

export const lifecycle = { file: null as Freshness | null, state: "waiting" as "waiting" | "ready" | "none" | "failed" };
let readAt = 0;
/** The page on screen. It may be drawn again while the file is on its way. */
let shown: HTMLElement | null = null;

/** Call from a page's mount. It draws the page again once there is something new to show. */
export function needFreshness(root: HTMLElement): void {
  shown = root;
  if (Date.now() - readAt < 5 * 60_000) return;
  readAt = Date.now();
  void fetchFreshness().then(
    (file) => {
      const fresh = file?.generated_at !== lifecycle.file?.generated_at || lifecycle.state === "waiting" || lifecycle.state === "failed";
      if (file) lifecycle.file = file;
      lifecycle.state = lifecycle.file ? "ready" : "none";
      return fresh;
    },
    () => {
      readAt = 0;
      const first = lifecycle.state === "waiting";
      if (!lifecycle.file) lifecycle.state = "failed";
      return first;
    },
  ).then((fresh) => {
    // A redraw must not take away what someone is typing.
    if (fresh && shown?.isConnected && !document.querySelector("dialog[open]") && !document.activeElement?.closest("main input, main textarea, main select")) rerender();
  });
}

export const recordsOf = (record: FreshRecord["record"] | FreshRecord["record"][], ref: string): FreshRecord[] =>
  lifecycle.file?.records.filter((r) => r.ref === ref && ([] as string[]).concat(record).includes(r.record)) ?? [];
/** What it is now. The file says what it was when it was written, and a record whose time passed hours ago is no longer current. */
export const statusNow = (r: FreshRecord): FreshRecord["status"] => ((r.status === "fresh" || r.status === "expiring") && tooOld(r.next_check_at) ? "stale" : r.status);
/** Past its time, and nobody has looked again. */
export const isDue = (r: FreshRecord): boolean => r.status !== "manual" && r.status !== "archived" && Date.parse(r.next_check_at) <= Date.now();
