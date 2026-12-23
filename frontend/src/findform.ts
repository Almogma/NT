import { offers, products, suppliers } from "./data";
import { alreadyKnown, newFind, putFind, readText, removeFind, type Find } from "./finds";
import { html } from "./html";
import { t, term } from "./i18n";
import { countryName, kindName, languageName } from "./labels";
import { CURRENCIES } from "./money";
import { openSheet } from "./sheet";
import type { PostKind } from "./social";
import { kept, options, rerender, toast } from "./view";

const KINDS: PostKind[] = ["preorder", "allocation", "interest_list", "restock", "announcement", "event", "warning"];

export function editFind(find: Find | null, start: Partial<Find> = {}, onClose?: () => void): void {
  const f = find ?? newFind(start);
  const countries = [...new Set(["IL", "JP", "US", "CN", ...suppliers.map((s) => s.country).filter((c) => c !== null)])].map((c): [string, string] => [c, countryName(c)]).toSorted((a, b) => a[1].localeCompare(b[1]));
  const number = (name: string, label: string, value: number | null | undefined, step = "0.01") =>
    html`<label>${label}<input type="number" inputmode="decimal" min="0" step="${step}" name="${name}" value="${value}" /></label>`;
  const sheet = openSheet(t(find ? "find.edit" : "find.new"), html`<form class="stack">
    <p class="muted">${t("find.lead")}</p>
    <label>${t("find.text")}<textarea name="text" rows="4" dir="auto" placeholder="${t("find.text.hint")}">${f.text}</textarea></label>
    <label>${t("find.url")}<input type="url" name="url" dir="ltr" value="${f.url}" placeholder="https://" /></label>
    <p class="warn" data-known hidden>${t("find.known")}</p>
    <div class="fields">
      <label>${t("find.seller")}<input name="seller" dir="auto" maxlength="120" value="${f.seller}" /></label>
      <label>${t("filter.country")}<select name="country">${options([["", t("unknown")], ...countries], f.country ?? "")}</select></label>
      <label>${t("filter.type")}<select name="kind">${options(KINDS.map((k): [string, string] => [k, term("post.kind", k)]), f.kind)}</select></label>
      <label>${t("filter.product")}<select name="product">${options([["", t("unknown")], ...products.map((p): [string, string] => [p.id, `${p.code ?? p.name}, ${languageName(p.language)}`])], f.products[0] ?? "")}</select></label>
      <label>${t("hunter.unit")}<select name="unit">${options([["", t("unknown")], ...[...new Set(["booster_box", "booster_case", ...offers.map((o) => o.unit)])].map((u): [string, string] => [u, kindName(u)])], f.unit ?? "")}</select></label>
      ${number("quantity", t("hunter.quantity"), f.quantity, "1")}
      ${number("price", t("hunter.price"), f.price?.amount)}
      <label>${t("calc.currency")}<select name="currency">${options(CURRENCIES.map((c): [string, string] => [c, c]), f.price?.currency ?? f.deposit?.currency ?? "ILS")}</select></label>
      ${number("deposit", t("find.deposit"), f.deposit?.amount)}
      <label>${t("find.deadline")}<input type="date" name="deadline" value="${f.deadline}" /></label>
    </div>
    <label>${t("find.note")}<input name="note" dir="auto" maxlength="200" value="${f.note}" /></label>
    <div class="actions sticky"><button type="button" class="primary" data-save>${t("do.save")}</button>${find && html`<button type="button" class="danger" data-delete>${t("do.delete")}</button>`}</div>
  </form>`);
  const form = sheet.querySelector("form")!;
  const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement;
  /** Fields the user has filled in by hand are never overwritten by what the text suggests. */
  const touched = new Set<string>();
  const suggest = () => {
    const read = readText(field("text").value);
    const fill = (name: string, value: string | undefined) => value !== undefined && !touched.has(name) && !find && (field(name).value = value);
    fill("url", read.url);
    fill("product", read.products?.[0]);
    fill("unit", read.unit ?? undefined);
    fill("kind", read.kind);
    fill("price", read.price?.amount.toString());
    fill("currency", read.price?.currency);
    form.querySelector<HTMLElement>("[data-known]")!.hidden = !alreadyKnown(field("url").value.trim(), f.id);
  };
  form.addEventListener("input", (event) => {
    touched.add((event.target as HTMLInputElement).name);
    suggest();
  });
  suggest();
  sheet.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLElement>("button");
    if (button && "save" in button.dataset) {
      const value = (name: string) => field(name).value.trim();
      const amount = (name: string) => (Number(value(name)) > 0 ? Number(value(name)) : null);
      const url = value("url").replace(/^http:/, "https:");
      if (url && !URL.canParse(url)) return toast(t("find.url.wrong"));
      if (url && !url.startsWith("https://")) return toast(t("find.url.wrong"));
      if (!url && !value("text") && !value("note")) return toast(t("find.empty"));
      const money = (name: string) => (amount(name) === null ? null : { amount: amount(name)!, currency: value("currency") });
      kept(putFind({
        ...f, url, text: value("text"), note: value("note"), seller: value("seller"), country: value("country") || null,
        products: value("product") ? [value("product")] : [], kind: value("kind") as PostKind, unit: value("unit") || null,
        quantity: amount("quantity"), price: money("price"), deposit: money("deposit"), deadline: value("deadline") || null,
      }), "find.saved");
      sheet.close();
      rerender();
    } else if (button && "delete" in button.dataset) {
      kept(removeFind(f.id));
      sheet.close();
      rerender();
      toast(t("find.deleted"), { label: t("do.undo"), run: () => { putFind(f); rerender(); } });
    }
  });
  if (onClose) sheet.addEventListener("close", onClose);
}
