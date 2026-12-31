import { beforeEach, expect, it, vi } from "vitest";

const kept = new Map<string, string>();
const storage = () => vi.stubGlobal("localStorage", new Proxy({ getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) }, {
  ownKeys: () => [...kept.keys()], getOwnPropertyDescriptor: (_, k) => (kept.has(String(k)) ? { enumerable: true, configurable: true } : undefined),
}));
const modules = () => Promise.all([
  import("./store"), import("./mine"), import("./collections"), import("./lists"), import("./finds"), import("./collection"), import("./activity"), import("./money"), import("./msrp"),
  import("./hotprefs"), import("./assumptions"), import("./notify"), import("./intel"), import("./launch"), import("./view"), import("./watches")]);
storage();
// The first time, these and all their data are compiled, which takes seconds on a busy machine. That is not what the tests measure.
await modules();
beforeEach(() => {
  kept.clear();
  vi.resetModules();
  storage();
});
const KEYS = ["blocked", "bookmarks", "recent", "homeHidden", "homeAdded", "collections", "lists", "letters", "hotTargets", "changes", "collectionDays", "finds", "deals", "collection", "notes", "layouts", "watches", "rateOverrides", "scenarios", "reviewed", "follows", "draft", "hotPrefs", "launch", "routes", "notify", "agentDraft", "credibilityWeights", "msrpBands", "visits", "snapshot", "rates", "currency", "language", "webPushLine", "destination", "botSettings", "railSlim", "filtersOpen", "msrpCrossRegion"];
const DAMAGED = [5, null, "x", true, {}, [], [null], [5], [{}], { a: null }, { lines: 5, rules: null, stores: [], product: null, all: 1 }];

it.each(DAMAGED.map((value) => [JSON.stringify(value), value]))("no kept value of %s stops the page", async (_, value) => {
  for (const key of KEYS) kept.set(`nt.${key}`, JSON.stringify(value));
  const [, mine, collections, lists, finds, collection, activity, money, msrp, hotprefs, assumptions, notify, intel, launch, layout, watches] = await modules();
  expect(() => {
    mine.followed("product"); mine.backup(); collections.collections(); lists.lists.length; finds.allPosts(); collection.totals(collection.holdings, "ILS"); activity.record(); activity.sinceLastVisit();
    money.priceText({ amount: 5, currency: "EUR" }); msrp.bands(); hotprefs.productsWithPrefs(); hotprefs.targets(); assumptions.draft.lines.map((l) => l.label); notify.settings().rules.map((r) => r.kinds.length); intel.verdicts();
    launch.releases().forEach((r) => launch.myStores(r)); layout.layoutOf("hunter"); watches.watching("x").includes("price");
  }).not.toThrow();
});

it.each([["bookmarks", 5], ["bookmarks", {}], ["deals", null], ["deals", [{ id: "a" }]], ["one-piece.collection", [5]], ["currency", "shekel"], ["scenarios", { a: { lines: 5 } }], ["scenarios", { a: { lines: [{ label: "x", quantity: 1, price: null }] } }]])("a backup with a damaged %s is refused, and nothing is written", async (key, value) => {
  const { restore } = await import("./mine");
  kept.set("nt.blocked", '["a"]');
  const before = [...kept];
  expect(() => restore(JSON.stringify({ app: "nt-command-center", data: { blocked: ["b"], [key]: value } }))).toThrow(/Damaged/);
  expect([...kept]).toEqual(before);
  for (const text of ["null", "5", "[]", '{"app":"nt-command-center","data":null}']) expect(() => restore(text)).toThrow();
});

it("names the part of a backup that is damaged, and how much of it", async () => {
  const mine = await import("./mine");
  const good = mine.newDeal({ id: "a", supplierName: "Shop" });
  expect(() => mine.restore(JSON.stringify({ app: "nt-command-center", data: { deals: [good, { ...good, id: "b", payments: "x" }], currency: "ILS", bookmarks: 5 } }))).toThrow("Damaged: deals (1/2), bookmarks");
});

it("a backup of everything comes back whole, and leaves out what is damaged", async () => {
  const mine = await import("./mine");
  mine.putDeal(mine.newDeal({ id: "a", supplierName: "Shop", payments: [{ id: "p", due: "2027-01-01", amount: 5, paid: false }], log: [{ at: "2026-12-24T09:00:00Z", text: "asked" }] }));
  mine.toggleFollow("product", "nt-01-en");
  const { newHolding, putHolding } = await import("./collection");
  putHolding(newHolding());
  (await import("./notify")).saveSettings((await import("./rules")).defaultSettings("he"));
  (await import("./assumptions")).setDraft({ lines: [{ label: "Box", quantity: 1, price: { amount: 5, currency: "EUR" } }] });
  kept.set("nt.letters", "5");
  kept.set("nt.lists", "not json");
  const text = mine.backup();
  const want = new Map([...kept].filter(([key]) => !["nt.letters", "nt.lists"].includes(key)));
  kept.clear();
  mine.restore(text);
  expect(kept).toEqual(want);
});

it("a browser without room for all of a backup keeps what it had", async () => {
  const { restore } = await import("./mine");
  kept.set("nt.blocked", '["a"]');
  const set = localStorage.setItem;
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, removeItem: (k: string) => void kept.delete(k), setItem: (k: string, v: string) => { if (k === "nt.notes") throw new Error("full"); set(k, v); } });
  expect(() => restore(JSON.stringify({ app: "nt-command-center", data: { blocked: ["b"], bookmarks: ["c"], notes: { a: "b" } } }))).toThrow("full");
  expect([...kept]).toEqual([["nt.blocked", '["a"]']]);
});
