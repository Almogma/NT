import { products, suppliers, supplierById } from "../data";
import { addDays, formatDate, formatStamp, today } from "../dates";
import { editFind } from "../findform";
import { allPosts, findOf, finds } from "../finds";
import { html, type Html } from "../html";
import { formatNumber, own, pick, t, term, tn } from "../i18n";
import { icon, platformIcon, type Icon } from "../icons";
import { countryName, countryWords, flag, language, languageName, productLabel, seal } from "../labels";
import { live, liveSummary, type FeedItem } from "../live";
import { itemPremium } from "../premiums";
import { storeHas } from "../stock";
import { channelById, isClosed, postCard } from "../posts";
import { channels, type Channel, type Post } from "../social";
import { empty, firstOf, followButton, header, link, outside, params as current, saveListButton, select, sourceLink, stockToggle, tabs, type View } from "../view";

const isOfficial = (item: { status: string }) => item.status === "verified";

function readingMatches(item: FeedItem, kind: string): boolean {
  if (kind === "official") return isOfficial(item);
  // A backend of your own names these two differently from the scheduled job.
  if (kind === "sold_out") return item.kind === kind || (item.kind === "other" && !isOfficial(item));
  if (kind === "price_change") return ["price_change", "price_down", "price_up"].includes(item.kind);
  if (kind === "msrp") return item.kind.startsWith("msrp_");
  if (kind === "offers") return ["preorder_open", "restock", "price_change", "price_down", "price_up", "new_listing"].includes(item.kind);
  return !kind || item.kind === kind;
}
const OFFERS = ["preorder", "interest_list", "allocation", "restock"];
function postMatches(p: Post, kind: string): boolean {
  if (kind === "official") return isOfficial(p);
  if (kind === "offers") return OFFERS.includes(p.kind);
  if (kind === "preorder_open") return p.kind === "preorder";
  if (kind === "warnings") return p.kind === "warning";
  return !kind || p.kind === kind;
}

const READING: Record<string, Icon> = { price_change: "chart", price_down: "down", price_up: "up", restock: "box", preorder_open: "check", new_listing: "tag", sold_out: "cross", new_product: "cards", msrp_published: "tag", msrp_changed: "tag", new_supplier: "store", israel_shipping: "plane", ships_israel_new: "plane", shipmycards_confirmed: "box", shipping_cheaper: "down", route_new: "plane", origin_changed: "store", shipping_lost: "cross", deadline: "clock" };
const reading = (item: FeedItem): Html => html`<li class="post card reading ${item.priority === 1 && "urgent-post"}">
  <div class="post-head"><span class="avatar">${icon(READING[item.kind] ?? "rss")}</span><div class="post-channel"><b>${term("item", item.kind)}</b><time class="muted" datetime="${item.discovered_at}">${formatStamp(item.discovered_at)}</time></div>${item.language && language(item.language)}</div>
  <p class="tags">${seal(item.status)}</p>
  <h2>${outside(item.url, pick(item.title))}</h2>
  ${itemPremium(item)}
  ${item.summary && html`<blockquote dir="auto">${item.summary}</blockquote>`}
</li>`;

interface Entry {
  id: string;
  at: string;
  priority: number;
  card: () => Html;
}

/** Everything in the feed that passes the filters, from the monitoring, the research and the user's own finds. */
function entries(params: URLSearchParams): Entry[] {
  const [kind, lang, platform, country, product, status, when] = ["kind", "language", "platform", "country", "product", "status", "when"].map((k) => params.get(k) ?? "");
  const words = (params.get("q") ?? "").trim().toLowerCase();
  const since = when ? addDays(today(), -Number(when)) : "";
  const onlyOpen = params.has("open");
  const ready = params.has("instock");
  const readings = live.feed.filter((i) =>
    (!ready || storeHas(i.supplier, i.product ? [i.product] : [], i.unit)) &&
    readingMatches(i, kind!) && (!lang || i.language === lang) && (!platform || platform === "monitor") && (!country || i.country === country) &&
    (!product || i.product === product) && (!status || i.status === status) && i.discovered_at.slice(0, 10) >= since && !onlyOpen &&
    `${i.title.en} ${i.title.he} ${i.summary ?? ""}`.toLowerCase().includes(words));
  const shown = allPosts().filter((p) => {
    const channel = channelById.get(p.channel);
    const mine = findOf(p);
    return (!ready || storeHas(channel?.supplier, p.products, p.unit)) && postMatches(p, kind!) && (!lang || p.language === lang) && (!platform || (mine ? platform === "mine" : channel?.platform === platform)) &&
      (!country || (mine ? mine.country : channel?.country) === country) && (!product || p.products.includes(product)) && (!status || p.status === status) &&
      (p.published_on ?? p.discovered_at).slice(0, 10) >= since && (!onlyOpen || (p.deadline !== null && !isClosed(p))) &&
      `${p.summary.en} ${p.summary.he} ${p.original} ${p.products.join(" ")} ${channel?.name ?? mine?.seller ?? ""}`.toLowerCase().includes(words);
  });
  return [
    ...readings.map((i) => ({ id: i.id, at: i.discovered_at, priority: i.priority, card: () => reading(i) })),
    ...shown.map((p) => ({ id: p.id, at: p.published_on ?? p.discovered_at, priority: OFFERS.includes(p.kind) ? 2 : 3, card: () => postCard(p) })),
  ].toSorted((a, b) => (params.get("sort") === "priority" ? a.priority - b.priority : 0) || b.at.localeCompare(a.at));
}
/** What a saved list counts. Communities are a directory, not news, so they stay out. */
export const feedIds = (params: URLSearchParams): string[] => entries(params).map((e) => e.id);

