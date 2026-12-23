import { suppliers, supplierById } from "../data";
import { formatDate, formatStamp } from "../dates";
import { html, type Html } from "../html";
import { formatNumber, own, pick, t, term } from "../i18n";
import { platformIcon } from "../icons";
import { countryName, countryWords, flag, language, languageName, seal } from "../labels";
import { live, liveSummary, type FeedItem } from "../live";
import { itemPremium } from "../premiums";
import { postCard } from "../posts";
import { channels, posts, type Channel, type Post } from "../social";
import { empty, followButton, header, link, outside, select, sourceLink, tabs, type View } from "../view";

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

const reading = (item: FeedItem): Html => html`<li class="post reading ${item.priority === 1 && "urgent-post"}">
  <div class="post-head"><span class="post-channel">${platformIcon("rss")}<b>${term("item", item.kind)}</b></span>${item.language && language(item.language)} ${seal(item.status)}</div>
  <h2>${outside(item.url, pick(item.title))}</h2>
  ${itemPremium(item)}
  ${item.summary && html`<blockquote dir="auto">${item.summary}</blockquote>`}
  <p class="post-foot"><time class="muted" datetime="${item.discovered_at}">${formatStamp(item.discovered_at)}</time></p>
</li>`;

function updates(params: URLSearchParams): Html {
  const kind = params.get("kind") ?? "";
  const lang = params.get("language") ?? "";
  const words = (params.get("q") ?? "").trim().toLowerCase();
  const items = [
    ...live.feed
      .filter((i) => readingMatches(i, kind) && (!lang || i.language === lang) && `${i.title.en} ${i.title.he} ${i.summary ?? ""}`.toLowerCase().includes(words))
      .map((i) => ({ at: i.discovered_at, priority: i.priority, card: reading(i) })),
    ...posts
      .filter((p) => postMatches(p, kind) && (!lang || p.language === lang) && `${p.summary.en} ${p.summary.he} ${p.original} ${p.products.join(" ")}`.toLowerCase().includes(words))
      .map((p) => ({ at: p.published_on ?? p.discovered_at, priority: OFFERS.includes(p.kind) ? 2 : 3, card: postCard(p) })),
  ].toSorted((a, b) => (params.get("sort") === "priority" ? a.priority - b.priority : 0) || b.at.localeCompare(a.at));
  const kinds = ["official", "offers", "preorder_open", "restock", "price_change", "msrp", "sold_out", "warnings"] as const;
  return html`
    ${live.connected && html`<p class="live-line ${live.trusted ? "live-ok" : "live-bad"}">${liveSummary()} <a href="#/sources">${t("command.monitoring.health")}</a></p>`}
    <form class="filters" data-filters>
      <label class="grow">${t("filter.search")} <input type="search" name="q" value="${params.get("q")}" /></label>
      ${select(t("filter.show"), "kind", [["", t("feed.kind.all")], ...kinds.map((k): [string, string] => [k, t(`feed.kind.${k}`)])], params)}
      ${select(t("filter.language"), "language", [["", t("filter.all")], ...[...new Set(["en", "ja", ...posts.map((p) => p.language)])].map((l): [string, string] => [l, languageName(l)])], params)}
      ${select(t("filter.sort"), "sort", [["", t("feed.sort.new")], ["priority", t("feed.sort.priority")]], params)}
    </form>
    ${items.length ? html`<ol class="posts feed">${items.map((i) => i.card)}</ol>` : empty(t("feed.none"), { text: t("do.clear.filters"), hash: "#/feed" })}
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
    .filter((c) => (!platform || c.platform === platform) && (!country || c.country === country) && (!use || (c.uses as string[]).includes(use)) && `${c.name} ${countryWords(c.country)} ${suppliers.find((s) => s.id === c.supplier)?.name ?? ""} ${c.note?.en ?? ""} ${c.note?.he ?? ""}`.toLowerCase().includes(words))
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
      ${header(t("nav.feed"), t("feed.lead"))}
      ${tabs(t("feed.tabs"), [
        { text: t("feed.tab.all"), hash: link("feed", blank, {}), on: tab === "", count: posts.length + live.feed.length },
        { text: t("feed.tab.channels"), hash: link("feed", blank, { tab: "channels" }), on: tab === "channels", count: channels.length },
      ])}
      ${tab === "channels" ? directory(params) : updates(params)}
    `;
  },
};
