import type { OfferState } from "./data";
import { formatDate, formatShortDate } from "./dates";
import { html, type Html } from "./html";
import { formatMoney } from "./money";

export interface Bar {
  label: Html | string;
  value: number;
  text: string;
  /** Drawn quieter, for listings nobody can order from. */
  quiet?: boolean;
  title: string;
}

/** Horizontal bars from zero, with the value at the tip. The full numbers are in the table beside it. */
export function bars(rows: Bar[], label: string): Html {
  const max = Math.max(...rows.map((r) => r.value));
  return html`<ul class="bars" aria-label="${label}">
    ${rows.map((r) => html`<li class="${r.quiet && "quiet-bar"}" title="${r.title}"><span class="bar-label">${r.label}</span><span class="bar-track"><span class="bar-fill" style="width:${(r.value / max) * 100}%"></span><span class="bar-value">${r.text}</span></span></li>`)}
  </ul>`;
}

export interface Reading {
  at: string;
  price: number;
  state: OfferState;
}

/** Round steps for an axis, so its numbers are easy to read. */
export function ticks(low: number, high: number, count = 4): number[] {
  const raw = (high - low || high || 1) / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw)!;
  const start = Math.floor(low / step) * step;
  const out = [start];
  while (out.at(-1)! < high) out.push(Number((out.at(-1)! + step).toPrecision(12)));
  return out;
}

/** A shop's price over time. A price holds until the next reading, so the line moves in steps. */
export function priceLine(points: Reading[], currency: string, name: string): Html {
  const [W, H, left, bottom] = [640, 220, 64, 28];
  const times = points.map((p) => Date.parse(p.at));
  const [from, to] = [times[0]!, times.at(-1)!];
  const prices = points.map((p) => p.price);
  const pad = Math.max((Math.max(...prices) - Math.min(...prices)) * 0.15, Math.max(...prices) * 0.03);
  const axis = ticks(Math.max(0, Math.min(...prices) - pad), Math.max(...prices) + pad);
  const [low, high] = [axis[0]!, axis.at(-1)!];
  const x = (time: number) => left + ((time - from) / Math.max(to - from, 1)) * (W - left - 20);
  const y = (price: number) => 10 + (1 - (price - low) / (high - low)) * (H - bottom - 10);
  const line = points.map((p, i) => (i === 0 ? `M${x(times[0]!)} ${y(p.price)}` : `H${x(times[i]!)}V${y(p.price)}`)).join("");
  // Time runs left to right in both languages, as on every price chart.
  return html`<svg class="line-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${name}" direction="ltr">
    ${axis.map((v) => html`<path class="grid" d="M${left} ${y(v)}H${W - 20}" /><text x="${left - 8}" y="${y(v) + 4}" text-anchor="end">${formatMoney(v, currency)}</text>`)}
    <text x="${left}" y="${H - 6}">${formatShortDate(points[0]!.at)}</text><text x="${W - 20}" y="${H - 6}" text-anchor="end">${formatShortDate(points.at(-1)!.at)}</text>
    <path class="line" d="${line}" />
    ${points.map((p, i) => html`<g class="point"><title>${formatDate(p.at)}: ${formatMoney(p.price, currency)}</title><circle class="hit" cx="${x(times[i]!)}" cy="${y(p.price)}" r="14" /><circle cx="${x(times[i]!)}" cy="${y(p.price)}" r="4.5" /></g>`)}
  </svg>`;
}
