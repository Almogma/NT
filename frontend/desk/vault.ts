/**
 * Keeps the private records. The store underneath is the private page's database, which only its owner can open.
 * Two devices can write at once, so each save names the version it started from, and nobody's change is lost silently.
 */
import { REFUND_FOR, STAGES } from "../src/mine";
import { among, code, Damaged, day, flag, has, isObject, list, map, maybe, moment, money, number, sound, text, type Check } from "../src/shapes";

export type Data = Record<string, unknown>;
export interface Row {
  id: string;
  data: Data;
}
/** The part of the page's database this uses. Tests bring a stand-in. */
export interface Db {
  doc(path: string): { get(): Promise<{ exists: boolean; data(): Data | undefined }>; set(data: Data): Promise<void>; delete(): Promise<void> };
  collection(path: string): {
    onSnapshot(next: (snap: { docs: { id: string; data(): Data | undefined }[]; metadata?: { fromCache: boolean } }) => void, error?: (e: { code: string }) => void): () => void;
    get(): Promise<{ docs: { id: string; data(): Data | undefined }[]; metadata?: { fromCache: boolean } }>;
  };
}

/** The records of these screens. `history` and `backups` describe them. */
export const KEPT = ["orders", "targets", "instalments", "scenarios", "quotes", "settings"] as const;
export type Kept = (typeof KEPT)[number];
/** What stores answered by email. The store accounts screen owns it. It is backed up, never overwritten and never deleted from here, because it is proof. */
const PROOF = "replies";
/** Everything a backup holds. */
const SAVED = [...KEPT, PROOF] as const;
export const KEEP_VERSIONS = 1500;
export const KEEP_DAYS = 21;
const PART = 180_000; // A document may hold 256 KiB. Hebrew takes two bytes a letter, so parts are cut by bytes.

const same = (a: unknown, b: unknown): boolean => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
const sorted = (x: unknown): unknown =>
  Array.isArray(x) ? x.map(sorted) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).toSorted(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, sorted(v)])) : x;
const META = ["rev", "updatedAt"];

export interface Merge {
  merged: Data;
  /** Fields both sides changed, each in its own way. */
  clashes: string[];
}
/** Joins two edits of the same record. A field only one side touched takes that side's value. */
export function merge(base: Data, mine: Data, theirs: Data): Merge {
  const merged: Data = { ...theirs };
  const clashes: string[] = [];
  for (const key of new Set([...Object.keys(base), ...Object.keys(mine), ...Object.keys(theirs)])) {
    if (META.includes(key) || same(mine[key], base[key])) continue;
    if (!same(theirs[key], base[key]) && !same(theirs[key], mine[key])) clashes.push(key);
    if (mine[key] === undefined) delete merged[key];
    else merged[key] = mine[key];
  }
  return { merged, clashes };
}

export class Clash extends Error {
  constructor(readonly theirs: Data | null, readonly fields: string[]) {
    super("Changed on another device");
  }
}

export interface Version extends Data {
  at: string;
  path: string;
  /** What the write replaced. null when the record was new. */
  before: Data | null;
  deleted: boolean;
}

