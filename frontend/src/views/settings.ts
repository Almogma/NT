import { setTheme, switchLang } from "../actions";
import { today } from "../dates";
import { html } from "../html";
import { LANGS, lang, t, type Lang } from "../i18n";
import { icon } from "../icons";
import { backup, restore } from "../mine";
import { CURRENCIES } from "../money";
import { displayCurrency } from "../offers";
import { save } from "../store";
import { download, header, kept, options, section, toast, type View } from "../view";

export const saveBackup = (): void => download(`nt-backup-${today()}.json`, "application/json", backup());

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
      ${section(t("settings.data"), html`<p>${t("settings.data.text")}</p>
        <div class="actions"><button type="button" class="primary" data-backup>${t("settings.backup")}</button><label class="button">${t("settings.restore")}<input type="file" class="sr" accept="application/json,.json" data-restore /></label></div>`)}
      ${section(t("nav.alerts"), html`<p><a class="button" href="#/alerts">${icon("bell")}${t("alerts.tab.rules")}</a> <a class="button" href="#/alerts?tab=channels">${t("alerts.tab.channels")}</a></p>`)}
      ${section(t("settings.keys"), html`<p><kbd>/</kbd> <kbd>Ctrl K</kbd> ${t("settings.keys.search")}</p>`)}
      ${section(t("settings.about"), html`<p>${t("settings.about.text")}</p>`)}
    `;
  },
  mount(root) {
    root.querySelector("[data-backup]")!.addEventListener("click", saveBackup);
    root.addEventListener("change", async (event) => {
      const field = event.target as HTMLInputElement;
      if (field.name === "language") switchLang(field.value as Lang);
      if (field.name === "theme") setTheme((field.value || null) as "dark" | "light" | null);
      if (field.name === "currency") {
        kept(save("currency", field.value));
        document.querySelector<HTMLSelectElement>("#currency")!.value = field.value;
      }
      if (!("restore" in field.dataset) || !field.files?.[0]) return;
      const text = await field.files[0].text();
      field.value = "";
      toast(t("settings.restore.confirm"), {
        label: t("settings.restore.do"),
        run: () => {
          try {
            restore(text);
          } catch {
            return toast(t("settings.restore.failed"));
          }
          location.reload(); // Everything in memory still holds the old data.
        },
      });
    });
  },
};
