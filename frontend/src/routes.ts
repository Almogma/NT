/** What an order costs on each way to Israel: straight from every shop, through a warehouse, or combined there. */
import { boxesIn, importRules, productById, supplierById, type Forwarder, type ForwarderFee, type ImportRule, type Money, type Source } from "./data";
import { landedCost, type Line, type Scenario } from "./landed";
import { convert, type Rates } from "./money";

export const COST_PARTS = [
  "goods", "domestic_shipping", "international_shipping", "forwarding", "warehouse", "consolidation",
  "insurance", "payment_fee", "conversion_fee", "duty", "vat", "clearance",
] as const;
export type CostPartKey = (typeof COST_PARTS)[number];

/** Why a part is assumed or missing. The words are in messages/routes.ts, under "route.reason.". */
export type Reason =
  | "not_quoted" | "not_published" | "no_rate" | "base_incomplete" | "duty_unverified" | "purchase_tax"
  | "carrier_unknown" | "storage_over_free" | "storage_assumed_free" | "months_assumed" | "parcels_assumed"
  | "fee_unclear" | "one_order_rate" | "shared_by_value" | "insurance_over_limit";

export type Status = "known" | "assumed" | "missing";

export interface CostPart {
  key: CostPartKey;
  status: Status;
  /** In shekels. A missing part can still hold the share that is known: the real cost is at least that. Null when nothing is known. */
  ils: number | null;
  reasons: Reason[];
  sources: Source[];
  /** The part before the user's own amount replaced it, so a supplier's quotation is never lost. */
  original: Omit<CostPart, "original"> | null;
}

/** An amount someone gave, with the page it is on. A null source is a private quotation or the user's own figure. */
export interface Quote {
  price: Money;
  source: Source | null;
}

export interface PurchaseLine extends Line {
  /** Both are needed for a cost per box. */
  product: string | null;
  unit: string | null;
}

/** One order from one shop. */
export interface Purchase {
  id: string;
  supplier: string | null;
  lines: PurchaseLine[];
  /** Parcels the shop sends it in. Null counts as one, and says so. */
  parcels: number | null;
  /** To the warehouse. */
  domesticShipping: Quote | null;
  /** To Israel. When null, the shop's published rate is used, if there is one. */
  directShipping: Quote | null;
}

/** A forwarder from the data or one the user describes. */
export type ForwarderChoice = Pick<Forwarder, "id" | "name" | "ships_to_israel" | "tariff">;

export type Route = { id: string; overrides?: Partial<Record<CostPartKey, Money>> } & (
  | { kind: "direct" }
  /** "forwarder" sends each shop's order on by itself, "consolidated" sends them all as one shipment. */
  | { kind: "forwarder" | "consolidated"; forwarder: ForwarderChoice; plan: string | null; warehouse: string | null }
);

export interface RouteOptions {
  purpose: "personal" | "resale";
  insured: boolean;
  /** Who brings it to Israel, such as "dhl". Clearance fees depend on it. */
  carrier: string | null;
  /** Null when not known yet. */
  storageDays: number | null;
  paymentFeePercent: number | null;
  conversionFeePercent: number | null;
  /** The user's own duty rate, for orders above the exemption. */
  dutyPercent: number | null;
}

export type Warning = "israel_no" | "israel_unconfirmed" | "commercial_rules" | "insurance_over_limit";

export interface RouteCost {
  route: Route;
  /** Every part, in the order of COST_PARTS. */
  parts: CostPart[];
  /** Sum of all that is known, in shekels. The real cost is higher while `complete` is false. */
  total: number;
  complete: boolean;
  missing: CostPartKey[];
  assumed: CostPartKey[];
  shipments: number;
  /** Boxes in the order, with cases opened. Null when a line is not sold by the box. */
  boxes: number | null;
  perBox: number | null;
  /** Null unless everything is one product whose case size is known. */
  perCase: number | null;
  warnings: Warning[];
}

type Bare = Omit<CostPart, "original">;

const sum = (values: number[]): number => values.reduce((a, b) => a + b, 0);
const unique = <T>(values: T[]): T[] => [...new Set(values)];
const RANK: Status[] = ["known", "assumed", "missing"];

const known = (key: CostPartKey, ils: number, sources: Source[] = []): Bare => ({ key, status: "known", ils, reasons: [], sources });
const assumed = (key: CostPartKey, ils: number, reason: Reason, sources: Source[] = []): Bare => ({ key, status: "assumed", ils, reasons: [reason], sources });
const missing = (key: CostPartKey, reason: Reason, sources: Source[] = []): Bare => ({ key, status: "missing", ils: null, reasons: [reason], sources });

