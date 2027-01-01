/** /orders and the reminders themselves. Only the owner sees any of it. */
import { TelegramError } from "./api";
import { refused, send, type Sender } from "./deliver";
import { KINDS, daysTo, nextDay, noteKey, purchases, tooLate, waits, type Kind, type Ordered, type Purchase } from "./orders";
import { SITE, assemble, bold, type Button, type Message } from "./render";
import { say } from "./screens";
import { covers, dayIn, hourIn, nextHour, type Settings } from "./settings";
import type { Memory, Store } from "./store";
import { Voice, escape } from "./words";

const ORDER = Object.keys(KINDS) as Kind[];
/** The hour in Israel from which the orders are looked at, once a day. */
const HOUR = 10;
const LATEST = 22;
const AGAIN = 15 * 60_000;
const DAY = 86_400_000;
export const NEXT = "orders_next";
const FAILED = "orders_failed";

export async function readOrders(db: D1Database): Promise<Ordered[]> {
  // The notes of an order may be long, and nothing here needs them.
  const { results } = await db.prepare("SELECT json_remove(data, '$.log', '$.payments') AS data FROM orders ORDER BY id").all<{ data: string }>();
  return results.map((r) => JSON.parse(r.data) as Ordered);
}

const nameOf = (v: Voice, p: Purchase): string => bold(v.keep(escape(p.name)) + (p.number ? `, ${v.t("orders.number", { n: v.keep(escape(p.number)) })}` : ""));
const goods = (v: Voice, p: Purchase): string[] => p.rows.filter((o) => !o.cancelled).map((o) => `• ${o.quantity ?? "?"} × ${v.unit(o.unit)}, ${v.keep(escape(v.pick(o.title)))}${o.allocated === null ? "" : ` (${v.t("orders.allocated", { n: o.allocated })})`}`);
const inDays = (v: Voice, n: number): string => (n === 0 ? v.t("orders.today") : n === 1 ? v.t("orders.tomorrow") : v.t("orders.days", { n }));
const cost = (v: Voice, { amount, currency }: { amount: number; currency: string }): string => v.money({ minor: Math.round(amount * (currency === "JPY" || currency === "KRW" ? 1 : 100)), currency });
const markButton = (v: Voice, p: Purchase, kind: Kind, onPage = ""): Button => {
  const done = p.notes[kind].done === true;
  return { text: `${done ? "↩️" : "☑️"} ${v.t(`orders.${done ? "undo" : "mark"}.${kind}`)}${onPage && ` · ${p.name}`}`, callback_data: `or:${kind}:${p.key}${onPage}` };
};

export function reminder(v: Voice, p: Purchase, kind: Kind, today: string): Message {
  const what: string[] =
    kind === "a" ? [`📦 ${v.t("orders.a", { day: v.day(p.release!), left: inDays(v, daysTo(p, "a", today)) })}`, v.t("orders.a.todo")]
    : kind === "s" ? (p.shipping ? [`🚚 ${v.t("orders.s", { price: cost(v, p.shipping) })}`, v.t("orders.s.todo")] : [`🚚 ${v.t("orders.s.ask")}`, v.t("orders.s.ask.todo")])
    : [`⏳ ${v.t("orders.d", { day: v.day(p.disputeBy!), left: inDays(v, daysTo(p, "d", today)) })}`, v.t("orders.d.todo"), ...(tooLate(p) ? [v.t("orders.d.release", { day: v.day(p.release!) })] : [])];
  return {
    text: assemble(v, [[`🔔 ${nameOf(v, p)}`], what, goods(v, p)]), photo: null,
    buttons: [[markButton(v, p, kind)], [{ text: v.t("orders.all"), callback_data: "or" }]],
  };
}

