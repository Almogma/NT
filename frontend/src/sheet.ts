import { html, type Html } from "./html";
import { t } from "./i18n";
import { icon } from "./icons";

/** One window for every form that opens over a page: a side panel on a computer, a sheet on a phone. */
export function openSheet(title: string, body: Html): HTMLDialogElement {
  const dialog = document.querySelector<HTMLDialogElement>("#sheet")!;
  // A copy without the last sheet's listeners.
  const sheet = dialog.cloneNode(false) as HTMLDialogElement;
  sheet.removeAttribute("open");
  dialog.replaceWith(sheet);
  sheet.setAttribute("aria-label", title);
  sheet.innerHTML = String(html`<div class="sheet-head"><h2>${title}</h2><button type="button" class="icon-only" data-close aria-label="${t("do.close")}">${icon("cross")}</button></div><div class="sheet-body">${body}</div>`);
  sheet.addEventListener("click", (event) => {
    if (event.target === sheet || (event.target as Element).closest("[data-close]")) sheet.close();
  });
  sheet.addEventListener("submit", (event) => event.preventDefault());
  sheet.showModal();
  return sheet;
}
