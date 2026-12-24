import { html, type Html } from "../src/html";
import { formatNumber, t } from "../src/i18n";
import { sourceLink } from "../src/view";
import type { SavedScenario } from "./model";
import type { Missing, Outcome } from "./scenario";
import { fact, ils, pill, short, unitName } from "./state";
import { w } from "./text";

export const percent = (n: number): string => `\u2066${formatNumber(Math.round(n))}%\u2069`;
const partName = (m: Missing): string => (m === "price" || m === "quantity" ? w(`c.missing.${m}`) : t(`route.part.${m}`));
/** A sum with a gap in it is a lower bound, and says so. */
export const atLeast = (n: number, missing: Missing[]): string => (missing.length ? w("c.atleast", { amount: ils(n) }) : ils(n));
export const missingText = (missing: Missing[]): string => w("c.missing", { what: missing.map(partName).join(", ") });
/** One scenario's result. The bar shows where the money goes, on a scale shared by all that are compared. */
export function outcomeCard(s: SavedScenario, o: Outcome, most = o.total ?? 0): Html {
  const extras = (o.total ?? 0) - (o.goods ?? 0);
  // Parts that cost nothing on this way only make the list longer.
  const shown = o.parts.filter((p) => p.ils || p.status !== "known");
  return html`<div class="k-out"><div class="k-big"><span>${w("c.total")}</span><b>${o.total === null ? w("unknown") : atLeast(o.total, o.missing)}</b></div>
    ${o.total !== null && most > 0 && html`<span class="k-bar" role="img" aria-label="${w("c.goods")} ${ils(o.goods ?? 0)}"><i class="a" style="width:${(100 * (o.goods ?? 0)) / most}%"></i><i class="b" style="width:${(100 * extras) / most}%"></i></span>`}
    ${o.warnings.length > 0 && html`<div class="row">${o.warnings.map((x) => pill(t(`route.warning.${x}`), "bad"))}</div>`}
    ${o.missing.length > 0 && html`<p class="note warn">${missingText(o.missing)}</p>`}
    <dl class="f">${o.perBox !== null && fact(w("c.box"), atLeast(o.perBox, o.missing))}${o.perCase !== null && fact(w("c.case"), atLeast(o.perCase, o.missing))}${o.depositNow !== null && fact(w("c.deposit"), ils(o.depositNow))}${o.firmShare !== null && fact(w("c.firm"), percent(o.firmShare))}${o.biggest && fact(w("c.biggest"), html`<bdi>${o.biggest.name}</bdi> ${percent(o.biggest.share)}`)}${o.left !== null && fact(w("c.left"), html`<span class="${o.left < 0 && "k-over"}">${o.missing.length ? w("c.atmost", { amount: ils(o.left) }) : ils(o.left)}</span>`)}</dl>
    ${shown.length > 0 && html`<details><summary>${t("routes.parts")}</summary><dl class="f k-parts">${shown.map((p) => html`<div><dt>${t(`route.part.${p.key}`)}</dt><dd>${!p.ils ? w(p.status === "missing" ? "unknown" : "c.nothing") : p.status === "missing" ? w("c.atleast", { amount: ils(p.ils) }) : ils(p.ils)}${p.status === "assumed" && html` <small class="muted">${t("route.status.assumed")}</small>`}</dd>
      ${p.reasons.length + p.sources.length > 0 && html`<dd class="k-why">${p.reasons.map((r) => t(`route.reason.${r}`)).join(" ")} ${p.sources.map((x) => html`${sourceLink(x)} `)}</dd>`}</div>`)}</dl></details>`}
    <p class="muted small">${s.lines.map((l) => `${l.quantity ? formatNumber(l.quantity) : "?"} × ${unitName(l.unit)} ${short(l.product)}`).join(" · ")}</p></div>`;
}
