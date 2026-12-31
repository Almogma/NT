/** What an order costs on each way to Israel: straight from every shop, through a warehouse, or combined there.
 * The site (routes.ts) and the Telegram bot (door.ts) both use it. So it imports nothing of the page, and is told about stores and products. */
import importRulesJson from "../../data/import_rules.json";
import parcelsJson from "../../data/parcels.json";
import type { Forwarder, ForwarderFee, ImportRule, Money, Parcel, Product, ShippingRate, ShippingStatus, Source, UsaDuty } from "./data";
import { exchange as convert, type Rates } from "./exchange";
import { landedCost, type Line, type Scenario } from "./landedcost";
import { boxesIn } from "./units";

const importRules = importRulesJson as ImportRule[];
const parcels = parcelsJson as Parcel[];
/** Israel lets goods in with the DHL list's fees or with those of the forwarder itself. The rules name a carrier, or a forwarder by its id. */
const clearedBy = (id: string): boolean => importRules.some((r) => r.topic === "clearance" && r.carrier === id);

/** What the sums need to know of a store. */
export interface ShopFacts {
  country: string | null;
  israel: ShippingStatus | null;
  rates: ShippingRate[];
  israel_rate?: { price: Money; source: Source } | null;
  usa_duty?: UsaDuty | null;
}
export type ProductFacts = Pick<Product, "language"> & { units: Pick<Product["units"][number], "kind" | "contains" | "quantity">[] };
export interface Book {
  shop: (id: string) => ShopFacts | undefined;
  product: (id: string) => ProductFacts | undefined;
}

export const COST_PARTS = [
  "goods", "sales_tax", "domestic_shipping", "transit_import", "international_shipping", "forwarding", "warehouse", "consolidation",
  "insurance", "payment_fee", "conversion_fee", "duty", "vat", "clearance",
] as const;
export type CostPartKey = (typeof COST_PARTS)[number];

/** Why a part is assumed or missing. The words are in messages/routes.ts, under "route.reason.". */
export type Reason =
  | "not_quoted" | "not_published" | "no_rate" | "base_incomplete" | "duty_unverified" | "purchase_tax"
  | "carrier_unknown" | "storage_over_free" | "storage_assumed_free" | "months_assumed" | "parcels_assumed"
  | "weight_assumed" | "weight_unknown" | "too_heavy" | "fee_unclear" | "one_order_rate" | "shared_by_value" | "insurance_over_limit"
  | "sales_tax_unverified" | "transit_unverified" | "tier_unclear";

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
export type ForwarderChoice = Pick<Forwarder, "id" | "name" | "ships_to_israel" | "tariff"> & Partial<Pick<Forwarder, "warehouses" | "postage">>;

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

/** Money is counted in cents, so a limit that is met exactly is met whatever the exchange rate. */
const cents = <T extends number | null>(amount: T): T => (amount === null ? amount : Math.round(amount * 100) / 100) as T;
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

// ---------- What a parcel weighs, and what sending it costs ----------

export interface Weight {
  kg: number;
  /** Cubic centimetres. */
  cm3: number;
  sources: Source[];
}
/** One unit, as shops state it for the same kind of product. A case that nobody weighed counts as the items in it. */
export function weightOf(unit: string, product: ProductFacts): Weight | null {
  const own = parcels.find((p) => p.unit === unit && p.language === product.language) ?? parcels.find((p) => p.unit === unit && p.language === null);
  if (own) return { kg: own.kg, cm3: own.cm ? own.cm[0] * own.cm[1] * own.cm[2] : 0, sources: [source(own)] };
  const holds = product.units.find((u) => u.kind === unit);
  const each = holds && holds.contains !== unit ? weightOf(holds.contains, product) : null;
  return each && { kg: each.kg * holds!.quantity, cm3: each.cm3 * holds!.quantity, sources: each.sources };
}
function weigh(lines: PurchaseLine[], book: Book): Weight | null {
  const all = lines.map((l) => {
    const product = book.product(l.product ?? "");
    const one = product && l.unit ? weightOf(l.unit, product) : null;
    return one && { ...one, kg: one.kg * l.quantity, cm3: one.cm3 * l.quantity };
  });
  if (!all.length || !all.every((w) => w !== null)) return null;
  return { kg: sum(all.map((w) => w.kg)), cm3: sum(all.map((w) => w.cm3)), sources: all.flatMap((w) => w.sources) };
}