/** Adds pieces of one part. It is only as certain as its least certain piece. */
function merge(key: CostPartKey, pieces: Bare[]): Bare {
  const amounts = pieces.flatMap((p) => (p.ils === null ? [] : [p.ils]));
  const byUrl = new Map(pieces.flatMap((p) => p.sources).map((s) => [s.url, s]));
  return {
    key,
    status: RANK[Math.max(0, ...pieces.map((p) => RANK.indexOf(p.status)))]!,
    ils: amounts.length || !pieces.length ? sum(amounts) : null,
    reasons: unique(pieces.flatMap((p) => p.reasons)),
    sources: [...byUrl.values()],
  };
}

function priced(key: CostPartKey, price: Money, times: number, rates: Rates | null, sources: Source[]): Bare {
  const each = convert(price, "ILS", rates);
  return each === null ? missing(key, "no_rate", sources) : known(key, each * times, sources);
}

const source = ({ url, checked_at, kind }: Source): Source => ({ url, checked_at, kind });

// ---------- What the forwarder charges ----------

type Through = Extract<Route, { forwarder: ForwarderChoice }>;

const feesOf = (route: Through, kind: ForwarderFee["kind_of_fee"]): ForwarderFee[] =>
  (route.forwarder.tariff ?? []).filter(
    (f) => f.kind_of_fee === kind && (f.plan === null || f.plan === route.plan) && (f.warehouse === null || f.warehouse === route.warehouse),
  );

function charge(key: CostPartKey, fee: ForwarderFee, times: number, rates: Rates | null): Bare {
  const part = priced(key, fee.amount!, times, rates, [source(fee)]);
  return fee.unclear && times > 0 && part.status === "known" ? { ...part, status: "assumed", reasons: ["fee_unclear"] } : part;
}

const parcelsIn = (purchases: Purchase[]): number => sum(purchases.map((p) => p.parcels ?? 1));

/** Receiving the parcels and sending the shipment out. */
function forwarding(route: Through, purchases: Purchase[], rates: Rates | null): Bare {
  const incoming = feesOf(route, "incoming");
  const outgoing = feesOf(route, "outgoing");
  const byItem = incoming.filter((f) => f.basis !== "parcel");
  const pieces = [
    ...incoming.filter((f) => f.basis === "parcel").map((f) => charge("forwarding", f, parcelsIn(purchases), rates)),
    ...outgoing.map((f) => charge("forwarding", f, 1, rates)),
  ];
  if (byItem.length) {
    for (const line of purchases.flatMap((p) => p.lines)) {
      const fee = byItem.find((f) => f.basis === line.unit);
      pieces.push(fee ? charge("forwarding", fee, line.quantity, rates) : missing("forwarding", "not_published"));
    }
  }
  if (!incoming.length || !outgoing.length) pieces.push(missing("forwarding", "not_published"));
  if (purchases.some((p) => p.parcels === null)) pieces.push(assumed("forwarding", 0, "parcels_assumed"));
  return merge("forwarding", pieces);
}

function consolidation(route: Through, purchases: Purchase[], rates: Rates | null): Bare {
  const parcels = parcelsIn(purchases);
  const guess = purchases.some((p) => p.parcels === null) ? [assumed("consolidation", 0, "parcels_assumed")] : [];
  if (parcels < 2) return merge("consolidation", [known("consolidation", 0), ...guess]);
  const fees = feesOf(route, "consolidation");
  if (!fees.length) return missing("consolidation", "not_published");
  return merge("consolidation", [...fees.map((f) => charge("consolidation", f, f.basis === "parcel" ? parcels : 1, rates)), ...guess]);
}

/** Storage and the plan's own price. Both are paid once, however many shipments leave. */
function warehouse(route: Through, storageDays: number | null, rates: Rates | null): Bare {
  const storage = feesOf(route, "storage");
  const free = Math.min(...storage.map((f) => f.free_days ?? 0));
  const from = storage.map(source);
  const kept = !storage.length ? missing("warehouse", "not_published")
    : storageDays === null ? assumed("warehouse", 0, "storage_assumed_free", from)
    : storageDays <= free ? known("warehouse", 0, from)
    : missing("warehouse", "storage_over_free", from);
  const months = Math.max(1, Math.ceil((storageDays ?? 0) / 30));
  const plan = feesOf(route, "membership").map((f): Bare => {
    const part = charge("warehouse", f, months, rates);
    return storageDays === null && part.status === "known" ? { ...part, status: "assumed", reasons: ["months_assumed"] } : part;
  });
  return merge("warehouse", [kept, ...plan]);
}

