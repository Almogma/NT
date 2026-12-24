/** Which product a text or a listing is really about, and what in it does not fit. */
import { productArt } from "../art";
import { offers, productById, suppliers, type Offer, type Product, type Unit } from "../data";
import { html, type Html } from "../html";
import { formatNumber, t } from "../i18n";
import { icon } from "../icons";
import { checkOffer, findingText, identify, packaging, type Finding, type Identity } from "../identity";
import { countOf, countryName, kindName, language, seal } from "../labels";
import { select, section, sourceLink } from "../view";

const findings = (all: Finding[], fits: boolean): Html => html`<ul class="finding-list">${all.map((f) => html`<li class="${fits ? "fits" : "off"}">${icon(fits ? "check" : "question")}<span>${findingText(f)}</span></li>`)}</ul>`;
const verdict = (i: Identity): Html => html`<p class="tags"><span class="tag strong identity-${i.confidence}">${t(`identity.confidence.${i.confidence}`)}</span><span class="tag ${!i.comparable && "urgent"}">${t(i.comparable ? "identity.comparable.yes" : "identity.comparable.no")}</span></p>`;

/** The title a shop gave its listing, held against the record. Nothing where no title was recorded. */
export function titleCheck(offer: Offer): Html | null {
  const found = checkOffer(offer);
  return found && html`<h3>${t("identity.shop.title")}</h3><blockquote dir="auto">${offer.title}</blockquote>${verdict(found)}${findings(found.reasons, true)}${found.warnings.length > 0 && findings(found.warnings, false)}`;
}
/** For a card: only what may mislead. */
export function titleWarning(offer: Offer): Html | null {
  const found = checkOffer(offer);
  const first = found && !found.comparable ? found.warnings.at(-1) : undefined;
  return first ? html`<p class="warn clamp">${icon("question")}<span>${findingText(first)}</span></p>` : null;
}

const size = (unit: Unit | null): Html => (unit ? html`${countOf(unit.quantity, unit.contains)} ${seal(unit.status)}` : html`<span class="muted">${t("identity.size.unknown")}</span>`);

/** The packages, barcodes, names and markets by which a product is told from others. */
export function recognition(p: Product): Html {
  const [barcodes, aliases, sold] = [p.barcodes ?? [], p.aliases ?? [], p.sold_in ?? []];
  return section(t("identity.known"), html`<div class="split even"><div>
      <h3>${t("identity.packages")}</h3><dl class="facts">${packaging(p).map(({ kind, packed }, i) => html`<div><dt>${kindName(kind)}</dt><dd>${i === 0 && !packed ? "1" : size(packed)}</dd></div>`)}</dl>
      <h3>${t("identity.barcodes")}</h3>${barcodes.length ? html`<ul class="claims">${barcodes.map((b) => html`<li><code dir="ltr">${b.value}</code> <span class="muted">${b.type.toUpperCase()}, ${kindName(b.unit)}</span> ${seal(b.status)} ${b.sources.map((s) => sourceLink(s))}</li>`)}</ul>` : html`<p class="quiet">${t("identity.barcodes.none")}</p>`}
    </div><div>
      ${sold.length > 0 && html`<h3>${t("identity.sold_in")}</h3><ul class="claims">${sold.map((m) => html`<li><b>${t(`identity.region.${m.region}`)}</b>: ${m.countries.length ? m.countries.map((c) => countryName(c)).join(", ") : html`<span class="muted">${t("identity.countries.none")}</span>`} ${sourceLink(m.source)}</li>`)}</ul>`}
      ${aliases.length > 0 && html`<h3>${t("identity.aliases")}</h3><ul class="claims">${aliases.map((a) => html`<li><bdi>${a.text}</bdi> ${sourceLink(a.source)}</li>`)}</ul>`}
    </div></div>`, { text: t("identity.tab"), hash: "#/products?view=identify" });
}

const field = (name: string, label: string, params: URLSearchParams, more: Html | string = ""): Html => html`<label>${label}<input type="search" name="${name}" value="${params.get(name)}" autocomplete="off" ${more} /></label>`;

/** The tool behind "Check a listing". What is typed stays in the address of the page. */
export function identifier(params: URLSearchParams): Html {
  const [title, url, barcode, country] = ["text", "url", "barcode", "country"].map((k) => (params.get(k) ?? "").trim()) as [string, string, string, string];
  const countries = [...new Set(suppliers.map((s) => s.country).filter((c) => c !== null))].map((c): [string, string] => [c, countryName(c)]).toSorted((a, b) => a[1].localeCompare(b[1]));
  const found = title || barcode ? identify({ title, url: url || null, barcode: barcode || null, country: country || null }) : null;
  const product = found?.product ? productById.get(found.product) : undefined;
  return html`<p class="muted">${t("identity.lead")}</p>
    <form class="block fields identify-form" data-filters data-plain><input type="hidden" name="view" value="identify" />
      ${field("text", t("identity.text"), params, html`placeholder="${t("identity.text.hint")}" maxlength="500"`)}
      ${field("url", t("identity.url"), params, html`inputmode="url" dir="ltr"`)}
      ${field("barcode", t("identity.barcode.field"), params, html`inputmode="numeric" dir="ltr"`)}
      ${select(t("identity.country"), "country", [["", t("unknown")], ...countries], params)}
    </form>
    <div aria-live="polite">${!found ? html`<p class="quiet">${t("identity.start")}</p>` : html`<article class="block identified">
      ${product && html`<a class="identified-art" href="#/products?id=${product.id}" tabindex="-1" aria-hidden="true">${productArt(product, found.unit ?? undefined)}</a>`}
      <div>${verdict(found)}
        <h2>${product ? html`<a href="#/products?id=${product.id}">${product.code} <bdi>${product.name}</bdi></a>` : t("identity.unnamed")}</h2>
        ${product && html`<p class="tags">${language(product.language)}${found.unit && html`<span class="tag">${kindName(found.unit)}</span>`}</p>`}
        ${found.reasons.length > 0 && html`<h3>${t("identity.fits")}</h3>${findings(found.reasons, true)}`}
        <h3>${t("identity.check")}</h3>${found.warnings.length ? findings(found.warnings, false) : html`<p class="quiet">${t("identity.check.none")}</p>`}
        ${product && html`<p><a class="button small" href="#/hunter?state=all&product=${product.id}${found.unit ? `&unit=${found.unit}` : ""}">${t("identity.offers")} (${formatNumber(offers.filter((o) => o.product === product.id && (!found.unit || o.unit === found.unit)).length)})</a></p>`}
      </div></article>`}</div>`;
}
