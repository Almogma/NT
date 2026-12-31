/** The price to the door beside the offers of the site. The sums are in door.ts. */
import { productById, supplierById, type Money, type Offer, type Supplier } from "./data";
import { formatDate } from "./dates";
import { accepts, destinationsOf, type PlaceAnswer } from "./destinations";
import { notesOf, reachesAmerica, toDoor, warned, type Door, type DoorWay } from "./door";
import { html, type Html } from "./html";
import { formatNumber, list, t } from "./i18n";
import { icon } from "./icons";
import { priceText, rates } from "./money";
import { sourceLink } from "./view";
import { taxedTogether } from "./ways";

export interface Asked {
  price: Money | null;
  price_kind?: Offer["price_kind"];
  product: string;
  unit: string | null;
  supplier: string | null;
  state?: string | null;
  /** How many of it in one order. One when left out. */
  units?: number;
}

const said = (a: PlaceAnswer): boolean | null => (accepts(a) ? true : a.status === "unsupported" || a.status === "restricted" ? false : null);
/** The same answers as reaches_netherlands in backend/ntintel/shipping.py. */
function reachesNetherlands(s: Supplier, europe: PlaceAnswer, refuses: boolean): boolean | null {
  if (refuses || europe.status === "unsupported") return false;
  if (europe.netherlands) return europe.netherlands === "no" ? false : accepts(europe) ? true : null;
  return s.country === "NL" || s.shipping.rates?.some((r) => r.to === "NL") ? true : null;
}

export function doorFor({ price, price_kind, product, unit, supplier, units }: Asked): Door | null {
  const [p, s] = [productById.get(product), supplierById.get(supplier ?? "")];
  if (!price || !p || !s) return null;
  const to = destinationsOf(s);
  const refuses = ["unsupported", "restricted"].includes(s.shipping.shipmycards?.status ?? "");
  return toDoor({
    price, deposit: price_kind === "deposit", unit, units, product: p,
    shop: { country: s.country, israel: s.shipping.status, rates: s.shipping.rates ?? [], israel_rate: s.shipping.israel_rate, america: refuses ? false : reachesAmerica(said(to.shipmycards), said(to.usa), s.country), netherlands: reachesNetherlands(s, to.europe, refuses), minimum: s.shipping.minimum_order, usa_duty: s.shipping.usa_duty?.paid },
  }, rates());
}

const shekels = (amount: number): string => priceText({ amount: Math.round(amount), currency: "ILS" });
const without = ({ missing }: DoorWay): string => list(missing.map((k) => t(`door.part.${k}`)));

const caution = (w: DoorWay): string => warned(w).map((x) => `. ${t(`door.warn.${x}`)}`).join("");
/** Why there is no way, or null when there is one. */
const barred = ({ closed, least }: Door, text: "short" | "long"): string =>
  least ? (least.amount ? t("door.least.amount", { amount: priceText(least.amount) }) : t("door.least.boxes", { n: formatNumber(least.boxes!) }))
  : text === "short" ? t(closed ? "door.none" : "door.unsaid") : t(closed ? "door.closed" : "door.unknown");
/** A way's sum in shekels, said as a lower bound while something is missing. */
export const sumText = (w: DoorWay): string => t(w.missing.length ? "door.sum.atleast" : "door.sum", { price: shekels(w.total) });
/** What the sum leaves out and what may stop it, for the small print beside a sum. Empty when nothing. */
export const gapText = (w: DoorWay): string => [w.missing.length > 0 && t("door.missing.short", { parts: without(w) }), ...warned(w).map((x) => t(`door.warn.${x}`))].filter(Boolean).join(". ");
/** The best way to the door for one unit, or null when there is no price or no way. */
export const bestWay = (asked: Asked): DoorWay | null => doorFor(asked)?.ways[0] ?? null;

/** One line beside a price that can be paid. */
export function doorLine(asked: Asked): Html | false {
  // What is sold out has no price to pay.
  const door = asked.state === "sold_out" ? null : doorFor(asked);
  if (!door) return false;
  const [best] = door.ways;
  const text = best
    ? t(best.missing.length ? "door.best.atleast" : "door.best", { price: shekels(best.total), way: t(`door.way.${best.way}`), parts: without(best) }) + caution(best)
    : barred(door, "short");
  return html`<span class="door-line ${!best && "none"}">${icon("home")}<span>${text}</span></span>`;
}

/** Every way, what the best one is made of, and what the sums do not hold. */
export function doorDetails(asked: Asked): Html | false {
  const door = doorFor(asked);
  if (!door) return false;
  const [best] = door.ways;
  if (!best) return html`<p class="quiet">${barred(door, "long")}</p>`;
  return html`<p class="muted">${t("door.title")}</p>
    <dl class="facts cost door-ways">${door.ways.map((w) => html`<div class="${w === best && "best"}"><dt>${t(`door.way.${w.way}`)}</dt><dd><b>${sumText(w)}</b>${gapText(w) && html`<small class="block muted">${gapText(w)}</small>`}</dd></div>`)}</dl>
    <h3>${t("door.breakdown", { way: t(`door.way.${best.way}`) })}</h3>
    <dl class="facts cost">${best.parts.map((p) => html`<div><dt>${t(`door.part.${p.key}`)}</dt><dd>${shekels(p.ils!)} ${p.sources.filter((s) => s.url).map((s) => sourceLink(s))}</dd></div>`)}
      <div class="sum"><dt>${t(best.missing.length ? "hot.cost.sofar" : "hot.cost.total")}</dt><dd><b>${shekels(best.total)}</b></dd></div></dl>
    <ul class="points points-limit">${notesOf(door, supplierById.get(asked.supplier ?? "")?.country ?? null).map((n) => html`<li>${icon("question")}<span>${t(`door.${n}`, { price: shekels(door.postage_below ?? 0), hours: formatNumber(taxedTogether()) })}</span></li>`)}</ul>
    ${rates()?.date && html`<p class="fine">${t("msrp.converted", { date: formatDate(rates()!.date) })}</p>`}`;
}
