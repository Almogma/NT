/** The groups a hot section is made of. Only offers whose seller and listing were checked can enter one. */
import type { Opportunity } from "./agent";
import { reached } from "./hotprefs";
import { isFollowed } from "./mine";

const DROP = -5;
/** The seller and the listing were checked well enough to compare it with the hot ones. */
export const checked = (i: Opportunity): boolean => i.tier !== "needs_verification" && i.tier !== "expired";
const orderable = (i: Opportunity): boolean => i.state === "preorder" || i.state === "in_stock";

export const SHELVES = ["drops", "restocks", "cases", "preorders", "targets", "saved", "promising"] as const;
export type Shelf = (typeof SHELVES)[number];
export const onShelf: Record<Shelf, (i: Opportunity) => boolean> = {
  drops: (i) => checked(i) && i.prices.previous !== null && i.prices.previous.percent <= DROP,
  restocks: (i) => checked(i) && i.state === "in_stock" && i.flags.includes("restocked"),
  cases: (i) => checked(i) && orderable(i) && i.unit === "booster_case",
  preorders: (i) => checked(i) && ["preorder", "interest_list", "announced"].includes(i.state),
  targets: (i) => i.tier !== "expired" && reached(i) !== null,
  saved: (i) => isFollowed("opportunity", i.id),
  promising: (i) => i.promising,
};
