import { addCollection, collections, removeCollection, renameCollection, setMember } from "./collections";
import { supplierById } from "./data";
import { html } from "./html";
import { formatNumber, t } from "./i18n";
import { icon } from "./icons";
import { openSheet } from "./sheet";
import { kept, rerender, toast } from "./view";

/** Puts one store into the owner's collections, and is where they are made, renamed and deleted. */
export function openCollections(store: string): void {
  const s = supplierById.get(store);
  if (!s) return;
  const sheet = openSheet(`${t("coll.title")}: ${s.name}`, html`<p class="muted">${t("coll.lead")}</p><div data-list></div>
    <form class="row-between"><label class="grow">${t("coll.new")}<input name="name" maxlength="60" dir="auto" aria-label="${t("coll.name")}" /></label><button type="submit" class="primary">${t("coll.create")}</button></form>`);
  const box = sheet.querySelector<HTMLElement>("[data-list]")!;
  const draw = () => {
    box.innerHTML = String(html`<ul class="coll-list">${collections().map((c) => html`<li>
      <label class="check"><input type="checkbox" value="${c.id}" ${c.stores.includes(store) && "checked"} /><span><bdi>${c.name}</bdi> <small class="muted">${formatNumber(c.stores.length)}</small></span></label>
      <button type="button" class="small icon-only" data-rename="${c.id}" aria-label="${t("coll.rename", { name: c.name })}" title="${t("coll.rename", { name: c.name })}">${icon("note")}</button>
      <button type="button" class="small icon-only danger" data-drop="${c.id}" aria-label="${t("coll.delete", { name: c.name })}" title="${t("coll.delete", { name: c.name })}">${icon("cross")}</button></li>`)}</ul>`);
  };
  draw();
  box.addEventListener("change", (event) => {
    const field = event.target as HTMLInputElement;
    if (field.type === "checkbox") kept(setMember(field.value, store, field.checked));
    else kept(renameCollection(field.dataset.name!, field.value.trim() || collections().find((c) => c.id === field.dataset.name)!.name));
    draw();
  });
  box.addEventListener("click", (event) => {
    const button = (event.target as Element).closest("button");
    if (button?.dataset.rename) {
      const found = collections().find((c) => c.id === button.dataset.rename)!;
      const label = button.closest("li")!.querySelector("label")!;
      label.outerHTML = String(html`<input data-name="${found.id}" value="${found.name}" maxlength="60" dir="auto" aria-label="${t("coll.name")}" />`);
      box.querySelector<HTMLInputElement>("[data-name]")!.focus();
    }
    if (button?.dataset.drop) {
      if (button.dataset.sure) {
        kept(removeCollection(button.dataset.drop));
        draw();
      } else {
        button.dataset.sure = "1";
        button.classList.remove("icon-only");
        button.textContent = t("coll.sure");
      }
    }
  });
  sheet.querySelector("form")!.addEventListener("submit", (event) => {
    const field = (event.target as HTMLFormElement).querySelector("input")!;
    if (!field.value.trim()) return toast(t("coll.needname"));
    kept(addCollection(field.value.trim(), [store]));
    field.value = "";
    draw();
  });
  sheet.addEventListener("close", rerender);
}
