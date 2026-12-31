/** One store in ten parts, each with its own address. The head with the three destinations stays above all of them. */
import { leadCard, leadTable, place } from "../cards";
import { monogram } from "../art";
import { collectionsOf } from "../collections";
import { recordOf } from "../credibility";
import type { Claim, Supplier } from "../data";
import { ago, formatDate, formatStamp } from "../dates";
import { PLACES } from "../destinations";
import { factsOf } from "../explorer";
import { html, type Html } from "../html";
import { own, pick, t, term } from "../i18n";
import { icon, platformIcon } from "../icons";
import { flag, kindName, supplierStatus, yesNo } from "../labels";
import { recordsOf } from "../lifecycle";
import { live } from "../live";
import { balance, deals } from "../mine";
import { formatMoney } from "../money";
import { openingHours } from "../openings";
import { research } from "../research";
import { channels, posts } from "../social";
import { blocked, load } from "../store";
import { takesPaypal } from "../stores";
import { followButton, outside, section, sourceLink, tabs } from "../view";
import { accountSection } from "./accounts";
import { supplierAllocation } from "./allocation";
import { destinationRows, locations, placeDetails, placeSign, routeBox } from "./delivery";
import { evidenceBox } from "./evidence";
import { freshSection } from "./fresh";
import { proof } from "./glance";
import { historyOf } from "./history";
import { riskSigns, scores } from "./dimensions";
import { historySection } from "./news";
import { credibilitySummary, review } from "./report";
import { goods, lowPrice, reliability, stockBox } from "./storecard";
import { scoreHistory, trustFlags } from "./trust";

const TABS = ["overview", "products", "shipping", "reviews", "prices", "evidence", "social", "history", "account", "notes"] as const;
type Tab = (typeof TABS)[number];

const quiet = (text: string): Html => html`<p class="quiet">${text}</p>`;
const claimList = (claims: Claim[]): Html =>
  claims.length
    ? html`<ul class="claims">${claims.map((c) => html`<li>${own(c)}${c.quote && html`<blockquote dir="auto">${c.quote}</blockquote>`} ${sourceLink(c)}</li>`)}</ul>`
    : quiet(t("supplier.evidence.none"));

function contactValue(channel: string, value: string): Html {
  if (channel === "email") return html`<a href="mailto:${value}"><bdi>${value}</bdi></a>`;
  if (value.startsWith("https://")) return outside(value, html`<bdi>${new URL(value).hostname.replace(/^www\./, "")}</bdi>`);
  return html`<bdi dir="ltr">${value}</bdi>`;
}

/** Every deal with this store: where it stands, what is owed and what was last said. */
function relation(s: Supplier): Html | null {
  const mine = deals.filter((d) => d.supplier === s.id);
  if (!mine.length) return null;
  return section(t("supplier.relation"), html`<ul class="claims">${mine.map((d) => {
    const { due } = balance(d);
    const last = d.log.at(-1);
    return html`<li><a href="#/crm?id=${d.id}"><b>${t(`stage.${d.stage}`)}</b></a> <span class="muted">${formatDate(d.createdAt.slice(0, 10))}</span>
      ${due !== null && due > 0 && html`<span class="tag">${t("crm.due")} ${formatMoney(due, d.currency)}</span>`}
      ${last && html`<p class="muted" dir="auto">${t("supplier.relation.last", { when: ago(last.at), text: last.text })}</p>`}</li>`;
  })}</ul>`, { text: t("nav.crm"), hash: "#/crm" });
}

const payments = (s: Supplier): Html | false => s.payments.length > 0 && section(t("supplier.payment"),
  html`<ul class="claims">${s.payments.map((p) => html`<li><b>${term("pay", p.method)}</b>. ${own(p.evidence)} ${sourceLink(p.evidence)}</li>`)}</ul>`);
const terms = (s: Supplier): Html | false => s.terms.length > 0 && section(t("supplier.terms"),
  html`<ul class="claims">${s.terms.map((x) => html`<li><b>${term("term", x.topic)}</b>: ${own(x)}${x.quote && html`<blockquote dir="auto">${x.quote}</blockquote>`} ${sourceLink(x)}</li>`)}</ul>`);

function contact(s: Supplier): Html {
  const lines = s.contacts.map((c) => `${term("contact", c.channel)}: ${c.value}`);
  return section(t("supplier.contact"), s.contacts.length > 0
    ? html`<dl class="facts">${s.contacts.map((c) => html`<div><dt>${term("contact", c.channel)}</dt><dd>${contactValue(c.channel, c.value)}</dd></div>`)}</dl>
        <button type="button" class="small" data-copy="${[s.name, ...lines, s.website ?? ""].filter(Boolean).join("\n")}">${icon("copy")}${t("supplier.copy")}</button>`
    : quiet(t("supplier.evidence.none")));
}

