import { drawing, productArt } from "../art";
import { leadCard, productCard, stateText } from "../cards";
import { EDITIONS, events, hasPictures, offers, productById, products, setOfProduct, type Product, type Language } from "../data";
import { formatDate, formatMonth, formatRange, relativeDays, today } from "../dates";
import { game } from "../game";
import { html, type Html } from "../html";
import { pick, t, tn, tr } from "../i18n";
import { icon } from "../icons";
import { live } from "../live";
import { needFreshness, recordsOf } from "../lifecycle";
import { freshSection } from "./fresh";
import { historyOf } from "./history";
import { evidenceBox } from "./evidence";
import { identifier, recognition } from "./identify";
import { historySection } from "./news";
import { countOf, countryName, flag, kindName, language, languageName, seal } from "../labels";
import { formatAbout } from "../money";
import { byPrice, displayCurrency, piecePrices, toLead } from "../offers";
import { bestPremium, officialPrice, estimateTable, officialTable, premiumBadge } from "../premiums";
import { allPosts } from "../finds";
import { empty, firstOf, followButton, header, layoutOf, link, outside, params as current, resultBar, saveListButton, section, select, sourceLink, stockToggle, tabs, type View } from "../view";
import { byStock, inStock } from "../stock";

/** The same product in the other language shares an id apart from its ending. */
const family = (p: Product): string => p.id.replace(/-(en|ja|fr)$/, "");
const edition = (p: Product, code: Language): Product | undefined => productById.get(`${family(p)}-${code}`);

/** The columns of a comparison: English and Japanese even where one is missing, unless the product exists in neither. */
const columns = (id: string): Language[] => {
  const known = EDITIONS.filter((code) => productById.has(`${id}-${code}`));
  return known.some((code) => code === "en" || code === "ja") ? EDITIONS.filter((code) => code === "en" || code === "ja" || known.includes(code)) : known;
};

const releaseText = (p: Product): Html | string =>
  p.release_date ? html`${formatDate(p.release_date)} <small>${relativeDays(today(), p.release_date)}</small>` : t("date.none");

/** Pictures of each unit somebody has documented, so an unknown case size is never drawn as fact. */
const unitsOf = (p: Product): string[] => [p.kind, ...p.units.map((u) => u.kind)];

function compareTable(id: string): Html {
  const codes = columns(id);
  const pair = codes.map((code) => productById.get(`${id}-${code}`));
  const dash = html`<span class="muted" aria-label="${t("unknown")}">–</span>`;
  const row = (label: string, cell: (p: Product) => Html | string | null) =>
    html`<tr><th scope="row">${label}</th>${pair.map((p) => html`<td>${(p && cell(p)) ?? dash}</td>`)}</tr>`;
  const kinds = [...new Set(pair.flatMap((p) => p?.units.map((u) => u.kind) ?? []))];
  return html`<div class="table-wrap"><table class="versus">
    <thead><tr><td></td>${codes.map((code) => html`<th scope="col">${language(code)}</th>`)}</tr></thead>
    <tbody>
      ${row(t("product.name"), (p) => html`<a href="#/products?id=${p.id}"><bdi>${p.name}</bdi></a>${p.name_ja && html`<span class="ja block" lang="ja"><bdi>${p.name_ja}</bdi></span>`}`)}
      ${row(t("event.release"), (p) => (p.release_date ? formatDate(p.release_date) : null))}
      ${row(t("product.msrp"), officialPrice)}
      ${kinds.map((kind) => row(kindName(kind), (p) => {
        const unit = p.units.find((u) => u.kind === kind);
        return unit ? html`${countOf(unit.quantity, unit.contains)} ${seal(unit.status)}` : null;
      }))}
      ${row(t("product.contents"), (p) => (p.contents.length ? html`${p.contents.map((c) => html`${tr(c.text)} ${seal(c.status)}`)}` : null))}
      ${row(t("product.listings.title"), (p) => {
        const n = offers.filter((o) => o.product === p.id).length;
        return n ? html`<a href="#/hunter?product=${p.id}&state=all">${tn("product.listings", n)}</a>` : null;
      })}
    </tbody>
  </table></div>`;
}

