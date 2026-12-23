import { offers, products, type Product } from "../data";
import { formatDate, relativeDays, today } from "../dates";
import { href, html, type Html } from "../html";
import { countOf, kindName, language, seal } from "../labels";
import { formatPrice } from "../money";
import { header, options, sourceLink, type View } from "../view";

function card(p: Product): Html {
  const listed = offers.filter((o) => o.product === p.id);
  const open = listed.filter((o) => o.state === "preorder" || o.state === "in_stock").length;
  return html`<article class="product product-${p.language}" id="${p.id}">
    <div class="product-code" aria-hidden="true">${p.code ?? kindName(p.kind)}</div>
    <div class="product-body">
      <h2>${p.name}</h2>
      ${p.name_ja && html`<p class="ja" lang="ja">${p.name_ja}</p>`}
      <p class="tags">${language(p.language)} ${seal(p.status)}</p>
      <dl>
        <div><dt>Type</dt><dd>${kindName(p.kind)}</dd></div>
        <div>
          <dt>Release</dt>
          <dd>
            ${p.release_date
              ? html`${formatDate(p.release_date)} <small>${relativeDays(today(), p.release_date)}</small>`
              : "No date given"}
          </dd>
        </div>
        <div><dt>Official price</dt><dd>${p.msrp ? formatPrice(p.msrp) : "Not announced"}</dd></div>
        ${p.units.map(
          (u) =>
            html`<div><dt>${kindName(u.kind)}</dt><dd>${countOf(u.quantity, u.contains)} ${seal(u.status)}</dd></div>`,
        )}
        ${p.contents.map((c) => html`<div><dt>Contents</dt><dd>${c.text} ${seal(c.status)}</dd></div>`)}
      </dl>
      ${p.note && html`<p class="note">${p.note}</p>`}
      <p class="product-links">
        ${listed.length > 0 &&
        html`<a href="#/prices?product=${p.id}">${listed.length} shop ${listed.length === 1 ? "listing" : "listings"}, ${open} open</a>`}
        ${p.official_url &&
        html`<a href="${href(p.official_url)}" target="_blank" rel="noopener noreferrer">Bandai page and artwork</a>`}
      </p>
      <details>
        <summary>Sources</summary>
        <ul>
          ${[...p.sources, ...p.units.flatMap((u) => u.sources), ...p.contents.map((c) => c.source)]
            .filter((s, i, all) => all.findIndex((o) => o.url === s.url) === i)
            .map((s) => html`<li>${sourceLink(s)}</li>`)}
        </ul>
      </details>
    </div>
  </article>`;
}

export const productsView: View = {
  title: "Products",
  render(params) {
    const lang = params.get("language") ?? "";
    const kind = params.get("kind") ?? "";
    const shown = products.filter((p) => (!lang || p.language === lang) && (!kind || p.kind === kind));
    const kinds = [...new Set(products.map((p) => p.kind))];
    return html`
      ${header("Products", "Every product announced so far. Bandai has published dates, but not booster or deck prices.")}
      <form class="filters" data-filters>
        <label>Language <select name="language">${options([["", "All"], ["en", "English"], ["ja", "Japanese"]], lang)}</select></label>
        <label>Type <select name="kind">${options([["", "All"], ...kinds.map((k): [string, string] => [k, kindName(k)])], kind)}</select></label>
        <output>${shown.length} of ${products.length}</output>
      </form>
      ${shown.length
        ? html`<div class="products">${shown.map(card)}</div>`
        : html`<p class="empty">No product matches. Clear a filter to see more.</p>`}
    `;
  },
};
