import { leadCard, place, supplierHead } from "../cards";
import { forwarders, offers, supplierById, suppliers, type Claim, type Supplier } from "../data";
import { credibilityOf } from "../credibility";
import { ago, formatDate, formatStamp } from "../dates";
import { html, type Html } from "../html";
import { list, own, pick, t, term } from "../i18n";
import { icon, platformIcon } from "../icons";
import { countryName, countryWords, flag, kindName, language, supplierStatusName, yesNo } from "../labels";
import { formatAbout, formatMoney, formatPrice } from "../money";
import { live } from "../live";
import { balance, deals } from "../mine";
import { bookmarks, load, save } from "../store";
import { historyOf } from "./history";
import { bandOptions, credibilityBadge, credibilitySummary, passesBand, report } from "./report";
import { byPrice, displayCurrency, toLead } from "../offers";
import { channels, posts } from "../social";
import { offerPremium, premiumBadge } from "../premiums";
import { download, empty, followButton, header, kept, link, outside, params as current, saveListButton, section, select, sourceLink, toCsv, type View } from "../view";

const STATUS_ORDER = ["verified_supplier", "trusted_candidate", "needs_verification", "high_risk", "blacklisted"];

export const reachesIsrael = (s: Supplier): boolean =>
  s.ships_to_israel === true || s.shipping.status === "confirmed" || s.shipping.status === "forwarder";
/** Older records only say yes or no. */
export const shippingStatus = (s: Supplier) =>
  s.shipping.status !== "not_investigated" ? s.shipping.status : s.ships_to_israel === true ? "confirmed" : s.ships_to_israel === false ? "no" : "not_investigated";

export function cheapestBox(s: Supplier): number | null {
  const boxes = offers.filter((o) => o.supplier === s.id).map((o) => toLead(o).perBox).filter((x) => x !== null);
  return boxes.length ? Math.min(...boxes) : null;
}

