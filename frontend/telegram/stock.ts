/** Read-only owner commands. Pair each card with the last successful reading of the exact unit. */
import type { CloudHistory, CloudOffer, CloudSource, Live } from "../src/cloud";
import { SITE, web, type Message } from "./render";
import type { Settings } from "./settings";
import { OPEN, ONE_PIECE, englishFirst, trusted } from "./trust";
import type { Card, Cards } from "./types";
import { escape, Voice } from "./words";

type Command = "stock" | "urgent" | "monitorhealth";
export const isStockCommand = (name: string): name is Command => ["stock", "urgent", "monitorhealth"].includes(name);
type Ref = Pick<CloudOffer, "supplier" | "product" | "unit">;
type Source = CloudSource & { offer?: Ref | null; status_reliable?: boolean };
type Snapshot = Pick<Live, "offers" | "history"> & { sources: Source[] };
type Read = (path: string) => Promise<unknown>;
const MINUTE = 60_000;
const recent = (at: number, now: number, minutes: number) => at <= now && now - at <= minutes * MINUTE;
/** What the owner buys of One Piece: no decks. */
const PIRATES = new Set(["booster_box", "booster_case", "blister", "blister_case", "premium"]);
/** Before a set is released everything open is a pre-order, so /stock lists those too, after what a shop has. */
const inStock = (c: Card): number => Number(c.purchase.state === "in_stock");
const same = (ref: Ref | null | undefined, c: Card) =>
  ref?.supplier === c.supplier?.id && ref?.product === c.product.id && ref?.unit === c.product.unit;

function snapshot(raw: unknown): Snapshot | null {
  const live = raw as Snapshot | null;
  return Array.isArray(live?.offers) && Array.isArray(live.sources) ? live : null;
}
function deck(raw: unknown): Card[] | null {
  const cards = (raw as Cards | null)?.cards;
  return Array.isArray(cards) ? cards : null;
}

function checked(card: Card, live: Snapshot, now: number, minutes: number): number | null {
  if (!card?.active || !card.product?.unit || !card.supplier?.id || !card.price || !card.verification ||
      !OPEN.has(card.purchase?.state) || !trusted(card) || !web(card.url) ||
      card.verification.conflicts || card.purchase.quantity === 0) return null;
  const source = live.sources.find((s) => s?.url === card.url && same(s.offer, card));
  if (!source?.status_reliable || source.health !== "ok" || source.failures || !source.last_checked_at) return null;
  const reading = live.offers.find((o) => same(o, card));
  if (!reading || reading.state !== card.purchase.state || reading.price_minor !== card.price.minor ||
      reading.currency !== card.price.currency) return null;
  const at = Date.parse(reading.checked_at);
  // The bot's cards round verification times to whole seconds. The live file keeps fractions.
  if (!recent(at, now, minutes) || Date.parse(source.last_checked_at) !== at ||
      Math.floor(Date.parse(card.verification.verified_at) / 1000) !== Math.floor(at / 1000)) return null;
  return at;
}

/** A reminder needs a new successful reading, even when the cached card still says open. */
export function reconfirm(card: Card, after: number, now: number, cards: unknown, live: unknown): Card | null {
  const data = snapshot(live);
  const current = deck(cards)?.find((c) => c?.id === card.id && (c.game ?? "naruto") === (card.game ?? "naruto"));
  if (!data || !current || current.url !== card.url || current.product?.id !== card.product.id ||
      current.product?.unit !== card.product.unit || current.supplier?.id !== card.supplier?.id ||
      current.purchase?.state !== card.purchase.state) return null;
  const at = checked(current, data, now, 15);
  return at !== null && at > after ? current : null;
}

/** A first sighting or the passage of release day is never a restock. */
function opened(card: Card, history: CloudHistory[], at: number, now: number): number | null {
  const points = history.find((h) => same(h, card))?.points;
  if (!Array.isArray(points) || points.at(-1)?.state !== card.purchase.state) return null;
  for (let i = points.length - 1; i > 0; i--) {
    const point = points[i]!, before = points[i - 1]!;
    const change = Date.parse(point.at);
    if (!recent(change, now, 15) || change > at || !(Date.parse(before.at) < change)) return null;
    if (before.state === point.state) continue;
    return before.state === "sold_out" || (point.state === "preorder" && ["announced", "interest_list"].includes(before.state)) ? change : null;
  }
  return null;
}