const SHOWN = 30;
const MORE = ["platform", "country", "product", "status", "when", "open"];

function updates(params: URLSearchParams): Html {
  const items = entries(params);
  const kinds = ["official", "offers", "preorder_open", "restock", "price_change", "msrp", "sold_out", "warnings"] as const;
  const all: [string, string] = ["", t("filter.all")];
  const everything = allPosts();
  const used = everything.map((p) => channelById.get(p.channel)).filter((c) => c !== undefined);
  const countries = [...new Set([...used.map((c) => c.country), ...finds.map((f) => f.country), ...live.feed.map((i) => i.country)])].filter((c) => c !== null).toSorted((a, b) => countryName(a).localeCompare(countryName(b)));
  const about = products.filter((p) => everything.some((x) => x.products.includes(p.id)) || live.feed.some((i) => i.product === p.id));
  const set = MORE.filter((k) => params.get(k)).length;
  return html`
    ${live.connected && html`<p class="live-line ${live.trusted ? "live-ok" : "live-bad"}">${liveSummary()} <a href="#/sources">${t("command.monitoring.health")}</a></p>`}
    <form class="filters" data-filters>
      <label class="grow">${t("filter.search")} <input type="search" name="q" value="${params.get("q")}" /></label>
      ${select(t("filter.show"), "kind", [["", t("feed.kind.all")], ...kinds.map((k): [string, string] => [k, t(`feed.kind.${k}`)])], params)}
      ${select(t("filter.language"), "language", [all, ...[...new Set(["en", "ja", ...everything.map((p) => p.language)])].map((l): [string, string] => [l, languageName(l)])], params)}
      ${select(t("filter.sort"), "sort", [["", t("feed.sort.new")], ["priority", t("feed.sort.priority")]], params)}
      ${stockToggle(params)}
      <details class="more-filters" ${set > 0 && "open"}><summary>${t("feed.more")}${set > 0 && html` <span class="tab-count">${set}</span>`}</summary><div>
        ${select(t("channels.platform"), "platform", [all, ...(live.connected ? [["monitor", t("feed.platform.monitor")] as [string, string]] : []), ...(finds.length ? [["mine", t("feed.mine")] as [string, string]] : []), ...[...new Set(used.map((c) => c.platform))].map((p): [string, string] => [p, t(`platform.${p}`)])], params)}
        ${select(t("filter.country"), "country", [all, ...countries.map((c): [string, string] => [c, countryName(c)])], params)}
        ${select(t("filter.product"), "product", [all, ...about.map((p): [string, string] => [p.id, productLabel(p)])], params)}
        ${select(t("feed.trust"), "status", [all, ...(["verified", "corroborated", "unverified"] as const).map((s): [string, string] => [s, t(`seal.${s}`)])], params)}
        ${select(t("feed.when"), "when", [all, ["7", t("feed.when.7")], ["30", t("feed.when.30")]], params)}
        <label class="toggle"><input type="checkbox" name="open" value="1" ${params.has("open") && "checked"} /><span>${t("feed.open.only")}</span></label>
      </div></details>
      ${saveListButton()}
    </form>
    ${items.length ? firstOf(items, SHOWN, (some) => html`<ol class="posts feed">${some.map((i) => i.card())}</ol>`, (n) => tn("prices.rest", n)) : empty(t("feed.none"), { text: t("do.clear.filters"), hash: "#/feed" })}
  `;
}