/** The first published price that fits the order's value and weight. */
function shopRate(shop: ShopFacts | undefined, to: string, purchase: Purchase, book: Book, rates: Rates | null): Bare | null {
  const listed = shop?.rates.filter((r) => r.to === to) ?? [];
  if (!listed.length) return null;
  const key: CostPartKey = to === "IL" ? "international_shipping" : "domestic_shipping";
  const goods = landedCost({ ...NOTHING, lines: purchase.lines }, rates)?.goods;
  const kg = listed.some((r) => r.up_to_kg) ? weigh(purchase.lines, book)?.kg : undefined;
  if (goods === undefined) return null;
  const worth = (limit: Money): number | null => convert(limit, "ILS", rates);
  const fits = listed.find((r) => {
    const [from, most] = [r.from ? worth(r.from) : 0, r.up_to ? worth(r.up_to) : Infinity];
    return from !== null && most !== null && cents(goods) >= cents(from) && cents(goods) <= cents(most) && (!r.up_to_kg || (kg !== undefined && kg <= r.up_to_kg));
  });
  if (!fits) return null;
  const part = fits.price ? priced(key, fits.price, 1, rates, [source(fits)]) : known(key, 0, [source(fits)]);
  return part.status === "known" ? { ...part, status: "assumed", reasons: ["one_order_rate"] } : part;
}

/** A forwarder's own price list to the door in Israel, by the weight or the volume, whichever is higher. */
function postage(route: Through, purchases: Purchase[], book: Book, rates: Rates | null): Bare {
  const key = "international_shipping";
  const list = route.forwarder.postage?.find((p) => p.warehouse === route.warehouse);
  if (!list) return missing(key, "not_quoted");
  const from = source(list);
  const weight = weigh(purchases.flatMap((p) => p.lines), book);
  if (!weight) return missing(key, "weight_unknown", [from]);
  // Rounded up to the next 100 grams, as it is charged. The small share taken off keeps 1.1 from becoming 1.2.
  const kg = Math.ceil(Math.max(weight.kg, weight.cm3 / list.volume_divisor) * 10 - 1e-6) / 10;
  const step = list.steps.find((s) => (kg <= 0.5 ? Math.max(weight.kg, weight.cm3 / list.volume_divisor) : kg) <= s.up_to_kg);
  if (!step) return missing(key, "too_heavy", [from]);
  const amount = step.amount - Math.round((step.up_to_kg - kg) * 10) * step.per_100g;
  const part = priced(key, { amount, currency: list.currency }, 1, rates, [from, ...weight.sources]);
  return part.status === "known" ? { ...part, status: "assumed", reasons: ["weight_assumed"] } : part;
}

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
  // A price list to the door that names no such fee is taken at its word.
  if (!incoming.length || !outgoing.length) pieces.push(route.forwarder.postage?.some((p) => p.warehouse === route.warehouse) ? assumed("forwarding", 0, "fee_unclear") : missing("forwarding", "not_published"));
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
  /** Bought in Israel, so nothing is imported. */
  local: boolean;
  purchases: Purchase[];
  goods: number;
  goodsUsd: number | null;
  salesTax: Bare;
  domestic: Bare;
  /** What the warehouse's own country charges on goods that come to it from abroad. */
  transit: Bare;
  international: Bare;
  insurance: Bare;
  forwarding: Bare;
  consolidation: Bare;
}

const quoted = (key: CostPartKey, quote: Quote | null, rates: Rates | null): Bare =>
  quote ? priced(key, quote.price, 1, rates, quote.source ? [source(quote.source)] : []) : missing(key, "not_quoted");

/** The country of a forwarder's warehouse. Some name theirs by state. */
const countryOf = ({ forwarder, warehouse: at }: Through): string | null =>
  forwarder.warehouses?.find((w) => w === at) ?? (forwarder.warehouses?.length === 1 ? forwarder.warehouses[0]! : null);

const EU = new Set(["AT", "BE", "BG", "CY", "CZ", "DE", "DK", "EE", "ES", "FI", "FR", "GR", "HR", "HU", "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PL", "PT", "RO", "SE", "SI", "SK"]);

