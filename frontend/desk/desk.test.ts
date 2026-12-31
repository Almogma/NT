import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { products, supplierById, suppliers, type Offer, type Supplier } from "../src/data";
import type { Rates } from "../src/money";
import { balance } from "../src/mine";
import { alerts, baselineOf, confirmedUnits, exposure, money, overpaid, owedBack, progress, purchases, ratio, stillDue, timeline, unscheduled } from "./calc";
import { LIMITS, newOrder, NO_PLAN, type Order, type SavedScenario } from "./model";
import { doubts, earlier, fingerprint, fromClaude, fromTable, fromText, priceOf, problems, productOf, toCurrency, toDate, tidy, toLanguage, toNumber, toOrder, unitOf } from "./quotes";
import { important, inOrder, readiness } from "./ready";
import { blankScenario, fill, lineFrom, otherWays, outcome, reroute } from "./scenario";
import { fromCsv, fromMail, fromXlsx, toXlsx, unzip, zip } from "./sheets";
import { find, forSite, joinCollection, joinNote, readCollections, relation, storesFor, type Collection, type Shelf } from "./shelf";
import { checkBackup, Clash, dealsIn, joinSettings, lock, merge, siteFile, split, unlock, Vault, type Data, type Db, type Row } from "./vault";

const rates: Rates = { ilsPer: { ILS: 1, USD: 4, EUR: 5, JPY: 0.025 }, date: "2026-12-24", source: "test" };
// Packaging is set here, so that research cannot change what the sums should be.
const nt = products.find((p) => p.id === "nt-01-en")!;
const units = nt.units;
beforeEach(() => {
  nt.units = [
    { kind: "booster_box", contains: "booster_pack", quantity: 24, status: "corroborated", sources: [] },
    { kind: "booster_case", contains: "booster_box", quantity: 12, status: "corroborated", sources: [] },
  ];
});
afterEach(() => {
  nt.units = units;
  vi.useRealTimers();
});
const shop = suppliers.find((s) => s.country === "ES")!;
const other = suppliers.find((s) => s.country === "JP")!;
const order = (over: Partial<Order>): Order => newOrder({ supplier: shop.id, supplierName: shop.name, product: "nt-01-en", unit: "booster_box", currency: "USD", ...over });

describe("targets", () => {
  const target = { id: "t", product: "nt-01-en", unit: "booster_case", quantity: 10 };
  it("counts boxes toward a target in cases", () => {
    expect(ratio("nt-01-en", "booster_box", "booster_case")).toEqual({ times: 1 / 12, sure: true });
    const p = progress(target, [
      order({ stage: "allocation_requested", quantity: 24 }),
      order({ unit: "booster_case", stage: "fully_paid", quantity: 4, allocated: 3 }),
      order({ unit: "booster_case", stage: "contacted", quantity: 50 }),
      order({ unit: "booster_case", stage: "fully_paid", quantity: 50, cancelled: true }),
    ]);
    expect([p.requested, p.confirmed, p.bought, p.received, p.missing]).toEqual([6, 3, 3, 0, 7]);
  });
  it("does not guess the size of a case nobody described", () => {
    nt.units = [];
    const p = progress(target, [order({ stage: "deposit_paid", quantity: 24 })]);
    expect(p.requested).toBe(0);
    expect(p.uncounted).toHaveLength(1);
  });
  it("does not take a paid order as a confirmed allocation when the supplier's own allocation is open", () => {
    expect(confirmedUnits(order({ stage: "deposit_paid", quantity: 5, allocation: "depends" }))).toBe(0);
    expect(confirmedUnits(order({ stage: "deposit_paid", quantity: 5, allocation: "retailer_confirmed" }))).toBe(5);
    expect(confirmedUnits(order({ stage: "shipped", quantity: 5, allocation: "depends" }))).toBe(5);
  });
});

describe("money", () => {
  const paid = order({ stage: "deposit_paid", quantity: 10, unitPrice: 100, deposit: 200, payments: [{ id: "a", due: "2027-02-10", amount: 300, paid: false }] });
  it("keeps talks apart from commitments and names what is unknown", () => {
    const b = money([paid, order({ stage: "negotiating", quantity: 10, unitPrice: 50 }), order({ stage: "allocation_confirmed", quantity: 1, unitPrice: null })], [{ id: "i", supplier: null, supplierName: "X", due: "2027-03-01", amount: 100, currency: "EUR", paid: false }], { ...NO_PLAN, budget: { amount: 10_000, currency: "ILS" } }, rates);
    expect(b.orders).toEqual({ known: 4000, unknown: 1 });
    expect(b.possible.known).toBe(2000);
    expect([b.paid.known, b.deposits.known, b.due.known, b.planned.known]).toEqual([800, 800, 3200, 500]);
    expect(b.shipping).toEqual({ known: 0, unknown: 2 });
    expect(b.left).toBe(5500);
  });
  it("never adds a currency without a rate as zero", () => {
    expect(money([order({ ...paid, currency: "HKD" })], [], NO_PLAN, rates).orders).toEqual({ known: 0, unknown: 1 });
    expect(money([paid], [], NO_PLAN, null).orders.unknown).toBe(1);
  });
  it("lays the payments out by month, empty months too", () => {
    const months = timeline([paid], [], "2026-12-24", "2027-06-25", rates);
    expect(months.map((m) => m.month)).toEqual(["2026-12", "2027-01", "2027-02", "2027-03", "2027-04", "2027-05", "2027-06"]);
    expect(months[2]!.open.known).toBe(1200);
    expect(unscheduled(paid)).toBe(500);
  });
});