export function ordersPage(settings: Settings, rows: Ordered[] | null, meta: Memory["meta"], now: number, fresh = false): Message {
  const v = new Voice(settings, {}, now);
  const today = dayIn(now);
  const list = purchases(rows ?? [], meta);
  const day = (p: Purchase, kind: Kind): string => {
    const next = nextDay(p, kind, today);
    return next ? v.t("orders.next", { day: next === today ? v.t("orders.today") : v.day(next) }) : v.t("orders.next.none");
  };
  const text = assemble(v, [
    [bold(say(settings, "orders"))],
    fresh ? [v.t("orders.fresh")] : [],
    rows === null ? [v.t("orders.unread")] : list.length ? [] : [v.t("orders.none")],
    ...list.map((p) => [
      nameOf(v, p), ...goods(v, p),
      ...(p.over ? [`✅ ${v.t("orders.over")}`] : [
        p.firm ? `✅ ${v.t("orders.a.done")}` : `📦 ${v.t("orders.a.waits")}. ${day(p, "a")}`,
        p.paidShipping ? `✅ ${v.t("orders.s.done")}` : waits(p, "s") ? `🚚 ${v.t("orders.s.waits")}. ${day(p, "s")}` : `🚚 ${v.t("orders.s.later")}`,
        ...(p.disputeBy ? [`⏳ ${v.t(p.disputeBy < today ? "orders.d.past" : "orders.d.until", { day: v.day(p.disputeBy) })}${p.disputeBy < today ? "" : `. ${day(p, "d")}`}`] : []),
      ]),
    ]),
    [v.t("orders.note")],
  ]);
  const buttons = list.flatMap((p) => ORDER.filter((k) => p.notes[k].done || (k === "d" ? !p.over : waits(p, k))).filter((k) => k === "d" || !p.notes.d.done).map((k) => [markButton(v, p, k, ":p")]));
  return { text, photo: null, buttons: [...buttons, [{ text: v.t("orders.app"), url: `${SITE}#/orders` }], [{ text: v.t("button.menu"), callback_data: "m" }]] };
}

/** Turns "settled" on or off. Null when there is no such order. */
export async function pressOrder(store: Store, meta: Memory["meta"], v: Voice, rows: Ordered[], kind: string, key: string): Promise<{ button: Button; toast: string } | null> {
  const before = purchases(rows, meta).find((p) => p.key === key);
  if (!before || !(kind in KINDS)) return null;
  const k = kind as Kind;
  const note = { ...before.notes[k], done: !before.notes[k].done };
  await store.put(noteKey(key, k), JSON.stringify(note));
  return { button: markButton(v, { ...before, notes: { ...before.notes, [k]: note } }, k), toast: v.t(note.done ? "orders.toast.done" : "orders.toast.undone") };
}

/** Once a day. Each reminder is noted before it is sent, so that two runs do not both send it, and the note is taken back when Telegram refused. */
export async function remindOrders(to: Sender, db: D1Database | undefined, { settings, meta }: Memory, now: number): Promise<void> {
  const hour = hourIn(now);
  if (!db || now < Number(meta.get(NEXT) ?? 0) || hour < HOUR || hour >= LATEST || (settings.quiet && covers(settings.quiet, hour)) || to.resting?.()) return;
  const { store } = to;
  const v = new Voice(settings, {}, now);
  const plain = (text: string): Promise<number> => send(to, { text, photo: null, buttons: [] });
  // Whatever happens next, the next look is not in a minute.
  if (!(await store.swap(NEXT, meta.get(NEXT), String(now + AGAIN)))) return;
  let rows: Ordered[];
  try {
    rows = await readOrders(db);
  } catch (error) {
    // Reminders that stop in silence are worse than none.
    const [since, told] = (meta.get(FAILED) ?? "").split(" ");
    if (!since) await store.put(FAILED, String(now));
    else if (!told && now - Number(since) > DAY) {
      await plain(`⚠️ ${v.t("orders.unread")}`);
      await store.put(FAILED, `${since} told`);
    }
    throw error;
  }
  if (meta.has(FAILED)) await store.drop(FAILED);
  const today = dayIn(now);
  const list = purchases(rows, meta);
  const once = async (key: string, after: string, message: Message): Promise<void> => {
    const before = meta.get(key);
    if (!(await store.swap(key, before, after))) return;
    try {
      await send(to, message);
    } catch (error) {
      if (refused(error)) await (before === undefined ? store.drop(key) : store.put(key, before));
      throw error;
    }
  };
  const fresh = list.filter((p) => !p.over && !meta.has(noteKey(p.key, "seen")));
  if (fresh.length) {
    await once(noteKey(fresh[0]!.key, "seen"), today, ordersPage(settings, rows, meta, now, true));
    for (const p of fresh.slice(1)) await store.put(noteKey(p.key, "seen"), today);
  }
  const problems: unknown[] = [];
  for (const p of list) for (const kind of ORDER) {
    if (nextDay(p, kind, today) !== today) continue;
    await once(noteKey(p.key, kind), JSON.stringify({ ...p.notes[kind], last: today }), reminder(v, p, kind, today)).catch((error: unknown) => problems.push(error));
  }
  if (problems.length) throw problems.find((e) => e instanceof TelegramError) ?? problems[0];
  await store.put(NEXT, String(nextHour(now, HOUR)));
}
