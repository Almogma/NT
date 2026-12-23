import { html } from "./html";
import { t } from "./i18n";
import { addList, canSave } from "./lists";
import { openSheet } from "./sheet";
import { kept, params, toast } from "./view";

/** A name made of what the filters say, for the user to keep or change. */
function suggestName(form: HTMLFormElement): string {
  const parts = [...form.elements].flatMap((field) => {
    if (field instanceof HTMLSelectElement) return field.value && field.name !== "sort" ? [field.selectedOptions[0]!.text] : [];
    if (field instanceof HTMLInputElement && field.type === "checkbox") return field.checked ? [field.closest("label")!.textContent!.trim()] : [];
    return field instanceof HTMLInputElement && field.type === "search" && field.value ? [field.value] : [];
  });
  return parts.join(", ").slice(0, 80);
}

export function saveList(page: string, form: HTMLFormElement): void {
  if (!canSave(page)) return;
  const sheet = openSheet(t("lists.save"), html`<form class="stack">
    <p class="muted">${t("lists.lead")}</p>
    <label>${t("lists.name")}<input name="name" maxlength="80" value="${suggestName(form)}" dir="auto" /></label>
    <div class="actions"><button type="submit" class="primary">${t("do.save")}</button></div>
  </form>`);
  sheet.querySelector("form")!.addEventListener("submit", () => {
    const name = sheet.querySelector("input")!.value.trim();
    if (!name) return toast(t("lists.name.needed"));
    if (kept(addList(name, page, params()))) toast(t("lists.saved"), { label: t("lists.all"), run: () => (location.hash = "#/watchlist") });
    sheet.close();
  });
}
