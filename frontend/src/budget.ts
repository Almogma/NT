/**
 * What a sum of money can buy, to the door. The cost of every order comes from door.ts, so it holds shipping, warehouse and taxes.
 * Nothing here predicts a price, a profit or an allocation.
 */
export const GOALS = ["most", "cheapest", "safest", "spread"] as const;
export type Goal = (typeof GOALS)[number];

/** One listing, with what an order of it costs. */
export interface Candidate {
  id: string;
  supplier: string;
  /** Boxes in one unit. */
  boxes: number;
  /** The most units one order may hold. */
  most: number;
  /** The seller's credibility. */
  score: number;
  /** Shekels to the door for so many units, or null when that is not known. */
  cost: (units: number) => { total: number; sure: boolean } | null;
}
export interface Order {
  candidate: Candidate;
  units: number;
  boxes: number;
  total: number;
  sure: boolean;
}
export interface Plan {
  goal: Goal;
  orders: Order[];
  boxes: number;
  total: number;
  /** False while the cost of an order leaves a part out, so the real sum is higher. */
  sure: boolean;
}

/** More of one listing in one parcel says more about luck than about a plan. */
export const MOST_UNITS = 12;
/** What "safest" asks of a store. */
export const SAFE_SCORE = 85;
/** In "spread", no store holds more of the budget than this. */
export const SHARE = 1 / 3;
/** The most steps the budget is divided into. Costs are rounded up to a step, so a plan never goes over. */
const STEPS = 4000;

function optionsOf(c: Candidate, limit: number): Order[] {
  const found: Order[] = [];
  for (let units = 1; units <= Math.min(c.most, MOST_UNITS); units++) {
    const cost = c.cost(units);
    // A larger order can cost less, where shipping becomes free, so the search goes on past one that is too dear.
    if (cost && cost.total > 0 && cost.total <= limit) found.push({ candidate: c, units, boxes: units * c.boxes, ...cost });
  }
  return found;
}

const done = (goal: Goal, orders: Order[]): Plan => ({
  goal, orders: orders.toSorted((a, b) => b.boxes - a.boxes), boxes: orders.reduce((n, o) => n + o.boxes, 0),
  total: orders.reduce((n, o) => n + o.total, 0), sure: orders.every((o) => o.sure),
});

/** The best set of orders within the budget, with at most one listing from each store. Null when nothing fits. */
export function planFor(goal: Goal, candidates: Candidate[], budget: number): Plan | null {
  if (!(budget > 0)) return null;
  const allowed = goal === "safest" ? candidates.filter((c) => c.score >= SAFE_SCORE) : candidates;
  const limit = goal === "spread" ? budget * SHARE : budget;
  const options = allowed.flatMap((c) => optionsOf(c, limit));
  if (!options.length) return null;
  if (goal === "cheapest") {
    const best = options.toSorted((a, b) => a.total / a.boxes - b.total / b.boxes || a.total - b.total)[0]!;
    return done(goal, [best]);
  }
  const step = Math.max(1, budget / STEPS);
  const size = Math.floor(budget / step);
  // best[w]: the most boxes that w steps of money can buy so far, and then the lowest cost.
  let best: { boxes: number; total: number; orders: Order[] }[] = Array.from({ length: size + 1 }, () => ({ boxes: 0, total: 0, orders: [] }));
  for (const [, mine] of Map.groupBy(options, (o) => o.candidate.supplier)) {
    best = best.map((before, w) => {
      let top = before;
      for (const o of mine) {
        const left = w - Math.ceil(o.total / step);
        if (left < 0) continue;
        const rest = best[left]!;
        const [boxes, total] = [rest.boxes + o.boxes, rest.total + o.total];
        if (boxes > top.boxes || (boxes === top.boxes && total < top.total)) top = { boxes, total, orders: [...rest.orders, o] };
      }
      return top;
    });
  }
  const { orders } = best[size]!;
  return orders.length ? done(goal, orders) : null;
}

export const signature = (p: Plan): string => p.orders.map((o) => `${o.candidate.id}×${o.units}`).toSorted().join("|");
