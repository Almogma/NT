/** /plan: what the owner planned, what was bought, and what fits now. Only the owner sees any of it. */
import { BANDS, BOUGHT, NO_PLAN, PLAN, SHORTS, UNITS, countOf, judge, leftOf, planLine, planOf, readPlan, restOf, spent, type Bought, type Plan, type Planned, type Short, type Verdict } from "./plan";
import { assemble, bold, chunk, hash, line, type Button, type Message } from "./render";
import { say, type World } from "./screens";
import type { Store } from "./store";
import { best, reliable } from "./trust";
import type { Card } from "./types";
import { Voice } from "./words";

/** The sure ones of a band before the others. */
const ORDER = BANDS.flatMap((band) => [`fits ${band}`, `maybe ${band}`]);
const ils = (v: Voice, amount: number): string => v.money({ minor: Math.round(amount) * 100, currency: "ILS" });

export function planPage(w: World, note: "plan.bad" | "plan.saved" | null = null, asked = false): Message {
  const v = new Voice(w.settings, w.data.rates, w.now);
  const plan: Planned = w.plan ?? { ...NO_PLAN, bought: [] };
  const left = leftOf(plan);
  const rest = restOf(plan);
  const unset = v.t("plan.unset");
  const row = (unit: Short): string => {
    const limit = plan[unit];
    const [name, done] = [bold(v.unit(UNITS[unit])!), countOf(plan, unit)];
    return `• ${name}: ${!limit ? unset : limit.great ? `${v.t("plan.range", { great: ils(v, limit.great), price: ils(v, limit.max) })}, ${v.t(limit.count === null ? "plan.range.end.any" : "plan.range.end", { n: limit.count ?? 0 })}` : v.t(limit.count === null ? "plan.limit.any" : "plan.limit", { price: ils(v, limit.max), n: limit.count ?? 0 })}${done ? ` · ${v.t("plan.have", { n: done })}` : ""}`;
  };
  const found = w.data.cards.flatMap((card) => {
    const verdict = reliable(card.supplier) && !w.marks.muted.has(card.supplier?.id ?? "") ? judge(card, plan, w.data.rates, w.now) : null;
    return verdict ? [{ card, verdict }] : [];
  });
  const rank = (x: { verdict: Verdict }): number => ORDER.indexOf("band" in x.verdict ? `${x.verdict.is} ${x.verdict.band}` : "");
  const shown = found.filter((x) => rank(x) >= 0).toSorted((a, b) => rank(a) - rank(b) || best(a.card, b.card)).slice(0, 5);
  const last = plan.bought.at(-1);
  const set = SHORTS.some((s) => plan[s]);
  const text = assemble(v, [
    note ? [`${note === "plan.bad" ? "✋" : "✅"} ${v.t(note)}`] : [],
    [`📐 ${bold(say(w.settings, "plan").replace(/^\S+ /, ""))}`],
    [...SHORTS.map(row), `• ${bold(v.t("plan.budget.name"))}: ${plan.budget === null ? unset : `${ils(v, plan.budget)} · ${v.t("plan.spent", { price: ils(v, spent(plan)), left: ils(v, Math.max(0, left!)) })}`}`, rest ? `• ${v.t("plan.rest", { price: ils(v, rest) })}${left !== null && rest > left ? `. ${v.t("plan.rest.over", { price: ils(v, rest - left) })}` : ""}` : null, `• ${v.t(plan.every_language ? "plan.languages.all" : "plan.languages.en")}`],
    plan.bought.length ? [bold(v.t("plan.bought")), ...plan.bought.slice(-5).map((b) => `• ${v.day(new Date(b.at).toISOString())}: ${b.count} × ${v.unit(UNITS[b.unit])}, ${ils(v, b.ils)}`)] : [],
    ...(set ? [[bold(v.t("plan.now"))], ...(shown.length ? shown.map(({ card, verdict }, i) => [`${i + 1}. ${line(v, card)}`, planLine(v, verdict)]) : [[v.t(found.length ? "plan.now.none" : "plan.now.empty")]])] : []),
    [bold(v.t("plan.how")), ...(["plan.how.box", "plan.how.case", "plan.how.budget", "plan.how.bought"] as const).map((k) => `<code>${v.t(k)}</code>`), v.t("plan.how.more")],
  ]);
  const buttons: Button[][] = [
    ...chunk(shown.map(({ card }: { card: Card }, i): Button => ({ text: `${i + 1}`, callback_data: `c:${hash(card.id)}` })), 5),
    [{ text: v.t(plan.every_language ? "plan.button.en" : "plan.button.all"), callback_data: "pl:lang" }],
    last ? [{ text: v.t("plan.button.undo"), callback_data: `pl:undo:${last.id}` }] : [],
    w.plan ? (asked ? [{ text: v.t("plan.button.sure"), callback_data: "pl:clear", style: "danger" }, { text: v.t("button.back"), callback_data: "pl" }] : [{ text: v.t("plan.button.clear"), callback_data: "pl:ask" }]) : [],
    [{ text: v.t("button.menu"), callback_data: "m" }],
  ];
  return { text, photo: null, buttons: buttons.filter((r) => r.length) };
}

