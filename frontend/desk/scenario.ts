/** "What if" plans. They never touch the orders and are never added to real commitments. */
import { allocationOf } from "../src/allocation";
import { forwarders, offers, productById, supplierById, type Money, type Offer } from "../src/data";
import { convert, type Rates } from "../src/money";
import { estimatedPremium, premium } from "../src/msrp";
import { wasOpen as isOpen } from "../src/offers"; // This page reads no live file, so its readings are always older.
import { routeCost, type CostPart, type CostPartKey, type ForwarderChoice, type Purchase, type RouteCost, type RouteOptions, type Warning } from "../src/routes";
import { ratio } from "./calc";
import { isFirm, type Allocation, type SavedScenario, type ScenarioLine, type Target } from "./model";

export type Missing = CostPartKey | "price" | "quantity";
export type Part = Omit<CostPart, "original">;
export interface Outcome {
  /** Shekels. null when no line has a price that can be converted. */
  goods: number | null;
  /** Every cost of the way to Israel. The site's route comparison works them out, so both always agree. */
  parts: Part[];
  /** All that is known. The real cost is higher while something is missing. */
  total: number | null;
  /** What the total leaves out, whole or in part. */
  missing: Missing[];
  warnings: Warning[];
  /** Total over the boxes or cases bought, when every line can be counted in that unit. */
  perBox: number | null;
  perCase: number | null;
  boxes: number | null;
  depositNow: number | null;
  /** Percent of the goods' value with a firm allocation. */
  firmShare: number | null;
  biggest: { name: string; share: number } | null;
  left: number | null;
  /** Less may be left, because a cost here or an order made before has a part that is not known. */
  leftOpen: boolean;
}

const NOBODY: ForwarderChoice = { id: "", name: "", ships_to_israel: null, tariff: [] };
export const forwarderOf = (s: SavedScenario): ForwarderChoice => forwarders.find((f) => f.id === s.forwarder) ?? NOBODY;
const RANK = ["known", "assumed", "missing"] as const;
/** Direct orders and those through a warehouse are two journeys with one bill. */
const together = (a: Part, b: Part): Part => ({
  key: a.key, status: RANK[Math.max(RANK.indexOf(a.status), RANK.indexOf(b.status))]!, ils: a.ils === null && b.ils === null ? null : (a.ils ?? 0) + (b.ils ?? 0),
  reasons: [...new Set([...a.reasons, ...b.reasons])], sources: [...new Map([...a.sources, ...b.sources].map((x) => [x.url, x])).values()],
});

/** One order for each store. Its shipping is what the lines say, and stays unknown when none of them says. */
function purchases(lines: ScenarioLine[], through: boolean, rates: Rates | null): Purchase[] {
  return [...Map.groupBy(lines, (l) => l.supplier ?? `own:${l.supplierName}`)].map(([id, own]) => {
    const quoted = own.flatMap((l) => (l.shipping ? [l.shipping] : []));
    const ils = quoted.map((m) => convert(m, "ILS", rates));
    const known = quoted.length > 0 && ils.every((n) => n !== null);
    const shipping = known ? { price: { amount: ils.reduce((a, n) => a + n!, 0), currency: "ILS" }, source: null } : null;
    return {
      id, supplier: own[0]!.supplier, parcels: null, domesticShipping: through ? shipping : null, directShipping: through ? null : shipping,
      lines: own.map((l) => ({ label: l.product, quantity: l.quantity, price: { amount: l.price!, currency: l.currency }, product: l.product, unit: l.unit })),
    };
  });
}