const stamp = (): string => new Date().toISOString();
const newId = (): string => `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
const plain = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const rev = (d: Data | undefined | null): number => (typeof d?.rev === "number" ? d.rev : 0);

export class Vault {
  private queue: Promise<unknown> = Promise.resolve();
  constructor(readonly db: Db) {}

  /** One write at a time, in the order they were asked for. A failed one does not stop the next. */
  private line<T>(work: () => Promise<T>): Promise<T> {
    const run = this.queue.then(work, work);
    this.queue = run.catch(() => undefined);
    return run;
  }

  /** `base` is the record as the form opened it, or null for a new one. */
  save(kind: Kept, id: string, mine: Data, base: Data | null): Promise<Data> {
    return this.line(async () => {
      const ref = this.db.doc(`${kind}/${id}`);
      const snap = await ref.get();
      const now = snap.exists ? plain(snap.data()!) : null;
      let next = plain(mine);
      if (base && !now) throw new Clash(null, []);
      if (now && rev(now) !== rev(base)) {
        const { merged, clashes } = merge(base ?? {}, next, now);
        if (clashes.length) throw new Clash(now, clashes);
        next = merged;
      }
      return this.put(kind, id, next, now);
    });
  }
  /** Writes over what is there, after the owner chose to. The version it replaced stays in the history. */
  force(kind: Kept, id: string, data: Data): Promise<Data> {
    return this.line(async () => {
      const snap = await this.db.doc(`${kind}/${id}`).get();
      return this.put(kind, id, plain(data), snap.exists ? plain(snap.data()!) : null);
    });
  }
  remove(kind: Kept, id: string): Promise<void> {
    return this.line(async () => {
      const ref = this.db.doc(`${kind}/${id}`);
      const snap = await ref.get();
      if (!snap.exists) return;
      await this.note(`${kind}/${id}`, plain(snap.data()!), true);
      await ref.delete();
    });
  }
  private async put(kind: Kept, id: string, next: Data, now: Data | null): Promise<Data> {
    const data = { ...next, rev: rev(now) + 1, updatedAt: stamp() };
    // History first: if the second write fails there is an extra note, never a lost version.
    await this.note(`${kind}/${id}`, now);
    await this.db.doc(`${kind}/${id}`).set(data);
    return data;
  }
  private note(path: string, before: Data | null, deleted = false): Promise<void> {
    return this.db.doc(`history/${newId()}`).set({ at: stamp(), path, before, deleted } satisfies Version);
  }

  // ---------- Backups ----------

  async everything(): Promise<Backup> {
    const data = {} as Backup["data"];
    for (const kind of SAVED) {
      const snap = await this.db.collection(kind).get();
      // A copy from an earlier visit may miss records, and a backup must not.
      if (snap.metadata?.fromCache) throw new Error("The records could not be read in full");
      data[kind] = Object.fromEntries(snap.docs.map((d) => [d.id, plain(d.data()!)]));
    }
    return { app: "nt-private-desk", version: 1, exported_at: stamp(), data };
  }
  /** Once a day, inside the same database. It guards against a mistake, not against losing the page itself. */
  async daily(day: string, have: string[]): Promise<boolean> {
    if (have.some((id) => id.startsWith(day))) return false;
    const all = await this.everything();
    if (!SAVED.some((k) => Object.keys(all.data[k] ?? {}).length)) return false;
    const parts = split(JSON.stringify(all));
    for (const [i, text] of parts.entries()) await this.line(() => this.db.doc(`backups/${day}_${String(i).padStart(3, "0")}`).set({ day, part: i, of: parts.length, text }));
    return true;
  }
  /** Backups of whole days past the limit, except the first of each month. */
  static old(ids: string[]): string[] {
    const days = [...new Set(ids.map((id) => id.slice(0, 10)))].toSorted().toReversed();
    const first = new Map<string, string>();
    for (const day of days) first.set(day.slice(0, 7), day);
    const drop = new Set(days.slice(KEEP_DAYS).filter((day) => first.get(day.slice(0, 7)) !== day));
    return ids.filter((id) => drop.has(id.slice(0, 10)));
  }
  async readBackup(day: string): Promise<Backup> {
    const snap = await this.db.collection("backups").get();
    const parts = snap.docs.map((d) => d.data() as { day: string; part: number; of: number; text: string }).filter((d) => d.day === day).toSorted((a, b) => a.part - b.part);
    if (!parts.length || parts.length !== parts[0]!.of) throw new Error("This backup is not complete");
    return checkBackup(JSON.parse(parts.map((p) => p.text).join("")));
  }
  /** Brings back every record in the backup. Records made since then stay, unless `exact` asks for the backup and nothing else. */
  async restore(backup: Backup, exact = false): Promise<number> {
    let changed = 0;
    for (const kind of KEPT) {
      const now = Object.fromEntries((await this.db.collection(kind).get()).docs.map((d) => [d.id, plain(d.data()!)]));
      for (const [id, data] of Object.entries(backup.data[kind] ?? {})) {
        if (now[id] && same({ ...now[id], rev: 0, updatedAt: "" }, { ...data, rev: 0, updatedAt: "" })) continue;
        await this.force(kind, id, data);
        changed += 1;
      }
      if (exact) for (const id of Object.keys(now)) if (!backup.data[kind]?.[id]) (await this.remove(kind, id), (changed += 1));
    }
    const answers = new Set((await this.db.collection(PROOF).get()).docs.map((d) => d.id));
    for (const [id, data] of Object.entries(backup.data[PROOF] ?? {})) {
      if (answers.has(id)) continue;
      await this.line(() => this.db.doc(`${PROOF}/${id}`).set(plain(data)));
      changed += 1;
    }
    return changed;
  }
  /** Deletes every record of these screens, its history and its backups. Nothing stays to restore from. */
  async wipe(): Promise<void> {
    for (const kind of [...KEPT, "history", "backups"])
      for (const d of (await this.db.collection(kind).get()).docs) await this.line(() => this.db.doc(`${kind}/${d.id}`).delete());
  }
}

const said = has({ text });
/** What the screens count on in each kind of record. A field that an older version did not write may be missing. */
const RECORDS: Record<Exclude<Kept, "settings">, Check> = {
  orders: has({
    supplier: maybe(text), supplierName: text, product: text, unit: text, currency: code, stage: among(...STAGES), createdAt: maybe(moment), updatedAt: maybe(moment),
    ...Object.fromEntries(["quantity", "allocated", "received", "unitPrice", "deposit", "paid", "refunded"].map((k) => [k, maybe(number)])),
    ...Object.fromEntries(["contact", "number", "tracking", "carrier", "quote", "allocation"].map((k) => [k, maybe(text)])),
    ...Object.fromEntries(["arrivesOn", "followUpOn", "confirmBy", "disputeBy"].map((k) => [k, maybe(day)])),
    ...Object.fromEntries(["cancelled", "refundable", "shippingPaid"].map((k) => [k, maybe(flag)])),
    refundFor: maybe(among(...REFUND_FOR)), shipping: maybe(money), payments: maybe(list(has({ id: text, due: day, amount: maybe(number), paid: flag }))), log: maybe(list(has({ at: text, text }))),
    baseline: maybe(has({ at: text, score: maybe(number), status: text, risks: list(said), terms: map(list(said)) })),
  }),
  targets: has({ product: text, unit: text, quantity: number }),
  instalments: has({ supplierName: text, due: maybe(day), amount: number, currency: code, paid: maybe(flag) }),
  scenarios: has({ name: text, lines: list(has({ product: text, unit: text, quantity: number, price: maybe(number), currency: code, shipping: maybe(money) })), ...Object.fromEntries(["forwarding", "abroad", "onward"].map((k) => [k, maybe(money)])) }),
  quotes: has({ at: text, state: text, lines: list(map(has({ value: text }))), orders: list(text), text: maybe(text) }),
};
const PLAN = has({ budget: maybe(money), maxPremium: maybe(number), suppliers: maybe(list(text)), destinations: maybe(list(text)) });
const LIMIT = has(Object.fromEntries(["share", "floor", "scoreDrop", "paymentDays", "recheckDays"].map((k) => [k, maybe(number)])));
/** Whether every screen can read the record. */
export function whole(kind: Kept, id: string, data: Data): boolean {
  if (kind !== "settings") return RECORDS[kind](data);
  return id === "plan" ? PLAN(data) : id === "limits" ? LIMIT(data) : id.startsWith("site.") ? !["notes", "rateOverrides"].includes(id.slice(5)) || sound(id.slice(5), data.value) : isObject(data);
}

export interface Backup {
  app: "nt-private-desk";
  version: 1;
  exported_at: string;
  /** Backups made before 24 December 2026 have no replies. */
  data: Record<Kept, Record<string, Data>> & { [PROOF]?: Record<string, Data> };
}
export function checkBackup(file: unknown): Backup {
  const f = file as Backup | null;
  const fine = f?.app === "nt-private-desk" && f.version === 1 && typeof f.data === "object" && f.data !== null
    && SAVED.every((k) => f.data[k] === undefined || (typeof f.data[k] === "object" && Object.entries(f.data[k] ?? {}).every(([id, d]) => /^[\w.~:@+-]{1,200}$/.test(id) && id !== "." && id !== ".." && typeof d === "object" && d !== null && !Array.isArray(d))));
  if (!fine) throw new Error("Not a backup of this desk");
  const damaged = KEPT.flatMap((kind) => Object.entries(f.data[kind] ?? {}).flatMap(([id, d]) => (whole(kind, id, d) ? [] : [`${kind}/${id}`])));
  if (damaged.length) throw new Damaged(damaged);
  return f;
}

/** Cuts text into parts under the size limit without breaking a character. */
export function split(text: string, limit = PART): string[] {
  const parts: string[] = [];
  let part = "";
  let bytes = 0;
  for (const char of text) {
    const code = char.codePointAt(0)!;
    // Quotes and backslashes are escaped once more when the part is stored.
    const size = char === '"' || char === "\\" ? 2 : code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
    if (bytes + size > limit) {
      parts.push(part);
      part = "";
      bytes = 0;
    }
    part += char;
    bytes += size;
  }
  return part || !parts.length ? [...parts, part] : parts;
}

// ---------- A backup file locked with a password ----------

const ROUNDS = 600_000;
const b64 = (b: Uint8Array): string => btoa(Array.from(b, (x) => String.fromCharCode(x)).join(""));
const unb64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function keyFrom(password: string, salt: Uint8Array<ArrayBuffer>, rounds: number): Promise<CryptoKey> {
  const raw = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: rounds }, raw, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
export async function lock(text: string, password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await keyFrom(password, salt, ROUNDS), new TextEncoder().encode(text)));
  return JSON.stringify({ app: "nt-private-desk-locked", version: 1, rounds: ROUNDS, salt: b64(salt), iv: b64(iv), data: b64(sealed) });
}
export const isLocked = (file: unknown): boolean => (file as { app?: string } | null)?.app === "nt-private-desk-locked";
/** Throws when the password is wrong or the file was changed. */
export async function unlock(file: unknown, password: string): Promise<string> {
  const f = file as { rounds: number; salt: string; iv: string; data: string };
  if (!(f.rounds >= 1 && f.rounds <= 5_000_000)) throw new Error("Not a locked backup");
  const open = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(f.iv) }, await keyFrom(password, unb64(f.salt), f.rounds), unb64(f.data));
  return new TextDecoder().decode(open);
}

// ---------- The public site's backup file ----------

export interface SiteFile {
  exported_at: string;
  data: Data;
}
export function readSiteFile(file: unknown): SiteFile {
  const f = file as { app?: string; exported_at?: string; data?: Data } | null;
  if (f?.app !== "nt-command-center" || typeof f.data !== "object" || f.data === null) throw new Error("Not a backup of the site");
  return { exported_at: String(f.exported_at ?? ""), data: f.data };
}
const LISTS = new Set(["bookmarks", "blocked"]);
/** Joins the site's settings from two browsers: lists are united, and for the rest the later file wins. */
export function joinSettings(old: { data: Data; exported_at: string } | null, next: SiteFile): { data: Data; exported_at: string } {
  if (!old) return next;
  const newer = next.exported_at >= old.exported_at;
  const [low, high] = newer ? [old.data, next.data] : [next.data, old.data];
  const data: Data = { ...low, ...high };
  for (const key of Object.keys(data)) {
    const [a, b] = [low[key], high[key]];
    if (a === undefined || b === undefined) continue;
    if (LISTS.has(key) && Array.isArray(a) && Array.isArray(b)) data[key] = [...new Set([...a, ...b])];
    else if (Array.isArray(a) && Array.isArray(b) && [...a, ...b].every((x) => typeof (x as { id?: unknown })?.id === "string")) data[key] = [...new Map([...a, ...b].map((x) => [(x as { id: string }).id, x])).values()];
    else if (key === "notes" && a && typeof a === "object" && b && typeof b === "object") data[key] = { ...a, ...b };
  }
  return { data, exported_at: newer ? next.exported_at : old.exported_at };
}
/** The site keeps the deals of its first game under `deals`, and those of any other game under `<game>.deals`. */
export function dealsIn(data: Data): { deals: Data[]; rest: Data } {
  const [mine, rest] = [Object.entries(data).filter(([k]) => /^(?:[a-z-]+\.)?deals$/.test(k)), Object.entries(data).filter(([k]) => !/^(?:[a-z-]+\.)?deals$/.test(k))];
  return { deals: mine.flatMap(([, list]) => (Array.isArray(list) ? (list as Data[]) : [])), rest: Object.fromEntries(rest) };
}
/** The site's own backup format, so a second browser can load what is kept here. `gameOf` says which game a product is of. */
export function siteFile(settings: Data, deals: { product: string }[], gameOf: (product: string) => string): string {
  const byGame: Record<string, unknown[]> = { deals: [] };
  for (const deal of deals) {
    const game = gameOf(deal.product);
    (byGame[game === "naruto" ? "deals" : `${game}.deals`] ??= []).push(deal);
  }
  return JSON.stringify({ app: "nt-command-center", version: 1, exported_at: stamp(), data: { ...settings, ...byGame } }, null, 2);
}