/** Nothing inside one country or inside the EU. Across any other border the charge depends on where the goods were made, and no rate for cards was verified. */
function transitImport(shop: ShopFacts | undefined, to: string | null): Bare {
  const from = shop?.country ?? null;
  const inside = from !== null && to !== null && (from === to || (EU.has(from) && EU.has(to)));
  // Only a price that holds them already makes them nothing. Added at checkout, their amount is still not known.
  const paid = to === "US" && shop?.usa_duty === "included";
  return inside || paid ? known("transit_import", 0) : missing("transit_import", "transit_unverified");
}
/** An American shop charges the tax of the state it sends to. Oregon has none. */
const salesTax = (from: string | null, to: string | null, state: string | null): Bare =>
  (from === "US" || from === null) && (to === "US" || to === null) && state !== "OR" ? missing("sales_tax", "sales_tax_unverified") : known("sales_tax", 0);

/** The shop's own quotation, or the rate it publishes for the warehouse's country. */
function toWarehouse(purchase: Purchase, route: Through, book: Book, rates: Rates | null): Bare {
  const to = countryOf(route);
  const listed = purchase.domesticShipping || !to ? null : shopRate(book.shop(purchase.supplier ?? ""), to, purchase, book, rates);
  return listed ?? quoted("domestic_shipping", purchase.domesticShipping, rates);
}

/** The shop's own quotation, or the rate it publishes for one order to Israel. */
function toIsrael(purchase: Purchase, book: Book, rates: Rates | null): Bare {
  const key = "international_shipping";
  const shop = book.shop(purchase.supplier ?? "");
  const listed = purchase.directShipping ? null : shopRate(shop, "IL", purchase, book, rates);
  if (listed) return listed;
  // A shop with a price list was asked above, and the list has no price for this order.
  const published = shop?.rates.some((r) => r.to === "IL") ? null : shop?.israel_rate;
  if (purchase.directShipping || !published) return quoted(key, purchase.directShipping, rates);
  const part = quoted(key, published, rates);
  return part.status === "known" ? { ...part, status: "assumed", reasons: ["one_order_rate"] } : part;
}

function shipment(purchases: Purchase[], route: Route, options: RouteOptions, book: Book, rates: Rates | null): Shipment | null {
  const goods = landedCost({ ...NOTHING, lines: purchases.flatMap((p) => p.lines) }, rates)?.goods;
  if (goods === undefined) return null;
  const goodsUsd = cents(convert({ amount: goods, currency: "ILS" }, "USD", rates));
  const direct = route.kind === "direct";
  const from = purchases.map((p) => book.shop(p.supplier ?? "")?.country ?? null);
  return {
    purchases, goods, goodsUsd, local: direct && purchases.every((p) => book.shop(p.supplier ?? "")?.country === "IL"),
    salesTax: direct ? known("sales_tax", 0) : merge("sales_tax", from.map((c) => salesTax(c, countryOf(route), route.warehouse))),
    transit: direct ? known("transit_import", 0) : merge("transit_import", purchases.map((p) => transitImport(book.shop(p.supplier ?? ""), countryOf(route)))),
    domestic: direct ? known("domestic_shipping", 0) : merge("domestic_shipping", purchases.map((p) => toWarehouse(p, route, book, rates))),
    international: direct ? merge("international_shipping", purchases.map((p) => toIsrael(p, book, rates))) : postage(route, purchases, book, rates),
    insurance: insurance(route, goodsUsd, options.insured, rates),
    forwarding: direct ? known("forwarding", 0) : forwarding(route, purchases, rates),
    consolidation: direct ? known("consolidation", 0) : consolidation(route, purchases, rates),
  };
}

const NOTHING: Scenario = { lines: [], shipping: null, paymentFeePercent: null, conversionFeePercent: null, dutyPercent: null, vatPercent: null };

/** A rule can have a day it starts and a day it ends, so a new rate can stand in the file before it holds. */
export const inForce = (r: Pick<ImportRule, "valid_from" | "valid_to">, day: string): boolean => (!r.valid_from || r.valid_from <= day) && (!r.valid_to || day <= r.valid_to);
const israel = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" });
const inForceNow = (): ImportRule[] => { const day = israel.format(new Date()); return importRules.filter((r) => inForce(r, day)); };
const ruleOf = (topic: ImportRule["topic"]): ImportRule => inForceNow().find((r) => r.topic === topic)!;
/** The percent that Israel takes on imports today. */
export const vatPercent = (): number => ruleOf("vat").percent!;
export const taxedTogether = (): number => ruleOf("one_shipment").hours!;

