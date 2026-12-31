import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import changes from "./samples/changes.json";
import opportunities from "./samples/opportunities.json";
import runs from "./samples/runs.json";
import { fetchFile, runTally, type AgentRun, type Opportunity } from "./agent";
import { productCard, stateNow } from "./cards";
import { offers, products, productById, type Offer } from "./data";
import { filterSuppliers } from "./explorer";
import { published } from "./shelves";
import { isOpen, offerKey, piecePrices, toLead } from "./offers";
import { inStock, stockCount } from "./stock";
import { live } from "./live";
import { changeText } from "./views/changes";
import { dimScore, dimTone } from "./views/dimensions";
import { reason } from "./views/health";
import { matchOffers } from "./views/hunter";
import { isHot, scoreRing } from "./views/oppcard";
import { opportunitiesView } from "./views/opportunities";
import { dataNotice } from "./views/stale";
import { drawFold, firstOf } from "./view";
import { html } from "./html";

const NOW = Date.parse("2026-12-24T09:00:00Z");
beforeEach(() => vi.useFakeTimers({ now: NOW, toFake: ["Date"] }));
afterEach(() => vi.useRealTimers());
const at = (hours: number): string => new Date(NOW - hours * 3_600_000).toISOString();
const box = products.find((p) => p.id === "nt-01-en")!;
const lead = (over: Partial<Offer>) => toLead({ ...offers.find((o) => o.product === box.id && o.unit === "booster_box" && o.price)!, quantity: null, checked_at: at(1), state: "preorder", ...over }, "EUR");
const euro = (amount: number) => ({ amount, currency: "EUR" });
const ils = (amount: number) => ({ amount, currency: "ILS" });
const item = (over: object) => ({ ...(opportunities as unknown as { items: Opportunity[] }).items[0]!, ...over }) as Opportunity;

describe("a price", () => {
  it("is what can be ordered now, and never a cheaper one that is gone or was read long ago", () => {
    const gone = lead({ price: euro(100), state: "sold_out" });
    const old = lead({ price: euro(200), checked_at: at(25) });
    expect(piecePrices([gone, old, lead({ price: euro(400) })]).now).toEqual([400]);
    expect(piecePrices([gone, old])).toMatchObject({ now: [], last: { price: 100 } });
    expect(piecePrices([lead({ price: euro(5), price_kind: "deposit" })])).toEqual({ now: [], last: null });
  });
  it("on a product's card says when it is only the last known one", () => {
    const real = [...offers];
    const only = (list: Offer[]) => void offers.splice(0, offers.length, ...list);
    try {
      only([lead({ price: ils(100), state: "sold_out" }).offer]);
      expect(String(productCard(box))).toMatch(/Last known price/);
      only([lead({ price: ils(100), state: "sold_out" }).offer, lead({ price: ils(400) }).offer]);
      expect(String(productCard(box))).not.toMatch(/Last known price/);
    } finally {
      only(real);
    }
  });
});

describe("what is open", () => {
  it("was read within the last day, on every page", () => {
    expect([isOpen({ state: "preorder", checked_at: at(23) }), isOpen({ state: "preorder", checked_at: at(25) }), isOpen({ state: "sold_out", checked_at: at(1) })]).toEqual([true, false, false]);
    expect(String(stateNow({ state: "preorder", checked_at: at(1) }))).toContain("state-preorder");
    expect(String(stateNow({ state: "preorder", checked_at: at(25) }))).toContain("state-lapsed");
  });
  it("tells the shelf from pre-orders, and a pre-order is not in stock", () => {
    expect(stockCount([{ state: "preorder" }, { state: "preorder" }, { state: "in_stock" }])).toEqual({ shelf: 1, preorder: 2 });
  });
  it("shows no open label anywhere on the opportunities a month later", async () => {
    const { research } = await import("./research");
    Object.assign(research, { loaded: true, opportunities: { ...opportunities, items: opportunities.items.map((i) => ({ ...i, verified_at: at(1) })) } });
    const page = () => String(opportunitiesView.render(new URLSearchParams({ view: "check" })));
    expect(page()).toMatch(/state-(preorder|in_stock)/);
    vi.setSystemTime(NOW + 30 * 86_400_000);
    expect(page()).not.toMatch(/state-(preorder|in_stock)/);
  });
  it("can be asked for one shop", () => {
    const one = offers.find((o) => o.price)!;
    const found = matchOffers(new URLSearchParams({ supplier: one.supplier, product: one.product, unit: one.unit, state: "all" }));
    expect(found.map((l) => offerKey(l.offer))).toEqual([offerKey(one)]);
  });
  it("counts the stores that the linked page then shows", () => {
    const stores = new Set(offers.filter(isOpen).map((o) => o.supplier));
    expect(filterSuppliers(new URLSearchParams({ stock: "open" })).map((s) => s.id).toSorted()).toEqual([...stores].toSorted());
    expect(matchOffers(new URLSearchParams({ state: "open" }))).toHaveLength(offers.filter(isOpen).length);
    expect(matchOffers(new URLSearchParams({ state: "open", instock: "1" }))).toHaveLength(offers.filter((o) => inStock(o)).length);
  });
});

