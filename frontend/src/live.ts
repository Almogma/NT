import { fetchLive, pulse, type CloudChannel, type CloudHealth, type CloudHistory, type CloudOffer, type CloudProblem, type Ranked } from "./cloud";
import { offers, type Money, type OfferState, type Language } from "./data";
import { game } from "./game";
import { applyShipping } from "./shippinglive";
import { ago } from "./dates";
import { t, tn } from "./i18n";
import { applyOfficialReadings } from "./msrp";
import { blocked } from "./store";

export interface SourceHealth {
  watch: string;
  measured_minutes?: number;
  health: "ok" | "failing" | "waiting";
  last_checked_at: string | null;
  last_error: string | null;
  failures: number;
}
export interface FeedItem extends Ranked {
  id: string;
  kind: string;
  title: { en: string; he: string };
  summary: string | null;
  url: string;
  language: Language | null;
  status: "unverified" | "corroborated" | "verified";
  priority: number;
  discovered_at: string;
  product: string | null;
  supplier: string | null;
  unit: string | null;
  country: string | null;
  price: Money | null;
  /** Percent above Bandai's price. On a new official price: that of the cheapest open listing. */
  premium: number | null;
  previous_premium: number | null;
  wholesale: boolean;
}
export interface History {
  supplier: string;
  product: string;
  unit: string;
  points: { at: string; state: OfferState; price: Money | null }[];
}

/** What the monitoring last said: the scheduled job on the public site, or a backend that serves this page itself. */
export const live = {
  connected: false,
  /** What the job publishes could not be read since the page opened. */
  failed: false,
  /** False once checks stop arriving, so old readings are not taken for live ones. */
  trusted: false,
  from: null as "cloud" | "local" | null,
  ranAt: null as string | null,
  everyMinutes: null as number | null,
  worker: "stopped" as "running" | "late" | "stopped" | "lost",
  sources: [] as SourceHealth[],
  readings: [] as CloudOffer[],
  feed: [] as FeedItem[],
  history: [] as History[],
  channels: [] as CloudChannel[],
  problems: [] as CloudProblem[],
  health: null as CloudHealth | null,
};

/** One sentence on whether the monitoring can be relied on right now. */
export function liveSummary(): string {
  if (!live.connected) return t("live.off");
  if (live.worker === "lost") return t("live.lost");
  if (live.worker === "stopped" && live.from === "local") return t("live.stopped");
  const count = (health: string) => live.sources.filter((s) => s.health === health).length;
  const [failing, waiting] = [count("failing"), count("waiting")];
  const parts = [t("live.ok", { n: count("ok"), total: live.sources.length })];
  if (failing) parts.push(tn("live.failing", failing));
  if (waiting) parts.push(tn("live.waiting", waiting));
  if (live.ranAt) parts.unshift(t(live.trusted ? "live.ran" : "live.late", { when: ago(live.ranAt) }));
  return parts.join(" ");
}

function money(minor: number | null, currency: string | null): Money | null {
  if (!minor || !currency) return null;
  return { amount: minor / (currency === "JPY" || currency === "KRW" ? 1 : 100), currency };
}

function applyReadings(current: CloudOffer[]): void {
  for (const now of current) {
    const offer = offers.find((o) => o.supplier === now.supplier && o.product === now.product && o.unit === now.unit);
    if (!offer || Date.parse(now.checked_at) <= Date.parse(offer.checked_at)) continue;
    offer.price = money(now.price_minor, now.currency);
    offer.quantity = null; // Not read by the monitoring, so the old count would look freshly checked.
    offer.state = now.state;
    offer.checked_at = now.checked_at;
  }
}

function takeFeed(feed: FeedItem[]): FeedItem[] {
  const known = new Set(live.feed.map((i) => i.id));
  const news = live.connected ? feed.filter((i) => !known.has(i.id)) : [];
  live.feed = feed;
  return news;
}

async function get<T>(path: string): Promise<T> {
  const response = await fetch(`./api/${path}`);
  if (!response.ok || !response.headers.get("content-type")?.includes("json")) throw new Error(`No answer from ${path}`);
  return response.json() as Promise<T>;
}

interface LocalItem extends Pick<FeedItem, "kind" | "summary" | "url" | "language" | "status" | "priority" | "discovered_at"> {
  id: number;
  title: string;
}

