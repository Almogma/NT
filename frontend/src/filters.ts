import { html } from "./html";
import { t } from "./i18n";
import { icon } from "./icons";
import { load, save } from "./store";

type Field = HTMLInputElement | HTMLSelectElement;

/** The field's own name, without what its control says. */
function label(field: Field): string {
  const copy = field.closest("label")!.cloneNode(true) as HTMLElement;
  for (const control of copy.querySelectorAll("select,input,small")) control.remove();
  return copy.textContent.trim().replace(/\s+/g, " ");
}

/**
 * Every filtered page gets the same tools from its form: the filters in use as chips that can be removed,
 * one button that clears them all, and on a phone a button that folds the form away.
 * A form with data-tucked is folded away on every screen.
 */
let tuckedOpen = ""; // The page whose tucked filters are open. It starts closed, whatever other pages remember.

export function dressFilters(root: HTMLElement): void {
  const form = root.querySelector<HTMLFormElement>("form[data-filters]:not([data-plain])");
  if (!form) return;
  const fields = ([...form.elements] as Field[]).filter((f) => f.matches("select[name],input[name]:not([type=hidden])"));
  const used = fields.filter((f) => (f instanceof HTMLInputElement && f.type === "checkbox" ? f.checked : f.value !== "" && f.name !== "sort"));

  let place = root.querySelector<HTMLElement>("[data-chosen]");
  if (!place) {
    place = document.createElement("div");
    place.className = "chosen";
    form.after(place);
  }
  if (used.length) {
    place.innerHTML = String(html`${used.map((f) => {
      const text = f instanceof HTMLSelectElement ? `${label(f)}: ${f.selectedOptions[0]!.textContent}` : f.type === "checkbox" ? label(f) : `${label(f)}: ${f.value}`;
      return html`<button type="button" class="chosen-one" data-unset="${f.name}" data-value="${f.value}" aria-label="${t("filter.unset", { name: text })}"><bdi>${text}</bdi>${icon("cross")}</button>`;
    })}<button type="button" class="chosen-all" data-unset="">${t("filter.reset")}</button>`);
    place.addEventListener("click", (event) => {
      const chip = (event.target as Element).closest<HTMLElement>("[data-unset]");
      if (!chip) return;
      const { unset: name, value } = chip.dataset;
      for (const f of used) {
        if (name && (f.name !== name || f.value !== value)) continue;
        if (f instanceof HTMLInputElement && f.type === "checkbox") f.checked = false;
        else f.value = "";
      }
      form.dispatchEvent(new Event("input", { bubbles: true }));
    });
  } else if (!root.querySelector(".result-bar")) place.remove();

  if (fields.length < 3 || "ownFold" in form.dataset) return;
  const tucked = "tucked" in form.dataset;
  const page = location.hash.split("?")[0]!;
  if (tuckedOpen !== page) tuckedOpen = "";
  const open = tucked ? tuckedOpen === page : load("filtersOpen", false);
  form.classList.add("foldable");
  form.classList.toggle("open", open);
  const fold = document.createElement("button");
  fold.type = "button";
  fold.className = "filters-fold";
  fold.setAttribute("aria-expanded", String(open));
  fold.innerHTML = String(html`${icon("filter")}<span>${t("do.filters")}</span>${used.length > 0 && html`<b class="tab-count">${used.length}</b>`}`);
  fold.addEventListener("click", () => {
    const now = form.classList.toggle("open");
    fold.setAttribute("aria-expanded", String(now));
    if (tucked) tuckedOpen = now ? page : "";
    else save("filtersOpen", now);
  });
  form.before(fold);
}
