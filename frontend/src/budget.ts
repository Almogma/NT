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
/** To the cent, so a sum that meets the budget exactly fits. */
const within = (total: number, limit: number): boolean => Math.round(total * 100) <= Math.round(limit * 100);

function optionsOf(c: Candidate, limit: number): Order[] {
  const found: Order[] = [];
  for (let units = 1; units <= Math.min(c.most, MOST_UNITS); units++) {
    const cost = c.cost(units);
    // A larger order can cost less, where shipping becomes free, so the search goes on past one that is too dear.
    if (cost && cost.total > 0 && within(cost.total, limit)) found.push({ candidate: c, units, boxes: units * c.boxes, ...cost });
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
  // For each number of boxes, the least it costs with the stores looked at so far.
  let best = new Map<number, { total: number; orders: Order[] }>([[0, { total: 0, orders: [] }]]);
  for (const [, mine] of Map.groupBy(options, (o) => o.candidate.supplier)) {
    const next = new Map(best);
    for (const [boxes, { total, orders }] of best) for (const o of mine) {
      const [n, sum] = [boxes + o.boxes, total + o.total];
      if (within(sum, budget) && sum < (next.get(n)?.total ?? Infinity)) next.set(n, { total: sum, orders: [...orders, o] });
    }
    best = next;
  }
  const { orders } = best.get(Math.max(...best.keys()))!;
  return orders.length ? done(goal, orders) : null;
}

export const signature = (p: Plan): string => p.orders.map((o) => `${o.candidate.id}×${o.units}`).toSorted().join("|");
