/** Chooses which kinds of news about a supplier matter to you. */
import { supplierById } from "./data";
import { html } from "./html";
import { t } from "./i18n";
import { isFollowed, toggleFollow } from "./mine";
import { openSheet } from "./sheet";
import { kept, rerender } from "./view";
import { KINDS, saveWatch, WATCHED, watching, type Watched } from "./watches";

export function openWatch(id: string): void {
  const now = watching(id);
  const sheet = openSheet(t("watch.settings.of", { name: supplierById.get(id)!.name }), html`<form class="stack">
    <p class="muted">${t("watch.settings.lead")}</p>
    <div class="checks checks-one">${WATCHED.map((k) => html`<label><input type="checkbox" name="topic" value="${k}" ${now.includes(k) && "checked"} />${t(`watch.topic.${k}`)}</label>`)}</div>
    <div class="actions"><button type="submit" class="primary">${t("do.save")}</button><button type="button" data-rule>${t("watch.rule")}</button></div>
  </form>`);
  const store = (): Watched[] => {
    const topics = new FormData(sheet.querySelector("form")!).getAll("topic") as Watched[];
    // Choosing what to hear about is also following.
    if (!isFollowed("supplier", id)) toggleFollow("supplier", id);
    kept(saveWatch(id, topics), "watch.saved");
    sheet.close();
    return topics;
  };
  sheet.querySelector("form")!.addEventListener("submit", () => {
    store();
    rerender();
  });
  sheet.querySelector("[data-rule]")!.addEventListener("click", () => {
    const kinds = store().flatMap((k) => KINDS[k]);
    location.hash = `#/alerts?supplier=${id}${kinds.length ? `&kinds=${kinds.join(",")}` : ""}`;
  });
}