async function refreshLocal(): Promise<FeedItem[]> {
  const [status, items, current] = await Promise.all([
    get<{ worker: "running" | "stopped"; sources: SourceHealth[] }>("status"),
    get<LocalItem[]>("feed?limit=100"),
    get<CloudOffer[]>("offers"),
  ]);
  const news = takeFeed(items.map((i) => ({ ...i, id: String(i.id), title: { en: i.title, he: i.title }, product: null, supplier: null, unit: null, country: null, price: null, premium: null, previous_premium: null, wholesale: false })));
  Object.assign(live, { connected: true, from: "local", worker: status.worker, trusted: status.worker === "running", sources: status.sources, readings: current });
  applyReadings(current);
  return news;
}

async function refreshCloud(): Promise<FeedItem[]> {
  const pass = await fetchLive();
  if (!pass) return []; // Nothing published yet.
  const news = takeFeed(pass.feed
    // Posts are shown from the site's own data, with more detail.
    .filter((i) => i.kind !== "social_post" && !(i.supplier && blocked.has(i.supplier)))
    .map((i) => ({ ...i, summary: null, discovered_at: i.found_at, price: money(i.price_minor, i.currency),
    // Absent from items found before official prices were followed.
    premium: i.premium ?? null, previous_premium: i.previous_premium ?? null, wholesale: i.wholesale ?? false })));
  const worker = pulse(pass);
  Object.assign(live, {
    connected: true, failed: false, from: "cloud", worker, trusted: worker === "running", ranAt: pass.ran_at, everyMinutes: pass.every_minutes,
    sources: pass.sources, readings: pass.offers, channels: pass.channels, problems: pass.problems, health: pass.health ?? null,
    history: pass.history.map((h: CloudHistory): History => ({ ...h, points: h.points.map((p) => ({ at: p.at, state: p.state, price: money(p.price_minor, p.currency) })) })),
  });
  applyReadings(pass.offers);
  applyOfficialReadings(pass.msrp);
  applyShipping(pass.shipping);
  return news;
}

const CLOUD_EVERY = 5 * 60_000;

/** Follows a backend that serves this page, and otherwise what the scheduled job publishes. "onNothing": the job has not published yet. */
export function connect(onChange: (news: FeedItem[]) => void, onRadar = () => false, onNothing = () => {}): void {
  function lost(): void {
    if (live.worker === "lost") return;
    Object.assign(live, { worker: "lost", trusted: false });
    onChange([]);
  }
  function followLocal(): void {
    const update = () => void refreshLocal().then(onChange).catch(lost);
    const stream = new EventSource("./api/stream");
    stream.addEventListener("change", update);
    stream.addEventListener("open", () => live.worker === "lost" && update());
    stream.addEventListener("error", lost);
    // A quiet local feed still needs to age out its last successful reading.
    setInterval(() => {
      if (onRadar() && document.visibilityState === "visible") onChange([]);
    }, 60_000);
  }
  function followCloud(): void {
    let checking = false;
    let last = -Infinity;
    const update = () => {
      if (checking || document.visibilityState !== "visible") return;
      checking = true;
      last = performance.now();
      // Offline or unreachable: what was read before stays, and its age says how old it is.
      refreshCloud().then((news) => (live.connected ? onChange(news) : onNothing())).catch(() => {
        if (!live.connected && !live.failed) {
          live.failed = true;
          onChange([]);
        } else if (live.connected && live.trusted && live.ranAt && pulse({ ran_at: live.ranAt, every_minutes: live.everyMinutes! }) !== "running") {
          Object.assign(live, { worker: "late", trusted: false });
          onChange([]);
        } else if (onRadar()) {
          onChange([]); // Expire individual readings even when the next file is unreachable.
        }
      }).finally(() => { checking = false; });
    };
    // Poll only the shared publication. Visiting the radar never contacts a shop.
    const tick = () => {
      const interval = onRadar() ? 60_000 : CLOUD_EVERY;
      if (performance.now() - last >= interval - 100) update();
    };
    update();
    setInterval(tick, 60_000);
    window.addEventListener("hashchange", tick);
    document.addEventListener("visibilitychange", update);
  }
  if (location.hostname.endsWith(".github.io") || game.live === null) return followCloud();
  refreshLocal().then((news) => { onChange(news); followLocal(); }, followCloud);
}
