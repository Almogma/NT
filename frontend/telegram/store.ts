/** What the bot remembers. See schema.sql. */
import { restore, type Marks, type Settings } from "./settings";
import type { Ask } from "./check";
import { whole } from "./trust";
import type { Event } from "./types";

export type Status = "new" | "later" | "sending" | "retry" | "unsure" | "sent" | "edited" | "skipped" | "dead" | "old" | "perhaps";
export interface Row {
  id: string;
  key: string;
  json: string;
  status: Status;
  attempts: number;
}
export type MarkKind = "followed" | "saved" | "muted";
export const WAITING = "('new', 'later', 'retry', 'unsure', 'sending')";
const TAKEN_FOR = 600_000;
/** One damaged row may not stop a query over all of them. */
const inside = (path: string, json = "json"): string => `CASE WHEN json_valid(${json}) THEN json_extract(${json}, '$.${path}') END`;
/** What broke off last time comes last, or it could stand in the way for ever. Then the critical, and then the oldest. */
const TURN = (row: string, event: string): string => `${row}.status = 'sending', COALESCE(${inside("critical", `${event}.json`)}, 0) DESC, ${event}.at`;

/** What this version can keep: news that has a name, a time and a kind. The rest of a file is not lost with one that has none. */
export const sound = (events: unknown): Event[] => (Array.isArray(events) ? (events as (Partial<Event> | null)[]).filter((e): e is Event => [e?.id, e?.key, e?.at, e?.category].every((x) => typeof x === "string")) : []);

/** What the monitoring may tell the owner but not pass on, for a source whose terms say so. */
export const shared = (event: Event): boolean => !event.tags?.includes("owner-only");

interface Settled {
  id: string;
  status: Status;
  next_at?: number;
  message_id?: number | null;
  alone?: boolean;
  failed?: boolean;
  note?: string | null;
}
const SETTLE = "status = ?, next_at = ?, message_id = COALESCE(?, message_id), alone = ?, sent_at = CASE WHEN ? THEN ? ELSE sent_at END, attempts = attempts + ?, note = ?";
const settled = (r: Settled, now: number): (string | number | null)[] => [r.status, r.next_at ?? 0, r.message_id ?? null, Number(r.alone ?? false), Number(r.status === "sent"), now, Number(r.failed ?? false), r.note ?? null, r.id];

export interface Memory {
  meta: Map<string, string>;
  settings: Settings;
  marks: Marks;
}
function remembered(meta: { key: string; value: string }[], marks: { kind: MarkKind; id: string }[]): Memory {
  const found = new Map(meta.map((r) => [r.key, r.value]));
  const of = (kind: MarkKind): Set<string> => new Set(marks.filter((r) => r.kind === kind).map((r) => r.id));
  const stored = found.get("settings");
  return { meta: found, settings: restore(stored ? JSON.parse(stored) : null), marks: { followed: of("followed"), saved: of("saved"), muted: of("muted") } };
}

export class Store {
  constructor(protected readonly db: D1Database) {}

  async memory(): Promise<Memory> {
    const [meta, marks] = await this.db.batch<{ key: string; value: string; kind: MarkKind; id: string }>([this.db.prepare("SELECT key, value FROM meta"), this.db.prepare("SELECT kind, id FROM marks")]);
    return remembered(meta!.results, marks!.results);
  }
  put = (key: string, value: string): Promise<unknown> => this.db.prepare("INSERT INTO meta VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").bind(key, value).run();
  drop = (key: string): Promise<unknown> => this.db.prepare("DELETE FROM meta WHERE key = ?").bind(key).run();
  /** Writes only when nobody else did meanwhile, so that of two runs one goes on. */
  swap = async (key: string, before: string | undefined, after: string): Promise<boolean> =>
    (await this.db.prepare("INSERT INTO meta VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value WHERE meta.value IS ?").bind(key, after, before ?? null).run()).meta.changes > 0;
  /** True for one caller only. */
  pick = async (key: string): Promise<boolean> => (await this.db.prepare("DELETE FROM meta WHERE key = ?").bind(key).run()).meta.changes > 0;