function health(live: Snapshot, now: number, he: boolean): string {
  const pages = live.sources.filter((s) => s?.offer && s.status_reliable);
  if (!pages.length) return he ? "ממתין לסבב ניטור עם נתוני דפי מוצר" : "Waiting for a pass with product page metadata";
  let fresh = 0, stale = 0, failed = 0, waiting = 0;
  for (const s of pages) {
    if (s.health === "failing" || s.failures) failed++;
    else if (s.health !== "ok" || !s.last_checked_at) waiting++;
    else if (recent(Date.parse(s.last_checked_at), now, 15)) fresh++;
    else stale++;
  }
  return he
    ? `נבדקו ב־15 דקות: ${fresh} · ישנים: ${stale} · נכשלו: ${failed} · ממתינים: ${waiting}`
    : `Checked in 15 min: ${fresh} · Stale: ${stale} · Failed: ${failed} · Waiting: ${waiting}`;
}

async function summary(command: Command, game: string, voice: Voice, now: number, read: Read): Promise<string> {
  const prefix = game === ONE_PIECE ? "one-piece/" : "";
  const [raw, cards] = await Promise.all([read(prefix + "live"), command === "monitorhealth" ? null : read(prefix + "cards")]);
  const live = snapshot(raw);
  const unavailable = voice.he ? "הנתונים אינם זמינים" : "Data unavailable";
  if (!live) return unavailable;
  if (command === "monitorhealth" || !live.sources.some((s) => s?.offer && s.status_reliable)) return health(live, now, voice.he);
  const all = deck(cards);
  if (!all) return unavailable;
  const urgent = command === "urgent";
  const rows = all.flatMap((c) => {
    if ((c?.game ?? "naruto") !== game || (game === ONE_PIECE && !PIRATES.has(c.product?.unit ?? ""))) return [];
    const at = checked(c, live, now, urgent ? 15 : 60);
    if (at === null) return [];
    const order = urgent ? opened(c, live.history ?? [], at, now) : at;
    return order === null ? [] : [{ c, at, order }];
  }).sort((a, b) => englishFirst(a.c, b.c) || (urgent ? 0 : inStock(b.c) - inStock(a.c)) || b.order - a.order);
  if (!rows.length) return voice.he ? "אין תוצאות שאומתו לאחרונה" : "No recently confirmed matches";
  const lines = rows.slice(0, 4).map(({ c, at }) => {
    const name = [c.product.code ?? c.product.id, voice.unit(c.product.unit), voice.language(c.product)].join(" ");
    const price = c.price.minor && c.price.currency ? voice.money({ minor: c.price.minor, currency: c.price.currency }) : "";
    const amount = price && c.price.kind === "deposit" ? (voice.he ? "מקדמה " : "Deposit ") + price : price;
    const title = escape(voice.keep(name));
    const info = [voice.state(c.purchase.state), amount, voice.moment(new Date(at).toISOString())].filter(Boolean).join(" · ");
    return `<a href="${escape(c.url)}">${title}</a> · ${escape(voice.keep(c.supplier!.name))}\n${escape(info)}`;
  });
  if (rows.length > lines.length) lines.push(voice.he ? `ועוד ${rows.length - lines.length} באתר` : `${rows.length - lines.length} more on the site`);
  return lines.join("\n");
}

export async function stockCommand(command: Command, settings: Settings, now: number, read: Read): Promise<Message> {
  const v = new Voice(settings);
  const titles = {
    stock: ["In stock or open for pre-order · checked within 60 minutes", "במלאי או פתוח להזמנה מוקדמת · נבדק בשעה האחרונה"],
    urgent: ["Restocks and preorder openings · 15 min", "חזר למלאי או נפתח להזמנה מוקדמת · 15 דקות"],
    monitorhealth: ["Stock page checks", "מצב בדיקות המלאי"],
  };
  const games = ["naruto", ONE_PIECE];
  const results = await Promise.all(games.map((game) => summary(command, game, v, now, read)
    .catch(() => v.he ? "הנתונים אינם זמינים" : "Data unavailable")));
  const names = v.he ? ["נארוטו", "וואן פיס"] : ["Naruto", "One Piece"];
  const text = v.lines([`<b>${titles[command][v.he ? 1 : 0]}</b>`,
    ...results.flatMap((result, i) => ["", `<b>${names[i]}</b>`, ...result.split("\n")]),
    command !== "monitorhealth" && (v.he ? "\nזמני הבדיקה לפי שעון ישראל. יש לוודא זמינות בקופה." : "\nChecks use Israel time. Confirm availability at checkout.")]);
  const path = command === "monitorhealth" ? "#/radar?show=issues" : "#/radar";
  return { text, photo: null, buttons: [[{ text: names[0]!, url: SITE + path }, { text: names[1]!, url: SITE + "one-piece/" + path }]] };
}