function insurance(route: Route, goodsUsd: number | null, insured: boolean, rates: Rates | null): Bare {
  if (!insured) return known("insurance", 0);
  if (route.kind === "direct") return missing("insurance", "not_quoted");
  const [fee] = feesOf(route, "insurance");
  if (!fee) return missing("insurance", "not_published");
  if (goodsUsd === null) return missing("insurance", "no_rate");
  const part = charge("insurance", fee, Math.ceil(Math.min(goodsUsd, fee.up_to ?? Infinity) / 100), rates);
  return goodsUsd > (fee.up_to ?? Infinity) ? merge("insurance", [part, assumed("insurance", 0, "insurance_over_limit")]) : part;
}

// ---------- One shipment to Israel ----------

interface Shipment {
  purchases: Purchase[];
  goods: number;
  goodsUsd: number | null;
  domestic: Bare;
  international: Bare;
  insurance: Bare;
  forwarding: Bare;
  consolidation: Bare;
}

const quoted = (key: CostPartKey, quote: Quote | null, rates: Rates | null): Bare =>
  quote ? priced(key, quote.price, 1, rates, quote.source ? [source(quote.source)] : []) : missing(key, "not_quoted");

/** The shop's own quotation, or the rate it publishes for one order to Israel. */
function toIsrael(purchase: Purchase, rates: Rates | null): Bare {
  const key = "international_shipping";
  const published = supplierById.get(purchase.supplier ?? "")?.shipping.israel_rate;
  if (purchase.directShipping || !published) return quoted(key, purchase.directShipping, rates);
  const part = quoted(key, published, rates);
  return part.status === "known" ? { ...part, status: "assumed", reasons: ["one_order_rate"] } : part;
}

function shipment(purchases: Purchase[], route: Route, options: RouteOptions, rates: Rates | null): Shipment | null {
  const goods = landedCost({ ...NOTHING, lines: purchases.flatMap((p) => p.lines) }, rates)?.goods;
  if (goods === undefined) return null;
  const goodsUsd = convert({ amount: goods, currency: "ILS" }, "USD", rates);
  const direct = route.kind === "direct";
  return {
    purchases, goods, goodsUsd,
    domestic: direct ? known("domestic_shipping", 0) : merge("domestic_shipping", purchases.map((p) => quoted("domestic_shipping", p.domesticShipping, rates))),
    international: direct ? merge("international_shipping", purchases.map((p) => toIsrael(p, rates))) : missing("international_shipping", "not_quoted"),
    insurance: insurance(route, goodsUsd, options.insured, rates),
    forwarding: direct ? known("forwarding", 0) : forwarding(route, purchases, rates),
    consolidation: direct ? known("consolidation", 0) : consolidation(route, purchases, rates),
  };
}

const NOTHING: Scenario = { lines: [], shipping: null, paymentFeePercent: null, conversionFeePercent: null, dutyPercent: null, vatPercent: null };

const ruleOf = (topic: ImportRule["topic"]): ImportRule => importRules.find((r) => r.topic === topic)!;

