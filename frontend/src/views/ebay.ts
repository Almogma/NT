/** eBay's listings, on a page of their own. Its license bars showing them beside other shops, comparisons, scores or once they are six hours old. */
import { ebayView, fetchEbay, type Ebay, type EbayListing } from "../ebay";
import { formatStamp } from "../dates";
import { html, type Html } from "../html";
import { t } from "../i18n";
import { icon } from "../icons";
import { findingText } from "../identity";
import { countryName, flag } from "../labels";
import { formatMoney } from "../money";
import { empty, header, outside, type View, waiting } from "../view";

const STEPS = "https://github.com/Almogma/NT/blob/HEAD/EBAY.md";

const listing = (i: EbayListing): Html => html`<li class="card ebay-listing"><div class="card-body">
  <h2 class="card-title" dir="auto">${outside(i.url, i.title)}</h2>
  <p class="muted">${flag(i.country)} ${i.country && countryName(i.country)} <bdi>${i.site.replace("_", " ")}</bdi></p>
  <div class="card-price"><strong>${formatMoney(Number(i.price), i.currency)}</strong>${i.shipping !== null && html`<span>${t("ebay.shipping", { price: formatMoney(Number(i.shipping), i.currency) })}</span>`}</div>
  <p class="tags">${i.condition && html`<span class="tag"><bdi>${i.condition}</bdi></span>`}<span class="tag">${icon(i.ships_to_israel ? "check" : "question")}${t(i.ships_to_israel ? "ebay.israel" : "ebay.israel.unknown")}</span></p>
  ${i.warnings.map((w) => html`<p class="warn">${icon("question")}<span>${findingText(w)}</span></p>`)}
  <div class="card-foot">${outside(i.url, html`${icon("link")}${t("ebay.open")}`, "button small primary")}</div>
</div></li>`;

export function listings(file: Ebay | null, now?: number): Html {
  const view = ebayView(file, now);
  if (view.state === "not_connected") return html`${empty(t("ebay.not_connected"), undefined, "tag")}<p>${outside(STEPS, html`${icon("link")}${t("ebay.connect")}`, "button")}</p>`;
  if (view.state === "problem") return empty(t(`ebay.problem.${view.problem}`), undefined, "tag");
  return html`<p class="notice">${icon("question")}<span>${t("ebay.unchecked")}</span></p>
    <p class="muted">${t("ebay.read", { when: formatStamp(view.readAt) })}${view.problem && html` ${t(`ebay.problem.${view.problem}`)}`}</p>
    ${view.items.length ? html`<ul class="leads">${view.items.map(listing)}</ul>` : empty(t("ebay.none"), undefined, "tag")}`;
}

/** The page is drawn again whenever other data arrives, and GitHub answers only 60 requests an hour. */
let last: { at: number; file: Promise<Ebay | null> } | null = null;
function read(): Promise<Ebay | null> {
  if (!last || Date.now() - last.at > 5 * 60_000) {
    last = { at: Date.now(), file: fetchEbay() };
    last.file.catch(() => { last = null; });
  }
  return last.file;
}

export const ebayPage: View = {
  render: () => html`${header(t("ebay.title"), t("ebay.lead"))}<div data-ebay>${waiting(t("ebay.loading"), 3)}</div>`,
  mount(root) {
    const box = root.querySelector("[data-ebay]")!;
    read().then((file) => {
      const show = () => { box.innerHTML = String(listings(file)); };
      show();
      // Listings expire while the page is open, so they are taken off without a reload.
      let was = ebayView(file).state;
      const timer = setInterval(() => {
        if (!box.isConnected) return clearInterval(timer);
        const is = ebayView(file).state;
        if (is !== was) { was = is; show(); }
      }, 60_000);
    }, () => { box.innerHTML = String(empty(t("ebay.failed"), undefined, "tag")); });
  },
};