/** Import charges on one shipment. The value of its goods decides which apply, so splitting an order changes them. */
function taxes(s: Shipment, warehouseFee: Bare, options: RouteOptions, rates: Rates | null): Bare[] {
  const personal = options.purpose === "personal";
  const [vatFree, dutyFree, vatRule] = [ruleOf("vat_exempt"), ruleOf("duty_exempt"), ruleOf("vat")];
  const under = (rule: ImportRule) => personal && s.goodsUsd !== null && s.goodsUsd <= rule.up_to_usd!;
  const dutyPercent = s.local || under(dutyFree) ? 0 : options.dutyPercent;

  const freight = [s.salesTax, s.domestic, s.transit, s.international, s.insurance];
  const cif = sum(freight.map((p) => p.ils ?? 0));
  const cifKnown = freight.every((p) => p.status !== "missing");
  const short = (part: Bare, incomplete: boolean): Bare => (incomplete && part.status !== "missing" ? { ...part, status: "missing", reasons: [...part.reasons, "base_incomplete"] } : part);

  const lines: Line[] = [{ label: "", quantity: 1, price: { amount: s.goods, currency: "ILS" } }];
  const cost = landedCost({ lines, shipping: { amount: cif, currency: "ILS" }, paymentFeePercent: options.paymentFeePercent, conversionFeePercent: options.conversionFeePercent, dutyPercent, vatPercent: s.local || under(vatFree) ? 0 : vatRule.percent }, rates)!;

  // Payment and conversion are also charged on what the forwarder takes, though import tax is not counted on it.
  const services = [s.forwarding, s.consolidation, warehouseFee];
  const paid = cost.goods + (cost.shipping ?? 0) + sum(services.map((p) => p.ils ?? 0));
  const paidKnown = cifKnown && services.every((p) => p.status !== "missing");
  const share = (key: CostPartKey, percent: number | null): Bare =>
    percent === null ? missing(key, "not_quoted") : short(known(key, (paid * percent) / 100), percent > 0 && !paidKnown);

  const fees = [share("payment_fee", options.paymentFeePercent), share("conversion_fee", options.conversionFeePercent)];
  if (s.local) return [...fees, known("duty", 0), known("vat", 0), known("clearance", 0)];

  const duty = cost.duty === null ? missing("duty", "duty_unverified")
    : under(dutyFree) ? known("duty", 0, [source(dutyFree)])
    : short(known("duty", cost.duty), cost.duty > 0 && !cifKnown);
  const vat = under(vatFree) ? known("vat", 0, [source(vatFree)])
    : short(under(dutyFree) ? known("vat", cost.vat!, [source(vatRule)]) : assumed("vat", cost.vat!, "purchase_tax", [source(vatRule)]), !cifKnown || cost.duty === null);

  return [...fees, duty, vat, clearance(s, cif, cifKnown, options, rates)];
}

function clearance(s: Shipment, freight: number, cifKnown: boolean, { purpose, carrier }: RouteOptions, rates: Rates | null): Bare {
  const rules = inForceNow().filter((r) => r.topic === "clearance" && r.carrier === carrier);
  // The published fees are for personal shipments.
  if (!rules.length || purpose === "resale") return missing("clearance", "carrier_unknown");
  const freightUsd = convert({ amount: freight, currency: "ILS" }, "USD", rates);
  if (s.goodsUsd === null || freightUsd === null) return missing("clearance", "no_rate");
  const base = { goods: s.goodsUsd, cif: cents(s.goodsUsd + freightUsd)! };
  const applies = (r: ImportRule, worth: number): boolean => worth > r.over_usd! && worth <= (r.up_to_usd ?? Infinity);
  const due = rules.filter((r) => applies(r, base[r.measured_on]));
  let part = due.length ? merge("clearance", due.map((r) => priced("clearance", r.fee!, 1, rates, [source(r)]))) : known("clearance", 0, [source(rules[0]!)]);
  // The guide does not say whether its fees by full value also apply to goods that are free of tax.
  if (due.length && s.goodsUsd <= ruleOf("vat_exempt").up_to_usd! && part.status === "known") part = { ...part, status: "assumed", reasons: ["fee_unclear"] };
  // The guide names both the goods and their full value for its steps, so where the two differ the step is an assumption.
  if (part.status === "known" && rules.some((r) => r.unclear && applies(r, base.goods) !== applies(r, base.cif))) part = { ...part, status: "assumed", reasons: ["tier_unclear"] };
  // More freight could still move it past the next threshold.
  const next = rules.some((r) => r.measured_on === "cif" && base.cif <= r.over_usd!);
  return !cifKnown && next ? { ...part, status: "missing", reasons: [...part.reasons, "base_incomplete"] } : part;
}