describe("exposure", () => {
  const a = order({ stage: "deposit_paid", quantity: 10, unitPrice: 100, deposit: 750, refundable: false });
  const b = order({ supplier: other.id, supplierName: other.name, stage: "fully_paid", quantity: 1, unitPrice: 250, paid: 250, allocation: "physical" });
  it("adds up what each supplier holds", () => {
    const [first, second] = exposure([a, b, order({ stage: "delivered", quantity: 9, unitPrice: 9, paid: 81 }), order({ stage: "negotiating", quantity: 9, unitPrice: 9 })], rates);
    expect([first!.name, first!.atRisk.known, first!.due.known, first!.nonRefundable.known, first!.share, first!.prepaid]).toEqual([shop.name, 3000, 1000, 3000, 75, 0]);
    expect([second!.refundUnknown.known, second!.nonRefundable.known, second!.share, second!.prepaid, second!.soft]).toEqual([1000, 0, 25, 1, 0]);
    expect(exposure([a, b], rates, "country").map((e) => e.key)).toEqual(["ES", "JP"]);
  });
  const scores = () => ({ score: 70, risks: [] });
  const kinds = (o: Order[], s: Parameters<typeof alerts>[2] = scores) => alerts(o, LIMITS, s, rates, "2027-01-10").map((x) => x.kind);
  it("is quiet when nothing changed", () => {
    const calm = [a, order({ ...b, id: "b2", unitPrice: 750, paid: 750 })].map((o) => ({ ...o, baseline: baselineOf(o.supplier!, scores, "2026-12-24") }));
    expect(alerts(calm, { ...LIMITS, share: 60 }, scores, rates, "2027-01-10")).toEqual([]);
  });
  it("points at a falling score, a changed policy and a new risk, with before and now", () => {
    const o = { ...a, baseline: { ...baselineOf(shop.id, scores, "2026-12-24")!, terms: { refund: [{ text: "Deposits are refunded", url: "https://shop.example/a" }] } } };
    const found = alerts([o], { ...LIMITS, share: 101 }, () => ({ score: 55, risks: [{ text: "Orders were cancelled" }] }), rates, "2027-01-10");
    expect(found.map((x) => x.kind)).toEqual(expect.arrayContaining(["score_drop", "new_risk", "policy_changed"]));
    expect(found.find((x) => x.kind === "policy_changed" && x.facts.topic === "refund")!.before[0]!.text).toBe("Deposits are refunded");
    expect(new Set(found.map((x) => x.id)).size).toBe(found.length);
  });
  it("does not call a score that became unknown a drop", () => {
    expect(kinds([{ ...a, baseline: baselineOf(shop.id, scores, "2026-12-24") }], () => ({ score: null, risks: [] }))).not.toContain("score_drop");
  });
  it("tells of late goods, short allocations, missed promises and payments", () => {
    const o = order({ ...a, quantity: 10, allocated: 6, arrivesOn: "2027-01-01", payments: [{ id: "p", due: "2027-01-05", amount: 5, paid: false }, { id: "q", due: "2027-01-05", amount: 5, paid: true }] });
    expect(kinds([o])).toEqual(expect.arrayContaining(["late", "short", "payment_overdue", "share_supplier"]));
    expect(kinds([o]).filter((k) => k === "payment_overdue")).toHaveLength(1);
    expect(kinds([order({ stage: "allocation_requested", confirmBy: "2027-01-02", quantity: 1 })])).toEqual(["confirm_missed"]);
    expect(kinds([order({ stage: "ordered", quantity: 10, allocated: 6, arrivesOn: "2027-01-05", cancelled: true })])).toEqual([]);
  });
  it("keeps the money of a cancelled order in sight until it came back", () => {
    const o = order({ stage: "deposit_paid", quantity: 10, unitPrice: 100, deposit: 500, cancelled: true });
    const plan = { ...NO_PLAN, budget: { amount: 10_000, currency: "ILS" } };
    expect(money([o], [], plan, rates)).toMatchObject({ paid: { known: 2000 }, refund: { known: 2000 }, orders: { known: 0 }, left: 8000 });
    expect(exposure([o], rates)[0]).toMatchObject({ atRisk: { known: 2000 }, refund: { known: 2000 }, open: 0, units: [], due: { known: 0 } });
    expect(kinds([o])).toContain("refund_due");
    const back = { ...o, refunded: 500 };
    expect([money([back], [], plan, rates).left, exposure([back], rates), kinds([back])]).toEqual([10_000, [], []]);
    expect(exposure([{ ...o, refunded: 200, shippingPaid: true, shipping: { amount: 20, currency: "EUR" } }], rates)[0]!.atRisk.known).toBe(1300);
  });
  it("keeps the part of a delivery that did not arrive at risk", () => {
    const o = order({ stage: "delivered", quantity: 10, unitPrice: 100, paid: 1000, received: 6 });
    expect(exposure([o], rates)[0]).toMatchObject({ atRisk: { known: 1600 }, units: [{ quantity: 4 }] });
    expect(kinds([o])).toContain("undelivered");
    expect(exposure([{ ...o, received: 10 }, { ...o, received: null }], rates)).toEqual([]);
    expect(exposure([{ ...o, stage: "shipped" }], rates)[0]!.atRisk.known).toBe(1600);
    expect(exposure([{ ...o, unitPrice: null }], rates)[0]!.atRisk.known).toBe(1600);
  });
  it("says that what is left is a maximum while an amount is not known", () => {
    const plan = { ...NO_PLAN, budget: { amount: 10_000, currency: "ILS" } };
    const known = order({ stage: "ordered", quantity: 1, unitPrice: 100, shipping: { amount: 10, currency: "EUR" } });
    expect(money([known], [], plan, rates)).toMatchObject({ left: 9550, leftOpen: false });
    for (const o of [{ ...known, unitPrice: null }, { ...known, shipping: null }, { ...known, currency: "PLN" }]) expect(money([o], [], plan, rates).leftOpen).toBe(true);
  });
});

