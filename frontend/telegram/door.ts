/** The price to the owner's door, by the site's own sums (src/door.ts). */
import { notesOf, reachesAmerica, toDoor, type Door, type DoorWay } from "../src/door";
import type { Language } from "../src/data";
import { ships } from "./shipping";
import type { Card } from "./types";
import type { Voice } from "./words";

export function doorOf(card: Card, ilsPer: Record<string, number>): Door | null {
  const { price, product, supplier, shipping } = card;
  if (price.minor === null || !price.currency) return null;
  const whole = price.currency === "JPY" || price.currency === "KRW";
  const country = supplier?.country ?? null;
  const amount = price.minor / (whole ? 1 : 100);
  // The bot's file has rates for the reader's currencies only. For any other, such as zloty, the card brings its own price in shekels.
  const own = price.ils && amount ? { [price.currency]: price.ils / amount } : {};
  return toDoor({
    price: { amount, currency: price.currency }, deposit: price.kind === "deposit", unit: product.unit,
    product: { language: product.language as Language, units: product.holds ?? [] },
    shop: {
      country, israel: { true: "confirmed", false: "no", null: null }[`${ships(shipping.israel)}`] as "confirmed" | "no" | null, rates: shipping.rates ?? [],
      america: reachesAmerica(ships(shipping.shipmycards), ships(shipping.usa), country), netherlands: shipping.netherlands ?? null,
    },
  }, { ilsPer: { ...own, ILS: 1, ...ilsPer }, date: "", source: "" });
}

/** In the reader's currency, or in shekels when it has no rate. */
const cash = (v: Voice, ils: number | null): string => v.about(ils) ?? v.money({ minor: Math.round(ils ?? 0) * 100, currency: "ILS" });
const part = (v: Voice, key: string): string => v.site(`door.part.${key}`)!;
export const wayName = (v: Voice, { way }: DoorWay): string => v.site(`door.way.${way}`)!;
export const without = (v: Voice, { missing }: DoorWay): string => v.list(missing.map((k) => part(v, k)));
export const sumOf = (v: Voice, w: DoorWay): string => v.site(w.missing.length ? "door.sum.atleast" : "door.sum", { price: cash(v, w.total) })!;

/** One short line for a push. */
export function doorLine(v: Voice, card: Card): string | null {
  const door = doorOf(card, v.rates);
  if (!door) return null;
  const [best] = door.ways;
  if (!best) return `🏠 ${v.site(door.closed ? "door.none" : "door.unsaid")}`;
  return `🏠 ${v.site(best.missing.length ? "door.best.atleast" : "door.best", { price: `<b>${cash(v, best.total)}</b>`, way: wayName(v, best), parts: without(v, best) })}`;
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
    ways: door.ways.map((w) => ({ name: wayName(v, w), sum: sumOf(v, w), without: w.missing.length ? v.site("door.missing.short", { parts: without(v, w) })! : null })),
    none: best ? null : v.site(door.closed ? "door.closed" : "door.unknown")!,
    made: best ? { title: v.site("door.breakdown", { way: wayName(v, best) })!, parts: best.parts.map((p) => ({ name: part(v, p.key), price: cash(v, p.ils) })) } : null,
    notes: notesOf(door, card.supplier?.country ?? null).map((n) => v.site(`door.${n}`, { price: cash(v, door.postage_below) })!),
  };
}