  /** Turns a mark on or off, and says which it is now. */
  async toggle(kind: MarkKind, id: string, now: number): Promise<boolean> {
    const gone = await this.db.prepare("DELETE FROM marks WHERE kind = ? AND id = ?").bind(kind, id).run();
    if (gone.meta.changes) return false;
    await this.db.prepare("INSERT OR IGNORE INTO marks VALUES (?, ?, ?)").bind(kind, id, now).run();
    return true;
  }

  /** Keeps what is new. The same event read twice stays one row. News from before `since` is history. */
  async add(found: Event[], since: string): Promise<void> {
    const events = sound(found);
    if (!events.length) return;
    // The file holds days of news, and nearly all of it is here already. Writing it all again took most of the 10 ms.
    const { results } = await this.db
      .prepare("SELECT value AS id FROM json_each(?) WHERE NOT EXISTS (SELECT 1 FROM events WHERE id = value)")
      .bind(JSON.stringify(events.map((e) => e.id)))
      .all<{ id: string }>();
    const unknown = new Set(results.map((r) => r.id));
    const rows = events.filter((e) => unknown.has(e.id)).map((e) => ({ id: e.id, key: e.key, at: e.at, category: e.category, json: JSON.stringify(e) }));
    const open = new Set(events.filter(shared).map((e) => e.id));
    for (let i = 0; i < rows.length; i += 100) {
      const some = rows.slice(i, i + 100);
      await this.db.batch([
        this.db
          .prepare(`INSERT OR IGNORE INTO events (id, key, at, category, json, status)
            SELECT value->>'id', value->>'key', value->>'at', value->>'category', value->>'json', CASE WHEN value->>'at' < ? THEN 'old' ELSE 'new' END FROM json_each(?)`)
          .bind(since, JSON.stringify(some)),
        // Each friend hears of what is new since they came.
        this.db
          .prepare(`INSERT OR IGNORE INTO inbox (chat, id, status)
            SELECT f.chat, e.id, 'new' FROM json_each(?) AS n JOIN events AS e ON e.id = n.value JOIN friends AS f WHERE e.status <> 'old' AND e.at >= f.since AND f.blocked = 0`)
          .bind(JSON.stringify(some.map((r) => r.id).filter((id) => open.has(id)))),
      ]);
    }
  }
  /** Takes what is due, so that a second run beside this one leaves it alone. A run that broke off gives it back after ten minutes. */
  async take(now: number, most: number): Promise<Row[]> {
    const { results } = await this.db
      .prepare(`UPDATE events SET status = 'sending', next_at = ?, note = status, attempts = attempts + (status = 'sending') WHERE id IN (SELECT id FROM events WHERE status IN ${WAITING} AND next_at <= ? ORDER BY ${TURN("events", "events")} LIMIT ?) RETURNING id, key, json, note AS status, attempts`)
      .bind(now + TAKEN_FOR, now, most)
      .all<Row>();
    return results;
  }
  /** A retry or a quiet-hour delay can leave an opening queued after the shop closed again. A new price does not end it. */
  async superseded(event: Event): Promise<boolean> {
    const newer = this.db.prepare(`SELECT 1 FROM events WHERE key = ? AND at > ? AND (${inside("card.active")} = 0 OR ${inside("card.purchase.state")} NOT IN ('in_stock', 'preorder')) LIMIT 1`);
    return (await newer.bind(event.key, event.at).first()) !== null;
  }

  /** Whether the message about this offer tells something newer already. */
  overtaken = async (event: Event): Promise<boolean> =>
    (await this.db.prepare("SELECT 1 FROM events WHERE key = ? AND at > ? AND status IN ('sent', 'edited') LIMIT 1").bind(event.key, event.at).first()) !== null;
  /** What became of offers that somebody has a message about. Another game's file is the only place that says it. */
  async follow(found: Event[], since: string): Promise<void> {
    const events = found.filter((e) => e.card && !e.tags?.includes("push"));
    if (!events.length) return;
    const { results } = await this.db
      .prepare(`SELECT DISTINCT e.key FROM events AS e WHERE e.key IN (SELECT value FROM json_each(?)) AND ((e.message_id IS NOT NULL AND e.alone = 1)
        OR EXISTS (SELECT 1 FROM inbox AS i WHERE i.id = e.id AND i.message_id IS NOT NULL AND i.alone = 1))`)
      .bind(JSON.stringify([...new Set(events.map((e) => e.key))]))
      .all<{ key: string }>();
    const told = new Set(results.map((r) => r.key));
    await this.add(events.filter((e) => told.has(e.key)), since);
  }