type Meta = ReadonlyMap<string, string>;
const bare = (meta: Meta): Plan => {
  const { b, c, budget, every_language } = planOf(meta) ?? NO_PLAN;
  return { b, c, budget, every_language };
};
/** A purchase has the id of the message it was marked under, so that no second call of Telegram counts it again. */
const keep = (store: Store, id: string, { unit, count, ils: cost }: Omit<Bought, "id" | "at">, now: number): Promise<unknown> => store.put(BOUGHT + id, JSON.stringify({ unit, count, ils: cost, at: now }));

/** Says what became of it. Null when nothing was written after the command. */
export async function writePlan(store: Store, meta: Meta, text: string, message: number, now: number): Promise<"plan.bad" | "plan.saved" | null> {
  const asked = text.replace(/^\S+\s*/, "");
  if (!asked) return null;
  const before = bare(meta);
  const written = readPlan(asked, before);
  if (!written) return "plan.bad";
  await store.put(PLAN, JSON.stringify({ ...before, ...written.plan }));
  for (const [i, one] of written.bought.entries()) await keep(store, `m${message}-${i}`, one, now);
  return "plan.saved";
}
/** The buttons of the page. */
export async function pressPlan(store: Store, meta: Meta, what: string, id = ""): Promise<void> {
  if (what === "lang") await store.put(PLAN, JSON.stringify({ ...bare(meta), every_language: !bare(meta).every_language }));
  if (what === "undo" && id) await store.drop(BOUGHT + id);
  if (what === "clear") for (const key of [PLAN, ...[...meta.keys()].filter((k) => k.startsWith(BOUGHT))]) await store.drop(key);
}

// ---------- "I bought it", under a message about an offer ----------

/** `each` is what one costs to the door by our sums, in whole shekels. */
export interface Mark {
  unit: Short;
  count: number;
  each: number;
}
const codeOf = ({ unit, count, each }: Mark): string => `${unit}:${count}:${each}`;
export const boughtButton = (v: Voice, mark: Mark): Button => ({ text: v.t("plan.button.bought"), callback_data: `pb:${codeOf(mark)}` });
const isOurs = (b: Button): boolean => /^p[bnd]:/.test(b.callback_data ?? "");
export function readMark([unit = "", count, each]: (string | undefined)[]): Mark | null {
  const [n, cost] = [Number(count), Number(each)];
  return (unit === "b" || unit === "c") && Number.isInteger(n) && n > 0 && cost >= 0 ? { unit, count: n, each: cost } : null;
}
/** First how many, then a line that can be taken back. The other rows stay as they are. */
export async function pressBought(store: Store, meta: Meta, v: Voice, what: string, mark: Mark, message: number, rows: Button[][], now: number): Promise<{ rows: Button[][]; toast: string | null }> {
  const id = String(message);
  const kept = planOf(new Map([[PLAN, "{}"], ...meta]))!.bought.find((b) => b.id === id);
  const put = (row: Button[]): Button[][] => rows.flatMap((r) => (r.some(isOurs) ? [row] : [r]));
  const undo = (n: number): Button[] => [{ text: v.t("plan.button.kept", { n }), callback_data: `pd:${codeOf(mark)}` }];
  if (what === "pd") {
    await store.drop(BOUGHT + id);
    return { rows: put([boughtButton(v, mark)]), toast: v.t("plan.toast.gone") };
  }
  if (what === "pn") {
    const cost = mark.count * mark.each;
    await keep(store, id, { unit: mark.unit, count: mark.count, ils: cost }, now);
    return { rows: put(undo(mark.count)), toast: v.t("plan.toast.kept", { n: mark.count, price: ils(v, cost) }) };
  }
  if (kept) return { rows: put(undo(kept.count)), toast: v.t("plan.toast.already") };
  return { rows: put(Array.from({ length: Math.min(8, Math.max(4, mark.count)) }, (_, i) => ({ text: String(i + 1), callback_data: `pn:${codeOf({ ...mark, count: i + 1 })}` }))), toast: v.t("plan.toast.how") };
}
