import { offers, type OfferState } from "./data";

export interface SourceHealth {
  watch: string;
  health: "ok" | "failing" | "waiting";
  last_checked_at: string | null;
  last_error: string | null;
  failures: number;
}
export interface FeedItem {
  id: number;
  kind: string;
  title: string;
  summary: string | null;
  url: string;
  language: "en" | "ja" | null;
  status: "unverified" | "corroborated" | "verified";
  priority: number;
  discovered_at: string;
}
interface CurrentOffer {
  supplier: string;
  product: string;
  unit: string;
  state: OfferState;
  price_minor: number | null;
  currency: string | null;
  checked_at: string;
}

/** What the backend last said. Stays empty on the published site, which has no backend. */
export const live = {
  connected: false,
  /** False once the backend stops answering, so old readings are not taken for live ones. */
  reachable: false,
  worker: "stopped" as "running" | "stopped",
  sources: [] as SourceHealth[],
  feed: [] as FeedItem[],
};

const FEED_SIZE = 100;

async function get<T>(path: string): Promise<T> {
  const response = await fetch(`./api/${path}`);
  if (!response.ok || !response.headers.get("content-type")?.includes("json")) throw new Error(`No answer from ${path}`);
  return response.json() as Promise<T>;
}

async function refresh(): Promise<FeedItem[]> {
  const [status, feed, current] = await Promise.all([
    get<{ worker: "running" | "stopped"; sources: SourceHealth[] }>("status"),
    get<FeedItem[]>(`feed?limit=${FEED_SIZE}`),
    get<CurrentOffer[]>("offers"),
  ]);
  const newest = live.feed[0]?.id ?? 0;
  const news = live.connected ? feed.filter((item) => item.id > newest) : [];
  Object.assign(live, { connected: true, reachable: true, worker: status.worker, sources: status.sources, feed });
  for (const now of current) {
    const offer = offers.find((o) => o.supplier === now.supplier && o.product === now.product && o.unit === now.unit);
    if (!offer || Date.parse(now.checked_at) <= Date.parse(offer.checked_at)) continue;
    const digits = now.currency === "JPY" || now.currency === "KRW" ? 1 : 100;
    offer.price = now.price_minor && now.currency ? { amount: now.price_minor / digits, currency: now.currency } : null;
    offer.quantity = null; // Not read by the monitoring, so the old count would look freshly checked.
    offer.state = now.state;
    offer.checked_at = now.checked_at;
  }
  return news;
}

/** Follows the backend when this page is served by one. */
export function connect(onChange: (news: FeedItem[]) => void): void {
  if (location.hostname.endsWith(".github.io")) return;
  const update = () => refresh().then(onChange);
  update().then(
    () => {
      const stream = new EventSource("./api/stream");
      stream.addEventListener("change", () => void update().catch(lost));
      stream.addEventListener("open", () => !live.reachable && void update().catch(lost));
      stream.addEventListener("error", lost);
    },
    () => undefined, // No backend here: the site shows its built-in research.
  );
  function lost(): void {
    if (!live.reachable) return;
    live.reachable = false;
    onChange([]);
  }
}
