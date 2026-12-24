import { html, type Html } from "../src/html";
import { formatNumber } from "../src/i18n";
import type { SavedScenario } from "./model";
import type { Outcome } from "./scenario";
import { fact, ils, short, unitName } from "./state";
import { w } from "./text";

export const percent = (n: number): string => `\u2066${formatNumber(Math.round(n))}%\u2069`;
/** One scenario's result. The bar shows where the money goes, on a scale shared by all that are compared. */
export function outcomeCard(s: SavedScenario, o: Outcome, most = o.total ?? 0): Html {
  const parts = ([["goods", o.goods], ["ship", o.shipping], ["forwarding", o.forwarding], ["fees", o.fees], ["duty", o.duty], ["vat", o.vat]] as const).filter(([, n]) => n !== null && n > 0) as [("goods" | "ship" | "forwarding" | "fees" | "duty" | "vat"), number][];
  const extras = parts.filter(([k]) => k !== "goods").reduce((sum, [, n]) => sum + n, 0);
  return html`<div class="k-out"><div class="k-big"><span>${w("c.total")}</span><b>${o.total === null ? w("unknown") : ils(o.total)}</b></div>
    ${o.total !== null && most > 0 && html`<span class="k-bar" role="img" aria-label="${w("c.goods")} ${ils(o.goods ?? 0)}"><i class="a" style="width:${(100 * (o.goods ?? 0)) / most}%"></i><i class="b" style="width:${(100 * extras) / most}%"></i></span>`}
    ${o.missing.length > 0 && html`<p class="note warn">${w("c.missing", { what: o.missing.map((m) => w(`c.missing.${m}`)).join(", ") })}</p>`}
    <dl class="f">${parts.map(([k, n]) => fact(w(`c.${k}`), ils(n)))}${o.perBox !== null && fact(w("c.box"), ils(o.perBox))}${o.perCase !== null && fact(w("c.case"), ils(o.perCase))}${o.depositNow !== null && fact(w("c.deposit"), ils(o.depositNow))}${o.firmShare !== null && fact(w("c.firm"), percent(o.firmShare))}${o.biggest && fact(w("c.biggest"), html`<bdi>${o.biggest.name}</bdi> ${percent(o.biggest.share)}`)}${o.left !== null && fact(w("c.left"), html`<span class="${o.left < 0 && "k-over"}">${ils(o.left)}</span>`)}</dl>
    <p class="muted small">${s.lines.map((l) => `${l.quantity ? formatNumber(l.quantity) : "?"} × ${unitName(l.unit)} ${short(l.product)}`).join(" · ")}</p></div>`;
}
