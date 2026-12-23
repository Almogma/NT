import { html, type Html } from "../html";
import { formatNumber, t, tn } from "../i18n";
import { icon } from "../icons";
import { alertHash, itemsIn, listHash, newIn, type SavedList } from "../lists";

/** One saved list: its name, how many fit now and what is new since it was last opened. */
export function listRow(list: SavedList, tools = false): Html {
  const fresh = newIn(list).length;
  return html`<li class="list-row">
    <a href="${listHash(list)}"><b dir="auto">${list.name}</b><small>${t("lists.count", { n: formatNumber(itemsIn(list).length) })}</small></a>
    ${fresh > 0 && html`<span class="tag urgent">${tn("lists.new", fresh)}</span>`}
    ${tools && html`<span class="list-tools">
      <a class="button icon-only" href="${alertHash(list)}" aria-label="${t("do.alert")}: ${list.name}" title="${t("do.alert")}">${icon("bell")}</a>
      <button type="button" class="icon-only" data-rename="${list.id}" aria-label="${t("lists.rename", { name: list.name })}" title="${t("lists.rename", { name: list.name })}">${icon("note")}</button>
      <button type="button" class="icon-only" data-unlist="${list.id}" aria-label="${t("do.delete")}: ${list.name}" title="${t("do.delete")}">${icon("cross")}</button></span>`}
  </li>`;
}
