import type { Offer, Watch } from "./data";

type Page = Watch & { connector?: string; publish?: boolean; status_reliable?: boolean; offer?: Pick<Offer, "supplier" | "product" | "unit"> | null };

/** The pages that are read without an entry in watch.json: what else a shop sells, once one of its product pages is read. The same rule as `followed` in backend/ntintel/dataset.py. */
export function followed(watches: Page[], offers: Offer[]): Page[] {
  const known = new Set(watches.map((w) => w.url));
  const pages = Map.groupBy(offers, (o) => o.url);
  const site = (supplier: string, url: string): string => `${supplier} ${new URL(url).host}`;
  const read = Map.groupBy(watches.filter((w) => w.offer && w.allowed && w.publish !== false), (w) => site(w.offer!.supplier, w.url));
  const seen = new Set<string>();
  return offers.flatMap((o) => {
    const like = read.get(site(o.supplier, o.url));
    if (!like || known.has(o.url) || pages.get(o.url)!.length > 1) return [];
    const id = `auto-${o.supplier}-${o.product}-${o.unit}`.replaceAll("_", "-");
    if (seen.has(id)) return [];
    seen.add(id);
    const name = `${like[0]!.name.split(" (")[0]} (${o.product.toUpperCase()})`;
    return [{ ...like[0]!, id, name, url: o.url, offer: { supplier: o.supplier, product: o.product, unit: o.unit }, status_reliable: like.every((w) => w.status_reliable) }];
  });
}
