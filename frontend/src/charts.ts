import { formatDate, formatShortDate } from "./dates";
import { html, type Html } from "./html";

export interface Bar {
  label: Html | string;
  value: number;
  text: string;
  /** Drawn quieter, for listings nobody can order from. */
  quiet?: boolean;
  title: string;
}

/** Horizontal bars from zero, with the value at the tip. Pass `most` so charts side by side share a scale. */
export function bars(rows: Bar[], label: string, most = 0): Html {
  const max = Math.max(most, ...rows.map((r) => r.value)) || 1;
  return html`<ul class="bars" aria-label="${label}">
    ${rows.map((r) => html`<li class="${r.quiet && "quiet-bar"}" title="${r.title}"><span class="bar-label">${r.label}</span><span class="bar-track"><span class="bar-fill" style="width:${(r.value / max) * 100}%"></span><span class="bar-value">${r.text}</span></span></li>`)}
  </ul>`;
}

export interface Reading {
  at: string;
  value: number;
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

/**
 * A shop's price over time. A price holds until the next reading, so the line moves in steps.
 * The dashed line is a fixed level to compare with, such as the official price.
 */
export function stepLine(points: Reading[], format: (value: number) => string, name: string, level: { steps: { from: string | null; amount: number }[]; label: string } | null = null, until: string | null = null): Html {
  const [W, H, left, bottom] = [640, 220, 64, 28];
  const times = points.map((p) => Date.parse(p.at));
  // The last value stands until the last time it was read.
  const [from, to] = [times[0]!, Math.max(times.at(-1)!, until ? Date.parse(until) : 0)];
  const values = [...points.map((p) => p.value), ...(level?.steps.map((s) => s.amount) ?? [])];
  const [least, most] = [Math.min(...values), Math.max(...values)];
  const pad = Math.max((most - least) * 0.15, Math.abs(most) * 0.03);
  const axis = ticks(least < 0 ? least - pad : Math.max(0, least - pad), most + pad);
  const [low, high] = [axis[0]!, axis.at(-1)!];
  const x = (time: number) => left + ((time - from) / Math.max(to - from, 1)) * (W - left - 20);
  const y = (value: number) => 10 + (1 - (value - low) / (high - low)) * (H - bottom - 10);
  const line = points.map((p, i) => (i === 0 ? `M${x(times[0]!)} ${y(p.value)}` : `H${x(times[i]!)}V${y(p.value)}`)).join("");
  // A step from before the first point starts at the edge.
  const standard = level?.steps.map((s, i) => {
    const at = x(Math.min(to, Math.max(from, s.from ? Date.parse(s.from) : from)));
    return i === 0 ? `M${left} ${y(s.amount)}` : `H${at}V${y(s.amount)}`;
  }).join("");
  // Time runs left to right in both languages, as on every price chart.
  return html`<div class="chart-scroll" tabindex="0" role="region" aria-label="${name}"><svg class="line-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${name}" direction="ltr">
    ${axis.map((v) => html`<path class="grid" d="M${left} ${y(v)}H${W - 20}" /><text x="${left - 8}" y="${y(v) + 4}" text-anchor="end">${format(v)}</text>`)}
    <text x="${left}" y="${H - 6}">${formatShortDate(points[0]!.at)}</text><text x="${W - 20}" y="${H - 6}" text-anchor="end">${formatShortDate(new Date(to).toISOString())}</text>
    ${level && html`<path class="level" d="${standard}H${W - 20}" /><text x="${W - 20}" y="${y(level.steps.at(-1)!.amount) - 6}" text-anchor="end">${level.label}</text>`}
    <path class="line" d="${line}H${x(to)}" />
    ${points.map((p, i) => html`<g class="point"><title>${formatDate(p.at)}: ${format(p.value)}</title><circle class="hit" cx="${x(times[i]!)}" cy="${y(p.value)}" r="14" /><circle cx="${x(times[i]!)}" cy="${y(p.value)}" r="4.5" /></g>`)}
  </svg></div>`;
}
