/** What you ask of a hot opportunity, and the prices you are waiting for. */
import { EDITIONS, mainProduct, productById, products, suppliers, unitsOf, type Language } from "../data";
import { html, type Html } from "../html";
import { formatNumber, t, tn } from "../i18n";
import { icon } from "../icons";
import { countryName, kindName, languageName } from "../labels";
import { convert, CURRENCIES, formatPrice } from "../money";
import { displayCurrency } from "../offers";
import { offerTitle } from "../cards";
import { research } from "../research";
import { dropPrefs, dropTarget, generalPrefs, NO_PREFS, ownPrefs, prefsFor, putTarget, reached, savePrefs, targets, type HotPrefs } from "../hotprefs";
import { kept, link, options, rerender, section, toast, params as current } from "../view";

type NumberPref = "trust" | "reviews" | "rating" | "premium" | "landed" | "quantity" | "age";
type SwitchPref = "direct" | "forwarding" | "paypal" | "sealed";
type ListPref = "languages" | "countries" | "units";

const MOST: Partial<Record<NumberPref, number>> = { trust: 100, rating: 5 };

function fields(prefs: HotPrefs): Html {
  const number = (id: NumberPref, help?: string) => html`<label>${t(`hot.pref.${id}`)}<input type="number" inputmode="decimal" min="0" ${MOST[id] && html`max="${MOST[id]}"`} step="${id === "rating" ? "0.1" : "1"}" name="${id}" value="${prefs[id]}" placeholder="${t("hot.prefs.any")}" />${help && html`<small>${help}</small>`}</label>`;
  const flip = (id: SwitchPref) => html`<label class="check"><input type="checkbox" name="${id}" ${prefs[id] && "checked"} />${t(`hot.pref.${id}`)}</label>`;
  const many = (id: ListPref, entries: [string, string][]) => {
    const chosen: readonly string[] = prefs[id];
    return html`<details class="group" ${chosen.length > 0 && "open"}><summary>${t(`hot.pref.${id}`)}${chosen.length > 0 && html` <span class="tab-count">${chosen.length}</span>`}</summary>
      <div class="checks">${entries.map(([value, label]) => html`<label><input type="checkbox" name="${id}" value="${value}" ${chosen.includes(value) && "checked"} />${label}</label>`)}</div></details>`;
  };
  const countries = [...new Set(suppliers.map((s) => s.country).filter((c) => c !== null))].map((c): [string, string] => [c, countryName(c)]).toSorted((a, b) => a[1].localeCompare(b[1]));
  return html`<form class="stack hot-prefs" data-prefs>
    <h3>${t("hot.prefs.seller")}</h3>
    <div class="fields">${number("trust")}${number("reviews")}${number("rating")}</div>
    ${many("countries", countries)}
    <h3>${t("hot.prefs.price")}</h3>
    <div class="fields">${number("premium", t("hot.pref.premium.help"))}${number("landed", t("hot.pref.landed.help"))}</div>
    <h3>${t("hot.prefs.way")}</h3>
    <div class="checks checks-one">${flip("direct")}${flip("forwarding")}${flip("paypal")}</div>
    <h3>${t("hot.prefs.goods")}</h3>
    <div class="fields">${number("quantity")}${number("age")}</div>
    <div class="checks checks-one">${flip("sealed")}</div>
    ${many("languages", EDITIONS.map((l): [string, string] => [l, languageName(l)]))}
    ${many("units", [...new Set(products.flatMap(unitsOf))].map((u): [string, string] => [u, kindName(u)]))}
  </form>`;
}

function read(form: HTMLFormElement): HotPrefs {
  const data = new FormData(form);
  const number = (id: NumberPref): number | null => {
    const text = String(data.get(id) ?? "");
    return text === "" || !(Number(text) >= 0) ? null : Math.min(Number(text), MOST[id] ?? Infinity);
  };
  return {
    trust: number("trust"), reviews: number("reviews"), rating: number("rating"), premium: number("premium"), landed: number("landed"), quantity: number("quantity"), age: number("age"),
    direct: data.has("direct"), forwarding: data.has("forwarding"), paypal: data.has("paypal"), sealed: data.has("sealed"),
    languages: data.getAll("languages") as Language[], countries: data.getAll("countries").map(String), units: data.getAll("units").map(String),
  };
}

const named = (id: string): string => {
  const p = productById.get(id)!;
  return `${p.code ? `${p.code} ` : ""}${p.name}, ${languageName(p.language)}`;
};

