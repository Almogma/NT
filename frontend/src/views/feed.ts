import { formatStamp } from "../dates";
import { href, html, type Html } from "../html";
import { language, seal } from "../labels";
import { live, type FeedItem } from "../live";
import { header, options, type View } from "../view";

const KINDS: [string, string][] = [
  ["", "Everything"],
  ["official", "Bandai"],
  ["preorder_open", "Orders open"],
  ["restock", "Back in stock"],
  ["price_change", "Price changes"],
  ["sold_out", "Sold out"],
];

const isOfficial = (item: FeedItem) => item.status === "verified";

function matches(item: FeedItem, kind: string): boolean {
  if (kind === "official") return isOfficial(item);
  if (kind === "sold_out") return item.kind === "other" && !isOfficial(item);
  return !kind || item.kind === kind;
}

/** One sentence on whether the monitoring can be relied on right now. */
export function liveSummary(): string {
  if (!live.reachable) return "The connection to the monitoring was lost. What you see may be out of date.";
  if (live.worker === "stopped") return "The monitoring is not running, so nothing here is being updated.";
  const count = (health: string) => live.sources.filter((s) => s.health === health).length;
  const [failing, waiting] = [count("failing"), count("waiting")];
  const parts = [`${count("ok")} of ${live.sources.length} pages are being read.`];
  if (failing) parts.push(`${failing} ${failing === 1 ? "is" : "are"} not working.`);
  if (waiting) parts.push(`${waiting} ${waiting === 1 ? "is" : "are"} waiting for a first check.`);
  return parts.join(" ");
}

const entry = (item: FeedItem): Html => html`<li class="${item.priority === 1 && "urgent"}">
  <time datetime="${item.discovered_at}">${formatStamp(item.discovered_at)}</time>
  <div>
    <h2><a href="${href(item.url)}" target="_blank" rel="noopener noreferrer">${item.title}</a></h2>
    ${item.summary && html`<blockquote>${item.summary}</blockquote>`}
    <p>${item.language && language(item.language)} ${seal(item.status)}</p>
  </div>
</li>`;

export const feedView: View = {
  title: "Live feed",
  render(params) {
    if (!live.connected) {
      return html`${header("Live feed", html`The live feed appears when the monitoring runs on your computer. <a href="https://github.com/Almogma/NT#run-the-monitoring" target="_blank" rel="noopener noreferrer">How to start it</a>`)}`;
    }
    const kind = params.get("kind") ?? "";
    const search = (params.get("q") ?? "").trim().toLowerCase();
    const items = live.feed.filter(
      (item) => matches(item, kind) && `${item.title} ${item.summary ?? ""}`.toLowerCase().includes(search),
    );
    return html`
      ${header("Live feed", liveSummary())}
      <form class="filters" data-filters>
        <label>Show <select name="kind">${options(KINDS, kind)}</select></label>
        <label>Search <input type="search" name="q" value="${params.get("q") ?? ""}" /></label>
      </form>
      ${items.length
        ? html`<ol class="feed">${items.map(entry)}</ol>`
        : html`<p class="empty">${live.feed.length ? "Nothing in the feed matches." : "No changes found yet. The first check of each page is the starting point, and later changes show up here."}</p>`}
    `;
  },
};
