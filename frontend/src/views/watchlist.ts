import { changes } from "../activity";
import { changeRow, productCard, supplierHead } from "../cards";
import { productById, supplierById, suppliers } from "../data";
import { html, type Html } from "../html";
import { t, term } from "../i18n";
import { platformIcon } from "../icons";
import { countryName, flag } from "../labels";
import { followed, isFollowed, toggleFollow } from "../mine";
import { channelById } from "../posts";
import { load } from "../store";
import { empty, followButton, header, kept, options, outside, rerender, section, type View } from "../view";

const about = (id: string): boolean => {
  const [supplier, product] = id.split("~");
  return isFollowed("supplier", supplier!) || isFollowed("product", product ?? id) || isFollowed("country", supplierById.get(supplier!)?.country ?? "");
};

export const watchlistView: View = {
  render() {
    const products = followed("product").map((id) => productById.get(id)).filter((p) => p !== undefined);
    const stores = followed("supplier").map((id) => supplierById.get(id)).filter((s) => s !== undefined);
    const countries = followed("country");
    const channels = followed("channel").map((id) => channelById.get(id)).filter((c) => c !== undefined);
    const noted = Object.entries(load<Record<string, string>>("notes", {})).filter(([id, note]) => note.trim() && supplierById.has(id));
    const nothing = !products.length && !stores.length && !countries.length && !channels.length;
    const news = changes.filter((c) => about(c.id)).slice(0, 10).map(changeRow).filter((c) => c !== null);
    const free = [...new Set(suppliers.map((s) => s.country).filter((c) => c !== null))].filter((c) => !countries.includes(c)).toSorted((a, b) => countryName(a).localeCompare(countryName(b)));
    const store = (s: (typeof stores)[number]): Html => html`<li class="supplier status-edge-${s.status}">${supplierHead(s)}<div class="card-foot">${followButton("supplier", s.id, s.name)}</div></li>`;
    return html`
      ${header(t("nav.watchlist"), t("watch.lead"))}
      <div data-follow-list>
        ${nothing ? empty(t("watch.none"), { text: t("nav.products"), hash: "#/products" }, "star") : section(t("watch.changes"), news.length ? html`<ul class="changes">${news}</ul>` : html`<p class="quiet">${t("watch.changes.none")}</p>`)}
        ${products.length > 0 && section(t("watch.products"), html`<div class="products">${products.map(productCard)}</div>`)}
        ${stores.length > 0 && section(t("watch.suppliers"), html`<ul class="suppliers">${stores.map(store)}</ul>`)}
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
    root.querySelector<HTMLSelectElement>("[data-add-country]")!.addEventListener("change", (event) => {
      const code = (event.target as HTMLSelectElement).value;
      if (!code) return;
      kept(toggleFollow("country", code));
      rerender();
    });
  },
};
