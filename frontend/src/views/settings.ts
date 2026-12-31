import { setTheme, switchLang } from "../actions";
import { today } from "../dates";
import { html, type Html } from "../html";
import { LANGS, lang, t, type Lang } from "../i18n";
import { icon } from "../icons";
import { backup, restore } from "../mine";
import { BANDS, bands, saveBands } from "../msrp";
import { bandLegend, crossRegion } from "../premiums";
import { CURRENCIES } from "../money";
import { displayCurrency } from "../offers";
import { supplierById } from "../data";
import { flag } from "../labels";
import { Damaged } from "../shapes";
import { blocked, save } from "../store";
import { mountWeights, weightSettings } from "./report";
import { download, header, kept, options, section, toast, type View } from "../view";

export const saveBackup = (): void => download(`nt-backup-${today()}.json`, "application/json", backup());

const limits = (): Html => {
  const { at, edges } = bands();
  const field = (name: string, label: string, value: number) =>
    html`<label>${label}<span class="unit"><input type="number" inputmode="decimal" min="0" step="0.1" name="${name}" value="${value}" />%</span></label>`;
  return html`<form class="fields" data-bands>${field("at", t("msrp.settings.at"), at)}${edges.map((edge, i) => field("edge", `${t(`msrp.band.${(["light", "medium", "high", "very_high"] as const)[i]!}`)}, ${t("msrp.settings.upto").toLowerCase()}`, edge))}</form>
    ${bandLegend()}`;
};

export const settingsView: View = {
  render() {
    const theme = document.documentElement.dataset.theme ?? "";
    return html`
      ${header(t("nav.settings"), t("settings.lead"))}
      ${section(t("settings.look"), html`<div class="fields">
        <label>${t("bar.language")}<select name="language">${options(Object.entries(LANGS), lang())}</select></label>
        <label>${t("settings.theme")}<select name="theme">${options([["", t("settings.theme.auto")], ["dark", t("settings.theme.dark")], ["light", t("settings.theme.light")]], theme)}</select></label>
        <label>${t("settings.currency")}<select name="currency">${options(CURRENCIES.map((c): [string, string] => [c, c]), displayCurrency())}</select></label>
      </div>`)}
      ${section(t("msrp.settings"), html`<p>${t("msrp.settings.lead")}</p>
        <div data-limits>${limits()}</div>
        <label class="check"><input type="checkbox" name="crossRegion" ${crossRegion() && "checked"} />${t("msrp.settings.cross")}</label>
        <div class="actions"><button type="button" class="small" data-reset-bands>${t("msrp.settings.reset")}</button></div>`)}
      ${weightSettings()}
      ${section(t("block.title"), blocked.size
        ? html`<ul class="claims">${[...blocked].map((id) => { const s = supplierById.get(id); return html`<li class="row-between"><span>${s && flag(s.country)} <a href="#/suppliers?id=${id}">${s?.name ?? id}</a></span><button type="button" class="small" data-block="${id}">${t("block.undo")}</button></li>`; })}</ul>`
        : html`<p>${t("block.none")}</p>`, { text: t("block.stores"), hash: "#/suppliers" })}
      ${section(t("settings.search"), html`<p>${t("settings.search.text")}</p><p><a class="button" href="#/agents?tab=settings">${icon("sliders")}${t("settings.search.open")}</a></p>`)}
      ${section(t("settings.data"), html`<p>${t("settings.data.text")}</p>
        <div class="actions"><button type="button" class="primary" data-backup>${t("settings.backup")}</button><label class="button">${t("settings.restore")}<input type="file" class="sr" accept="application/json,.json" data-restore /></label></div>`)}
      ${section(t("nav.alerts"), html`<p><a class="button" href="#/alerts">${icon("bell")}${t("alerts.tab.rules")}</a> <a class="button" href="#/alerts?tab=channels">${t("alerts.tab.channels")}</a></p>`)}
      ${section(t("settings.keys"), html`<p><kbd>/</kbd> <kbd>Ctrl K</kbd> ${t("settings.keys.search")}</p>`)}
      ${section(t("settings.about"), html`<p>${t("settings.about.text")}</p>`)}
    `;
  },
  mount(root) {
    mountWeights(root);
    root.querySelector("[data-backup]")!.addEventListener("click", saveBackup);
    const box = root.querySelector("[data-limits]")!;
    root.querySelector("[data-reset-bands]")!.addEventListener("click", () => {
      kept(saveBands(BANDS));
      box.innerHTML = String(limits());
    });
    root.addEventListener("change", async (event) => {
      const field = event.target as HTMLInputElement;
      if (field.name === "crossRegion") kept(save("msrpCrossRegion", field.checked));
      const form = field.closest<HTMLFormElement>("[data-bands]");
      if (form) {
        const data = new FormData(form);
        const [a, b, c, d] = data.getAll("edge").map(Number);
        if (saveBands({ at: Number(data.get("at")), edges: [a!, b!, c!, d!] })) box.innerHTML = String(limits());
        else toast(t("msrp.settings.invalid"));
        return;
      }
      if (field.name === "language") switchLang(field.value as Lang);
      if (field.name === "theme") setTheme((field.value || null) as "dark" | "light" | null);
      if (field.name === "currency") {
        kept(save("currency", field.value));
      }
      if (!("restore" in field.dataset) || !field.files?.[0]) return;
      const text = await field.files[0].text();
      field.value = "";
      toast(t("settings.restore.confirm"), {
        label: t("settings.restore.do"),
        run: () => {
          try {
            restore(text);
          } catch (error) {
            return toast(error instanceof Damaged ? t("settings.restore.damaged", { parts: error.parts.join(", ") }) : t("settings.restore.failed"));
          }
          location.reload(); // Everything in memory still holds the old data.
        },
      });
    });
  },
};
