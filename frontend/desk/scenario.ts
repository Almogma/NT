/** "What if" plans. They never touch the orders and are never added to real commitments. */
import { allocationOf } from "../src/allocation";
import { offers, productById, supplierById, type Money, type Offer } from "../src/data";
import { landedCost, type Part } from "../src/landed";
import { convert, type Rates } from "../src/money";
import { estimatedPremium, premium } from "../src/msrp";
import { isOpen } from "../src/offers";
import { ratio } from "./calc";
import { isFirm, type Allocation, type SavedScenario, type ScenarioLine, type Target } from "./model";

export interface Outcome {
  /** Shekels. null when no line has a price that can be converted. */
  goods: number | null;
  shipping: number;
  forwarding: number | null;
  fees: number | null;
  duty: number | null;
  vat: number | null;
  total: number | null;
  /** Costs the total leaves out. */
  missing: (Part | "price" | "quantity" | "forwarding")[];
  /** Total over the boxes or cases bought, when every line can be counted in that unit. */
  perBox: number | null;
  perCase: number | null;
  boxes: number | null;
  depositNow: number | null;
  /** Percent of the goods' value with a firm allocation. */
  firmShare: number | null;
  biggest: { name: string; share: number } | null;
  left: number | null;
}

export function outcome(s: SavedScenario, rates: Rates | null, budget: { budget: number | null; left: number | null }): Outcome {
  const available = s.own ? budget.budget : budget.left;
  const priced = s.lines.filter((l) => l.price !== null && convert({ amount: 1, currency: l.currency }, "ILS", rates) !== null);
  const worth = (l: ScenarioLine) => convert({ amount: l.price! * l.quantity, currency: l.currency }, "ILS", rates)!;
  const missing = new Set<Outcome["missing"][number]>();
  if (priced.length < s.lines.length) missing.add("price");
  if (s.lines.some((l) => !l.quantity)) missing.add("quantity");
  let shipping = 0;
  for (const l of s.lines) {
    const cost = l.shipping && convert(l.shipping, "ILS", rates);
    if (cost === null) missing.add("shipping");
    else shipping += cost;
  }
  const forwarded = s.lines.some((l) => l.route === "forwarder");
  const forwarding = s.forwarding ? convert(s.forwarding, "ILS", rates) : null;
  if (forwarded && forwarding === null) missing.add("forwarding");
  const cost = priced.length
    ? landedCost({
        lines: priced.map((l) => ({ label: l.product, quantity: l.quantity, price: { amount: l.price!, currency: l.currency } })),
        shipping: { amount: shipping + (forwarding ?? 0), currency: "ILS" },
        paymentFeePercent: s.paymentFeePercent, conversionFeePercent: s.conversionFeePercent, dutyPercent: s.dutyPercent, vatPercent: s.vatPercent,
      }, rates)
    : null;
  for (const part of cost?.missing ?? []) missing.add(part);
  const goods = cost?.goods ?? null;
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
  const each = (n: number | null) => (n !== null && cost && !missing.has("price") ? cost.total / n : null);
  const boxes = count("booster_box");
  const bySupplier = new Map<string, number>();
  for (const l of priced) bySupplier.set(l.supplierName, (bySupplier.get(l.supplierName) ?? 0) + worth(l));
  const top = [...bySupplier].toSorted((a, b) => b[1] - a[1])[0];
  return {
    goods, shipping, forwarding, fees: cost?.fees ?? null, duty: cost?.duty ?? null, vat: cost?.vat ?? null, total: cost?.total ?? null,
    missing: [...missing], boxes, perBox: each(boxes), perCase: each(count("booster_case")),
    depositNow: priced.length && priced.length === s.lines.length && s.lines.every((l) => l.depositPercent !== null) ? priced.reduce((sum, l) => sum + (worth(l) * l.depositPercent!) / 100, 0) : null,
    firmShare: goods ? (100 * priced.filter((l) => isFirm(l.allocation)).reduce((sum, l) => sum + worth(l), 0)) / goods : null,
    biggest: top && goods ? { name: top[0], share: (100 * top[1]) / goods } : null,
    left: available !== null && cost ? available - cost.total : null,
  };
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
export const blankScenario = (name: string, lines: ScenarioLine[] = []): SavedScenario => ({ id: crypto.randomUUID(), name, lines, forwarding: null, paymentFeePercent: null, conversionFeePercent: null, dutyPercent: null, vatPercent: null });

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
