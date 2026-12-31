import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import changes from "./samples/changes.json";
import opportunities from "./samples/opportunities.json";
import intel from "./samples/intel.json";
import runs from "./samples/runs.json";
import { fetchFile, runTally, type AgentRun, type FreshRecord, type Opportunity } from "./agent";
import { productCard, stateNow } from "./cards";
import { offers, products, productById, suppliers, type Offer } from "./data";
import { filterSuppliers } from "./explorer";
import type { Intel } from "./intel";
import { statusNow } from "./lifecycle";
import { research } from "./research";
import { flagsNow, published, readingOf } from "./shelves";
import { isOpen, offerKey, piecePrices, toLead } from "./offers";
import { inStock, stockCount } from "./stock";
import { live } from "./live";
import { against } from "./views/against";
import { allocationsView } from "./views/allocations";
import { centerBlock } from "./views/center";
import { verifiedView } from "./views/verified";
import { changeText } from "./views/changes";
import { dimScore, dimTone } from "./views/dimensions";
import { reason } from "./views/health";
import { matchOffers } from "./views/hunter";
import { isHot, scoreRing } from "./views/oppcard";
import { opportunitiesView } from "./views/opportunities";
import { reviewTab } from "./views/review";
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

describe("the pages say the same", () => {
  beforeEach(() => vi.stubGlobal("location", { hash: "#/command", href: "https://example.org/", search: "", pathname: "/" }));
  const text = (page: unknown): string => String(page).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  const site = (listed: boolean, extra?: object[]) => ({ url: null, checked_at: at(1), listed, result: listed ? "passed" : "failed", conditions: [], checks: [], ...(extra && { extra }) });
  const during = (over: Partial<typeof research>, run: () => void) => {
    const before = { ...research };
    try { Object.assign(research, { loaded: true, ...over }); run(); } finally { Object.assign(research, before); }
  };
  const file = (extra?: object[]) => ({ version: 1, generated_at: at(1), suppliers: { [suppliers[0]!.id]: site(true, extra), [suppliers[1]!.id]: site(false, extra) } }) as unknown as typeof research.sites;

  it("the verified page names a condition only when the file says it was checked", () => {
    during({ sites: file() }, () => expect(text(verifiedView.render(new URLSearchParams()))).not.toMatch(/orders came as promised|terms were read|how to contact/));
    during({ sites: file([{ id: "terms", result: "passed" }]) }, () => expect(text(verifiedView.render(new URLSearchParams()))).toMatch(/orders came as promised.*terms were read.*how to contact/));
  });
  it("the first screen counts as passed what the verified page lists, whatever else the summary counted", () => {
    const summary = { ...structuredClone(intel), generated_at: at(1) } as unknown as Intel;
    summary.counts = { ...summary.counts, suppliers_credible: 170, suppliers_verified: 185 };
    during({ sites: file(), intel: summary }, () => expect(text(centerBlock(new URLSearchParams()))).toMatch(/ 1 of which passed every check/));
  });
  it("an allocation follows the listing of the site, and a release that is past is not expected", () => {
    const l = offers.find((o) => o.price)!, before = { ...l }, id = `offer:${l.supplier}/${l.product}/${l.unit}`;
    const row = { offer: id, status: "preorder", release: "2026-10-30", url: "https://example.org/", at: at(1) };
    const opportunity = item({ id, origin: "offer", supplier: l.supplier, product: l.product, unit: l.unit, state: "preorder", verified_at: at(2) });
    Object.assign(l, { state: "preorder", checked_at: at(30) });
    live.connected = true;
    try {
      during({ intel: { ...structuredClone(intel), allocations: [row] } as unknown as Intel, opportunities: { ...opportunities, items: [opportunity] } as unknown as typeof research.opportunities }, () => {
        const page = text(allocationsView.render(new URLSearchParams()));
        expect(page).toContain("already past");
        expect(page).not.toContain("Expected release");
        expect(isOpen(readingOf(opportunity))).toBe(false);
        live.connected = false;
        expect(isOpen(readingOf(opportunity))).toBe(true);
      });
    } finally { Object.assign(l, before); live.connected = false; }
  });
  it("a record whose next check is long past is not current any more", () => {
    const record = { status: "fresh", next_check_at: at(1) } as FreshRecord;
    expect([statusNow(record), statusNow({ ...record, next_check_at: at(4) }), statusNow({ ...record, status: "archived", next_check_at: at(99) })]).toEqual(["fresh", "stale", "archived"]);
    const hot = item({ flags: ["updated"] });
    during({ opportunities: { ...opportunities, generated_at: at(1) } as never }, () => expect(flagsNow(hot)).toEqual(["updated"]));
    during({ opportunities: { ...opportunities, generated_at: at(72) } as never }, () => expect(flagsNow(hot)).toEqual([]));
  });
  it("a deposit is no price of a product", () => {
    const leads = [500, 520].map((n, i) => lead({ price: ils(n), supplier: suppliers[i]!.id }));
    const page = text(against([...leads, lead({ price: ils(20), price_kind: "deposit", supplier: suppliers[2]!.id })], new URLSearchParams()));
    expect(page).toContain("Deposit only");
    expect(page.slice(page.indexOf("Average premium"))).toMatch(/English 2 ₪500 .*₪510 ₪520/);
  });
});

it("names every review, also one whose store and offer are not on file", () => {
  const file = intel as unknown as Intel;
  Object.assign(research, { loaded: true, intel: { ...file, reviews: [{ id: "x", kind: "risk", because: ["payment"], url: "https://www.example.org/a", severity: 2 }] } });
  expect(String(reviewTab(new URLSearchParams()))).toContain("<h3><bdi>example.org</bdi></h3>");
  Object.assign(research, { loaded: false, intel: null });
});