describe("a refund", () => {
  const plan = { ...NO_PLAN, budget: { amount: 10_000, currency: "ILS" } };
  const kinds = (o: Order) => alerts([o], { ...LIMITS, share: 101 }, () => ({ score: null, risks: [] }), rates, "2027-01-10").map((x) => x.kind);
  const cut = order({ stage: "fully_paid", quantity: 10, allocated: 6, unitPrice: 100, paid: 1000 });
  it("is due when more was paid than the allocation comes to, before the delivery and after it", () => {
    expect(money([cut], [], plan, rates)).toMatchObject({ orders: { known: 2400 }, refund: { known: 1600 }, due: { known: 0 }, left: 6000 });
    expect(exposure([cut], rates)[0]).toMatchObject({ atRisk: { known: 4000 }, refund: { known: 1600 }, refundUnknown: { known: 2400 } });
    expect(kinds(cut)).toContain("overpaid");
    const here = { ...cut, stage: "delivered" as const, received: 6 };
    expect(exposure([here], rates)[0]).toMatchObject({ atRisk: { known: 1600 }, refund: { known: 1600 }, open: 0, units: [] });
    expect([kinds(here), money([here], [], plan, rates).left]).toEqual([["overpaid"], 6000]);
    for (const o of [{ ...cut, refunded: 400 }, { ...cut, shipping: { amount: 400, currency: "USD" } }, { ...cut, unitPrice: null }]) expect([kinds(o).includes("overpaid"), overpaid(o)]).toEqual([false, null]);
  });
  it("that the store gave as goodwill makes the order cost less, and one that was owed leaves it to be paid", () => {
    const o = order({ stage: "fully_paid", quantity: 10, unitPrice: 100, paid: 1000, refunded: 100 });
    const gift = { ...o, refundFor: "goodwill" as const };
    expect([o, { ...o, refundFor: "owed" as const }, gift].map((x) => stillDue(x))).toEqual([100, 100, 0]);
    expect(balance(gift)).toEqual({ total: 900, paid: 900, due: 0 });
    expect([money([gift], [], plan, rates).left, overpaid(gift), exposure([gift], rates)[0]!.atRisk.known]).toEqual([6400, null, 3600]);
    expect(exposure([{ ...gift, received: 10 }], rates)[0]!.atRisk.known).toBe(0);
  });
  it("leaves nothing to pay on a cancelled order", () => {
    const gone = order({ stage: "deposit_paid", quantity: 10, unitPrice: 100, deposit: 500, cancelled: true });
    expect([stillDue(gone), owedBack(gone), stillDue({ ...gone, refunded: 500 }), owedBack({ ...gone, refunded: 500 })]).toEqual([0, [{ amount: 500, currency: "USD" }], 0, []]);
  });
});

describe("what leaves the page", () => {
  const show = async (records: Order[], budget = 10_000) => {
    vi.stubGlobal("__RATES__", rates);
    vi.stubGlobal("__FACTS__", "2026-12-24");
    const [{ rows }, book, { VIEWS }] = await Promise.all([import("./state"), import("./book"), import("./views")]);
    rows.orders = records.map((o) => ({ id: o.id, data: o as unknown as Data }));
    rows.settings = [{ id: "plan", data: { budget: { amount: budget, currency: "ILS" } } }];
    const text = (page: string) => page.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    return { sheets: book.workbook(), page: (name: keyof typeof VIEWS) => text(String(VIEWS[name]())) };
  };
  const known = order({ stage: "deposit_paid", quantity: 10, unitPrice: 100, deposit: 500, shipping: { amount: 0, currency: "USD" } });
  it("says in the Excel file what is not known, what is a maximum and what has to come back", async () => {
    const { sheets } = await show([known, order({ stage: "fully_paid", quantity: 1, unitPrice: 500, paid: 500, currency: "HKD" }), order({ stage: "deposit_paid", quantity: 10, unitPrice: 100, deposit: 500, cancelled: true })]);
    const [orders, , , risk, sums] = sheets;
    const column = (name: string) => orders!.rows[0]!.indexOf(name);
    expect(orders!.rows.slice(1).map((r) => [r[column("Still to pay")], r[column("To get back")], r[column("Cancelled")]])).toEqual(expect.arrayContaining([[500, "", ""], [0, "", ""], [0, "$500 USD", "Yes"]]));
    expect(sums!.rows).toEqual([["", "ILS", "Amounts not known"], ["Budget", 10_000, null], ["Committed orders", 4000, 1], ["Deposits paid", 2000, 0], ["Still to pay on orders", 2000, 1], ["Expected shipping", "Not known", 1], ["Planned payments", 0, 0], ["Paid and owed back to you", 2000, 0], ["Left of the budget, at most", 4000, 2]]);
    expect(risk!.rows[1]!.slice(1, 7)).toEqual([4000, 1, 2000, 1, 2000, 0]);
    expect((await show([known])).sheets[4]!.rows.at(-1)).toEqual(["Left of the budget", 6000, 0]);
  });
  it("shows no debt on a cancelled order, and the unknown beside a headline", async () => {
    const gone = order({ stage: "deposit_paid", quantity: 10, unitPrice: 100, deposit: 500, cancelled: true });
    const cards = (await show([gone])).page("orders");
    expect(cards).toContain("To get back $500 USD");
    expect(cards).not.toContain("Still to pay");
    const mixed = await show([known, { ...known, id: "z", currency: "PLN", payments: [{ id: "p", due: "2027-02-10", amount: 500, paid: false }] }]);
    expect(mixed.page("risk")).toMatch(/₪2,000 Not known and not in the sum: 1 /);
    expect(mixed.page("plan")).toMatch(/February 2027 Not known Not known and not in the sum: 1/);
  });
});