/** What the set is about, when each edition came out, and how large it is. */
function aboutSet(p: Product): Html | null {
  const set = setOfProduct.get(p.id);
  if (!set) return null;
  const editions = set.products.map((id) => productById.get(id)!).filter((x) => x.release_date !== null).toSorted((a, b) => a.release_date!.localeCompare(b.release_date!));
  const names = set.leader_names.map((name, i) => html`${i > 0 && ", "}<bdi>${name}</bdi>`);
  return html`<section class="about-set"><h2>${t("set.about")}</h2>
    <p>${pick(set.about)}</p>
    <dl class="facts">
      ${editions.length > 0 && html`<div><dt>${t("set.year")}</dt><dd>${editions[0]!.release_date!.slice(0, 4)} <small class="block muted">${editions.map((x, i) => html`${i > 0 && ", "}${languageName(x.language)}: ${formatDate(x.release_date!)}`)}</small></dd></div>`}
      ${set.cards && html`<div><dt>${t("set.cards")}</dt><dd><bdi dir="ltr">${set.cards}</bdi></dd></div>`}
      ${(set.leaders !== null || names.length > 0) && html`<div><dt>${t(set.leaders === null ? "set.leaders.new" : "set.leaders")}</dt><dd>${set.leaders} ${names.length > 0 && html`<small class="block muted">${names}</small>`}</dd></div>`}
    </dl>
    <p class="fine">${set.cards && `${t("set.counted", { language: languageName(set.counted_in) })}. `}${sourceLink(set.source)}</p></section>`;
}