const PARTS: Record<Tab, (s: Supplier) => Html> = {
  overview: (s) => html`
    ${relation(s)}
    ${scores(s.id)}
    ${riskSigns(s.id) ?? (s.risks.length > 0 && section(t("supplier.risks"), html`<ul class="claims risks">${s.risks.map((r) => html`<li>${own(r)} ${sourceLink(r)}</li>`)}</ul>`))}
    <div class="split even"><div>
      ${section(t("loc.business"), locations(s))}
      ${section(t("supplier.known"), claimList(s.claims))}
      ${s.bandai_games.length > 0 && section(t("supplier.games"), html`<p class="tags">${s.bandai_games.map((g) => html`<span class="tag">${term("game", g)}</span>`)}</p>`)}
    </div><div>
      ${credibilitySummary(s)}
      ${section(t("versus.goods"), html`<dl class="facts big">
        <div><dt>${t("csv.status")}</dt><dd>${supplierStatus(s.status)}</dd></div>
        <div><dt>${t("supplier.paypal")}</dt><dd>${yesNo(takesPaypal(s))}</dd></div>
        <div><dt>${t("supplier.wholesale")}</dt><dd>${yesNo(s.wholesale)}</dd></div>
        <div><dt>${t("supplier.cases")}</dt><dd>${yesNo(s.sells_cases)}</dd></div>
        <div><dt>${t("supplier.tcgplus")}</dt><dd>${yesNo(s.requires_tcg_plus)}</dd></div>
      </dl>`)}
      ${openingHours(research.openings, s.id)}
      ${contact(s)}
    </div></div>
    ${supplierAllocation(s)}`,
  products: (s) => {
    const { leads } = factsOf(s);
    return section(t("supplier.listings"), leads.length ? html`<ul class="leads">${leads.map((l) => leadCard(l))}</ul>` : quiet(t("tab.products.none")));
  },
  shipping: (s) => {
    const f = factsOf(s);
    const ship = s.shipping;
    const details = (["minimum_order", "restrictions", "insurance", "tracking"] as const).filter((k) => ship[k]);
    return html`<div class="place-grid">${PLACES.map((p) => html`<section class="block"><h2>${placeSign(p)} ${t(`place.${p}`)}</h2>${placeDetails(f.to[p])}</section>`)}</div>
      ${(ship.carriers.length > 0 || details.length > 0) && section(t("supplier.shipping"), html`<dl class="facts">
        ${ship.carriers.length > 0 && html`<div><dt>${t("ship.carriers")}</dt><dd><bdi>${ship.carriers.join(", ")}</bdi></dd></div>`}
        ${details.map((k) => html`<div><dt>${t(`ship.${k}`)}</dt><dd>${own(ship[k]!)} ${sourceLink(ship[k]!)}</dd></div>`)}</dl>`)}
      ${section(t("loc.business"), locations(s))}
      <p class="link-row"><a class="button small" href="#/map?tab=forwarders">${t("ship.forwarders")}</a><a class="button small" href="#/calculator?view=routes">${t("route.calc")}</a></p>`;
  },
  reviews: (s) => {
    const reviews = recordOf.get(s.id)?.reviews ?? [];
    return html`${credibilitySummary(s)}
      ${section(t("tab.reviews"), reviews.length ? html`${reviews.map(review)}` : quiet(t("fact.reviews.none")))}
      ${trustFlags(s.id)}`;
  },
  prices: (s) => {
    const priced = factsOf(s).leads.filter((l) => l.offer.price);
    return html`${section(t("tab.prices"), priced.length ? leadTable(priced) : quiet(t("tab.prices.none")))}
      ${live.history.some((h) => h.supplier === s.id) && section(t("supplier.history"), historyOf((h) => h.supplier === s.id))}`;
  },
  evidence: (s) => html`<section class="block proof-box">${proof(s)}</section>
    ${section(t("evidence.title"), html`<p class="muted">${t("evidence.vault.lead")}</p>${evidenceBox({ record: "supplier", ref: s.id })}`, { text: t("evidence.vault"), hash: "#/sources?tab=evidence" })}
    ${freshSection(recordsOf("supplier", s.id))}`,
  social: (s) => {
    const mine = channels.filter((c) => c.supplier === s.id);
    const said = posts.filter((p) => mine.some((c) => c.id === p.channel));
    const links = s.links.filter((l) => !["shipping_policy", "refund_policy", "payment_policy", "wholesale", "products"].includes(l.kind));
    return html`${section(t("supplier.channels"), links.length + mine.length
        ? html`<p class="link-row">${links.map((l) => outside(l.url, html`${platformIcon(l.kind)}${term("site", l.kind)}`, "button small"))}${mine.filter((c) => !links.some((l) => l.url === c.url)).map((c) => outside(c.url, html`${platformIcon(c.platform)}${c.name}`, "button small"))}</p>`
        : quiet(t("tab.social.none")))}
      ${said.length > 0 && section(t("supplier.posts"), html`<ul class="claims">${said.map((p) => html`<li>${pick(p.summary)} ${sourceLink(p)}</li>`)}</ul>`)}`;
  },
  history: (s) => html`${historySection({ supplier: s.id })}${section(t("trust.history"), scoreHistory(s.id))}`,
  account: (s) => html`<p class="fine">${t("tab.account.note")}</p>${accountSection(s) ?? quiet(t("tab.account.none"))}<div class="split even"><div>${payments(s)}</div><div>${terms(s)}</div></div>`,
  notes: (s) => html`${section(t("supplier.notes"), html`<textarea data-note="${s.id}" rows="6" aria-label="${t("supplier.notes")}" placeholder="${t("supplier.notes.hint")}">${load<Record<string, string>>("notes", {})[s.id]}</textarea>`)}
    ${section(t("coll.title"), html`<p class="tags">${collectionsOf(s.id).map((c) => html`<a class="tag" href="#/suppliers?collection=${c.id}"><bdi>${c.name}</bdi></a>`)}</p><button type="button" data-collect="${s.id}">${icon("plus")}${t("coll.title")}</button>`)}
    ${relation(s)}`,
};