describe("scenarios", () => {
  const offer = (supplier: string, amount: number, over: Partial<Offer> = {}): Offer => ({ supplier, product: "nt-01-en", unit: "booster_box", price: { amount, currency: "USD" }, state: "preorder", quantity: null, max_per_customer: null, note: null, url: "https://shop.example", checked_at: "2026-12-24T00:00:00Z", status: "unverified", ...over });
  const target = { id: "t", product: "nt-01-en", unit: "booster_case", quantity: 2 };
  it("adds a whole route up, and says what it leaves out", () => {
    const s = { ...blankScenario("a", [{ ...lineFrom(offer(shop.id, 100), 24), shipping: { amount: 50, currency: "USD" }, allocation: "physical", depositPercent: 50 }]), paymentFeePercent: 0, conversionFeePercent: 0, dutyPercent: 0 };
    const o = outcome(s, rates, { budget: 90_000, left: 20_000 });
    const part = (x: typeof o, key: string) => x.parts.find((p) => p.key === key)!;
    expect([o.goods, part(o, "international_shipping").ils, o.missing, o.boxes, o.depositNow, o.firmShare]).toEqual([9600, 200, ["clearance"], 24, 4800, 100]);
    expect(o.total).toBeCloseTo(9800 * 1.18);
    expect(o.perBox).toBeCloseTo((9800 * 1.18) / 24);
    expect(o.perCase).toBeCloseTo((9800 * 1.18) / 2);
    expect(o.left).toBeCloseTo(20_000 - 9800 * 1.18);
    // The orders themselves are weighed against the whole budget. What is left excludes them already.
    expect(outcome({ ...s, own: true }, rates, { budget: 90_000, left: 20_000 }).left! - o.left!).toBeCloseTo(70_000);
    expect(outcome({ ...s, lines: [{ ...s.lines[0]!, quantity: 0 }] }, rates, { budget: null, left: null }).missing).toContain("quantity");
    const open = outcome({ ...s, dutyPercent: null, lines: [...s.lines, { ...s.lines[0]!, id: "2", price: null, shipping: null }] }, rates, { budget: null, left: null });
    expect(open.missing).toEqual(["price", "duty", "vat", "clearance"]);
    expect([open.perBox, open.depositNow]).toEqual([null, null]);
  });
  it("brings the same purchase through a forwarder, with its published fees and the gaps", () => {
    const nobody = { budget: null, left: null };
    const s = { ...blankScenario("a", [shop, other].map((x) => ({ ...lineFrom(offer(x.id, 100), 2), shipping: { amount: 25, currency: "USD" } }))), paymentFeePercent: 0, conversionFeePercent: 0, dutyPercent: 0 };
    const through = reroute(s, "planet-express");
    expect([through.combine, through.lines.map((l) => [l.route, l.shipping])]).toEqual([true, [["forwarder", null], ["forwarder", null]]]);
    const part = (x: SavedScenario, key: string) => outcome(x, rates, nobody).parts.find((p) => p.key === key)!;
    expect(part(through, "domestic_shipping").status).toBe("missing");
    expect(part(through, "international_shipping")).toMatchObject({ ils: null, status: "missing" });
    expect(part(through, "consolidation").sources.length + part(through, "forwarding").sources.length).toBeGreaterThan(0);
    // The owner's own figure for all the fees replaces the published ones, and is not added to them.
    const quoted = { ...through, onward: { amount: 60, currency: "USD" }, forwarding: { amount: 15, currency: "USD" } };
    expect([part(quoted, "international_shipping").ils, part(quoted, "forwarding").ils, part(quoted, "warehouse").ils, part(quoted, "consolidation").ils]).toEqual([240, 60, 0, 0]);
    // Two journeys, one bill.
    const mixed = { ...s, forwarder: null, lines: [s.lines[0]!, { ...s.lines[1]!, route: "forwarder" as const }] };
    expect([part(mixed, "goods").ils, part(mixed, "domestic_shipping").ils, part(mixed, "international_shipping")]).toMatchObject([1600, 100, { ils: 100, status: "missing" }]);
    expect(otherWays(s).map((x) => x.forwarder)).not.toContain(null);
    expect(otherWays(through).map((x) => x.forwarder)).toContain(null);
    expect(otherWays(through).map((x) => x.forwarder)).not.toContain("planet-express");
  });
  it("fills a target within each shop's limits and admits what is short", () => {
    const all = [offer(shop.id, 100, { max_per_customer: 6 }), offer(other.id, 120)];
    expect(fill([target], rates, 1, all).lines.map((l) => [l.supplier, l.quantity])).toEqual([[other.id, 24]]);
    expect(fill([target], rates, 2, all).lines.map((l) => [l.supplier, l.quantity])).toEqual([[shop.id, 6], [other.id, 12]]);
    expect(fill([target], rates, 2, all).short[0]!.by).toBeCloseTo(0.5);
    expect(fill([target], rates, 2, [offer(shop.id, 1, { state: "sold_out" })]).lines).toEqual([]);
  });
});

describe("reading a quote", () => {
  it.each([["1,234.50", 1234.5], ["1.234,50 €", 1234.5], ["¥9,900", 9900], ["€140", 140], ["12.5", 12.5], ["1 600", 1600], ["0,125", 0.125], ["about", null], ["1.234.567", 1234567]])("reads %s", (text, n) => expect(toNumber(text)).toBe(n));
  it("asks instead of guessing", () => {
    expect(toCurrency("$140")).toBeNull();
    expect(toCurrency("US$140")).toBe("USD");
    expect(toLanguage("English and Japanese")).toBeNull();
    expect([toDate("03/04/2027"), toDate("25/06/2027"), toDate("2027-02-30"), toDate("5 March 2027"), toDate("March 5, 2027")]).toEqual([null, "2027-06-25", null, "2027-03-05", "2027-03-05"]);
    expect(tidy("quantity", "-4")).toBeNull();
  });
  const mail = `Hello,
NT-01 English
€140 per box, €1,600 per case, 10 cases available
30% deposit: €480 per case
Shipping to Israel €90
Valid until 15 January 2027`;
  it("reads prices from a message, and does not take the deposit for one", () => {
    const [line, ...more] = fromText(mail);
    expect(more).toEqual([]);
    expect(Object.fromEntries(Object.entries(line!).map(([k, v]) => [k, v!.value]))).toMatchObject({ code: "NT-01", language: "en", boxPrice: "140", casePrice: "1600", currency: "EUR", expires: "2027-01-15" });
    expect(productOf(line!)).toBe("nt-01-en");
  });
  it("reads a price list", () => {
    const lines = fromTable(fromCsv('Price list;;;\nItem;Edition;Packaging;Price;Qty\nNT-01 booster;English;Case;"1.600,00 €";4\nNT-01 booster;Japanese;Box;12.000 ¥;\nTotal;;;;\n'));
    expect(lines.map((l) => [productOf(l), l.unit?.value, priceOf(l), l.currency?.value, l.quantity?.value])).toEqual([["nt-01-en", "case", 1600, "EUR", "4"], ["nt-01-ja", "box", 12000, "JPY", undefined]]);
  });
  it("knows a product by its name, and says what does not fit", () => {
    const read = (product: string, language?: string) => ({ product: { value: product, said: "", found: true }, ...(language && { language: { value: language, said: "", found: true } }) });
    expect(productOf(read("Naruto Card Game Booster Pack ENTER: Naruto Uzumaki", "en"))).toBe("nt-01-en");
    expect(productOf(read("Naruto Card Game Booster Pack ENTER: Naruto Uzumaki"))).toBeNull();
    expect(productOf(read("One Piece Card Game OP-01 booster box", "en"))).toBeNull();
    expect(doubts(read("Pokémon TCG elite trainer box", "en")).map((f) => f.id)).toEqual(["not_this_game"]);
    expect(doubts(read("Naruto Kayou booster box", "en")).map((f) => f.id)).toEqual(["other_game"]);
    expect(doubts(read("NT-01 booster", "en"))).toEqual([]);
  });
  it("marks what Claude says that the message does not", () => {
    const [line] = fromClaude({ lines: [{ casePrice: { value: 1600, said: "€1,600 per case" }, quantity: { value: "99", said: "99 cases ready" }, currency: { value: "XYZ", said: "x" }, evil: { value: "1", said: "" } }] }, mail);
    expect(line).toEqual({ casePrice: { value: "1600", said: "€1,600 per case", found: true }, quantity: { value: "99", said: "99 cases ready", found: false } });
    expect(fromClaude("no", mail)).toEqual([]);
  });
  it("becomes an order only when complete, and is no commitment", () => {
    const [line] = fromText(mail);
    expect(problems(line!, productOf(line!))).toEqual(["supplier"]);
    const full = { ...line!, unit: { value: "case", said: "", found: true }, supplier: { value: shop.name, said: "", found: true } };
    const o = toOrder({ id: "q", at: "" }, full, "nt-01-en", "note");
    expect([o.supplier, o.unit, o.unitPrice, o.currency, o.stage, o.quantity, o.quote]).toEqual([shop.id, "booster_case", 1600, "EUR", "negotiating", null, "q"]);
    expect(unitOf("st-02-ja", "box")).toBeNull();
    expect(earlier(full, [{ id: "1", at: "2026-12-01", lines: [{ ...full, casePrice: { value: "1500", said: "", found: true } }] } as never])?.price).toBe(1500);
  });
  it("knows the same message again", async () => expect(await fingerprint(mail)).toBe(await fingerprint(mail.replaceAll("\n", "\r\n  "))));
});