function detail(p: Product, params: URLSearchParams): Html {
  const leads = offers.filter((o) => o.product === p.id).map((o) => toLead(o)).toSorted((a, b) => byStock(a, b) || byPrice(a, b));
  const { now, last } = piecePrices(leads);
  const countries = [...new Set(leads.map((l) => l.supplier.country).filter((c) => c !== null))];
  const about = allPosts().filter((post) => post.products.includes(p.id));
  const dates = events.filter((e) => e.language === p.language && e.start === p.release_date);
  const missing = p.language === "en" ? "ja" : "en";
  const alone = p.language !== "fr" && !edition(p, missing);
  const views = unitsOf(p);
  const shown = views.includes(params.get("unit") ?? "") ? params.get("unit")! : p.kind;
  const currency = displayCurrency();
  const each = p.kind === "booster_pack" ? "product.range" : "product.range.each";
  return html`
    <a class="back" href="#/products">${t("products.gallery")}</a>
    <article class="detail">
      <div class="stage stage-${p.language}">
        ${productArt(p, shown)}
        ${views.length > 1 && html`<div class="thumbs" role="group" aria-label="${t("product.gallery")}">${views.map((u) => html`<a href="${link("products", params, { unit: u })}" ${u === shown && "aria-current=true"} title="${kindName(u)}">${u === p.kind ? productArt(p, u) : drawing(p, u)}<span>${kindName(u)}</span></a>`)}</div>`}
        <p class="fine">${setOfProduct.get(p.id)?.picture ? html`${t("art.note.official")}, <bdi dir="ltr">${game.picture_credit}</bdi>` : t("art.note")}. ${p.official_url && outside(p.official_url, t("art.official"))}</p>
      </div>
      <div class="detail-body">
        <p class="tags">${language(p.language)} ${seal(p.status)}</p>
        <h1 tabindex="-1">${p.code && html`<span class="code">${p.code}</span> `}<bdi>${p.name}</bdi></h1>
        ${p.name_ja && html`<p class="ja" lang="ja"><bdi>${p.name_ja}</bdi></p>`}
        <dl class="facts big">
          <div><dt>${t("filter.type")}</dt><dd>${kindName(p.kind)}</dd></div>
          <div><dt>${t("event.release")}</dt><dd>${releaseText(p)}</dd></div>
          <div><dt>${t("product.msrp")}</dt><dd>${officialPrice(p)}</dd></div>
          ${now.length > 0 && html`<div><dt>${t(each)}</dt><dd>${now[0] === now.at(-1) ? formatAbout(now[0]!, currency) : t("product.range.value", { low: formatAbout(now[0]!, currency), high: formatAbout(now.at(-1)!, currency) })}</dd></div>`}
          ${last && html`<div><dt>${t("card.lowest")}</dt><dd>${formatAbout(last.price, currency)} <small class="block muted">${t("date.checked", { when: formatDate(last.lead.offer.checked_at.slice(0, 10)) })}. ${stateText(last.lead.offer)}</small></dd></div>`}
          ${countries.length > 0 && html`<div><dt>${t("product.countries")}</dt><dd class="flags">${countries.map((c) => html`<a href="#/suppliers?country=${c}" title="${countryName(c)}">${flag(c)}<span class="sr">${countryName(c)}</span></a>`)}</dd></div>`}
        </dl>
        ${aboutSet(p)}
        <div class="actions">
          ${followButton("product", p.id, p.name)}
          <a class="button" href="#/alerts?product=${p.id}">${icon("bell")}${t("do.alert")}</a>
          <button type="button" data-inquire="" data-product="${p.id}">${icon("mail")}${t("do.inquiry")}</button>
        </div>
        ${p.note && html`<p class="note">${tr(p.note)}</p>`}
        <h2>${t("product.packaging")}</h2>
        ${p.units.length
          ? html`<ul class="claims">${p.units.map((u) => html`<li><b>${kindName(u.kind)}</b>: ${countOf(u.quantity, u.contains)} ${seal(u.status)} ${u.sources.map((s) => sourceLink(s))}</li>`)}</ul>`
          : html`<p class="muted">${t("product.packaging.none")}</p>`}
        ${p.contents.length > 0 && html`<h2>${t("product.contents")}</h2><ul class="claims">${p.contents.map((c) => html`<li>${tr(c.text)} ${seal(c.status)} ${sourceLink(c.source)}</li>`)}</ul>`}
      </div>
    </article>
    ${recognition(p)}
    ${section(t("msrp.official.title"), officialTable([p]), { text: t("msrp.tab"), hash: `#/prices?tab=msrp&product=${p.id}` })}
    ${estimateTable([p])}
    ${section(t("product.listings.title"), leads.length ? firstOf(leads, FIRST, (some) => html`<ul class="leads">${some.map((l) => leadCard(l))}</ul>`, (n) => tn("deal.more", n)) : html`<p class="quiet">${t("product.nolistings")}</p>`, leads.length ? { text: t("nav.prices"), hash: `#/prices?product=${p.id}` } : null)}
    ${live.history.some((h) => h.product === p.id) && section(t("supplier.history"), historyOf((h) => h.product === p.id))}
    ${historySection({ product: p.id })}
    ${freshSection(recordsOf(["product", "msrp"], p.id))}
    ${section(t("product.editions"), html`${alone && html`<p class="quiet">${t("product.edition.none", { language: languageName(missing) })}</p>`}${compareTable(family(p))}`)}
    ${about.length > 0 && section(t("product.posts"), html`<ul class="claims">${about.map((post) => html`<li>${pick(post.summary)} ${post.url && sourceLink(post)}</li>`)}</ul>`)}
    ${dates.length > 0 && section(t("product.dates"), html`<ul class="claims">${dates.map((e) => html`<li>${tr(e.title)}, ${formatRange(e.start, e.end)} ${sourceLink(e.source)}</li>`)}</ul>`)}
    ${section(t("product.sources"), html`<ul class="claims">${p.sources.map((s) => html`<li>${sourceLink(s)}</li>`)}</ul>${evidenceBox({ record: "product", ref: p.id })}`)}
  `;
}

function timeline(shown: Product[]): Html {
  const dated = Map.groupBy(shown.toSorted((a, b) => (a.release_date ?? "9").localeCompare(b.release_date ?? "9")), (p) => p.release_date ?? "");
  let month = "";
  return html`<ol class="timeline">${[...dated].map(([date, group]) => {
    const title = date ? formatMonth(date) : t("products.undated");
    const heading = title !== month && html`<h2>${title}</h2>`;
    month = title;
    return html`<li>${heading}
      <div class="timeline-day"><time datetime="${date}">${date && html`<b>${formatDate(date)}</b><small>${relativeDays(today(), date)}</small>`}</time>
      <div class="shelf">${group.map((p) => html`<a class="shelf-item" href="#/products?id=${p.id}">${productArt(p)}<b>${p.code ?? kindName(p.kind)}</b><span><bdi>${p.name}</bdi></span>${language(p.language)}</a>`)}</div></div></li>`;
  })}</ol>`;
}

/** What can be ordered first, then what comes out soonest, then the newest. */
function byUse(a: Product, b: Product): number {
  const now = today();
  const place = (p: Product) => (onSale(p.id) ? 0 : p.release_date === null ? 3 : p.release_date >= now ? 1 : 2);
  const [x, y] = [a.release_date ?? "", b.release_date ?? ""];
  return place(a) - place(b) || (place(a) === 2 || (place(a) === 0 && x < now && y < now) ? y.localeCompare(x) : x.localeCompare(y));
}

const FIRST = 12;
const cardsOf = (some: Product[]): Html => html`<div class="products">${some.map(productCard)}</div>`;
/** Every kind of product under its own name. A long kind shows its first cards, and the rest at a press. */
const byKind = (shown: Product[]): Html => html`${[...Map.groupBy(shown, (p) => p.kind)].map(([kind, all]) => {
  const some = all.toSorted(byUse);
  return html`<section class="kind-group"><h2 class="group-title">${kindName(kind)} <span class="tab-count">${some.length}</span></h2>${firstOf(some, FIRST, cardsOf, (n) => tn("products.rest", n))}</section>`;
})}`;

/** The kinds as buttons. Each number is what a press shows. */
function kindBar(params: URLSearchParams, kinds: string[]): Html {
  const one = (kind: string, name: string) => {
    const asked = new URLSearchParams(params);
    if (kind) asked.set("kind", kind);
    else asked.delete("kind");
    return html`<a href="${link("products", params, { kind })}" ${(params.get("kind") ?? "") === kind && html`aria-current="true"`}><span>${name}</span><b>${matchProducts(asked).length}</b></a>`;
  };
  return html`<nav class="quick kinds" aria-label="${t("filter.type")}">${one("", t("products.every"))}${kinds.map((k) => one(k, kindName(k)))}</nav>`;
}

const table = (shown: Product[]): Html => html`<div class="table-wrap" tabindex="0" role="region" aria-label="${t("nav.products")}"><table class="price-table">
  <thead><tr><th>${t("product.name")}</th><th>${t("filter.language")}</th><th>${t("filter.type")}</th><th>${t("event.release")}</th><th>${t("product.msrp")}</th><th>${t("msrp.against")}</th><th>${t("product.listings.title")}</th></tr></thead>
  <tbody>${shown.map((p) => {
    const best = bestPremium(p.id);
    const n = offers.filter((o) => o.product === p.id).length;
    return html`<tr><td><a href="#/products?id=${p.id}">${p.code && `${p.code} `}<bdi>${p.name}</bdi></a></td><td>${language(p.language)}</td><td>${kindName(p.kind)}</td><td data-label="${t("event.release")}">${releaseText(p)}</td><td data-label="${t("product.msrp")}">${officialPrice(p)}</td><td data-label="${t("msrp.against")}">${best && premiumBadge(best)}</td><td>${n > 0 ? html`<a href="#/hunter?product=${p.id}&state=all">${tn("product.listings", n)}</a>` : t("product.nolistings")}</td></tr>`;
  })}</tbody></table></div>`;

const onSale = (id: string): boolean => offers.some((o) => o.product === id && inStock(o));

export function matchProducts(params: URLSearchParams): Product[] {
  const [lang, kind, view, code] = ["language", "kind", "view", "code"].map((k) => params.get(k));
  return products.filter(
    (p) => (!lang || p.language === lang) && (!kind || p.kind === kind) && (!code || p.code === code) && (!params.has("instock") || onSale(p.id)) && (!params.has("listed") || offers.some((o) => o.product === p.id)) && (view !== "upcoming" || (p.release_date !== null && p.release_date >= today())),
  );
}

export const productsView: View = {
  render(params) {
    const id = params.get("id");
    if (id !== null) {
      const product = productById.get(id);
      return product ? detail(product, params) : empty(t("products.missing"), { text: t("nav.products"), hash: "#/products" });
    }
    const mode = params.get("view") ?? "";
    const kind = params.get("kind") ?? "";
    const shown = matchProducts(params);
    const ordered = mode === "upcoming" ? shown.toSorted((a, b) => a.release_date!.localeCompare(b.release_date!)) : shown;
    const kinds = [...new Set(products.map((p) => p.kind))];
    const families = [...new Set(products.filter((p) => (!kind || p.kind === kind) && (!params.has("instock") || onSale(p.id))).map(family))];
    const tab = (value: string, text: string) => ({ text, hash: link("products", params, { view: value }), on: mode === value });
    return html`
      ${header(t("nav.products"), t(products.some((p) => p.kind === "booster_pack" && p.msrp) ? "products.lead.priced" : "products.lead"))}
      ${tabs(t("products.view"), [tab("", t("products.gallery")), tab("upcoming", t("products.upcoming")), tab("timeline", t("products.timeline")), tab("compare", t("products.compare")), tab("identify", t("identity.tab"))])}
      ${mode === "identify" ? identifier(params) : html`
      ${(mode === "" || mode === "upcoming") && kindBar(params, kinds)}
      <form class="filters" data-filters>
        <input type="hidden" name="view" value="${mode}" />
        ${mode !== "compare" && select(t("filter.language"), "language", [["", t("filter.all")], ...EDITIONS.map((l): [string, string] => [l, languageName(l)])], params)}
        ${select(t("filter.type"), "kind", [["", t("filter.all")], ...kinds.map((k): [string, string] => [k, kindName(k)])], params)}
        ${mode === "compare" && html`<output>${t("filter.count", { n: families.length, total: new Set(products.map(family)).size })}</output>`}
        ${mode !== "compare" && html`${select(t("filter.code"), "code", [["", t("filter.all")], ...[...new Set(products.map((p) => p.code).filter((c) => c !== null))].map((c): [string, string] => [c, c])], params)}
        <label class="toggle"><input type="checkbox" name="listed" value="1" ${params.has("listed") && "checked"} /><span>${icon("store")}${t("product.listings.title")}</span></label>`}
        ${stockToggle(params)}
        ${saveListButton()}
      </form>
      ${(mode === "" || mode === "upcoming") && resultBar("products", shown.length, products.length)}
      ${mode === "compare"
        ? html`<p class="muted">${t("products.compare.lead")}</p>${families.map((f) => {
            const some = products.find((p) => family(p) === f)!;
            return html`<section class="block pair"><div class="pair-art">${productArt(some)}<h2>${some.code ?? some.name}</h2></div>${compareTable(f)}</section>`;
          })}`
        : !shown.length
          ? empty(t("products.none"), { text: t("do.clear.filters"), hash: "#/products" })
          : mode === "timeline"
            ? timeline(shown)
            : layoutOf("products") === "table" ? table(ordered) : mode === "upcoming" ? cardsOf(ordered) : byKind(ordered)}
      <p class="fine">${t(hasPictures ? "art.note.mixed" : "art.note")}.</p>`}
    `;
  },
  mount(root) {
    if (current().has("id")) needFreshness(root);
  },
};
