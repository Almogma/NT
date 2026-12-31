import { describe, expect, it } from "vitest";
import { planFor, signature, type Candidate } from "./budget";

const shop = (id: string, price: number, over: Partial<Candidate> & { shipping?: number } = {}): Candidate => ({
  id, supplier: id, boxes: 1, most: 12, score: 80, cost: (n) => ({ total: price * n + (over.shipping ?? 0), sure: true }), ...over,
});

describe("a plan for a budget", () => {
  it("never goes over, whatever the goal", () => {
    const all = [shop("a", 333.37, { shipping: 41 }), shop("b", 290, { shipping: 120, most: 3 }), shop("c", 410, { score: 95 }), shop("case", 3100, { boxes: 12, most: 2 })];
    for (const budget of [100, 334, 999, 2500, 7777.7, 50_000]) for (const goal of ["most", "cheapest", "safest", "spread"] as const) {
      const plan = planFor(goal, all, budget);
      if (plan) expect(plan.total).toBeLessThanOrEqual(budget);
    }
  });
  it("buys as many boxes as trying every combination does", () => {
    const all = [shop("a", 100, { shipping: 60, most: 4 }), shop("b", 130, { most: 3 }), shop("c", 95, { shipping: 150, most: 5 })];
    for (const budget of [130, 260, 400, 615, 900, 1200]) {
      let most = 0;
      for (let a = 0; a <= 4; a++) for (let b = 0; b <= 3; b++) for (let c = 0; c <= 5; c++) {
        const total = [a, b, c].reduce((sum, n, i) => sum + (n ? all[i]!.cost(n)!.total : 0), 0);
        if (total <= budget) most = Math.max(most, a + b + c);
      }
      expect(planFor("most", all, budget)?.boxes ?? 0).toBe(most);
    }
  });
  it("spends the last cent of a budget that is no round number", () => {
    expect(planFor("most", [shop("a", 333.33 / 12, { most: 12 })], 333.33)!.boxes).toBe(12);
    expect(planFor("most", [shop("a", 166.17, { most: 1 }), shop("b", 166.17, { most: 1 })], 332.34)!.boxes).toBe(2);
    expect(planFor("most", [shop("a", 333.34)], 333.33)).toBeNull();
  });
  it("finds the order where shipping becomes free", () => {
    const free: Candidate = shop("a", 100, { cost: (n) => ({ total: 100 * n + (n >= 3 ? 0 : 150), sure: true }) });
    expect(planFor("most", [free], 300)).toMatchObject({ boxes: 3, total: 300 });
  });
  it("keeps to stores with a high score when safety comes first", () => {
    expect(planFor("safest", [shop("cheap", 50), shop("safe", 90, { score: 90 })], 200)!.orders.map((o) => o.candidate.id)).toEqual(["safe"]);
    expect(planFor("safest", [shop("cheap", 50)], 200)).toBeNull();
  });
  it("puts no more than a third of the money in one store when it spreads", () => {
    const plan = planFor("spread", [shop("a", 100), shop("b", 110), shop("c", 120), shop("d", 500)], 900)!;
    expect(plan.orders.length).toBe(3);
    for (const o of plan.orders) expect(o.total).toBeLessThanOrEqual(300);
  });
  it("says when a cost leaves something out, and asks nothing of what is unknown", () => {
    expect(planFor("most", [shop("a", 1, { cost: () => null })], 500)).toBeNull();
    expect(planFor("most", [shop("a", 100, { cost: (n) => ({ total: 100 * n, sure: false }) })], 100)!.sure).toBe(false);
    expect(planFor("most", [shop("a", 100)], 0)).toBeNull();
  });
  it("tells two plans apart by what they buy", () => {
    const [a, b] = [shop("a", 100, { most: 1 }), shop("b", 100, { most: 1 })];
    expect(signature(planFor("most", [a, b], 200)!)).toBe(signature(planFor("most", [b, a], 200)!));
    expect(signature(planFor("most", [a], 200)!)).not.toBe(signature(planFor("most", [b], 200)!));
  });
});
