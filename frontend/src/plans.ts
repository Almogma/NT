/** The open listings that a budget plan may use, and why the others are left out. */
import { MOST_UNITS, type Candidate } from "./budget";
import { unprotected } from "./credibility";
import { offers, productById, supplierById } from "./data";
import { doorFor } from "./doors";
import { factsOf } from "./explorer";
import { holdOf } from "./held";
import { offerKey } from "./offers";
import { stockOf } from "./stock";
import { boxesIn } from "./units";

/** Why an open listing is in no plan. The first that applies is told. */
export const LEFT_OUT = ["high_risk", "held", "unrated", "low_score", "unprotected", "no_price", "minimum", "no_way", "unsure"] as const;
export type LeftOut = (typeof LEFT_OUT)[number];
interface Pool { in: Candidate[]; out: { key: string; why: LeftOut }[] }

/** Only listings of a store with a score of at least `least`. `gaps` lets in a cost with a part missing, and `risky` a payment with no protection. */
export function pool(product: string, least: number, gaps: boolean, risky: boolean): Pool {
  const found: Pool = { in: [], out: [] };
  for (const o of offers) {
    const boxes = o.product === product ? boxesIn(o.unit, productById.get(product)!) : null;
    if (!boxes || stockOf(o) !== "open") continue;
    const facts = factsOf(supplierById.get(o.supplier)!);
    const { score } = facts.trust;
    const cost = (units: number) => {
      // The best way for this many. A way with a gap counts only when the reader accepts gaps.
      const ways = doorFor({ ...o, units })?.ways;
      const way = ways?.find((w) => !w.missing.length) ?? (gaps ? ways?.[0] : undefined);
      return way ? { total: way.total, sure: !way.missing.length } : null;
    };
    const most = Math.max(0, Math.min(o.max_per_customer ?? MOST_UNITS, o.quantity ?? MOST_UNITS, MOST_UNITS));
    // A store with a smallest order is looked at from that order up.
    const first = Array.from({ length: Math.max(most, 1) }, (_, i) => i + 1).find((units) => !doorFor({ ...o, units })?.least);
    const door = first ? doorFor({ ...o, units: first }) : null;
    const why: LeftOut | null = facts.s.status === "high_risk" || facts.s.status === "blacklisted" ? "high_risk"
      : holdOf(o) ? "held"
      : score === null ? "unrated" : score < least ? "low_score"
      : !risky && unprotected(facts.s) ? "unprotected"
      : !o.price || o.price_kind === "deposit" ? "no_price"
      : !first ? "minimum" : !door?.ways.length ? "no_way" : !cost(first) ? "unsure" : null;
    if (why) found.out.push({ key: offerKey(o), why });
    else found.in.push({ id: offerKey(o), supplier: o.supplier, boxes, score: score!, cost, most });
  }
  return found;
}