/** Import charges on one shipment. The value of its goods decides which apply, so splitting an order changes them. */
function taxes(s: Shipment, warehouseFee: Bare, options: RouteOptions, rates: Rates | null): Bare[] {
  const personal = options.purpose === "personal";
  const [vatFree, dutyFree, vatRule] = [ruleOf("vat_exempt"), ruleOf("duty_exempt"), ruleOf("vat")];
  const under = (rule: ImportRule) => personal && s.goodsUsd !== null && s.goodsUsd <= rule.up_to_usd!;
  const dutyPercent = under(dutyFree) ? 0 : options.dutyPercent;

  const freight = [s.domestic, s.international, s.insurance];
  const cif = sum(freight.map((p) => p.ils ?? 0));
  const cifKnown = freight.every((p) => p.status !== "missing");
  const short = (part: Bare, incomplete: boolean): Bare => (incomplete && part.status !== "missing" ? { ...part, status: "missing", reasons: [...part.reasons, "base_incomplete"] } : part);

  const lines: Line[] = [{ label: "", quantity: 1, price: { amount: s.goods, currency: "ILS" } }];
  const cost = landedCost({ lines, shipping: { amount: cif, currency: "ILS" }, paymentFeePercent: options.paymentFeePercent, conversionFeePercent: options.conversionFeePercent, dutyPercent, vatPercent: under(vatFree) ? 0 : vatRule.percent }, rates)!;

  // Payment and conversion are also charged on what the forwarder takes, though import tax is not counted on it.
  const services = [s.forwarding, s.consolidation, warehouseFee];
  const paid = cost.goods + (cost.shipping ?? 0) + sum(services.map((p) => p.ils ?? 0));
  const paidKnown = cifKnown && services.every((p) => p.status !== "missing");
  const share = (key: CostPartKey, percent: number | null): Bare =>
    percent === null ? missing(key, "not_quoted") : short(known(key, (paid * percent) / 100), percent > 0 && !paidKnown);

  const duty = cost.duty === null ? missing("duty", "duty_unverified")
    : under(dutyFree) ? known("duty", 0, [source(dutyFree)])
    : short(known("duty", cost.duty), cost.duty > 0 && !cifKnown);
  const vat = under(vatFree) ? known("vat", 0, [source(vatFree)])
    : short(under(dutyFree) ? known("vat", cost.vat!, [source(vatRule)]) : assumed("vat", cost.vat!, "purchase_tax", [source(vatRule)]), !cifKnown || cost.duty === null);

  return [share("payment_fee", options.paymentFeePercent), share("conversion_fee", options.conversionFeePercent), duty, vat, clearance(s, cif, cifKnown, options, rates)];
}

function clearance(s: Shipment, freight: number, cifKnown: boolean, { purpose, carrier }: RouteOptions, rates: Rates | null): Bare {
  const rules = importRules.filter((r) => r.topic === "clearance" && r.carrier === carrier);
  // The published fees are for personal shipments.
  if (!rules.length || purpose === "resale") return missing("clearance", "carrier_unknown");
  const freightUsd = convert({ amount: freight, currency: "ILS" }, "USD", rates);
  if (s.goodsUsd === null || freightUsd === null) return missing("clearance", "no_rate");
  const base = { goods: s.goodsUsd, cif: s.goodsUsd + freightUsd };
  const due = rules.filter((r) => base[r.measured_on] > r.over_usd! && base[r.measured_on] <= (r.up_to_usd ?? Infinity));
  let part = due.length ? merge("clearance", due.map((r) => priced("clearance", r.fee!, 1, rates, [source(r)]))) : known("clearance", 0, [source(rules[0]!)]);
  // The guide does not say whether its fees by full value also apply to goods that are free of tax.
  if (due.length && s.goodsUsd <= ruleOf("vat_exempt").up_to_usd! && part.status === "known") part = { ...part, status: "assumed", reasons: ["fee_unclear"] };
  // More freight could still move it past the next threshold.
  const next = rules.some((r) => r.measured_on === "cif" && base.cif <= r.over_usd!);
  return !cifKnown && next ? { ...part, status: "missing", reasons: [...part.reasons, "base_incomplete"] } : part;
}

// ---------- A whole route ----------

/** Shares the user's own amount between shipments by the value of their goods, because taxes are worked out for each. */
function divide(shipments: Shipment[], field: "domestic" | "international" | "insurance" | "forwarding" | "consolidation", part: Bare): void {
  const goods = sum(shipments.map((s) => s.goods));
  for (const s of shipments) s[field] = { ...part, ils: part.ils === null ? null : goods ? (part.ils * s.goods) / goods : part.ils / shipments.length };
}

const FIELDS = [["domestic_shipping", "domestic"], ["international_shipping", "international"], ["insurance", "insurance"], ["forwarding", "forwarding"], ["consolidation", "consolidation"]] as const;

function warningsFor(route: Route, purchases: Purchase[], shipments: Shipment[], options: RouteOptions, parts: CostPart[]): Warning[] {
  const reach = route.kind === "direct"
    ? purchases.map((p) => {
        const status = supplierById.get(p.supplier ?? "")?.shipping.status;
        return status === "confirmed" ? true : status === "no" || status === "forwarder" ? false : null;
      })
    : [route.forwarder.ships_to_israel];
  const over = ruleOf("commercial").over_usd!;
  return [
    ...(reach.includes(false) ? ["israel_no" as const] : []),
    ...(reach.includes(null) ? ["israel_unconfirmed" as const] : []),
    ...(options.purpose === "resale" || shipments.some((s) => (s.goodsUsd ?? 0) > over) ? ["commercial_rules" as const] : []),
    ...(parts.some((p) => p.reasons.includes("insurance_over_limit")) ? ["insurance_over_limit" as const] : []),
  ];
}

