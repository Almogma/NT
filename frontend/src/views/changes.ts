import type { Change } from "../agent";
import { formatStamp } from "../dates";
import { html, type Html } from "../html";
import { pick, t, term } from "../i18n";
import { outside } from "../view";

const GROUP: Partial<Record<Change["field"], string>> = { israel: "ship", status: "vendor", state: "state", tier: "opp.tier" };

/** A value as the site calls it elsewhere. Prices and scores come written out. */
function value(field: Change["field"], raw: string | null): string {
  if (raw === null || raw === "") return t("unknown");
  if (field === "paypal") return t(["true", "yes"].includes(raw.toLowerCase()) ? "yes" : "no");
  if (field === "payments") return raw.split(/,\s*/).map((p) => term("pay", p)).join(", ");
  const group = GROUP[field];
  return group ? term(group, raw) : raw;
}

export const changeText = (c: Pick<Change, "field" | "before" | "after">): string =>
  c.field === "added" || c.field === "removed"
    ? t(`log.field.${c.field}`)
    : `${t(`log.field.${c.field}`)}: ${t("change.fromto", { before: value(c.field, c.before), after: value(c.field, c.after) })}`;

export const changeLog = (items: Change[]): Html => html`<ul class="claims">${items.map((c) => html`<li>
  <b>${c.url ? outside(c.url, pick(c.title)) : pick(c.title)}</b> <time class="muted">${formatStamp(c.at)}</time>
  <p>${changeText(c)}${c.supplier && c.record === "supplier" && c.field !== "removed" && html` <a href="#/suppliers?id=${c.supplier}">${t("report.store")}</a>`}</p>
</li>`)}</ul>`;