function channelCard(c: Channel): Html {
  return html`<li class="channel">
    <div class="channel-head">${platformIcon(c.platform)}<div><h2>${outside(c.url, html`<bdi>${c.name}</bdi>`)}</h2><p class="muted">${term("platform", c.platform)}, ${t(`owner.${c.owner}`)}</p></div>${followButton("channel", c.id, c.name, true)}</div>
    <p class="tags">${c.country && html`<span class="tag">${flag(c.country)} ${countryName(c.country)}</span>`}${c.uses.map((u) => html`<span class="tag">${t(`use.${u}`)}</span>`)}${c.languages.filter((l) => l === "en" || l === "ja").map(language)}</p>
    ${c.note && html`<p>${pick(c.note)}</p>`}
    <p class="muted small-text">${t(`channel.${c.status}`)}. ${t(`monitoring.${c.monitoring}`)}.${c.access === "join" && ` ${t("access.join")}.`} ${c.audience && t("channels.audience", { n: formatNumber(c.audience.count), date: formatDate(c.audience.as_of) })}</p>
    ${c.supplier && supplierById.has(c.supplier) && html`<p><a href="#/suppliers?id=${c.supplier}">${t("channels.store")}</a></p>`}
    ${c.evidence.length > 0 && html`<details><summary>${t("supplier.evidence")}</summary><ul class="claims">${c.evidence.map((e) => html`<li>${own(e)} ${sourceLink(e)}</li>`)}</ul></details>`}
  </li>`;
}

function directory(params: URLSearchParams): Html {
  const words = (params.get("q") ?? "").trim().toLowerCase();
  const [platform, country, use] = ["platform", "country", "use"].map((k) => params.get(k) ?? "");
  const order = { official: 0, distributor: 1, community: 2, creator: 3, marketplace: 4, retailer: 5 };
  const shown = channels
    .filter((c) => (!params.has("instock") || storeHas(c.supplier)) && (!platform || c.platform === platform) && (!country || c.country === country) && (!use || (c.uses as string[]).includes(use)) && `${c.name} ${countryWords(c.country)} ${suppliers.find((s) => s.id === c.supplier)?.name ?? ""} ${c.note?.en ?? ""} ${c.note?.he ?? ""}`.toLowerCase().includes(words))
    .toSorted((a, b) => order[a.owner] - order[b.owner] || a.name.localeCompare(b.name));
  const all: [string, string] = ["", t("filter.all")];
  const countries = [...new Set(channels.map((c) => c.country).filter((c) => c !== null))];
  return html`
    <p class="muted">${t("channels.lead")}</p>
    <form class="filters" data-filters>
      <input type="hidden" name="tab" value="channels" />
      <label class="grow">${t("filter.search")} <input type="search" name="q" value="${params.get("q")}" /></label>
      ${select(t("channels.platform"), "platform", [all, ...[...new Set(channels.map((c) => c.platform))].map((p): [string, string] => [p, t(`platform.${p}`)])], params)}
      ${select(t("filter.country"), "country", [all, ...countries.map((c): [string, string] => [c, countryName(c)])], params)}
      ${select(t("channels.use"), "use", [all, ...[...new Set(channels.flatMap((c) => c.uses))].map((u): [string, string] => [u, t(`use.${u}`)])], params)}
      ${stockToggle(params)}
      <output>${t("filter.count", { n: shown.length, total: channels.length })}</output>
    </form>
    ${shown.length ? html`<ul class="channels">${shown.map(channelCard)}</ul>` : empty(t("channels.none"), { text: t("do.clear.filters"), hash: "#/feed?tab=channels" })}
  `;
}

export const feedView: View = {
  render(params) {
    const tab = params.get("tab") ?? "";
    const blank = new URLSearchParams();
    return html`
      ${header(t("nav.feed"), t("feed.lead"), html`<a class="button primary" href="${link("feed", params, { add: "1" })}">${icon("plus")}${t("find.new")}</a>`)}
      ${tabs(t("feed.tabs"), [
        { text: t("feed.tab.all"), hash: link("feed", blank, {}), on: tab === "", count: allPosts().length + live.feed.length },
        { text: t("feed.tab.channels"), hash: link("feed", blank, { tab: "channels" }), on: tab === "channels", count: channels.length },
      ])}
      ${tab === "channels" ? directory(params) : updates(params)}
    `;
  },
  mount() {
    const params = current();
    if (!params.has("add")) return;
    // A post shared from another app arrives in these three, in whichever the app chose to fill.
    const text = [params.get("title"), params.get("text"), params.get("url")].filter(Boolean).join("\n");
    editFind(null, { text }, () => {
      if (current().has("add")) location.hash = link("feed", current(), { add: "", title: "", text: "", url: "" });
    });
  },
};