/** Returns null when there is nothing to buy or a price's currency has no exchange rate. */
export function routeCost(purchases: Purchase[], route: Route, options: RouteOptions, rates: Rates | null): RouteCost | null {
  const groups = route.kind === "consolidated" ? [purchases] : purchases.map((p) => [p]);
  const shipments = groups.map((group) => shipment(group, route, options, rates));
  if (!purchases.length || !shipments.every((s) => s !== null)) return null;

  const own = (key: CostPartKey): Bare | null => {
    const amount = route.overrides?.[key];
    return amount ? priced(key, amount, 1, rates, []) : null;
  };
  const settle = (calculated: Bare): CostPart => {
    const mine = own(calculated.key);
    return mine ? { ...mine, original: calculated } : { ...calculated, original: null };
  };

  const parts = new Map<CostPartKey, CostPart>();
  parts.set("goods", settle(known("goods", sum(shipments.map((s) => s.goods)))));
  // The user's own shipping and fees go in first, so the taxes are worked out on them.
  for (const [key, field] of FIELDS) {
    const part = settle(merge(key, shipments.map((s) => s[field])));
    parts.set(key, part);
    if (part.original) divide(shipments, field, part);
  }
  const stored = settle(route.kind === "direct" ? known("warehouse", 0) : warehouse(route, options.storageDays, rates));
  parts.set("warehouse", stored);

  const charges = shipments.map((s) => taxes(s, { ...stored, ils: stored.ils === null ? null : stored.ils / shipments.length }, options, rates));
  const split = shipments.length > 1 && FIELDS.slice(0, 3).some(([key]) => parts.get(key)!.original);
  for (const key of ["payment_fee", "conversion_fee", "duty", "vat", "clearance"] as const) {
    const pieces = charges.flatMap((c) => c.filter((p) => p.key === key));
    const guess = split && (key === "vat" || key === "duty") && pieces.some((p) => p.ils) ? [assumed(key, 0, "shared_by_value")] : [];
    parts.set(key, settle(merge(key, [...pieces, ...guess])));
  }

  const all = COST_PARTS.map((key) => parts.get(key)!);
  const total = sum(all.map((p) => p.ils ?? 0));
  const lines = purchases.flatMap((p) => p.lines);
  const boxes = boxCount(lines);
  const products = unique(lines.map((l) => l.product));
  const product = products.length === 1 ? productById.get(products[0] ?? "") : undefined;
  const caseSize = product ? boxesIn("booster_case", product) : null;
  const perBox = boxes ? total / boxes : null;
  const missingParts = all.filter((p) => p.status === "missing").map((p) => p.key);
  return {
    route, parts: all, total,
    complete: !missingParts.length,
    missing: missingParts,
    assumed: all.filter((p) => p.status === "assumed").map((p) => p.key),
    shipments: shipments.length,
    boxes, perBox,
    perCase: perBox !== null && caseSize ? perBox * caseSize : null,
    warnings: warningsFor(route, purchases, shipments, options, all),
  };
}

function boxCount(lines: PurchaseLine[]): number | null {
  let boxes = 0;
  for (const { product, unit, quantity } of lines) {
    const found = productById.get(product ?? "");
    const each = found && unit ? boxesIn(unit, found) : null;
    if (each === null) return null;
    boxes += each * quantity;
  }
  return boxes;
}

export interface Comparison {
  routes: RouteCost[];
  /** The route with the lowest total. Only routes with every part known or assumed take part, because a gap makes a total look cheap. */
  cheapest: RouteCost | null;
}

/** The same purchases on several routes. Null under the same conditions as routeCost. */
export function compareRoutes(purchases: Purchase[], routes: Route[], options: RouteOptions, rates: Rates | null): Comparison | null {
  const found = routes.map((route) => routeCost(purchases, route, options, rates));
  if (!found.every((r) => r !== null)) return null;
  const complete = found.filter((r) => r.complete && !r.warnings.includes("israel_no"));
  return { routes: found, cheapest: complete.toSorted((a, b) => a.total - b.total)[0] ?? null };
}

/** The plans and warehouses a forwarder's fees depend on, for the user to choose from. */
export const plansOf = (f: ForwarderChoice): string[] => unique((f.tariff ?? []).flatMap((fee) => fee.plan ?? []));
export const warehousesOf = (f: ForwarderChoice): string[] => unique((f.tariff ?? []).flatMap((fee) => fee.warehouse ?? []));