export function filterSuppliers(params: URLSearchParams): Supplier[] {
  const words = (params.get("q") ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  const [country, kind, only, pay, edition, trust, sort] = ["country", "kind", "only", "pay", "edition", "trust", "sort"].map((k) => params.get(k));
  return suppliers
    .filter((s) => {
      const text = `${s.name} ${countryWords(s.country)} ${s.city ?? ""} ${s.region ?? ""} ${s.claims.map((c) => `${c.text} ${c.text_he ?? ""}`).join(" ")}`;
      return (
        words.every((w) => text.toLowerCase().includes(w)) &&
        (!country || s.country === country) &&
        (!kind || s.kind === kind) &&
        (!pay || s.payments.some((p) => p.method === pay) || (pay === "paypal" && s.accepts_paypal === true)) &&
        (!edition || (s.naruto_languages as string[]).includes(edition) || offers.some((o) => o.supplier === s.id && o.product.endsWith(`-${edition}`))) &&
        (!trust || passesBand(credibilityOf(s.id), trust)) &&
        (!params.has("israel") || reachesIsrael(s)) &&
        (only !== "naruto" || s.naruto_listed) &&
        (only !== "candidates" || !s.naruto_listed) &&
        (only !== "wholesale" || s.wholesale === true) &&
        (only !== "paypal" || s.accepts_paypal === true) &&
        (only !== "saved" || bookmarks.has(s.id))
      );
    })
    .toSorted((a, b) => {
      const byName = a.name.localeCompare(b.name);
      if (sort === "country") return countryName(a.country).localeCompare(countryName(b.country)) || byName;
      if (sort === "name") return byName;
      if (sort === "trust") {
        const [x, y] = [credibilityOf(a.id), credibilityOf(b.id)];
        return (y.score ?? -1) - (x.score ?? -1) || y.coverage - x.coverage || byName;
      }
      if (sort === "price") return (cheapestBox(a) ?? Infinity) - (cheapestBox(b) ?? Infinity) || byName;
      return STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || byName;
    });
}

const shippingTag = (s: Supplier): Html => {
  const status = shippingStatus(s);
  const sign = status === "confirmed" ? "check" : status === "no" ? "cross" : status === "forwarder" ? "box" : "question";
  return html`<span class="ship ship-${status}">${icon(sign)}${t(`ship.${status}`)}</span>`;
};

const narutoText = (s: Supplier): string =>
  t(!s.naruto_listed ? "supplier.naruto.no" : s.kind === "distributor" ? "supplier.naruto.distributor" : "supplier.naruto.yes");

const paymentNames = (s: Supplier): string[] =>
  s.payments.length ? s.payments.map((p) => term("pay", p.method)) : s.accepts_paypal ? [t("pay.paypal")] : [];

const chosen = (params: URLSearchParams): string[] => (params.get("compare") ?? "").split(",").filter((id) => supplierById.has(id));

function card(s: Supplier, picked: string[]): Html {
  const box = cheapestBox(s);
  const pays = paymentNames(s);
  const priced = offers.filter((o) => o.supplier === s.id && o.price).toSorted((a, b) => Number(b.unit === "booster_box") - Number(a.unit === "booster_box"))[0];
  const on = picked.includes(s.id);
  return html`<li class="supplier status-edge-${s.status}">
    ${supplierHead(s)}
    <p><a class="cred-link" href="#/suppliers?report=${s.id}">${credibilityBadge(credibilityOf(s.id))}<span class="sr">${t("cred.report")}, ${s.name}</span></a></p>
    <p class="supplier-naruto">${narutoText(s)}${s.naruto_languages.map((l) => html` ${language(l)}`)}</p>
    <ul class="traits">
      <li>${shippingTag(s)}</li>
      ${pays.length > 0 && html`<li><span class="ship">${icon("card")}${list(pays.slice(0, 3))}</span></li>`}
      ${s.wholesale && html`<li><span class="ship">${icon("box")}${t("supplier.wholesale")}</span></li>`}
      ${box !== null && html`<li><span class="ship">${icon("tag")}${t("price.perbox", { price: formatAbout(box, displayCurrency()) })}</span></li>`}
      ${priced && html`<li>${premiumBadge(offerPremium(priced))}</li>`}
    </ul>
    ${s.risks[0] && html`<p class="warn">${icon("question")}<span>${own(s.risks[0])}</span></p>`}
    <div class="card-foot">
      <a class="button small" href="#/suppliers?id=${s.id}">${t("do.open")}</a>
      ${s.website && outside(s.website, html`${icon("link")}<span class="sr">${t("supplier.visit")} ${s.name}</span>`, "button icon-only")}
      <button type="button" class="icon-only" data-compare="${s.id}" aria-pressed="${String(on)}" aria-label="${t("suppliers.compare.add", { name: s.name })}" title="${t("suppliers.compare.add", { name: s.name })}">${icon("scale")}</button>
      ${followButton("supplier", s.id, s.name, true)}
    </div>
  </li>`;
}

const claimList = (claims: Claim[]): Html =>
  claims.length
    ? html`<ul class="claims">${claims.map((c) => html`<li>${own(c)}${c.quote && html`<blockquote dir="auto">${c.quote}</blockquote>`} ${sourceLink(c)}</li>`)}</ul>`
    : html`<p class="quiet">${t("supplier.evidence.none")}</p>`;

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

function profile(s: Supplier): Html {
  const leads = offers.filter((o) => o.supplier === s.id).map((o) => toLead(o)).toSorted(byPrice);
  const ship = s.shipping;
  const details = (["cost", "delivery_time", "minimum_order", "restrictions", "insurance", "tracking"] as const).filter((k) => ship[k]);
  const own_channels = channels.filter((c) => c.supplier === s.id);
  const own_posts = posts.filter((p) => own_channels.some((c) => c.id === p.channel));
  const policy = s.links.find((l) => l.kind === "shipping_policy");
  const shop = s.links.find((l) => l.kind === "products");
  const contacts = s.contacts.map((c) => `${term("contact", c.channel)}: ${c.value}`);
  return html`
    <a class="back" href="#/suppliers">${t("nav.suppliers")}</a>
    <article class="profile status-edge-${s.status}">
      <div class="profile-head">
        ${supplierHead(s, "h1")}
        <div class="actions">
          ${s.website && outside(s.website, html`${icon("link")}${t("supplier.visit")}`, "button primary")}
          ${shop && outside(shop.url, html`${icon("box")}${t("site.products")}`, "button")}
          ${policy && outside(policy.url, html`${icon("plane")}${t("site.shipping_policy")}`, "button")}
          <button type="button" data-inquire="${s.id}">${icon("mail")}${t("do.inquiry")}</button>
          <a class="button" href="#/crm?new=1&supplier=${s.id}">${icon("note")}${t("do.track")}</a>
          <a class="button" href="#/alerts?supplier=${s.id}">${icon("bell")}${t("do.alert")}</a>
          <a class="button" href="#/suppliers?compare=${s.id}">${icon("scale")}${t("do.compare")}</a>
          ${followButton("supplier", s.id, s.name)}
        </div>
      </div>
      <dl class="facts big">
        <div><dt>${t("supplier.israel")}</dt><dd>${shippingTag(s)}</dd></div>
        <div><dt>${t("supplier.paypal")}</dt><dd>${yesNo(s.accepts_paypal)}</dd></div>
        <div><dt>${t("supplier.wholesale")}</dt><dd>${yesNo(s.wholesale)}</dd></div>
        <div><dt>${t("supplier.cases")}</dt><dd>${yesNo(s.sells_cases)}</dd></div>
        <div><dt>${t("supplier.tcgplus")}</dt><dd>${yesNo(s.requires_tcg_plus)}</dd></div>
        <div><dt>${t("supplier.website")}</dt><dd>${s.website ? outside(s.website, html`<bdi>${new URL(s.website).hostname.replace(/^www\./, "")}</bdi>`) : t("supplier.website.none")}</dd></div>
        ${s.verified_at && html`<div><dt>${t("supplier.verified")}</dt><dd>${formatStamp(s.verified_at)}</dd></div>`}
      </dl>
    </article>
    ${credibilitySummary(s)}
    ${s.risks.length > 0 && section(t("supplier.risks"), html`<ul class="claims risks">${s.risks.map((r) => html`<li>${own(r)} ${sourceLink(r)}</li>`)}</ul>`)}
    ${relation(s)}
    ${leads.length > 0 && section(t("supplier.listings"), html`<ul class="leads">${leads.map((l) => leadCard(l))}</ul>`)}
    ${live.history.some((h) => h.supplier === s.id) && section(t("supplier.history"), historyOf((h) => h.supplier === s.id))}
    <div class="split even">
      <div>
        ${section(t("supplier.known"), claimList(s.claims))}
        ${s.bandai_games.length > 0 && section(t("supplier.games"), html`<p class="tags">${s.bandai_games.map((g) => html`<span class="tag">${term("game", g)}</span>`)}</p>`)}
        ${s.terms.length > 0 && section(t("supplier.terms"), html`<ul class="claims">${s.terms.map((x) => html`<li><b>${term("term", x.topic)}</b>: ${own(x)}${x.quote && html`<blockquote dir="auto">${x.quote}</blockquote>`} ${sourceLink(x)}</li>`)}</ul>`)}
        ${own_posts.length > 0 && section(t("supplier.posts"), html`<ul class="claims">${own_posts.map((p) => html`<li>${pick(p.summary)} ${sourceLink(p)}</li>`)}</ul>`)}
      </div>
      <div>
        ${section(
          t("supplier.shipping"),
          html`<p>${shippingTag(s)}</p>${shippingStatus(s) === "confirmed" && html`<p class="fine">${t("ship.confirmed.basis")}</p>`}${claimList(ship.evidence)}
            <dl class="facts">
              ${ship.carriers.length > 0 && html`<div><dt>${t("ship.carriers")}</dt><dd><bdi>${ship.carriers.join(", ")}</bdi></dd></div>`}
              ${details.map((k) => html`<div><dt>${t(`ship.${k}`)}</dt><dd>${own(ship[k]!)} ${sourceLink(ship[k]!)}</dd></div>`)}
            </dl>
            ${(ship.status === "forwarder" || ship.status === "no") && html`<p><a href="#/map?tab=forwarders">${t("ship.forwarders")}</a></p>`}`,
        )}
        ${s.payments.length > 0 && section(t("supplier.payment"), html`<ul class="claims">${s.payments.map((p) => html`<li><b>${term("pay", p.method)}</b>. ${own(p.evidence)} ${sourceLink(p.evidence)}</li>`)}</ul>`)}
        ${section(
          t("supplier.contact"),
          html`${s.contacts.length > 0
              ? html`<dl class="facts">${s.contacts.map((c) => html`<div><dt>${term("contact", c.channel)}</dt><dd>${contactValue(c.channel, c.value)}</dd></div>`)}</dl>
                  <button type="button" class="small" data-copy="${[s.name, ...contacts, s.website ?? ""].filter(Boolean).join("\n")}">${icon("copy")}${t("supplier.copy")}</button>`
              : html`<p class="quiet">${t("supplier.evidence.none")}</p>`}
            ${s.links.length + own_channels.length > 0 && html`<p class="link-row">${s.links.map((l) => outside(l.url, html`${platformIcon(l.kind)}${term("site", l.kind)}`, "button small"))}${own_channels.filter((c) => !s.links.some((l) => l.url === c.url)).map((c) => outside(c.url, html`${platformIcon(c.platform)}${c.name}`, "button small"))}</p>`}`,
        )}
        ${section(t("supplier.notes"), html`<textarea data-note="${s.id}" rows="4" aria-label="${t("supplier.notes")}" placeholder="${t("supplier.notes.hint")}">${load<Record<string, string>>("notes", {})[s.id]}</textarea>`)}
      </div>
    </div>
  `;
}

function compareTable(picked: Supplier[], params: URLSearchParams): Html {
  const row = (label: string, cell: (s: Supplier) => Html | string) =>
    html`<tr><th scope="row">${label}</th>${picked.map((s) => html`<td>${cell(s)}</td>`)}</tr>`;
  return section(
    t("suppliers.compare.title"),
    html`<div class="table-wrap" tabindex="0" role="region" aria-label="${t("suppliers.compare.title")}"><table class="versus">
      <thead><tr><td></td>${picked.map((s) => html`<th scope="col"><a href="#/suppliers?id=${s.id}">${s.name}</a> <a class="muted small-text" href="${link("suppliers", params, { compare: chosen(params).filter((id) => id !== s.id).join(",") })}">${t("do.remove")}</a></th>`)}</tr></thead>
      <tbody>
        ${row(t("filter.country"), (s) => html`${flag(s.country)} ${place(s)}`)}
        ${row(t("filter.type"), (s) => kindName(s.kind))}
        ${row(t("csv.status"), (s) => supplierStatusName(s.status))}
        ${row(t("cred.title"), (s) => html`<a class="cred-link" href="#/suppliers?report=${s.id}">${credibilityBadge(credibilityOf(s.id))}</a>`)}
        ${row(t("cred.coverage"), (s) => t("cred.coverage.value", { n: credibilityOf(s.id).coverage }))}
        ${row(t("supplier.israel"), shippingTag)}
        ${row(t("ship.cost"), (s) => (s.shipping.cost ? own(s.shipping.cost) : t("unknown")))}
        ${row(t("supplier.payment"), (s) => paymentNames(s).join(", ") || t("unknown"))}
        ${row(t("supplier.wholesale"), (s) => yesNo(s.wholesale))}
        ${row(t("supplier.cases"), (s) => yesNo(s.sells_cases))}
        ${row(t("supplier.listings"), (s) => html`${offers.filter((o) => o.supplier === s.id).map((o) => { const l = toLead(o); return html`<span class="block">${l.product.code ?? l.product.name} ${kindName(o.unit)}: ${o.price ? formatPrice(o.price) : t("price.none")} ${o.price && premiumBadge(offerPremium(o))}</span>`; })}`)}
        ${row(t("supplier.risks"), (s) => (s.risks.length ? list(s.risks.map(own)) : "–"))}
      </tbody>
    </table></div>`,
    { text: t("do.clear"), hash: link("suppliers", params, { compare: "" }) },
    "compare-block",
  );
}

const GROUPS = [
  ["confirmed", (s: Supplier) => s.status === "verified_supplier"],
  ["listing", (s: Supplier) => s.status !== "verified_supplier" && s.naruto_listed],
  ["potential", (s: Supplier) => s.status !== "verified_supplier" && !s.naruto_listed],
] as const;

export const suppliersView: View = {
  render(params) {
    const reported = params.get("report");
    if (reported !== null) {
      const supplier = supplierById.get(reported);
      return supplier ? report(supplier) : empty(t("suppliers.missing"), { text: t("nav.suppliers"), hash: "#/suppliers" });
    }
    const id = params.get("id");
    if (id !== null) {
      const supplier = supplierById.get(id);
      return supplier ? profile(supplier) : empty(t("suppliers.missing"), { text: t("nav.suppliers"), hash: "#/suppliers" });
    }
    const shown = filterSuppliers(params);
    const picked = chosen(params);
    const countries = [...new Set(suppliers.map((s) => s.country).filter((c) => c !== null))].toSorted((a, b) => countryName(a).localeCompare(countryName(b)));
    const methods = [...new Set(["paypal", ...suppliers.flatMap((s) => s.payments.map((p) => p.method))])];
    const all: [string, string] = ["", t("filter.all")];
    return html`
      ${header(t("nav.suppliers"), t("suppliers.lead"))}
      <form class="filters" data-filters>
        <input type="hidden" name="compare" value="${picked.join(",")}" />
        <label class="grow">${t("filter.search")} <input type="search" name="q" value="${params.get("q")}" placeholder="${t("suppliers.placeholder")}" /></label>
        <label class="toggle" title="${t("suppliers.israel.help")}"><input type="checkbox" name="israel" value="1" ${params.has("israel") && "checked"} /><span>${icon("plane")}${t("suppliers.israel")}</span></label>
        ${select(t("filter.country"), "country", [all, ...countries.map((c): [string, string] => [c, countryName(c)])], params)}
        ${select(t("filter.type"), "kind", [all, ...["distributor", "wholesaler", "retailer", "marketplace_seller"].map((k): [string, string] => [k, kindName(k)])], params)}
        ${select(t("filter.show"), "only", [["", t("suppliers.only.all")], ...(["naruto", "candidates", "wholesale", "paypal", "saved"] as const).map((k): [string, string] => [k, t(`suppliers.only.${k}`)])], params)}
        ${select(t("suppliers.pay"), "pay", [all, ...methods.map((m): [string, string] => [m, term("pay", m)])], params)}
        ${select(t("suppliers.edition"), "edition", [all, ["en", t("lang.en")], ["ja", t("lang.ja")]], params)}
        ${select(t("cred.filter"), "trust", bandOptions(), params)}
        ${select(t("filter.sort"), "sort", [["", t("suppliers.sort.status")], ["trust", t("cred.sort")], ["price", t("suppliers.sort.price")], ["country", t("suppliers.sort.country")], ["name", t("suppliers.sort.name")]], params)}
        <output>${t("filter.count", { n: shown.length, total: suppliers.length })}</output>
        ${saveListButton()}
        <button type="button" data-export>${t("do.export")}</button>
      </form>
      ${picked.length > 0 && compareTable(picked.map((x) => supplierById.get(x)!), params)}
      ${!shown.length
        ? empty(t("suppliers.none"), { text: t("do.clear.filters"), hash: "#/suppliers" })
        : params.get("sort")
          ? html`<ul class="suppliers">${shown.map((s) => card(s, picked))}</ul>`
          : GROUPS.map(([key, test]) => {
              const group = shown.filter(test);
              return group.length > 0 && html`<h2 class="group-title">${t(`suppliers.group.${key}`)} <span class="tab-count">${group.length}</span></h2><ul class="suppliers">${group.map((s) => card(s, picked))}</ul>`;
            })}
      ${forwarders.length > 0 && html`<p><a href="#/map?tab=forwarders">${t("ship.forwarders")}</a></p>`}
    `;
  },
  mount(root) {
    root.addEventListener("click", (event) => {
      const button = (event.target as Element).closest<HTMLButtonElement>("button");
      if (button?.dataset.compare) {
        const id = button.dataset.compare;
        const now = chosen(current());
        location.hash = link("suppliers", current(), { compare: (now.includes(id) ? now.filter((x) => x !== id) : [...now, id].slice(-4)).join(",") });
      }
      if (button && "export" in button.dataset) {
        const rows = filterSuppliers(current()).map((s) => [
          s.name, countryName(s.country), kindName(s.kind), supplierStatusName(s.status), credibilityOf(s.id).score, credibilityOf(s.id).coverage, s.website,
          t(`ship.${shippingStatus(s)}`), yesNo(s.accepts_paypal), yesNo(s.wholesale),
          s.contacts.map((c) => `${term("contact", c.channel)}: ${c.value}`).join("; "),
          s.claims.map(own).join(" | "), s.risks.map(own).join(" | "), s.claims.map((c) => c.url).join(" "),
        ]);
        const head = [t("product.name"), t("filter.country"), t("filter.type"), t("csv.status"), t("cred.score"), t("cred.coverage"), t("supplier.website"), t("supplier.israel"), t("supplier.paypal"), t("supplier.wholesale"), t("csv.contacts"), t("supplier.known"), t("supplier.risks"), t("csv.sources")];
        download("nt-suppliers.csv", "text/csv", toCsv([head, ...rows]));
      }
    });
    root.addEventListener("change", (event) => {
      const field = event.target as HTMLTextAreaElement;
      if (!field.dataset.note) return;
      kept(save("notes", { ...load<Record<string, string>>("notes", {}), [field.dataset.note]: field.value }), "supplier.note.saved");
    });
  },
};
