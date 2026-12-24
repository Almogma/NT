import { mainProduct, productById, products, unitsOf, type Supplier } from "./data";
import { html } from "./html";
import { t } from "./i18n";
import { icon } from "./icons";
import { kindName, languageName } from "./labels";
import { openSheet } from "./sheet";
import { compose, LETTER_LANGS, LETTERS, languageFor, TONES, TOPICS, type Letter, type LetterLang, type Tone, type Topic } from "./letters";
import { load, save } from "./store";
import { kept, options } from "./view";

/** A letter the user finished and wants to start from again. */
interface Template {
  name: string;
  language: LetterLang;
  text: string;
}
const templates = (): Template[] => load<Template[]>("letters", []);
const LANGUAGE_NAMES: Record<LetterLang, string> = { en: "English", ja: "日本語", de: "Deutsch", fr: "Français", es: "Español", it: "Italiano" };

export function openInquiry(supplier: Supplier | null, productId = mainProduct): void {
  const email = supplier?.contacts.find((c) => c.channel === "email")?.value ?? null;
  const first = productById.get(productId) ?? products[0]!;
  const units = (id: string) => unitsOf(productById.get(id)!);
  const sheet = openSheet(
    supplier ? t("inquiry.title.to", { name: supplier.name }) : t("inquiry.title"),
    html`<p class="muted">${t("inquiry.lead")}</p>
      <form class="stack">
        <div class="fields">
          <label>${t("inquiry.kind")}<select name="kind">${options(LETTERS.map((k): [string, string] => [k, t(`inquiry.kind.${k}`)]), "inquiry")}</select></label>
          <label>${t("inquiry.tone")}<select name="tone">${options(TONES.map((k): [string, string] => [k, t(`inquiry.tone.${k}`)]), "friendly")}</select></label>
          <label>${t("inquiry.language")}<select name="language">${options(LETTER_LANGS.map((l): [string, string] => [l, LANGUAGE_NAMES[l]]), languageFor(supplier?.country ?? null))}</select></label>
          <label>${t("filter.product")}<select name="product">${options(products.map((p): [string, string] => [p.id, `${p.code ? `${p.code} ` : ""}${p.name}, ${languageName(p.language)}`]), first.id)}</select></label>
          <label>${t("inquiry.unit")}<select name="unit"></select></label>
          <label>${t("inquiry.quantity")}<input type="number" name="quantity" min="1" step="1" value="1" inputmode="numeric" /></label>
        </div>
        <fieldset class="checks" data-topics><legend>${t("inquiry.ask")}</legend>
          ${TOPICS.map((topic) => html`<label><input type="checkbox" name="topic" value="${topic}" ${topic !== "wholesale" && "checked"} />${t(`inquiry.ask.${topic}`)}</label>`)}
        </fieldset>
        <label>${t("inquiry.text")}<textarea name="text" rows="16" dir="ltr"></textarea></label>
        <p class="fine">${t("inquiry.check")}</p>
        <div class="actions">
          <button type="button" class="primary" data-copy="">${icon("copy")}${t("do.copy")}</button>
          ${email && html`<a class="button" data-mail>${icon("mail")}${t("inquiry.email")}</a>`}
          <a class="button" data-close href="#/crm?new=1&supplier=${supplier?.id ?? ""}">${icon("note")}${t("do.track")}</a>
        </div>
        <fieldset class="stack"><legend>${t("letters.title")}</legend>
          <div data-saved></div>
          <div class="actions"><input name="templateName" maxlength="60" aria-label="${t("letters.name")}" placeholder="${t("letters.name")}" /><button type="button" data-keep>${t("letters.save")}</button></div>
        </fieldset>
      </form>`,
  );
  const form = sheet.querySelector("form")!;
  const field = <T extends HTMLElement>(name: string) => form.querySelector<T>(`[name="${name}"]`)!;
  const text = field<HTMLTextAreaElement>("text");
  const product = field<HTMLSelectElement>("product");
  const fillUnits = () => {
    field<HTMLSelectElement>("unit").innerHTML = String(options(units(product.value).map((u): [string, string] => [u, kindName(u)]), ""));
  };
  const name = field<HTMLInputElement>("templateName");
  const saved = sheet.querySelector("[data-saved]")!;
  const listSaved = () => {
    saved.innerHTML = String(templates().length
      ? html`<ul class="claims">${templates().map((x, i) => html`<li class="row-between"><button type="button" class="small" data-use="${i}" dir="auto">${x.name}</button><button type="button" class="small icon-only" data-drop="${i}" aria-label="${t("letters.delete", { name: x.name })}">${icon("cross")}</button></li>`)}</ul>`
      : html`<p class="muted">${t("letters.none")}</p>`);
  };
  let subject = "";
  const ready = () => {
    sheet.querySelector<HTMLElement>("[data-copy]")!.dataset.copy = text.value;
    const mail = sheet.querySelector<HTMLAnchorElement>("[data-mail]");
    if (mail) mail.href = `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text.value)}`;
  };
  const write = () => {
    const data = new FormData(form);
    sheet.querySelector<HTMLElement>("[data-topics]")!.hidden = data.get("kind") !== "inquiry";
    const draft = compose({
      kind: data.get("kind") as Letter,
      tone: data.get("tone") as Tone,
      language: data.get("language") as LetterLang,
      store: supplier?.name ?? null,
      product: product.value,
      unit: String(data.get("unit")),
      quantity: Math.max(1, Math.round(Number(data.get("quantity")) || 1)),
      topics: data.getAll("topic") as Topic[],
    });
    subject = draft.subject;
    text.value = draft.body;
    text.lang = String(data.get("language"));
    ready();
  };
  fillUnits();
  write();
  form.addEventListener("input", (event) => {
    if (event.target === text) return ready(); // Keep what the reader wrote.
    if (event.target === name) return;
    if (event.target === product) fillUnits();
    write();
  });
  listSaved();
  sheet.addEventListener("click", (event) => {
    const { use, drop, keep } = (event.target as Element).closest<HTMLElement>("[data-use],[data-drop],[data-keep]")?.dataset ?? {};
    if (use !== undefined) {
      const chosen = templates()[Number(use)]!;
      text.value = chosen.text;
      text.lang = chosen.language;
      field<HTMLSelectElement>("language").value = chosen.language;
      ready();
    } else if (drop !== undefined) {
      kept(save("letters", templates().filter((_, i) => i !== Number(drop))));
      listSaved();
    } else if (keep !== undefined) {
      if (!name.value.trim()) return name.focus();
      const letter: Template = { name: name.value.trim(), language: field<HTMLSelectElement>("language").value as LetterLang, text: text.value };
      kept(save("letters", [...templates().filter((x) => x.name !== letter.name), letter]), "letters.saved");
      name.value = "";
      listSaved();
    }
  });
}