/** What the scenario costs by the time the goods are in Israel. */
function journeys(s: SavedScenario, lines: ScenarioLine[], rates: Rates | null): RouteCost[] {
  const options: RouteOptions = {
    purpose: s.purpose ?? "personal", insured: s.insured ?? false, carrier: s.carrier ?? null, storageDays: s.storageDays ?? null,
    paymentFeePercent: s.paymentFeePercent, conversionFeePercent: s.conversionFeePercent, dutyPercent: s.dutyPercent,
  };
  const nothing = { amount: 0, currency: "ILS" };
  const [through, direct] = [lines.filter((l) => l.route === "forwarder"), lines.filter((l) => l.route !== "forwarder")];
  return [
    direct.length ? routeCost(purchases(direct, false, rates), { id: "direct", kind: "direct" }, options, rates) : null,
    through.length ? routeCost(purchases(through, true, rates), {
      id: "through", kind: s.combine ? "consolidated" : "forwarder", forwarder: forwarderOf(s), plan: s.plan ?? null, warehouse: s.warehouse ?? null,
      overrides: { ...(s.abroad && { transit_import: s.abroad, sales_tax: nothing }), ...(s.onward && { international_shipping: s.onward }), ...(s.forwarding && { forwarding: s.forwarding, warehouse: nothing, consolidation: nothing }) },
    }, options, rates) : null,
  ].filter((r) => r !== null);
}

export function outcome(s: SavedScenario, rates: Rates | null, budget: { budget: number | null; left: number | null; leftOpen?: boolean }): Outcome {
  const available = s.own ? budget.budget : budget.left;
  const priced = s.lines.filter((l) => l.price !== null && convert({ amount: 1, currency: l.currency }, "ILS", rates) !== null);
  const worth = (l: ScenarioLine) => convert({ amount: l.price! * l.quantity, currency: l.currency }, "ILS", rates)!;
  const unpriced = priced.length < s.lines.length;
  const costs = journeys(s, priced, rates);
  const parts: Part[] = costs.map((c) => c.parts).reduce<Part[]>((all, next) => (all.length ? all.map((p, i) => together(p, next[i]!)) : next), []);
  const total = costs.length ? costs.reduce((sum, c) => sum + c.total, 0) : null;
  const goods = costs.length ? parts.find((p) => p.key === "goods")!.ils : null;
  // Mixing boxes with decks would make "per box" meaningless, so every line must be countable in it.
  const count = (unit: string): number | null => {
    let n = 0;
    for (const l of s.lines) {
      const size = ratio(l.product, l.unit, unit);
      if (!size?.sure) return null;
      n += l.quantity * size.times;
    }
    return n || null;
  };
  const each = (n: number | null) => (n !== null && total !== null && !unpriced ? total / n : null);
  const boxes = count("booster_box");
  const bySupplier = new Map<string, number>();
  for (const l of priced) bySupplier.set(l.supplierName, (bySupplier.get(l.supplierName) ?? 0) + worth(l));
  const top = [...bySupplier].toSorted((a, b) => b[1] - a[1])[0];
  return {
    goods, parts, total, boxes, perBox: each(boxes), perCase: each(count("booster_case")),
    missing: [...(unpriced ? ["price" as const] : []), ...(s.lines.some((l) => !l.quantity) ? ["quantity" as const] : []), ...parts.filter((p) => p.status === "missing").map((p) => p.key)],
    warnings: [...new Set(costs.flatMap((c) => c.warnings))],
    depositNow: priced.length && !unpriced && s.lines.every((l) => l.depositPercent !== null) ? priced.reduce((sum, l) => sum + (worth(l) * l.depositPercent!) / 100, 0) : null,
    firmShare: goods ? (100 * priced.filter((l) => isFirm(l.allocation)).reduce((sum, l) => sum + worth(l), 0)) / goods : null,
    biggest: top && goods ? { name: top[0], share: (100 * top[1]) / goods } : null,
    left: available !== null && total !== null ? available - total : null,
    leftOpen: unpriced || parts.some((p) => p.status === "missing") || (!s.own && budget.leftOpen === true),
  };
}

/** The same purchase another way: straight, or through a forwarder. Amounts that belonged to the old way start unknown. */
export function reroute(s: SavedScenario, forwarder: string | null): SavedScenario {
  const route = forwarder === null ? "israel" as const : "forwarder" as const;
  const stores = new Set(s.lines.map((l) => l.supplier ?? l.supplierName));
  return {
    ...structuredClone(s), forwarder, plan: null, warehouse: null, forwarding: null, onward: null, abroad: null, combine: route === "forwarder" && stores.size > 1,
    lines: s.lines.map((l) => ({ ...l, route, shipping: l.shipping && (l.route ?? "israel") === route ? l.shipping : null })),
  };
}
/** Every other way there is something to say about: direct, and the forwarders that publish their fees. */
export function otherWays(s: SavedScenario): { forwarder: string | null; name: string | null }[] {
  const all = s.lines.every((l) => l.route === "forwarder");
  const some = s.lines.some((l) => l.route === "forwarder");
  return [
    ...(some ? [{ forwarder: null, name: null }] : []),
    ...forwarders.filter((f) => f.tariff?.length && !(all && f.id === s.forwarder)).map((f) => ({ forwarder: f.id, name: f.name })),
  ];
}

