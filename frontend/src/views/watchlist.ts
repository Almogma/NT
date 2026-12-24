import { productCard } from "../cards";
import { storeCard } from "./storecard";
import { productById, supplierById, suppliers } from "../data";
import { html } from "../html";
import { t, term } from "../i18n";
import { icon, platformIcon } from "../icons";
import { countryName, flag } from "../labels";
import { followed, toggleFollow } from "../mine";
import { channelById } from "../posts";
import { addList, ideas, lists, putBack, removeList, renameList } from "../lists";
import { openSheet } from "../sheet";
import { load } from "../store";
import { listRow } from "./listrow";
import { newsSince } from "../news";
import { wanted } from "../watches";
import { newsCard } from "./news";
import { opportunityCard } from "./oppcard";
import { research } from "../research";
import { empty, followButton, header, kept, options, outside, rerender, section, toast, type View } from "../view";

export const watchlistView: View = {
  render() {
    const products = followed("product").map((id) => productById.get(id)).filter((p) => p !== undefined);
    const stores = followed("supplier").map((id) => supplierById.get(id)).filter((s) => s !== undefined);
    const countries = followed("country");
    const channels = followed("channel").map((id) => channelById.get(id)).filter((c) => c !== undefined);
    const noted = Object.entries(load<Record<string, string>>("notes", {})).filter(([id, note]) => note.trim() && supplierById.has(id));
    const suggested = ideas();
    const saved = followed("opportunity").map((id) => research.opportunities?.items.find((i) => i.id === id)).filter((i) => i !== undefined);
    const nothing = !saved.length && !products.length && !stores.length && !countries.length && !channels.length;
    const news = newsSince("all").filter(wanted).slice(0, 9).map(newsCard).filter((c) => c !== null);
    const free = [...new Set(suppliers.map((s) => s.country).filter((c) => c !== null))].filter((c) => !countries.includes(c)).toSorted((a, b) => countryName(a).localeCompare(countryName(b)));
    return html`
      ${header(t("nav.watchlist"), t("watch.lead"))}
      ${section(t("lists.title"), html`<p class="muted">${t(lists.length ? "lists.lead" : "lists.none")}</p>
        ${lists.length > 0 && html`<ul class="lists">${lists.map((l) => listRow(l, true))}</ul>`}
        ${suggested.length > 0 && html`<h3>${t("lists.ideas")}</h3><p class="chip-links">${suggested.map((s) => html`<button type="button" class="small" data-idea="${s.page}?${s.query}">${icon("plus")}${s.name}</button>`)}</p>`}`)}
      <div data-follow-list>
        ${nothing ? empty(t("watch.none"), { text: t("nav.products"), hash: "#/products" }, "star") : section(t("watch.changes"), news.length ? html`<ul class="news-cards">${news}</ul>` : html`<p class="quiet">${t("watch.changes.none")}</p>`, { text: t("news.about.all"), hash: "#/changes?since=30&mine=1" }, "open-block")}
        ${saved.length > 0 && section(t("hot.saved"), html`<ul class="opportunities">${saved.map((i) => opportunityCard(i))}</ul>`)}
        ${products.length > 0 && section(t("watch.products"), html`<div class="products">${products.map(productCard)}</div>`)}
        ${stores.length > 0 && section(t("watch.suppliers"), html`<ul class="suppliers">${stores.map((s) => storeCard(s))}</ul>`)}
        ${section(
          t("watch.countries"),
          html`<p class="muted">${t("watch.countries.lead")}</p>
            <label class="inline">${t("watch.countries.add")} <select data-add-country>${options([["", "–"], ...free.map((c): [string, string] => [c, countryName(c)])], "")}</select></label>
            ${countries.map((code) => html`<div class="country-block"><h3>${flag(code)} ${countryName(code)} ${followButton("country", code, countryName(code), true)}</h3><p class="chip-links">${suppliers.filter((s) => s.country === code).map((s) => html`<a class="chip-link" href="#/suppliers?id=${s.id}">${s.name}</a>`)}</p></div>`)}`,
        )}
        ${channels.length > 0 && section(t("watch.channels"), html`<ul class="plain">${channels.map((c) => html`<li class="follow-row">${platformIcon(c.platform)} ${outside(c.url, html`<bdi>${c.name}</bdi>`)} <span class="muted">${term("platform", c.platform)}</span> ${followButton("channel", c.id, c.name, true)}</li>`)}</ul>`)}
        ${noted.length > 0 && section(t("watch.notes"), html`<ul class="claims">${noted.map(([id, note]) => html`<li><a href="#/suppliers?id=${id}">${supplierById.get(id)!.name}</a>: <span dir="auto">${note}</span></li>`)}</ul>`)}
      </div>
    `;
  },
  mount(root) {
    root.addEventListener("click", (event) => {
      const button = (event.target as Element).closest<HTMLElement>("[data-idea],[data-unlist],[data-rename]");
      if (!button) return;
      const { idea, unlist, rename } = button.dataset;
      if (idea) {
        const chosen = ideas().find((s) => `${s.page}?${s.query}` === idea)!;
        kept(addList(chosen.name, chosen.page, new URLSearchParams(chosen.query)));
        rerender();
      } else if (unlist) {
        const index = lists.findIndex((l) => l.id === unlist);
        const old = lists[index]!;
        kept(removeList(unlist));
        rerender();
        toast(t("lists.deleted"), { label: t("do.undo"), run: () => { putBack(old, index); rerender(); } });
      } else {
        const list = lists.find((l) => l.id === rename)!;
        const sheet = openSheet(t("lists.rename", { name: list.name }), html`<form class="stack"><label>${t("lists.name")}<input name="name" maxlength="80" value="${list.name}" dir="auto" /></label><div class="actions"><button type="submit" class="primary">${t("do.save")}</button></div></form>`);
        sheet.querySelector("form")!.addEventListener("submit", () => {
          const name = sheet.querySelector("input")!.value.trim();
          if (!name) return toast(t("lists.name.needed"));
          kept(renameList(list.id, name));
          sheet.close();
          rerender();
        });
      }
    });
    root.querySelector<HTMLSelectElement>("[data-add-country]")!.addEventListener("change", (event) => {
      const code = (event.target as HTMLSelectElement).value;
      if (!code) return;
      kept(toggleFollow("country", code));
      rerender();
    });
  },
};
