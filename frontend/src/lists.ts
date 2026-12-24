/** Named lists: a page with its filters, saved under a name, that remembers what was in it when last opened. */
import { mainProduct } from "./data";
import { t, type Key } from "./i18n";
import { offerKey } from "./offers";
import { load, save } from "./store";
import { feedIds } from "./views/feed";
import { matchOffers } from "./views/hunter";
import { matchOpportunities } from "./views/opportunities";
import { matchProducts } from "./views/products";
import { filterSuppliers } from "./explorer";

export interface SavedList {
  id: string;
  name: string;
  page: "hunter" | "opportunities" | "suppliers" | "feed" | "products";
  query: string;
  seen: string[];
}

export const lists = load<SavedList[]>("lists", []);

const MATCH: Record<SavedList["page"], (params: URLSearchParams) => string[] | null> = {
  hunter: (p) => matchOffers(p).map((l) => offerKey(l.offer)),
  opportunities: matchOpportunities,
  suppliers: (p) => filterSuppliers(p).map((s) => s.id),
  feed: feedIds,
  products: (p) => matchProducts(p).map((x) => x.id),
};
export const canSave = (page: string): page is SavedList["page"] => page in MATCH;

/** Null while the list's page is still waiting for its data. */
export const itemsIn = (list: SavedList): string[] | null => MATCH[list.page](new URLSearchParams(list.query));
export const listHash = (list: Pick<SavedList, "page" | "query">): string => `#/${list.page}${list.query ? `?${list.query}` : ""}`;

export function addList(name: string, page: SavedList["page"], params: URLSearchParams): boolean {
  const query = new URLSearchParams([...params].filter(([key]) => !["compare", "id", "add"].includes(key))).toString();
  const list: SavedList = { id: crypto.randomUUID(), name, page, query, seen: [] };
  list.seen = itemsIn(list) ?? [];
  lists.push(list);
  return save("lists", lists);
}
export function removeList(id: string): boolean {
  lists.splice(0, lists.length, ...lists.filter((l) => l.id !== id));
  return save("lists", lists);
}
export function renameList(id: string, name: string): boolean {
  lists.find((l) => l.id === id)!.name = name;
  return save("lists", lists);
}
export function putBack(list: SavedList, index: number): boolean {
  lists.splice(index, 0, list);
  return save("lists", lists);
}

/** What entered the list since it was last opened. */
export const newIn = (list: SavedList): string[] => (itemsIn(list) ?? []).filter((id) => !list.seen.includes(id));

/** Opening a list, from anywhere, is what marks its contents as seen. */
export function markSeen(page: string, params: URLSearchParams): void {
  const query = params.toString();
  const open = lists.filter((l) => l.page === page && l.query === query);
  if (!open.length) return;
  for (const list of open) list.seen = itemsIn(list) ?? list.seen;
  save("lists", lists);
}

const IDEAS: [Key, SavedList["page"], string][] = [
  ["lists.idea.cases.en", "hunter", `product=${mainProduct}&unit=booster_case&state=all`],
  ["lists.idea.cases.ja", "hunter", "language=ja&unit=booster_case&state=all"],
  ["lists.idea.israel", "suppliers", "israel=1"],
  ["lists.idea.paypal", "suppliers", "pay=paypal"],
  ["lists.idea.malaysia", "suppliers", "country=MY&only=wholesale"],
  ["lists.idea.japan", "suppliers", "country=JP&kind=retailer"],
  ["lists.idea.upcoming", "products", "view=upcoming"],
  ["lists.idea.msrp", "hunter", "premium=25"],
];
export const ideas = () => IDEAS.filter(([, page, query]) => !lists.some((l) => l.page === page && l.query === query)).map(([key, page, query]) => ({ name: t(key), page, query }));

/** The alert form, filled in with what the list looks for. */
export function alertHash(list: SavedList): string {
  const from = new URLSearchParams(list.query);
  const next = new URLSearchParams({ name: list.name });
  for (const key of ["product", "unit", "language", "country", "premium", "max"]) if (from.get(key)) next.set(key, from.get(key)!);
  if (from.get("only") === "wholesale" || from.has("wholesale")) next.set("wholesale", "1");
  const kinds = list.page === "products" ? "new_product" : list.page === "suppliers" ? (from.has("israel") || ["israel", "both"].includes(from.get("to") ?? "") ? "new_supplier,ships_israel_new" : "new_supplier") : list.page === "hunter" || list.page === "opportunities" ? "preorder_open,new_listing,restock,price_down" : "";
  if (kinds) next.set("kinds", kinds);
  return `#/alerts?${next}`;
}