describe("files", () => {
  it("writes an Excel file it can read back", async () => {
    const rows = [["שם", "Price"], ["=1+1 <&>\"", 12.5], [null, "ש\"ח"]];
    const bytes = toXlsx([{ name: "a/b", rows }, { name: "", rows: [["x"]] }], true);
    expect(await fromXlsx(bytes)).toEqual([["שם", "Price"], ["=1+1 <&>\"", "12.5"], ["", "ש\"ח"], ["x"]]);
    expect(await (await unzip(bytes)).get("xl/worksheets/sheet1.xml")!()).not.toContain("<f>");
    await expect(unzip(new Uint8Array(30))).rejects.toThrow();
    expect(await (await unzip(zip([["_chat.txt", "שלום"]]))).get("_chat.txt")!()).toBe("שלום");
  });
  it("reads a saved mail", () => {
    const b64 = (x: string) => btoa(String.fromCharCode(...new TextEncoder().encode(x)));
    const body = b64("<p>מחיר&nbsp;140</p><script>x()</script>");
    const mail = fromMail(new TextEncoder().encode(`From: =?utf-8?B?${b64("חנות")}?= <a@shop.example>\r\nSubject: =?utf-8?Q?Caf=C3=A9_offer?=\r\nContent-Type: multipart/mixed; boundary="b"\r\n\r\n--b\r\nContent-Type: text/html; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${body}\r\n--b\r\nContent-Type: application/pdf\r\n\r\nxxx\r\n--b--\r\n`));
    expect(mail).toMatchObject({ from: "חנות <a@shop.example>", subject: "Café offer", text: "מחיר 140" });
  });
});

/** A database in memory, with the refusals of the real one. */
function memory() {
  const docs = new Map<string, Data>();
  const db: Db = {
    doc: (path) => ({
      get: async () => ({ exists: docs.has(path), data: () => docs.get(path) }),
      set: async (d) => {
        if (new TextEncoder().encode(JSON.stringify(d)).length > 262_144) throw new Error("too large");
        docs.set(path, structuredClone(d));
      },
      delete: async () => void docs.delete(path),
    }),
    collection: (name) => ({ onSnapshot: () => () => undefined, get: async () => ({ docs: [...docs].filter(([p]) => p.startsWith(`${name}/`)).map(([p, d]) => ({ id: p.slice(name.length + 1), data: () => d })) }) }),
  };
  return { docs, vault: new Vault(db) };
}

