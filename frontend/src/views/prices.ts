import { offers, products } from "../data";
import { formatStamp } from "../dates";
import { href, html } from "../html";
import { countryName, flag, kindName, language, state } from "../labels";
import { formatMoney, formatPrice, rates } from "../money";
import { displayCurrency, toLead, type Lead } from "../offers";
import { header, options, type View } from "../view";

const isBoxed = (unit: string): boolean => unit === "booster_box" || unit === "booster_case";

/** Boxes and cases come first, since they compare by box price. Listings without a price come last. */
const rank = (lead: Lead): number => (lead.perBox !== null ? 0 : lead.converted !== null ? 1 : lead.offer.price ? 2 : 3);

export const pricesView: View = {
  title: "Prices",
  render(params) {
    const product = params.get("product") ?? "";
    const only = params.get("only") ?? "";
    const currency = displayCurrency();
    const listed = products.filter((p) => offers.some((o) => o.product === p.id));
    const rows = offers
      .filter((o) => (!product || o.product === product) && (only !== "open" || o.state === "preorder" || o.state === "in_stock"))
      .map((o) => toLead(o))
      .toSorted((a, b) => rank(a) - rank(b) || (a.perBox ?? a.converted ?? 0) - (b.perBox ?? b.converted ?? 0));
    const table = rates();
    return html`
      ${header("Prices", "What each shop asked when it was checked. Shipping, fees and import tax come on top; the calculator adds them.")}
      <form class="filters" data-filters>
        <label>Product <select name="product">${options([["", "All"], ...listed.map((p): [string, string] => [p.id, `${p.code ?? p.name} (${p.language === "en" ? "English" : "Japanese"})`])], product)}</select></label>
        <label>Show <select name="only">${options([["", "All listings"], ["open", "Open now"]], only)}</select></label>
        <output>${rows.length} ${rows.length === 1 ? "listing" : "listings"}</output>
      </form>
      ${rows.length
        ? html`<div class="table-wrap" tabindex="0" role="region" aria-label="Price comparison">
            <table>
              <thead>
                <tr><th>Product</th><th>Shop</th><th>Status</th><th class="num">Asking price</th><th class="num">Per box in ${currency}</th><th>Checked</th><th><span class="sr">Calculator</span></th></tr>
              </thead>
              <tbody>
                ${rows.map(
                  ({ offer: o, product: p, supplier: s, perBox }) => html`<tr>
                    <td><a href="${href(o.url)}" target="_blank" rel="noopener noreferrer">${p.code ?? p.name} ${kindName(o.unit).toLowerCase()}</a> ${language(p.language)}${o.note && html`<p class="note">${o.note}</p>`}</td>
                    <td>${flag(s.country)} <a href="#/suppliers?id=${s.id}">${s.name}</a><small class="block">${countryName(s.country)}</small></td>
                    <td>${state(o.state)}${o.quantity !== null && html`<small class="block">${o.quantity} listed</small>`}${o.max_per_customer !== null && html`<small class="block">max ${o.max_per_customer} each</small>`}</td>
                    <td class="num" data-label="Asking price">${o.price ? formatPrice(o.price) : html`<span class="muted">Not shown</span>`}</td>
                    <td class="num" data-label="Per box">${perBox !== null ? formatMoney(perBox, currency) : o.price && isBoxed(o.unit) && html`<span class="muted">No rate</span>`}</td>
                    <td class="checked">${formatStamp(o.checked_at)}</td>
                    <td>${o.price && html`<a class="button" href="#/calculator?add=${offers.indexOf(o)}">Calculate</a>`}</td>
                  </tr>`,
                )}
              </tbody>
            </table>
          </div>`
        : html`<p class="empty">No listing matches. Clear a filter to see more.</p>`}
      <p class="fine">${table?.date ? html`Exchange rates from ${table.source}, dated ${table.date}.` : html`Exchange rates are not loaded. You can <a href="#/calculator">enter your own</a>.`}</p>
    `;
  },
};