describe("an offer that failed the checks", () => {
  it.each(["high_risk", "insufficient_evidence"] as const)("%s is never hot and shows no score", (grade) => {
    const failed = item({ grade, tier: "super_hot", score: 95 });
    expect(isHot(failed)).toBe(false);
    expect(scoreRing(failed)).toBe(false);
  });
  it("and one that passed shows how much is known beside its score", () => {
    const passed = item({ grade: "strong", tier: "hot", score: 80, coverage: 62 });
    expect(isHot(passed)).toBe(true);
    expect(String(scoreRing(passed))).toMatch(/62%/);
  });
});

it("offers follow the published rank, and an older file its own order", () => {
  expect(published([{ rank: 3 }, {}, { rank: 1 }]).map((i) => i.rank)).toEqual([1, 3, undefined]);
  const [a, b] = [item({ id: "a", rank: undefined, score: 1 }), item({ id: "b", rank: undefined, score: 99 })];
  expect(published([a, b]).map((i) => i.id)).toEqual(["a", "b"]);
});

it("a separate score needs 30% of the evidence for a number and 50% for a colour", () => {
  expect([29, 30, 49].map((confidence) => dimScore({ score: 90, confidence }))).toEqual([null, 90, 90]);
  expect([29, 49, 50].map((confidence) => dimTone({ score: 90, confidence }))).toEqual([false, false, "meter-good"]);
  expect(dimTone({ score: 20, confidence: 50 })).toBe("meter-bad");
});

describe("runs", () => {
  const run = (over: Partial<AgentRun>) => ({ ...(runs as unknown as { runs: AgentRun[] }).runs[0]!, status: "ok", sources_checked: 50, sources_failed: 0, ...over }) as AgentRun;
  it("that missed one page are no failed runs", () => {
    expect(runTally([run({}), run({ status: "partial", sources_failed: 1 })])).toEqual({ all: 2, whole: 1, partial: 1, failed: 0, read: 99 });
    expect(runTally([])).toMatchObject({ all: 0, read: null });
  });
});

describe("files that cannot be used", () => {
  it.each([["changes.json", { ...changes, items: 5 }], ["runs.json", { version: 1 }]])("%s without its lists counts as unread", async (name, body) => {
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify(body)));
    await expect(fetchFile(name, "https://x.example/")).rejects.toThrow("damaged");
  });
  it("are said once, at the top of the page", () => {
    Object.assign(live, { failed: false, from: "cloud", ranAt: at(1) });
    expect(dataNotice(false)).toBeNull();
    expect(dataNotice(true)).toBeTruthy();
    live.ranAt = at(4);
    expect(dataNotice(false)).toBeTruthy();
    live.failed = true;
    expect(dataNotice(false)).toBeTruthy();
  });
});

it("a long list draws its first rows, and the rest when it is opened", () => {
  const page = String(firstOf(Array.from({ length: 50 }, (_, i) => i), 12, (some) => html`${some.map((i) => html`<li>${i}</li>`)}`, (n) => `${n} more`));
  expect(page.match(/<li>/g)).toHaveLength(12);
  expect(page).toContain("38 more");
  expect(typeof drawFold).toBe("function");
});

it("nothing is shown in the words of the program", () => {
  const packing = changeText({ field: "packaging", before: null, after: "blister_case=144 blister" });
  expect(packing).toContain("Case of blisters: 144 blisters");
  expect(reason("lxml can only parse strings")).toBe(reason("no price or availability"));
  expect(productById.size).toBeGreaterThan(0);
});