  /** One Piece closures can stay outside the main queue. Retire any outstanding radar-only retries. */
  async cancelOldRadar(events: Event[]): Promise<void> {
    const readings = events.filter((e) => e.card && !e.card.active).map(({ key, at }) => ({ key, at }));
    if (!readings.length) return;
    await this.db.prepare(`UPDATE events SET status = 'skipped', note = 'superseded'
      WHERE status IN ('new', 'later', 'retry', 'unsure') AND json_valid(json) AND EXISTS (
        SELECT 1 FROM json_each(CASE WHEN json_valid(events.json) THEN events.json ELSE '{}' END, '$.tags') WHERE value = 'radar-only'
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
  async settle(rows: Settled[], now: number): Promise<void> {
    if (rows.length) await this.db.batch(rows.map((r) => this.update(r, now)));
  }
  protected update = (r: Settled, now: number): D1PreparedStatement => this.db.prepare(`UPDATE events SET ${SETTLE} WHERE id = ?`).bind(...settled(r, now));
  earlier = (key: string): Promise<{ id: string; message_id: number; alone: number; json: string } | null> =>
    this.db.prepare("SELECT id, message_id, alone, json FROM events WHERE key = ? AND message_id IS NOT NULL ORDER BY sent_at DESC LIMIT 1").bind(key).first();
  async since(iso: string): Promise<Event[]> {
    const { results } = await this.db.prepare("SELECT json FROM events WHERE at >= ? ORDER BY at DESC LIMIT 200").bind(iso).all<{ json: string }>();
    return results.flatMap((r) => {
      try {
        const event = JSON.parse(r.json) as Event;
        return event.card && !whole(event.card) ? [] : [event];
      } catch {
        return [];
      }
    });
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

  /** For whoever watches the bot from outside: what no switch let through although the monitoring marked it, what may have been lost without an answer,
   * and how long the oldest news waits. News that is held on purpose counts from the end of its wait. */
  async backlog(now: number): Promise<{ skipped_push: number; unconfirmed: number; oldest_waiting_minutes: number | null }> {
    const [lost, oldest] = await this.db.batch<{ skipped: number | null; perhaps: number | null; since: number | null }>([
      this.db.prepare(`SELECT SUM(CASE WHEN status = 'skipped' AND note = 'category' AND json_valid(events.json) THEN EXISTS (SELECT 1 FROM json_each(events.json, '$.tags') WHERE value = 'push') ELSE 0 END) AS skipped,
        SUM(status = 'perhaps') AS perhaps FROM events WHERE at > ?`).bind(new Date(now - 86_400_000).toISOString()),
      this.db.prepare(`SELECT MIN(CASE WHEN status = 'later' THEN next_at WHEN status = 'sending' AND note = 'later' THEN next_at - ${TAKEN_FOR} ELSE (julianday(at) - 2440587.5) * 86400000 END) AS since
        FROM events WHERE status IN ${WAITING} AND NOT (status = 'later' AND next_at > ?)`).bind(now),
    ]);
    const { skipped, perhaps } = lost!.results[0]!;
    const { since } = oldest!.results[0]!;
    return { skipped_push: skipped ?? 0, unconfirmed: perhaps ?? 0, oldest_waiting_minutes: since === null ? null : Math.max(0, Math.floor((now - since) / 60_000)) };
  }

  // ---------- Shops that were asked about ----------

  /** False when this person has too many waiting. Asking again changes nothing. */
  async ask({ host, chat, at, state }: Ask, most: number): Promise<boolean> {
    const [, row] = await this.db.batch([
      this.db.prepare("INSERT OR IGNORE INTO asks SELECT ?1, ?2, ?3, ?4 WHERE (SELECT COUNT(*) FROM asks WHERE chat = ?2) < ?5").bind(host, chat, at, state, most),
      this.db.prepare("SELECT 1 FROM asks WHERE host = ? AND chat = ?").bind(host, chat),
    ]);
    return row!.results.length > 0;
  }
  asks = async (): Promise<Ask[]> => (await this.db.prepare("SELECT host, chat, at, state FROM asks ORDER BY at").all<Ask>()).results;
  moveAsk = ({ host, chat }: Ask, state: Ask["state"]): Promise<unknown> => this.db.prepare("UPDATE asks SET state = ? WHERE host = ? AND chat = ?").bind(state, host, chat).run();
  /** As it was, whether it is still there or not. */
  keepAsk = ({ host, chat, at, state }: Ask): Promise<unknown> => this.db.prepare("INSERT INTO asks VALUES (?, ?, ?, ?) ON CONFLICT (host, chat) DO UPDATE SET state = excluded.state").bind(host, chat, at, state).run();
  forgetAsk = ({ host, chat }: Ask): Promise<unknown> => this.db.prepare("DELETE FROM asks WHERE host = ? AND chat = ?").bind(host, chat).run();

  // ---------- Friends ----------

  async friends(): Promise<Friend[]> {
    const [friends, meta, marks] = await this.db.batch<FriendRow & { key: string; value: string; kind: MarkKind; id: string }>([
      this.db.prepare("SELECT chat, name, since, blocked FROM friends ORDER BY since"), this.db.prepare("SELECT chat, key, value FROM friend_meta"), this.db.prepare("SELECT chat, kind, id FROM friend_marks"),
    ]);
    return friends!.results.map(({ chat, name, since, blocked }) => {
      const own = <T extends { chat: number }>(rows: T[]): T[] => rows.filter((r) => r.chat === chat);
      return { chat, name, since, blocked: Boolean(blocked), store: new FriendStore(this.db, chat), memory: remembered(own(meta!.results), own(marks!.results)) };
    });
  }
  friend = async (chat: number): Promise<Friend | null> => (await this.friends()).find((f) => f.chat === chat) ?? null;
  /** Those with news that is due. */
  async waiting(now: number): Promise<Set<number>> {
    return new Set((await this.db.prepare(`SELECT DISTINCT chat FROM inbox WHERE status IN ${WAITING} AND next_at <= ?`).bind(now).all<{ chat: number }>()).results.map((r) => r.chat));
  }
  /** Only the hash of a link is kept, until it is used or its time is over. */
  async invite(hash: string, until: number, now: number): Promise<void> {
    // Who was refused may ask again after a new invite.
    await this.db.batch([this.db.prepare("DELETE FROM meta WHERE key LIKE 'asked:%' OR (key LIKE 'invite:%' AND CAST(value AS INTEGER) <= ?)").bind(now), this.db.prepare("INSERT INTO meta VALUES (?, ?)").bind(`invite:${hash}`, String(until))]);
  }
  /** True for one caller only, however many press at the same time. */
  async takeInvite(hash: string, now: number): Promise<boolean> {
    return (await this.db.prepare("DELETE FROM meta WHERE key = ? AND CAST(value AS INTEGER) > ?").bind(`invite:${hash}`, now).run()).meta.changes > 0;
  }
  /** Uses up the invite that ends first, whoever holds it. */
  useInvite = (now: number): Promise<unknown> => this.db.prepare("DELETE FROM meta WHERE key = (SELECT key FROM meta WHERE key LIKE 'invite:%' AND CAST(value AS INTEGER) > ? ORDER BY CAST(value AS INTEGER) LIMIT 1)").bind(now).run();
  /** True the first time only, so that nobody can knock again and again. */
  async knock(chat: number, name: string, most: number): Promise<boolean> {
    return (await this.db.prepare("INSERT OR IGNORE INTO meta SELECT ?, ? WHERE (SELECT COUNT(*) FROM meta WHERE key LIKE 'asked:%') < ?").bind(`asked:${chat}`, name, most).run()).meta.changes > 0;
  }
  /** The name of who asked to join, or null when nobody did or it was answered. */
  async answerKnock(chat: number): Promise<string | null> {
    const row = await this.db.prepare("SELECT value FROM meta WHERE key = ? AND value <> ''").bind(`asked:${chat}`).first<{ value: string }>();
    // An empty name stays, as the sign that it was answered.
    if (!row || !(await this.db.prepare("UPDATE meta SET value = '' WHERE key = ? AND value <> ''").bind(`asked:${chat}`).run()).meta.changes) return null;
    return row.value;
  }
  admit = (chat: number, name: string, now: number): Promise<unknown> => this.db.prepare("INSERT OR IGNORE INTO friends (chat, name, since) VALUES (?, ?, ?)").bind(chat, name, new Date(now).toISOString()).run();
  /** Nothing of a friend who was removed stays. */
  dismiss = (chat: number): Promise<unknown> => this.db.batch(["friends", "friend_meta", "friend_marks", "inbox", "asks"].map((table) => this.db.prepare(`DELETE FROM ${table} WHERE chat = ?`).bind(chat)));
  /** Who blocked the bot gets nothing until they write to it again, and then only what is new. */
  block = (chat: number): Promise<unknown> => this.db.batch([this.db.prepare("UPDATE friends SET blocked = 1 WHERE chat = ?").bind(chat), this.db.prepare(`UPDATE inbox SET status = 'skipped', note = 'blocked' WHERE chat = ? AND status IN ${WAITING}`).bind(chat)]);
  unblock = (chat: number): Promise<unknown> => this.db.prepare("UPDATE friends SET blocked = 0 WHERE chat = ?").bind(chat).run();
}

type FriendRow = { chat: number; name: string; since: string; blocked: number };
export interface Friend {
  chat: number;
  name: string;
  since: string;
  blocked: boolean;
  store: FriendStore;
  memory: Memory;
}

/** The same memory for one friend: whatever concerns a person is theirs, and the news is shared. */
export class FriendStore extends Store {
  constructor(db: D1Database, readonly chat: number) {
    super(db);
  }

  override async memory(): Promise<Memory> {
    const [meta, marks] = await this.db.batch<{ key: string; value: string; kind: MarkKind; id: string }>([this.db.prepare("SELECT key, value FROM friend_meta WHERE chat = ?").bind(this.chat), this.db.prepare("SELECT kind, id FROM friend_marks WHERE chat = ?").bind(this.chat)]);
    return remembered(meta!.results, marks!.results);
  }
  override put = (key: string, value: string): Promise<unknown> => this.db.prepare("INSERT INTO friend_meta VALUES (?, ?, ?) ON CONFLICT (chat, key) DO UPDATE SET value = excluded.value").bind(this.chat, key, value).run();
  override drop = (key: string): Promise<unknown> => this.db.prepare("DELETE FROM friend_meta WHERE chat = ? AND key = ?").bind(this.chat, key).run();
  override swap = async (key: string, before: string | undefined, after: string): Promise<boolean> =>
    (await this.db.prepare("INSERT INTO friend_meta VALUES (?, ?, ?) ON CONFLICT (chat, key) DO UPDATE SET value = excluded.value WHERE friend_meta.value IS ?").bind(this.chat, key, after, before ?? null).run()).meta.changes > 0;
  override overtaken = async (event: Event): Promise<boolean> =>
    (await this.db.prepare("SELECT 1 FROM events AS e JOIN inbox AS i ON i.id = e.id AND i.chat = ? WHERE e.key = ? AND e.at > ? AND i.status IN ('sent', 'edited') LIMIT 1").bind(this.chat, event.key, event.at).first()) !== null;
  override async toggle(kind: MarkKind, id: string, now: number): Promise<boolean> {
    const gone = await this.db.prepare("DELETE FROM friend_marks WHERE chat = ? AND kind = ? AND id = ?").bind(this.chat, kind, id).run();
    if (gone.meta.changes) return false;
    await this.db.prepare("INSERT OR IGNORE INTO friend_marks VALUES (?, ?, ?, ?)").bind(this.chat, kind, id, now).run();
    return true;
  }

  override async take(now: number, most: number): Promise<Row[]> {
    const { results } = await this.db
      .prepare(`UPDATE inbox SET status = 'sending', next_at = ?1, note = status, attempts = attempts + (status = 'sending') WHERE chat = ?2 AND id IN (
          SELECT i.id FROM inbox AS i JOIN events AS e ON e.id = i.id WHERE i.chat = ?2 AND i.status IN ${WAITING} AND i.next_at <= ?3 ORDER BY ${TURN("i", "e")} LIMIT ?4)
        RETURNING id, (SELECT key FROM events WHERE events.id = inbox.id) AS key, (SELECT json FROM events WHERE events.id = inbox.id) AS json, note AS status, attempts`)
      .bind(now + TAKEN_FOR, this.chat, now, most)
      .all<Row>();
    return results;
  }
  override since = async (iso: string): Promise<Event[]> => (await super.since(iso)).filter(shared);
  override async due(now: number): Promise<boolean> {
    return (await this.db.prepare(`SELECT 1 AS yes FROM inbox WHERE chat = ? AND status IN ${WAITING} AND next_at <= ? LIMIT 1`).bind(this.chat, now).first()) !== null;
  }
  protected override update = (r: Settled, now: number): D1PreparedStatement => this.db.prepare(`UPDATE inbox SET ${SETTLE} WHERE id = ? AND chat = ?`).bind(...settled(r, now), this.chat);
  override earlier = (key: string): Promise<{ id: string; message_id: number; alone: number; json: string } | null> =>
    this.db.prepare("SELECT i.id, i.message_id, i.alone, e.json FROM events AS e JOIN inbox AS i ON i.id = e.id AND i.chat = ? WHERE e.key = ? AND i.message_id IS NOT NULL ORDER BY i.sent_at DESC LIMIT 1").bind(this.chat, key).first();

  override async reminders(now: number) {
    const { results } = await this.db.prepare(`SELECT i.id, i.message_id, i.sent_at, e.json FROM inbox AS i JOIN events AS e ON e.id = i.id
      WHERE i.chat = ? AND i.status = 'sent' AND i.alone = 1 AND i.note = 'pending-ack'
      AND i.sent_at BETWEEN ? AND ? ORDER BY i.sent_at DESC LIMIT 10`)
      .bind(this.chat, now - 900_000, now - 120_000)
      .all<{ id: string; message_id: number; sent_at: number; json: string }>();
    return results;
  }
  override async acknowledge(messageId: number): Promise<boolean> {
    const change = await this.db.prepare(`UPDATE inbox SET note = 'acknowledged'
      WHERE chat = ? AND status = 'sent' AND message_id = ? AND note = 'pending-ack'`).bind(this.chat, messageId).run();
    return change.meta.changes > 0;
  }
  override async claimReminder(id: string, since: number): Promise<boolean> {
    const change = await this.db.prepare(`UPDATE inbox SET note = 'reminder-claimed'
      WHERE chat = ?1 AND id = ?2 AND status = 'sent' AND note = 'pending-ack'
      AND EXISTS (SELECT 1 FROM friends WHERE chat = ?1)
      AND (SELECT value FROM friend_meta WHERE chat = ?1 AND key = 'reminders_since') = ?3
      AND EXISTS (SELECT 1 FROM friend_meta WHERE chat = ?1 AND key = 'radar_since')`)
      .bind(this.chat, id, String(since)).run();
    return change.meta.changes === 1;
  }
  override async delivery(now: number): Promise<{ sent: number; waiting: number; failed: number }> {
    const row = await this.db
      .prepare(`SELECT SUM(i.status = 'sent' AND i.sent_at > ?1) AS sent, SUM(i.status IN ${WAITING}) AS waiting, SUM(i.status = 'dead' AND e.at > ?2) AS failed FROM inbox AS i JOIN events AS e ON e.id = i.id WHERE i.chat = ?3`)
      .bind(now - 86_400_000, new Date(now - 86_400_000).toISOString(), this.chat)
      .first<{ sent: number | null; waiting: number | null; failed: number | null }>();
    return { sent: row?.sent ?? 0, waiting: row?.waiting ?? 0, failed: row?.failed ?? 0 };
  }
}