describe("the vault", () => {
  it("joins changes from two devices, and asks when both changed the same field", async () => {
    const { vault, docs } = memory();
    const base = await vault.save("orders", "a", { price: 1, note: "x" }, null);
    await vault.save("orders", "a", { ...base, note: "phone" }, base);
    const joined = await vault.save("orders", "a", { ...base, price: 2 }, base);
    expect(joined).toMatchObject({ price: 2, note: "phone", rev: 3 });
    const clash = await vault.save("orders", "a", { ...base, note: "computer" }, base).catch((e: unknown) => e);
    expect(clash).toBeInstanceOf(Clash);
    expect((clash as Clash).fields).toEqual(["note"]);
    expect(docs.get("orders/a")).toMatchObject({ note: "phone" });
    await vault.remove("orders", "a");
    await expect(vault.save("orders", "a", { price: 3 }, joined)).rejects.toBeInstanceOf(Clash);
  });
  it("keeps both of two saves made at the same moment", async () => {
    const { vault, docs } = memory();
    const base = await vault.save("orders", "a", { a: 1, b: 1 }, null);
    await Promise.all([vault.save("orders", "a", { ...base, a: 2 }, base), vault.save("orders", "a", { ...base, b: 2 }, base)]);
    expect(docs.get("orders/a")).toMatchObject({ a: 2, b: 2 });
  });
  it("keeps every version it replaces", async () => {
    const { vault, docs } = memory();
    const base = await vault.save("orders", "a", { a: 1 }, null);
    await vault.save("orders", "a", { ...base, a: 2 }, base);
    await vault.remove("orders", "a");
    expect([...docs].filter(([p]) => p.startsWith("history/")).map(([, d]) => (d.before as Data | null)?.a)).toEqual([undefined, 1, 2]);
  });
  it("merges a removed field", () => expect(merge({ a: 1, b: 1 }, { b: 1 }, { a: 1, b: 2 })).toEqual({ merged: { b: 2 }, clashes: [] }));
  it("backs up, restores and wipes", async () => {
    const { vault, docs } = memory();
    await vault.save("orders", "a", { ...order({}), contact: "שלום\"\\".repeat(15_000) }, null);
    await vault.save("targets", "t", { product: "nt-01-en", unit: "booster_case", quantity: 3 }, null);
    expect(await vault.daily("2026-12-24", [])).toBe(true);
    expect(await vault.daily("2026-12-24", ["2026-12-24_000"])).toBe(false);
    await vault.remove("orders", "a");
    await vault.save("orders", "later", { ...order({}) }, null);
    const backup = await vault.readBackup("2026-12-24");
    expect(await vault.restore(backup)).toBe(1);
    expect([...docs.keys()].filter((k) => k.startsWith("orders/")).toSorted()).toEqual(["orders/a", "orders/later"]);
    expect(await vault.restore(backup, true)).toBe(1);
    expect(docs.has("orders/later")).toBe(false);
    docs.delete("backups/2026-12-24_001");
    await expect(vault.readBackup("2026-12-24")).rejects.toThrow();
    await vault.wipe();
    expect(docs.size).toBe(0);
  });
  it("keeps stores' replies in the backup, and never overwrites or deletes them", async () => {
    const { vault, docs } = memory();
    docs.set("replies/shop", { store: "shop", at: null, text: null });
    docs.set("replies/gone", { store: "gone", at: "2026-12-23", text: "yes" });
    const backup = checkBackup(JSON.parse(JSON.stringify(await vault.everything())));
    docs.set("replies/shop", { store: "shop", at: "2026-12-24", text: "we do" });
    docs.delete("replies/gone");
    expect(await vault.restore(backup, true)).toBe(1);
    expect(docs.get("replies/shop")).toMatchObject({ text: "we do" });
    expect(docs.get("replies/gone")).toEqual({ store: "gone", at: "2026-12-23", text: "yes" });
    await vault.wipe();
    expect([...docs.keys()].toSorted()).toEqual(["replies/gone", "replies/shop"]);
  });
  it("refuses a backup that is not one", () => {
    expect(() => checkBackup({ app: "nt-private-desk", version: 1, data: { orders: { "../accounts/x": {} } } })).toThrow();
    expect(() => checkBackup({ app: "other" })).toThrow();
    expect(() => checkBackup(null)).toThrow();
  });
  it("refuses a backup with a damaged record, and says which", () => {
    const file = (kind: string, data: object) => ({ app: "nt-private-desk", version: 1, exported_at: "", data: { [kind]: { good: kind === "orders" ? order({}) : data, bad: data } } });
    const { payments: _, log: __, createdAt: ___, ...early } = order({ payments: [] });
    expect(() => checkBackup(file("orders", early))).not.toThrow();
    for (const over of [{ payments: "x" }, { createdAt: 5 }, { currency: "shekel" }, { stage: "zzz" }, { quantity: "10" }, { shipping: 5 }, { log: [null] }]) expect(() => checkBackup(file("orders", { ...order({}), ...over })), JSON.stringify(over)).toThrow("Damaged: orders/bad");
    expect(() => checkBackup(file("scenarios", { name: "a", lines: 5 }))).toThrow(/scenarios/);
    expect(() => checkBackup(file("targets", { product: "nt-01-en", unit: "booster_box" }))).toThrow(/targets/);
    expect(() => checkBackup({ ...file("orders", order({})), data: { settings: { plan: { budget: 5 }, limits: { share: 50 }, "site.notes": { value: { a: 5 } }, wallet: { paypal: "yes" } } } })).toThrow("Damaged: settings/plan, settings/site.notes");
  });
  it("drops old days but keeps the first of each month", () => {
    const ids = Array.from({ length: 28 }, (_, i) => [`2026-11-${String(i + 1).padStart(2, "0")}_000`, `2026-12-${String(i + 1).padStart(2, "0")}_000`]).flat();
    const kept = ids.filter((id) => !Vault.old(ids).includes(id)).toSorted();
    expect([kept[0], kept[1], kept.length]).toEqual(["2026-11-01_000", "2026-12-01_000", 23]);
  });
  it("cuts without losing a letter", () => expect(split("אב\"ג😀".repeat(9), 10).join("")).toBe("אב\"ג😀".repeat(9)));
  it("locks a file with a password", async () => {
    const file = JSON.parse(await lock("סוד", "right"));
    expect(JSON.stringify(file)).not.toContain("סוד");
    expect(await unlock(file, "right")).toBe("סוד");
    await expect(unlock(file, "wrong")).rejects.toThrow();
  });
  it("takes the deals of every game, and gives each game its own back", () => {
    const { deals, rest } = dealsIn({ deals: [{ id: "a" }], "one-piece.deals": [{ id: "b" }], "one-piece.lists": [], "x.deals": "no" });
    expect([deals.map((d) => d.id), Object.keys(rest)]).toEqual([["a", "b"], ["one-piece.lists"]]);
    const file = JSON.parse(siteFile({ language: "he" }, [{ product: "n" }, { product: "o" }], (id) => (id === "o" ? "one-piece" : "naruto")));
    expect(file.data).toEqual({ language: "he", deals: [{ product: "n" }], "one-piece.deals": [{ product: "o" }] });
  });
  it("joins the settings of two browsers", () => {
    const old = { exported_at: "2026-12-20", data: { bookmarks: ["a"], language: "he", notes: { x: "1", y: "old" }, lists: [{ id: "1", n: 1 }], only: 1 } };
    const next = { exported_at: "2026-12-24", data: { bookmarks: ["b"], language: "en", notes: { y: "new" }, lists: [{ id: "1", n: 2 }, { id: "2" }] } };
    const both = { bookmarks: ["a", "b"], language: "en", notes: { x: "1", y: "new" }, lists: [{ id: "1", n: 2 }, { id: "2" }], only: 1 };
    expect(joinSettings(old, next).data).toEqual(both);
    expect(joinSettings(next, old).data).toEqual({ ...both, bookmarks: ["a", "b"] });
  });
});