/** Percent above the official price, or above the owner's estimate while there is none. */
export function above(l: { product: string; unit: string; price: number | null; currency: string; supplier: string | null }, rates: Rates | null): { percent: number; basis: "msrp" | "estimate" } | null {
  if (l.price === null) return null;
  const offer = { product: l.product, unit: l.unit, price: { amount: l.price, currency: l.currency }, country: l.supplier ? (supplierById.get(l.supplier)?.country ?? null) : null };
  const official = premium(offer, { rates });
  if (official.band !== "unavailable") return { percent: official.percent, basis: "msrp" };
  const guess = estimatedPremium(offer, { rates });
  return guess && { percent: guess.percent, basis: "estimate" };
}

/** What the store says about supply, or that nobody confirmed it. An advertised stock number confirms nothing. */
const allocationFor = (o: Offer): Allocation => {
  const { kind } = allocationOf(o);
  return kind === "in_hand" ? "physical" : kind === "interest_list" ? "interest" : kind === "depends_on_distributor" ? "depends" : kind;
};
export const lineFrom = (o: Offer, quantity: number): ScenarioLine => ({
  id: crypto.randomUUID(), supplier: o.supplier, supplierName: supplierById.get(o.supplier)?.name ?? o.supplier, product: o.product, unit: o.unit, quantity,
  price: o.price?.amount ?? null, currency: o.price?.currency ?? "USD", shipping: null, allocation: allocationFor(o), route: null, depositPercent: null,
});
export const blankScenario = (name: string, lines: ScenarioLine[] = []): SavedScenario => ({ id: crypto.randomUUID(), name, lines, forwarding: null, paymentFeePercent: null, conversionFeePercent: null, dutyPercent: null });

interface Priced { offer: Offer; each: number; size: number; most: number }
/** Open listings for a target, cheapest first per target unit, with the most each lets one customer buy. */
export function choices(target: Target, rates: Rates | null, all: Offer[] = offers): Priced[] {
  return all.filter((o) => o.product === target.product && isOpen(o) && o.price && supplierById.get(o.supplier)?.status !== "blacklisted").flatMap((offer) => {
    const size = ratio(offer.product, offer.unit, target.unit);
    const ils = convert(offer.price as Money, "ILS", rates);
    if (!size?.sure || ils === null) return [];
    return [{ offer, each: ils / size.times, size: size.times, most: Math.min(offer.max_per_customer ?? Infinity, offer.quantity ?? Infinity) }];
  }).toSorted((a, b) => a.each - b.each);
}
/** Fills targets from at most `most` suppliers each. What the listings cannot cover is returned, not made up. */
export function fill(targets: Target[], rates: Rates | null, most: number, all: Offer[] = offers): { lines: ScenarioLine[]; short: { target: Target; by: number }[] } {
  const lines: ScenarioLine[] = [];
  const short: { target: Target; by: number }[] = [];
  for (const target of targets) {
    if (!productById.has(target.product)) continue;
    let need = target.quantity;
    const used = new Set<string>();
    let list = choices(target, rates, all);
    // One supplier must be able to cover everything, if any can. The cheapest that cannot would only look better.
    if (most === 1) list = [...list.filter((c) => c.most * c.size >= need), ...list];
    for (const c of list) {
      if (need <= 1e-9 || used.size >= most) break;
      if (used.has(c.offer.supplier)) continue;
      const share = most > 1 ? target.quantity / most : need;
      const units = Math.min(Math.ceil(Math.min(need, share) / c.size - 1e-9), c.most);
      if (units <= 0) continue;
      used.add(c.offer.supplier);
      lines.push(lineFrom(c.offer, units));
      need -= units * c.size;
    }
    if (need > 1e-9) short.push({ target, by: need });
  }
  return { lines, short };
}
