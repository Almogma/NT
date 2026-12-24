/** What you want to hear about from each supplier you follow. Kept in this browser. */
import type { ItemKind } from "./cloud";
import { isFollowed } from "./mine";
import type { News, Topic } from "./news";
import { load, save } from "./store";

export const WATCHED = ["price", "stock", "shipping", "policy", "trust", "official"] as const;
export type Watched = (typeof WATCHED)[number];
const TOPIC: Record<Topic, Watched> = {
  cheaper: "price", dearer: "price", new: "stock", stock: "stock", closed: "stock", shipping: "shipping", policy: "policy", trust: "trust", official: "official", other: "official",
};
/** The kinds of messages the monitoring can send for each. It has none for terms or for credibility. */
export const KINDS: Record<Watched, ItemKind[]> = {
  price: ["price_down", "price_up"], stock: ["preorder_open", "restock", "sold_out", "new_listing"], shipping: ["ships_israel_new", "shipmycards_confirmed", "shipping_cheaper", "route_new", "origin_changed", "shipping_lost"], policy: [], trust: [], official: ["new_product"],
};

/** Everything, until you choose. */
export const watching = (supplier: string): Watched[] => load<Record<string, Watched[]>>("watches", {})[supplier] ?? [...WATCHED];
export const saveWatch = (supplier: string, topics: Watched[]): boolean => save("watches", { ...load<Record<string, Watched[]>>("watches", {}), [supplier]: topics });

/** Whether a change is worth telling you: it is about something of yours, and not of a kind you turned off. */
export function wanted(n: News): boolean {
  if (!n.mine) return false;
  const supplier = n.supplier;
  return supplier === null || !isFollowed("supplier", supplier) || watching(supplier).includes(TOPIC[n.topic]);
}
