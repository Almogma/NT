/** What the bot remembers. See schema.sql. */
import { restore, type Marks, type Settings } from "./settings";
import type { Event } from "./types";

export type Status = "new" | "later" | "sending" | "retry" | "sent" | "edited" | "skipped" | "dead" | "old";
export interface Row {
  id: string;
  key: string;
  json: string;
  status: Status;
  attempts: number;
}
export type MarkKind = "followed" | "saved" | "muted";
export const WAITING = "('new', 'later', 'retry', 'sending')";

export class Store {
  constructor(private readonly db: D1Database) {}

  async memory(): Promise<{ meta: Map<string, string>; settings: Settings; marks: Marks }> {
    const [meta, marks] = await this.db.batch<{ key: string; value: string; kind: MarkKind; id: string }>([this.db.prepare("SELECT key, value FROM meta"), this.db.prepare("SELECT kind, id FROM marks")]);
    const found = new Map(meta!.results.map((r) => [r.key, r.value]));
    const of = (kind: MarkKind): Set<string> => new Set(marks!.results.filter((r) => r.kind === kind).map((r) => r.id));
    const stored = found.get("settings");
    return { meta: found, settings: restore(stored ? JSON.parse(stored) : null), marks: { followed: of("followed"), saved: of("saved"), muted: of("muted") } };
  }
  put = (key: string, value: string): Promise<unknown> => this.db.prepare("INSERT INTO meta VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").bind(key, value).run();
  drop = (key: string): Promise<unknown> => this.db.prepare("DELETE FROM meta WHERE key = ?").bind(key).run();

  /** Turns a mark on or off, and says which it is now. */
  async toggle(kind: MarkKind, id: string, now: number): Promise<boolean> {
    const gone = await this.db.prepare("DELETE FROM marks WHERE kind = ? AND id = ?").bind(kind, id).run();
    if (gone.meta.changes) return false;
    await this.db.prepare("INSERT OR IGNORE INTO marks VALUES (?, ?, ?)").bind(kind, id, now).run();
    return true;
  }

  /** Keeps what is new. The same event read twice stays one row. News from before `since` is history. */
  async add(events: Event[], since: string): Promise<void> {
    if (!events.length) return;
    // The file holds days of news, and nearly all of it is here already. Writing it all again took most of the 10 ms.
    const { results } = await this.db
      .prepare("SELECT value AS id FROM json_each(?) WHERE NOT EXISTS (SELECT 1 FROM events WHERE id = value)")
      .bind(JSON.stringify(events.map((e) => e.id)))
      .all<{ id: string }>();
    const unknown = new Set(results.map((r) => r.id));
    const rows = events.filter((e) => unknown.has(e.id)).map((e) => ({ id: e.id, key: e.key, at: e.at, category: e.category, json: JSON.stringify(e) }));
    for (let i = 0; i < rows.length; i += 100) {
      await this.db
        .prepare(`INSERT OR IGNORE INTO events (id, key, at, category, json, status)
          SELECT value->>'id', value->>'key', value->>'at', value->>'category', value->>'json', CASE WHEN value->>'at' < ? THEN 'old' ELSE 'new' END FROM json_each(?)`)
        .bind(since, JSON.stringify(rows.slice(i, i + 100)))
        .run();
    }
  }
  /** Takes what is due, so that a second run beside this one leaves it alone. A run that broke off gives it back after ten minutes. */
  async take(now: number, most: number): Promise<Row[]> {
    const { results } = await this.db
      .prepare(`UPDATE events SET status = 'sending', next_at = ?, note = status WHERE id IN (SELECT id FROM events WHERE status IN ${WAITING} AND next_at <= ? ORDER BY at LIMIT ?) RETURNING id, key, json, note AS status, attempts`)
      .bind(now + 600_000, now, most)
      .all<Row>();
    return results;
  }
  /** A retry or a quiet-hour delay can leave an opening queued after the shop closed again. A new price does not end it. */
  async superseded(event: Event): Promise<boolean> {
    const newer = this.db.prepare("SELECT 1 FROM events WHERE key = ? AND at > ? AND json_extract(json, '$.card.active') = 0 LIMIT 1");
    return (await newer.bind(event.key, event.at).first()) !== null;
  }

  /** One Piece closures can stay outside the main queue. Retire any outstanding radar-only retries. */
  async cancelOldRadar(events: Event[]): Promise<void> {
    const readings = events.filter((e) => e.card && !e.card.active).map(({ key, at }) => ({ key, at }));
    if (!readings.length) return;
    await this.db.prepare(`UPDATE events SET status = 'skipped', note = 'superseded'
      WHERE status IN ('new', 'later', 'retry') AND EXISTS (
        SELECT 1 FROM json_each(events.json, '$.tags') WHERE value = 'radar-only'
      ) AND EXISTS (
        SELECT 1 FROM json_each(?) WHERE value->>'key' = events.key AND value->>'at' > events.at
      )`).bind(JSON.stringify(readings)).run();
  }

