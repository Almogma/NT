import { credibilityOf, RULES } from "../credibility";
import { offers, productById, supplierById, watch } from "../data";
import { ago, formatStamp } from "../dates";
import { html } from "../html";
import { formatNumber, lang, t, term } from "../i18n";
import { icon, type Icon } from "../icons";
import { countryName, kindName, languageName } from "../labels";
import { live, liveSummary } from "../live";
import { convert, shortPrice, showPrice } from "../money";
import { displayCurrency, offerKey } from "../offers";
import { EVENT_HOURS, MAX_AGE_MINUTES, issue, movements, pageKey, productPages, sections, type Section } from "../radar";
import { trustWord } from "../signs";
import { stockWindows } from "../stockWindows";
import { shippingStatus } from "../stores";
import { empty, header, link, outside, select, type View } from "../view";
import "./radar.css";

const words = (en: string, he: string) => lang() === "he" ? he : en;
const titles: Record<Section, [Icon, string, string]> = {
  stock: ["box", "In stock", "במלאי"],
  restocks: ["radar", "Back in stock", "חזר למלאי"],
  drops: ["down", "Price drops", "ירידות מחיר"],
  preorders: ["clock", "Pre-orders", "הזמנות מוקדמות"],
  issues: ["question", "Check needed", "דורש בדיקה"],
  sold: ["cross", "Sold out", "אזל"],
};
const reason = {
  priceOnly: ["Price only", "מעקב מחיר בלבד"],
  failed: ["Check failed", "הבדיקה נכשלה"],
  waiting: ["Awaiting a reading", "ממתין לבדיקה"],
  offline: ["Monitoring unavailable", "הניטור אינו זמין"],
  mismatch: ["Reading not confirmed", "הקריאה לא אושרה"],
  stale: ["Old reading", "בדיקה ישנה"],
  unknown: ["Stock unclear", "המלאי לא ברור"],
} as const;

function listings(now: number, currency: string) {
  const pages = productPages(watch);
  const sources = new Map(live.sources.map((s) => [s.watch, s]));
  const readings = new Map(live.readings.map((r) => [offerKey(r), r]));
  const histories = new Map(live.history.map((h) => [offerKey(h), h.points]));
  return offers.flatMap((offer) => {
    const page = pages.get(pageKey(offer));
    const shop = supplierById.get(offer.supplier);
    const product = productById.get(offer.product);
    if (!page || !shop || !product || shop.status === "blacklisted" || shop.status === "high_risk") return [];
    const source = sources.get(page.id);
    const problem = issue(offer, page, source, readings.get(offerKey(offer)), live.trusted, now);
    const points = histories.get(offerKey(offer)) ?? [];
    const { restock, drop } = movements(offer, points, now);
    const groups: Section[] = [];
    if (problem) groups.push("issues");
    else if (offer.state === "sold_out") groups.push("sold");
    else if (offer.state === "in_stock" || offer.state === "preorder") {
      groups.push(offer.state === "in_stock" ? "stock" : "preorders");
      if (restock) groups.push("restocks");
      if (drop) groups.push("drops");
    }
    const score = credibilityOf(shop.id).score;
    const fullPrice = !problem && offer.price && offer.price_kind !== "deposit" ? convert(offer.price, currency) : null;
    return [{ fullPrice, currency, offer, shop, product, score, groups, problem, source, points, restock, drop }];
  });
}
type Row = ReturnType<typeof listings>[number];

function row(r: Row) {
  const { shop, offer, product, score, problem, restock, drop, points, source } = r;
  const checked = source?.last_checked_at;
  const windows = stockWindows(points, Date.now()).slice(-3).reverse().map(formatNumber);
  return html`<li class="radar-item">
    <div class="radar-identity">
      <div class="radar-meta"><bdi>${shop.name}</bdi> · ${countryName(shop.country)}</div>
      <h2><bdi>${product.code ?? product.name}</bdi> · ${kindName(offer.unit)} · ${languageName(product.language)}${offer.language_stated === false && html` <small>(${t("lang.unstated")})</small>`}</h2>
      <a href="#/suppliers?report=${shop.id}">${words("Credibility", "אמינות")} ${score === null ? "—" : html`<bdi>${score}/100</bdi>`}</a> ${trustWord(credibilityOf(shop.id).band)}
      · ${term("ship", shippingStatus(shop))}
    </div>
    <div>
      <strong class="radar-state" data-state="${problem ? "issue" : offer.state}">${problem ? reason[problem][lang() === "he" ? 1 : 0] : term("state", offer.state)}</strong>
      <p>${checked && Number.isFinite(Date.parse(checked)) && html`<time datetime="${checked}">${formatStamp(checked)} · ${ago(checked)}</time>`}</p>
      ${!problem && restock && html`<p>${words("Back in stock", "חזר למלאי")} · ${ago(restock)}</p>`}
      ${!problem && offer.quantity !== null && html`<p>${words("Quantity", "כמות")} ${offer.quantity}</p>`}
      ${!problem && offer.max_per_customer !== null && html`<p>${words("Listed limit per buyer", "מגבלה רשומה ללקוח")} ${offer.max_per_customer}</p>`}
    </div>
    <div class="radar-price">
      ${!problem && offer.price && html`${offer.price_kind === "deposit" && words("Deposit ", "מקדמה ")}${showPrice(offer.price)}
        ${drop && html`<p><s><bdi>${shortPrice(drop.previous)}</bdi></s> · ${ago(drop.at)}</p>`}`}
      ${outside(offer.url, words("View listing", "לדף המוצר"), "button")}
    </div>
    ${points.length > 1 && html`<details data-offer="${offerKey(offer)}"><summary>${words("Recent changes", "שינויים אחרונים")}</summary>
      ${windows.length > 0 && html`<p>${words(
        "Minutes between observed restock and sellout, latest first",
        "דקות בין זיהוי חזרה למלאי לזיהוי שאזל, מהאחרון לראשון"
      )} · <bdi>${windows.join(" · ")}</bdi></p>`}
      <ol>${points.slice(-5).reverse().map((p) => html`<li>${formatStamp(p.at)} · ${term("state", p.state)} ${p.price && html`· ${showPrice(p.price)}`}</li>`)}</ol>
    </details>`}
  </li>`;
}