export function profile(s: Supplier, params: URLSearchParams): Html {
  const f = factsOf(s);
  const tab = TABS.find((x) => x === params.get("tab")) ?? "overview";
  const page = (kind: string) => s.links.find((l) => l.kind === kind);
  const [policy, shop] = [page("shipping_policy"), page("products")];
  return html`
    <a class="back" href="#/suppliers">${t("nav.suppliers")}</a>
    <article class="profile status-edge-${s.status}">
      ${blocked.has(s.id) && html`<p class="notice">${icon("cross")}<span>${t("block.on")}</span></p>`}
      <div class="profile-head">
        <div class="store-top">${monogram(s.name)}<div><h1 tabindex="-1">${s.name}</h1><p class="muted">${flag(s.country)} ${place(s)}, ${kindName(s.kind)}</p>
          <p class="tags">${s.status !== "needs_verification" && supplierStatus(s.status)}${s.verified_at && html`<span class="muted">${t("date.checked", { when: formatStamp(s.verified_at) })}</span>`}</p></div></div>
        <div class="profile-grid"><div>${stockBox(f, 6)}${reliability(f)}${goods(f)}${lowPrice(f)}</div><div>${destinationRows(f)}${routeBox(f, "all")}</div></div>
        <div class="actions">
          ${s.website ? outside(s.website, html`${icon("link")}${t("supplier.visit")}`, "button primary") : html`<span class="muted">${t("supplier.website")}: ${t("supplier.website.none")}</span>`}
          ${shop && outside(shop.url, html`${icon("box")}${t("site.products")}`, "button")}
          ${policy && outside(policy.url, html`${icon("plane")}${t("site.shipping_policy")}`, "button")}
          <button type="button" data-inquire="${s.id}">${icon("mail")}${t("do.inquiry")}</button>
          <a class="button" href="#/crm?new=1&supplier=${s.id}">${icon("note")}${t("do.track")}</a>
          <a class="button" href="#/alerts?supplier=${s.id}">${icon("bell")}${t("do.alert")}</a>
          <a class="button" href="#/suppliers?compare=${s.id}">${icon("scale")}${t("do.compare")}</a>
          ${followButton("supplier", s.id, s.name)}
          <button type="button" data-collect="${s.id}">${icon("plus")}${t("coll.title")}</button>
          <button type="button" data-watch="${s.id}">${icon("sliders")}${t("watch.settings")}</button>
          <button type="button" data-block="${s.id}">${icon("cross")}${t(blocked.has(s.id) ? "block.undo" : "block.do")}</button>
        </div>
      </div>
    </article>
    ${tabs(t("tab.label"), TABS.map((x) => ({ text: t(`tab.${x}`), hash: `#/suppliers?id=${s.id}${x === "overview" ? "" : `&tab=${x}`}`, on: x === tab })))}
    ${PARTS[tab](s)}`;
}