  // Only acknowledged Telegram deliveries can carry a pending reminder.
  async reminders(now: number) {
    const { results } = await this.db.prepare(`SELECT id, message_id, sent_at, json FROM events
      WHERE status = 'sent' AND alone = 1 AND note = 'pending-ack'
      AND sent_at BETWEEN ? AND ? ORDER BY sent_at DESC LIMIT 10`)
      .bind(now - 900_000, now - 120_000)
      .all<{ id: string; message_id: number; sent_at: number; json: string }>();
    return results;
  }

  async acknowledge(messageId: number): Promise<boolean> {
    const change = await this.db.prepare(`UPDATE events SET note = 'acknowledged'
      WHERE status = 'sent' AND message_id = ? AND note = 'pending-ack'`).bind(messageId).run();
    return change.meta.changes > 0;
  }

  // Claim before sending. A concurrent tick, ACK or opt-out must win at most once.
  async claimReminder(id: string, since: number, owner: number): Promise<boolean> {
    const change = await this.db.prepare(`UPDATE events SET note = 'reminder-claimed'
      WHERE id = ? AND status = 'sent' AND note = 'pending-ack'
      AND (SELECT value FROM meta WHERE key = 'owner') = ?
      AND (SELECT value FROM meta WHERE key = 'reminders_since') = ?
      AND EXISTS (SELECT 1 FROM meta WHERE key = 'radar_since')`)
      .bind(id, String(owner), String(since)).run();
    return change.meta.changes === 1;
  }

  async due(now: number): Promise<boolean> {
    return (await this.db.prepare(`SELECT 1 AS yes FROM events WHERE status IN ${WAITING} AND next_at <= ? LIMIT 1`).bind(now).first()) !== null;
  }
  async settle(rows: { id: string; status: Status; next_at?: number; message_id?: number | null; alone?: boolean; failed?: boolean; note?: string | null }[], now: number): Promise<void> {
    if (!rows.length) return;
    await this.db.batch(
      rows.map((r) =>
        this.db
          .prepare("UPDATE events SET status = ?, next_at = ?, message_id = COALESCE(?, message_id), alone = ?, sent_at = CASE WHEN ? THEN ? ELSE sent_at END, attempts = attempts + ?, note = ? WHERE id = ?")
          .bind(r.status, r.next_at ?? 0, r.message_id ?? null, Number(r.alone ?? false), Number(r.status === "sent"), now, Number(r.failed ?? false), r.note ?? null, r.id),
      ),
    );
  }
  earlier = (key: string): Promise<{ id: string; message_id: number; alone: number; json: string } | null> =>
    this.db.prepare("SELECT id, message_id, alone, json FROM events WHERE key = ? AND message_id IS NOT NULL ORDER BY sent_at DESC LIMIT 1").bind(key).first();
  async since(iso: string): Promise<Event[]> {
    const { results } = await this.db.prepare("SELECT json FROM events WHERE at >= ? ORDER BY at DESC LIMIT 200").bind(iso).all<{ json: string }>();
    return results.map((r) => JSON.parse(r.json) as Event);
  }
  /** False when this mail was taken before. */
  async takeMail(id: string, now: number): Promise<boolean> {
    return (await this.db.prepare("INSERT OR IGNORE INTO mails VALUES (?, ?)").bind(id, now).run()).meta.changes > 0;
  }
  returnMail = (id: string): Promise<unknown> => this.db.prepare("DELETE FROM mails WHERE id = ?").bind(id).run();
  lastMail = async (): Promise<number | null> => (await this.db.prepare("SELECT MAX(at) AS at FROM mails").first<{ at: number | null }>())?.at ?? null;
  async delivery(now: number): Promise<{ sent: number; waiting: number; failed: number }> {
    const row = await this.db
      .prepare(`SELECT SUM(status = 'sent' AND sent_at > ?1) AS sent, SUM(status IN ${WAITING}) AS waiting, SUM(status = 'dead' AND at > ?2) AS failed FROM events`)
      .bind(now - 86_400_000, new Date(now - 86_400_000).toISOString())
      .first<{ sent: number | null; waiting: number | null; failed: number | null }>();
    return { sent: row?.sent ?? 0, waiting: row?.waiting ?? 0, failed: row?.failed ?? 0 };
  }
}
