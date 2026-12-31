import type { Change } from "../agent";
import { formatStamp } from "../dates";
import { html, type Html } from "../html";
import { lang, pick, t, term, tn } from "../i18n";
import { countOf, kindName } from "../labels";
import { outside } from "../view";

const GROUP: Partial<Record<Change["field"], string>> = { israel: "ship", usa: "place", arizona: "place", shipmycards: "place", status: "vendor", state: "state", tier: "opp.tier", stage: "opp.stage", health: "log.health", flag: "log.flag" };

/** A value as the site calls it elsewhere. Prices and scores come written out. */
export function value(field: Change["field"], raw: string | null): string {
  if (raw === null || raw === "") return t(field === "risks" ? "risks.open.none" : "unknown");
  if (field === "paypal" || field === "tax") return t(["true", "yes"].includes(raw.toLowerCase()) ? "yes" : "no");
  // The rules behind risk signs have no names. How many are open says what changed.
  if (field === "risks") return tn("risks.open", raw.split(",").length);
  if (field === "payments") return raw.split(/,\s*/).map((p) => term("pay", p)).join(", ");
  // "blister_case=144 blister, ...", as the monitoring keeps it.
  if (field === "packaging") return raw.replace(/(\w+)=(\d+) (\w+)/g, (_, unit: string, n: string, holds: string) => `${kindName(unit)}: ${countOf(Number(n), holds)}`);
  const group = GROUP[field];
  return group ? term(group, raw) : raw;
}

/** The reader's language where the text has both. Changes from before both were kept have only one. */
const side = (field: Change["field"], raw: string | null, hebrew?: string | null) =>
  value(field, (lang() === "he" && hebrew) || raw);

export const sides = (c: Pick<Change, "field" | "before" | "after"> & Partial<Change>): { before: string; after: string } =>
  ({ before: side(c.field, c.before, c.before_he), after: side(c.field, c.after, c.after_he) });
export const changeText = (c: Pick<Change, "field" | "before" | "after"> & Partial<Change>): string =>
  c.field === "flag" ? `${t("log.field.flag")}: ${value("flag", c.after)}` :
  c.field === "added" || c.field === "removed"
    ? t(`log.field.${c.field}`)
    : `${t(`log.field.${c.field}`)}: ${t("change.fromto", sides(c))}`;

export const changeLog = (items: Change[]): Html => html`<ul class="claims">${items.map((c) => html`<li>
  <b>${c.url ? outside(c.url, pick(c.title)) : pick(c.title)}</b> <time class="muted">${formatStamp(c.at)}</time>
  <p>${changeText(c)}${c.supplier && c.record === "supplier" && c.field !== "removed" && html` <a href="#/suppliers?id=${c.supplier}">${t("report.store")}</a>`}</p>
</li>`)}</ul>`;