function targetList(): Html {
  const product = current().get("for") || mainProduct;
  const all = targets().filter((x) => productById.has(x.product));
  return section(t("hot.targets"), html`<p class="muted">${t("hot.targets.lead")}</p>
    ${all.length
      ? html`<ul class="plain targets">${all.map((x) => {
          const met = research.opportunities?.items.filter((i) => reached(i)?.id === x.id).length ?? 0;
          const limit = convert(x.price, displayCurrency());
          const p = productById.get(x.product)!;
          return html`<li><div><b>${offerTitle(p, x.unit)}</b> ${languageName(p.language)} <strong>${formatPrice(x.price)}</strong><p class="${met ? "good-text" : "muted"}">${met ? tn("hot.targets.met", met) : t("hot.targets.unmet")}</p></div>
            ${limit !== null && html`<a class="button small" href="${link("alerts", new URLSearchParams(), { product: x.product, unit: x.unit, max: String(Math.round(limit)), kinds: "preorder_open,new_listing,restock,price_down" })}">${icon("bell")}${t("hot.targets.rule")}</a>`}
            <button type="button" class="small icon-only" data-untarget="${x.id}" aria-label="${t("do.remove")}, ${offerTitle(p, x.unit)}" title="${t("do.remove")}">${icon("cross")}</button></li>`;
        })}</ul>`
      : html`<p class="quiet">${t("hot.targets.none")}</p>`}
    <form class="fields target-form" data-target>
      <label>${t("filter.product")}<select name="product">${options(products.map((p): [string, string] => [p.id, named(p.id)]), product)}</select></label>
      <label>${t("inquiry.unit")}<select name="unit">${options(unitsOf(productById.get(product)!).map((u): [string, string] => [u, kindName(u)]), "")}</select></label>
      <label>${t("hot.targets.price")}<input type="number" name="amount" min="0" step="0.01" inputmode="decimal" required /></label>
      <label>${t("calc.currency")}<select name="currency">${options(CURRENCIES.map((c): [string, string] => [c, c]), displayCurrency())}</select></label>
      <button type="submit" class="primary">${icon("plus")}${t("hot.targets.add")}</button>
    </form>`);
}

/** The tab with your rules. */
export function prefsTab(params: URLSearchParams): Html {
  const product = productById.has(params.get("for") ?? "") ? params.get("for")! : "";
  const own = product !== "" && ownPrefs(product);
  return html`<p class="notice">${t("hot.prefs.lead")}</p>
    <div class="split even"><section class="block">
      <form class="filters" data-filters><input type="hidden" name="view" value="rules" /><label>${t("hot.prefs.for")}<select name="for">${options([["", t("hot.prefs.all")], ...products.map((p): [string, string] => [p.id, named(p.id)])], product)}</select></label></form>
      ${product && html`<p class="muted">${t(own ? "hot.prefs.own" : "hot.prefs.same")}</p>`}
      ${!product || own ? fields(product ? prefsFor(product) : generalPrefs()) : html`<p><button type="button" class="primary" data-split="${product}">${t("hot.prefs.split")}</button></p>`}
      ${(!product || own) && html`<p class="actions"><button type="button" data-unprefer="${product}">${t(product ? "hot.prefs.join" : "hot.prefs.reset")}</button><span class="fine">${t("hot.prefs.kept")}</span></p>`}
    </section><div>${targetList()}</div></div>`;
}

export function mountPrefs(root: HTMLElement): void {
  const form = root.querySelector<HTMLFormElement>("[data-prefs]");
  const product = current().get("for") || null;
  form?.addEventListener("change", () => {
    if (!savePrefs(read(form), product)) kept(false);
  });
  form?.addEventListener("submit", (event) => event.preventDefault());
  const target = root.querySelector<HTMLFormElement>("[data-target]");
  target?.addEventListener("change", (event) => {
    if ((event.target as HTMLInputElement).name !== "product") return;
    const units = unitsOf(productById.get((event.target as HTMLSelectElement).value)!);
    target.querySelector("[name=unit]")!.innerHTML = String(options(units.map((u): [string, string] => [u, kindName(u)]), ""));
  });
  target?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(target);
    const amount = Number(data.get("amount"));
    if (!(amount > 0)) return toast(t("hot.targets.need"));
    kept(putTarget({ id: crypto.randomUUID(), product: String(data.get("product")), unit: String(data.get("unit")), price: { amount, currency: String(data.get("currency")) } }), "hot.targets.saved");
    rerender();
  });
  root.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLElement>("button");
    if (!button) return;
    const { split, unprefer, untarget } = button.dataset;
    if (split) {
      kept(savePrefs(generalPrefs(), split));
      rerender();
    } else if (unprefer !== undefined) {
      const old = unprefer ? prefsFor(unprefer) : generalPrefs();
      kept(dropPrefs(unprefer || null));
      rerender();
      toast(t(unprefer ? "hot.prefs.split.done" : "hot.prefs.reset.done"), { label: t("do.undo"), run: () => { savePrefs(old, unprefer || null); rerender(); } });
    } else if (untarget) {
      const old = targets().find((x) => x.id === untarget)!;
      kept(dropTarget(untarget));
      rerender();
      toast(t("hot.targets.gone"), { label: t("do.undo"), run: () => { putTarget(old); rerender(); } });
    }
  });
}

/** How many rules of your own apply right now. */
export const rulesSet = (prefs: HotPrefs): number => (Object.keys(NO_PREFS) as (keyof HotPrefs)[]).filter((k) => JSON.stringify(prefs[k]) !== JSON.stringify(NO_PREFS[k])).length;
export const ruleCount = (): string => formatNumber(rulesSet(generalPrefs()));
