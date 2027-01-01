/** The price to the owner's door, by the site's own sums (src/door.ts). */
import { notesOf, reachesAmerica, toDoor, warned, type Door, type DoorWay } from "../src/door";
import type { Language } from "../src/data";
import { ships } from "./shipping";
import { taxedTogether } from "../src/ways";
import type { Card } from "./types";
import type { Voice } from "./words";

export function doorOf(card: Card, ilsPer: Record<string, number>, units = 1): Door | null {
  const { price, product, supplier, shipping } = card;
  if (price.minor === null || !price.currency) return null;
  const whole = price.currency === "JPY" || price.currency === "KRW";
  const country = supplier?.country ?? null;
  const amount = price.minor / (whole ? 1 : 100);
  // The bot's file has rates for the reader's currencies only. For any other, such as zloty, the card brings its own price in shekels.
  const own = price.ils && amount ? { [price.currency]: price.ils / amount } : {};
  return toDoor({
    price: { amount, currency: price.currency }, deposit: price.kind === "deposit", unit: product.unit, units,
    product: { language: product.language as Language, units: product.holds ?? [] },
    shop: {
      country, israel: { true: "confirmed", false: "no", null: null }[`${ships(shipping.israel)}`] as "confirmed" | "no" | null, rates: shipping.rates ?? [],
      america: reachesAmerica(ships(shipping.shipmycards), ships(shipping.usa), country), netherlands: shipping.netherlands ?? null, minimum: shipping.minimum ?? null, usa_duty: shipping.usa_duty ?? null,
    },
  }, { ilsPer: { ...own, ILS: 1, ...ilsPer }, date: "", source: "" });
}

/** In the reader's currency, or in shekels when it has no rate. */
export const cash = (v: Voice, ils: number | null): string => v.about(ils) ?? v.money({ minor: Math.round(ils ?? 0) * 100, currency: "ILS" });
const part = (v: Voice, key: string): string => v.site(`door.part.${key}`)!;
export const wayName = (v: Voice, { way }: DoorWay): string => v.site(`door.way.${way}`)!;
export const without = (v: Voice, { missing }: DoorWay): string => v.list(missing.map((k) => part(v, k)));
export const sumOf = (v: Voice, w: DoorWay): string => v.site(w.missing.length ? "door.sum.atleast" : "door.sum", { price: cash(v, w.total) })!;

const caution = (v: Voice, w: DoorWay): string[] => warned(w).map((x) => v.site(`door.warn.${x}`)!);
function barred(v: Voice, { closed, least }: Door, text: "short" | "long"): string {
  if (least?.amount) return v.site("door.least.amount", { amount: v.money({ minor: Math.round(least.amount.amount * (least.amount.currency === "JPY" || least.amount.currency === "KRW" ? 1 : 100)), currency: least.amount.currency }) })!;
  if (least) return v.site("door.least.boxes", { n: v.number(least.boxes ?? 0) })!;
  return text === "short" ? v.site(closed ? "door.none" : "door.unsaid")! : v.site(closed ? "door.closed" : "door.unknown")!;
}

/** One short line for a push. */
export function doorLine(v: Voice, card: Card): string | null {
  const door = doorOf(card, v.rates);
  if (!door) return null;
  const [best] = door.ways;
  if (!best) return `🏠 ${barred(v, door, "short")}`;
  return `🏠 ${v.site(best.missing.length ? "door.best.atleast" : "door.best", { price: `<b>${cash(v, best.total)}</b>`, way: wayName(v, best), parts: without(v, best) })}${caution(v, best).map((x) => `. ⚠️ ${x}`).join("")}`;
}
/** The sum alone, for a list. */
export function doorSum(v: Voice, card: Card): string | null {
  const best = doorOf(card, v.rates)?.ways[0];
  return best ? `🏠 ${sumOf(v, best)}` : null;
}

export interface DoorText {
  title: string;
  /** Every way with its sum and what the sum leaves out, or one line that says why there is none. */
  ways: { name: string; sum: string; without: string | null }[];
  none: string | null;
  /** What the best way is made of. */
  made: { title: string; parts: { name: string; price: string }[] } | null;
  notes: string[];
}
export function doorText(v: Voice, card: Card): DoorText | null {
  const door = doorOf(card, v.rates);
  if (!door) return null;
  const [best] = door.ways;
  return {
    title: v.site("door.title")!,
    ways: door.ways.map((w) => ({ name: wayName(v, w), sum: sumOf(v, w), without: [w.missing.length ? v.site("door.missing.short", { parts: without(v, w) })! : null, ...caution(v, w)].filter(Boolean).join(". ") || null })),
    none: best ? null : barred(v, door, "long"),
    made: best ? { title: v.site("door.breakdown", { way: wayName(v, best) })!, parts: best.parts.map((p) => ({ name: part(v, p.key), price: cash(v, p.ils) })) } : null,
    notes: notesOf(door, card.supplier?.country ?? null).map((n) => v.site(`door.${n}`, { price: cash(v, door.postage_below), hours: taxedTogether() })!),
  };
}
