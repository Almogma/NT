/**
 * Measures how soon Shopify's official catalog knows that a sale opened or closed. It tells nobody anything.
 * A Cloudflare Worker of its own, `tcg-ma-catalog`, on the free plan. See CATALOG.md.
 */
import pages from "./measure.json";

export interface Env {
  DB: D1Database;
}
export interface Reading {
  url: string;
  open: boolean;
}

const CATALOG = "https://catalog.shopify.com/api/ucp/mcp";
/** Shopify's own example, for trying the catalog out. A bot that runs for good needs a profile of its own. */
const PROFILE = "https://shopify.dev/ucp/agent-profiles/examples/2026-08-25/valid-with-capabilities.json";
/** As many addresses as a request without a key may hold. */
const MOST = 10;
/** Shopify allows no price or availability to be kept for longer. */
const KEPT = 10 * 60_000;
/** Until then a change was compared with our own reading of the page. */
const COMPARED = 3 * 24 * 60 * 60_000;

/** `country` decides which shops the catalog shows, so a shop is asked for in its own. Without the filter what is sold out is left out. */
export const question = (country: string, ids: string[]): object => ({
  jsonrpc: "2.0", id: 1, method: "tools/call",
  params: { name: "lookup_catalog", arguments: { meta: { "ucp-agent": { profile: PROFILE } }, catalog: { ids, filters: { available: false }, context: { address_country: country } } } },
});

interface Answer {
  result?: { structuredContent?: { products?: { variants?: { availability?: { available?: unknown }; inputs?: { id?: unknown }[] }[] }[] } };
}
/** One reading for each address that the catalog knows. Of several variants, one that can be ordered is enough. */
export function readings(answer: Answer): Reading[] | null {
  const products = answer.result?.structuredContent?.products;
  if (!Array.isArray(products)) return null;
  const found = new Map<string, boolean>();
  for (const variant of products.flatMap((p) => p.variants ?? [])) {
    const open = variant.availability?.available;
    if (typeof open !== "boolean") continue;
    for (const { id } of variant.inputs ?? []) if (typeof id === "string") found.set(id, open || (found.get(id) ?? false));
  }
  return [...found].map(([url, open]) => ({ url, open }));
}

export async function measure(env: Env, now: number, ask: typeof fetch = fetch): Promise<void> {
  const read: Reading[] = [];
  let asked = 0;
  let status = 200;
  for (const [country, urls] of Object.entries(pages)) {
    for (let i = 0; i < urls.length && status === 200; i += MOST) {
      const answer = await ask(CATALOG, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(question(country, urls.slice(i, i + MOST))), signal: AbortSignal.timeout(15_000) }).catch(() => null);
      asked += 1;
      const found = answer?.ok ? readings((await answer.json().catch(() => ({}))) as Answer) : null;
      // The first refusal ends the round. The next one is five minutes away.
      if (found) read.push(...found);
      else status = answer && !answer.ok ? answer.status : 0;
    }
  }
  // One row for them all, because the free plan counts the rows that are written.
  const last = await env.DB.prepare("SELECT at, open FROM state WHERE at >= ?").bind(now - KEPT).first<{ at: number; open: string }>();
  const before = new Map(Object.entries(last ? (JSON.parse(last.open) as Record<string, boolean>) : {}));
  // Only that the answer changed is noted, and between which two looks. What it changed to would be availability, which may not be kept.
  const moved = read.filter((r) => before.has(r.url) && before.get(r.url) !== r.open);
  await env.DB.batch([
    ...moved.map((r) => env.DB.prepare("INSERT INTO moves VALUES (?, ?, ?)").bind(r.url, last!.at, now)),
    env.DB.prepare("DELETE FROM moves WHERE at < ?").bind(now - COMPARED),
    env.DB.prepare("DELETE FROM state"),
    env.DB.prepare("INSERT INTO state VALUES (?, ?)").bind(now, JSON.stringify(Object.fromEntries(read.map((r) => [r.url, r.open])))),
    env.DB.prepare("INSERT OR REPLACE INTO rounds VALUES (?, ?, ?, ?)").bind(now, asked, read.length, status),
  ]);
}

export default {
  scheduled: (event: ScheduledController, env: Env): Promise<void> => measure(env, event.scheduledTime),
};