describe("one purchase of several things", () => {
  const part = (over: Partial<Order>) => order({ stage: "fully_paid", number: "7", quantity: 1, currency: "ILS", disputeBy: "2027-01-10", ...over });
  const all = [part({ unitPrice: 500, paid: 500, shipping: { amount: 140, currency: "ILS" }, shippingPaid: true }), part({ unitPrice: 70, paid: 70 }), part({ number: "", unitPrice: 5 })];
  it("groups by store and number, and counts paid shipping as money at risk", () => {
    expect(purchases(all).map((g) => g.length)).toEqual([2, 1]);
    expect(exposure(all.slice(0, 2), rates)[0]!.atRisk.known).toBe(710);
  });
  it("warns once before the dispute window closes, and not after", () => {
    const n = (day: string) => alerts(all.slice(0, 2), LIMITS, () => ({ score: 1, risks: [] }), rates, day).filter((a) => a.kind === "dispute").length;
    expect([n("2026-12-01"), n("2026-12-20"), n("2027-01-10"), n("2027-01-11")]).toEqual([0, 1, 1, 0]);
  });
});
describe("the owner's supplier lists", () => {
  const scores = () => ({ score: 80, risks: [] });
  const set = (over: Partial<Collection> = {}): Collection => ({ id: "c1", name: "Japan", stores: ["a", "b"], createdAt: "2026-12-01", changedAt: "2026-12-10", deleted: false, ...over });
  it("keeps the later change of a collection, and a deleted one stays deleted", () => {
    const [file] = readCollections([{ id: "c1", name: "Japan", stores: ["a", "a", "<b>"], createdAt: "2026-12-01", updatedAt: "2026-12-11" }]);
    expect(joinCollection(set(), file!).stores).toEqual(["a"]);
    expect(joinCollection(set({ changedAt: "2026-12-12" }), file!).stores).toEqual(["a", "b"]);
    expect(joinCollection(set({ deleted: true, stores: [], changedAt: "2026-12-12" }), file!).deleted).toBe(true);
    const [gone] = readCollections([{ id: "c1", name: "", stores: [], updatedAt: "2026-12-13", deleted: true }]);
    expect(joinCollection(set(), gone!).deleted).toBe(true);
  });
  it("only adds stores when the file does not say when it changed", () => {
    const [file] = readCollections([{ id: "c1", name: "Old name", stores: ["c"], createdAt: "2026-12-01" }]);
    expect(joinCollection(set(), file!)).toMatchObject({ name: "Japan", stores: ["a", "b", "c"] });
    expect(joinCollection(set({ deleted: true, stores: [] }), file!).deleted).toBe(true);
  });
  it("reads only what looks like a collection, and writes it back in the site's shape", () => {
    expect(readCollections([null, 1, { id: "../x", name: "n" }, { id: "ok" }, { id: "ok2", name: " " }])).toEqual([]);
    expect(readCollections("no")).toEqual([]);
    const all = [set(), set({ id: "c2", deleted: true })];
    expect(forSite(all)).toEqual([{ id: "c1", name: "Japan", stores: ["a", "b"], createdAt: "2026-12-01", updatedAt: "2026-12-10" }, { id: "c2", name: "", stores: [], createdAt: "2026-12-01", updatedAt: "2026-12-10", deleted: true }]);
    expect(readCollections(forSite(all))[0]).toEqual(all[0]);
  });
  it("loses no note, and brings the same wording only once", () => {
    const first = joinNote(null, "call", "2026-12-10");
    expect(joinNote(first, "call", "2026-12-11")).toBe(first);
    expect(joinNote(first, "call on Monday", "2026-12-11").text).toBe("call on Monday");
    const edited = { ...first, text: "sent a mail" };
    expect(joinNote(edited, "call", "2026-12-12")).toBe(edited);
    expect(joinNote(edited, "ask about cases", "2026-12-12").text).toBe("sent a mail\n\nask about cases");
    const erased = { ...first, text: "" };
    expect(joinNote(erased, "call", "2026-12-12").text).toBe("");
    expect(joinNote(joinNote(first, "newer", "2026-12-11"), "older", "2026-12-01").text).toContain("newer");
  });
  it("says what the owner has with a store", () => {
    const rows = (status: string) => [{ id: shop.id, data: { status } }];
    const r = relation(shop.id, [order({ stage: "deposit_paid" }), order({ stage: "negotiating" }), order({ stage: "discovered" }), order({ stage: "fully_paid", cancelled: true })], rows("expired"), [{ id: shop.id, data: { ships_to_israel: true } }]);
    expect(r).toMatchObject({ bought: 1, talking: 1, hasAccount: true, account: "expired", answered: true });
    expect(relation(shop.id, [], rows("available"), [])).toMatchObject({ hasAccount: false, answered: null });
    expect(relation(shop.id, [], rows("anything"), []).account).toBeNull();
  });
  it("filters by the owner's own marks, and fills an idea without risky or hidden stores", () => {
    const shelf: Shelf = { collections: [set({ stores: [shop.id] })], notes: new Map([[other.id, { text: "very kind", seen: [], from: "" }]]), saved: [other.id], relation: (id) => relation(id, [], [], id === shop.id ? [{ id, data: { ships_to_israel: false } }] : []) };
    const ids = (f: Partial<{ by: string; to: string; q: string }>) => find(shelf, { by: "", to: "", q: "", ...f }, (s) => s.name).map((s) => s.id);
    expect(ids({ by: "col.c1" })).toEqual([shop.id]);
    expect(ids({ by: "saved" })).toEqual([other.id]);
    expect(ids({ q: "KIND very" })).toEqual([other.id]);
    expect(ids({ by: "col.c1", to: "israel" })).toEqual([]);
    expect(ids({ by: "col.gone" })).toEqual([]);
    expect(ids({}).length).toBe(suppliers.length);
    const all = storesFor("malaysia", shelf, scores, rates, [])!;
    expect(all.length).toBeGreaterThan(0);
    expect(all.every((id) => supplierById.get(id)!.country === "MY" && supplierById.get(id)!.status !== "high_risk")).toBe(true);
    expect(storesFor("malaysia", shelf, scores, rates, [all[0]!])).toHaveLength(all.length - 1);
    expect(storesFor("contact", shelf, scores, rates, [])).toBeNull();
    for (const id of storesFor("usa", shelf, scores, rates, [])!) expect(supplierById.get(id)!.shipping.usa?.answer === "yes" || supplierById.get(id)!.shipping.shipmycards?.status === "policy" || supplierById.get(id)!.shipping.shipmycards?.status === "verified").toBe(true);
  });
});