function choices(values: [string, string][]): [string, string][] {
  return [["", t("filter.all")], ...[...new Map(values)].sort((a, b) => a[1].localeCompare(b[1]))];
}

export const radar: View = {
  render(params) {
    const currency = displayCurrency();
    const cap = params.get("max") ? Number(params.get("max")) : null;
    const all = listings(Date.now(), currency);
    // Before a game's release nothing is in stock, and what can be ordered then are the pre-orders.
    const first = (["stock", "preorders"] as const).find((s) => all.some((r) => r.groups.includes(s))) ?? "stock";
    const current = sections.find((s) => s === params.get("show")) ?? first;
    const matches = (name: string, value: string) => !params.get(name) || params.get(name) === value;
    const filtered = all.filter((r) =>
      (cap === null || (r.fullPrice !== null && r.fullPrice <= cap)) &&
      matches("shop", r.shop.id) && matches("unit", r.offer.unit) && matches("product", r.product.id) &&
      matches("country", r.shop.country ?? "") && (!params.has("israel") || shippingStatus(r.shop) === "confirmed") &&
      (!params.has("trusted") || (r.score ?? -1) >= RULES.bands.credible));
    const time = (r: Row) => Date.parse((current === "restocks" ? r.restock : current === "drops" ? r.drop?.at : null) ?? r.offer.checked_at);
    const rows = filtered.filter((r) => r.groups.includes(current)).sort((a, b) => time(b) - time(a));
    const title = words("Live stock", "מלאי חי");
    const latest = Math.max(...all.filter((r) => !r.problem).map((r) => Date.parse(r.offer.checked_at)));
    const summary = Number.isFinite(latest)
      ? words("Latest successful product check", "בדיקת המוצר המוצלחת האחרונה") + " · " + ago(new Date(latest).toISOString())
      : liveSummary();
    const set = ["unit", "country", "max", "israel"].filter((k) => params.get(k)).length;
    const reset = link("radar", new URLSearchParams(), { show: current });
    return html`<div class="radar">
      ${header(title, summary, outside("https://t.me/tcg_ma_bot?start=radar", html`${icon("telegram")}${words("Telegram alerts", "התראות בטלגרם")}`, "button"))}
      <p class="radar-note">${words("Private Telegram alerts ·", "להפעלה בצ׳אט הפרטי בטלגרם ·")} <code dir="ltr">/radar on</code></p>
      <nav class="radar-tabs" aria-label="${title}">${sections.map((s) => {
        const [glyph, en, he] = titles[s];
        return html`<a href="${link("radar", params, { show: s })}" ${current === s && "aria-current=page"}>
          ${icon(glyph)}<strong>${filtered.filter((r) => r.groups.includes(s)).length}</strong><span>${words(en, he)}</span>
        </a>`;
      })}</nav>
      <p class="radar-note">${words(
        `Availability requires a successful check in the last ${MAX_AGE_MINUTES} minutes. Returns and drops cover ${EVENT_HOURS} hours. Confirm stock and shipping at checkout.`,
        `זמינות מוצגת רק אחרי בדיקה מוצלחת ב־${MAX_AGE_MINUTES} הדקות האחרונות. חזרה למלאי וירידות מחיר מוצגות ל־${EVENT_HOURS} שעות. יש לוודא מלאי ומשלוח בקופה.`)}</p>
      <form data-filters class="radar-filters">
        <input type="hidden" name="show" value="${current}">
        ${select(words("Shop","חנות"), "shop", choices(all.map((r) => [r.shop.id, r.shop.name])), params)}
        ${select(words("Product","מוצר"), "product", choices(all.map((r) => [r.product.id, `${r.product.code ?? r.product.name}, ${kindName(r.product.kind)}, ${languageName(r.product.language)}`])), params)}
        <label><input type="checkbox" name="trusted" value="1" ${params.has("trusted") && "checked"}> ${words("Credible shops only", "חנויות אמינות בלבד")}</label>
        <details class="more-filters" ${set > 0 && "open"}><summary>${t("feed.more")}${set > 0 && html` <span class="tab-count">${set}</span>`}</summary><div>
          ${select(words("Unit","אריזה"), "unit", choices(all.map((r) => [r.offer.unit, kindName(r.offer.unit)])), params)}
          ${select(words("Country","מדינה"), "country", choices(all.flatMap((r): [string, string][] => r.shop.country ? [[r.shop.country, countryName(r.shop.country)]] : [])), params)}
          <label>${words("Max full price", "מחיר מלא מרבי")} (${currency})<input type="number" min="0" step="0.01" name="max" inputmode="decimal" value="${params.get("max")}"></label>
          <label><input type="checkbox" name="israel" value="1" ${params.has("israel") && "checked"}> ${t("ship.confirmed")}</label>
        </div></details>
      </form>
      ${rows.length ? html`<ul class="radar-list">${rows.map(row)}</ul>` :
        empty(words("No matching readings in this section.", "אין בדיקות מתאימות בחלק זה."),
          filtered.length < all.length ? { text: t("filter.reset"), hash: reset } : undefined, "radar")}
    </div>`;
  },
};