// ---------- A whole route ----------

/** Shares the user's own amount between shipments by the value of their goods, because taxes are worked out for each. */
function divide(shipments: Shipment[], field: "salesTax" | "domestic" | "transit" | "international" | "insurance" | "forwarding" | "consolidation", part: Bare): void {
  const goods = sum(shipments.map((s) => s.goods));
  for (const s of shipments) s[field] = { ...part, ils: part.ils === null ? null : goods ? (part.ils * s.goods) / goods : part.ils / shipments.length };
}

/** What VAT is counted on comes first. */
const FIELDS = [["sales_tax", "salesTax"], ["domestic_shipping", "domestic"], ["transit_import", "transit"], ["international_shipping", "international"], ["insurance", "insurance"], ["forwarding", "forwarding"], ["consolidation", "consolidation"]] as const;

function warningsFor(route: Route, purchases: Purchase[], shipments: Shipment[], options: RouteOptions, parts: CostPart[], book: Book): Warning[] {
  const reach = route.kind === "direct"
    ? purchases.map((p) => {
        const status = book.shop(p.supplier ?? "")?.israel;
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
function routeCost(purchases: Purchase[], route: Route, asked: RouteOptions, book: Book, rates: Rates | null): RouteCost | null {
  // A forwarder that clears its own parcels publishes its own fees.
  const options = route.kind !== "direct" && clearedBy(route.forwarder.id) ? { ...asked, carrier: route.forwarder.id } : asked;
  const groups = route.kind === "consolidated" ? [purchases] : purchases.map((p) => [p]);
  const shipments = groups.map((group) => shipment(group, route, options, book, rates));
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
  const split = shipments.length > 1 && FIELDS.slice(0, 5).some(([key]) => parts.get(key)!.original);
  for (const key of ["payment_fee", "conversion_fee", "duty", "vat", "clearance"] as const) {
    const pieces = charges.flatMap((c) => c.filter((p) => p.key === key));
    const guess = split && (key === "vat" || key === "duty") && pieces.some((p) => p.ils) ? [assumed(key, 0, "shared_by_value")] : [];
    parts.set(key, settle(merge(key, [...pieces, ...guess])));
  }

  const all = COST_PARTS.map((key) => parts.get(key)!);
  const total = sum(all.map((p) => p.ils ?? 0));
  const lines = purchases.flatMap((p) => p.lines);
  const boxes = boxCount(lines, book);
  const products = unique(lines.map((l) => l.product));
  const product = products.length === 1 ? book.product(products[0] ?? "") : undefined;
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
    warnings: warningsFor(route, purchases, shipments, options, all, book),
  };
}

function boxCount(lines: PurchaseLine[], book: Book): number | null {
  let boxes = 0;
  for (const { product, unit, quantity } of lines) {
    const found = book.product(product ?? "");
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
function compareRoutes(purchases: Purchase[], routes: Route[], options: RouteOptions, book: Book, rates: Rates | null): Comparison | null {
  const found = routes.map((route) => routeCost(purchases, route, options, book, rates));
  if (!found.every((r) => r !== null)) return null;
  const complete = found.filter((r) => r.complete && !r.warnings.includes("israel_no"));
  return { routes: found, cheapest: complete.toSorted((a, b) => a.total - b.total)[0] ?? null };
}

/** What a sum leaves out. A tax that is too low only because of another missing part is not named again. */
export const gapsIn = (parts: CostPart[]): CostPart[] => parts.filter((p) => p.status === "missing" && !p.reasons.includes("base_incomplete"));

/** The sums, for one set of stores and products. */
export const ways = (book: Book) => ({
  routeCost: (purchases: Purchase[], route: Route, options: RouteOptions, rates: Rates | null): RouteCost | null => routeCost(purchases, route, options, book, rates),
  compareRoutes: (purchases: Purchase[], routes: Route[], options: RouteOptions, rates: Rates | null): Comparison | null => compareRoutes(purchases, routes, options, book, rates),
});

/** The plans and warehouses a forwarder's fees depend on, for the user to choose from. */
export const plansOf = (f: ForwarderChoice): string[] => unique((f.tariff ?? []).flatMap((fee) => fee.plan ?? []));
export const warehousesOf = (f: ForwarderChoice): string[] => unique([...(f.tariff ?? []).flatMap((fee) => fee.warehouse ?? []), ...(f.postage ?? []).map((p) => p.warehouse)]);