it("still finds the suppliers these tests use", () => expect(supplierById.has(shop.id) && supplierById.has(other.id)).toBe(true));

describe("ready to order", () => {
  const full = (id: string) => ({ id, data: { name: "Sample", line1: "1 Sample St", city: "Sample", zip: "1", country: "Sample", phone: "1" } });
  const place = (answer: "yes" | "no", netherlands?: "yes") => ({ answer, evidence: [{ url: "https://shop.example/shipping", checked_at: new Date().toISOString(), kind: "retailer_page", text: "Sample" }], cost: null, netherlands });
  const store = (over: object = {}): Supplier =>
    ({ ...structuredClone(shop), id: "sample-ready", name: "Sample", status: "needs_verification", kind: "retailer", naruto_listed: true, accepts_paypal: null, ships_to_israel: null, risks: [], payments: [{ method: "paypal" }, { method: "bank_transfer" }], shipping: { ...structuredClone(shop.shipping), status: "not_investigated", evidence: [], usa: null, europe: null, arizona: null, shipmycards: null, reverify: false }, ...over }) as unknown as Supplier;
  const sends = (s: Supplier, to: object): Supplier => ({ ...s, shipping: { ...s.shipping, ...to } }) as Supplier;
  const all = (over: Partial<{ settings: Row[]; accounts: Row[]; addresses: Row[]; replies: Row[] }> = {}) => {
    const r = { settings: [], accounts: [], addresses: ["israel", "us", "redbox-us", "redbox-eu"].map(full), replies: [], ...over };
    return { ...r, relation: (id: string) => relation(id, [], r.accounts, r.replies) };
  };
  const wallet = { id: "wallet", data: { paypal: "yes" } };
  const marks = (data: object) => ({ id: "ready.sample-ready", data: data as Data });
  const told = (yes: boolean) => [{ id: "sample-ready", data: { ships_to_israel: yes } }];

  it("says ready only when address, account and payment are all known to work", () => {
    const r = readiness(store(), all({ replies: told(true), settings: [wallet, marks({ guest: "yes" })] }));
    expect([r.address.use, r.address.state, r.account.state, r.pay.state, r.state]).toEqual(["israel", "ready", "ready", "ready", "ready"]);
    expect(readiness(store(), all({ replies: told(true), settings: [wallet] }))).toMatchObject({ state: "unknown", account: { why: "account.unknown" } });
    expect(readiness(store(), all({ replies: told(true), settings: [marks({ guest: "yes" })] })).pay.why).toBe("pay.wallet");
  });
  it("never calls a forwarder's address ready before someone read the terms", () => {
    const american = sends(store(), { usa: place("yes") });
    expect(readiness(american, all()).address).toMatchObject({ state: "unknown", why: "address.terms", use: "us" });
    expect(readiness(american, all({ settings: [marks({ forwarder: "yes" })] })).address).toMatchObject({ state: "ready", use: "us" });
    expect(readiness(american, all({ settings: [marks({ forwarder: "no" })] })).address.use).toBeNull();
    const refuses = sends(store(), { usa: place("yes"), europe: place("yes", "yes"), shipmycards: { status: "unsupported", evidence: [] } });
    expect(readiness(refuses, all()).address.use).toBeNull();
    const europe = sends(store(), { europe: place("yes") });
    expect(readiness(europe, all({ settings: [marks({ forwarder: "yes" })] })).address).toMatchObject({ state: "unknown", why: "address.netherlands", use: "redbox-eu" });
  });
  it("asks for an address that is not saved, or lacks a line", () => {
    const half = full("israel");
    half.data.phone = "";
    expect(readiness(store(), all({ replies: told(true), addresses: [half] })).address).toMatchObject({ state: "missing", why: "address.save", use: "israel" });
  });
  it("follows the account the owner has", () => {
    const at = (data: Data, settings: Row[] = []) => readiness(store(), all({ accounts: [{ id: "sample-ready", data }], settings })).account.why;
    expect(at({ status: "created" })).toBe("account.address");
    expect(at({ status: "active", destination: "israel" })).toBe("account.ok");
    expect(at({ status: "failed" })).toBe("account.fix");
    expect(at({ status: "available" }, [marks({ guest: "no" })])).toBe("account.open");
  });
  it("does not call a payment without protection ready", () => {
    const bank = store({ payments: [{ method: "bank_transfer" }] });
    expect(readiness(bank, all({ settings: [{ id: "wallet", data: { bank_transfer: "yes" } }] })).pay).toMatchObject({ state: "missing", why: "pay.unsafe" });
    expect(readiness(store({ payments: [{ method: "paypal" }] }), all({ settings: [{ id: "wallet", data: { paypal: "no" } }] })).pay.why).toBe("pay.none");
    expect(readiness(store({ payments: [] }), all({ settings: [wallet] })).pay.why).toBe("pay.unknown");
  });
  it("lists reliable stores that sell and can deliver, and what the owner added or took out", () => {
    const s = store();
    const ids = (records: ReturnType<typeof all>, score = 80, x = s) => important([x], records, () => score).length;
    expect([ids(all({ replies: told(true) })), ids(all()), ids(all({ replies: told(true) }), 69), ids(all({ replies: told(true) }), 80, { ...s, kind: "distributor" })]).toEqual([1, 0, 0, 0]);
    expect([ids(all({ settings: [marks({ list: "in" })] }), 10), ids(all({ replies: told(true), settings: [marks({ list: "out" })] }))]).toEqual([1, 0]);
  });
  it("puts what is open first, then what is missing", () => {
    const r = (id: string, state: "ready" | "missing" | "unknown", open = false) => ({ id, state, open: open ? [{}] : [] }) as unknown as Parameters<typeof inOrder>[0][number];
    expect(inOrder([r("a", "ready"), r("b", "missing"), r("c", "unknown"), r("d", "ready", true)], () => 80).map((x) => x.id)).toEqual(["d", "b", "c", "a"]);
  });
});
