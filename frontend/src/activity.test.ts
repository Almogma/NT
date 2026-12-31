import { beforeEach, expect, it, vi } from "vitest";
import { diff, type Change, type Snapshot } from "./activity";
import type { OfferState } from "./data";

const snapshot = (state: OfferState): Snapshot => ({
  offers: { box: [state, 140, "EUR"] },
  products: {},
  suppliers: [],
  events: [],
});

it("distinguishes a reopened preorder from a restock across visits", () => {
  const sold = snapshot("sold_out");
  const preorder = snapshot("preorder");
  const stock = snapshot("in_stock");
  const at = "2027-06-25T12:00:00Z";
  expect(diff(sold, preorder, at).map((c) => c.kind)).toEqual(["offer_opened"]);
  expect(diff(sold, stock, at).map((c) => c.kind)).toEqual(["restock"]);
  expect(diff(preorder, stock, at)).toEqual([]);
});

const kept = new Map<string, string>();
beforeEach(() => {
  kept.clear();
  vi.resetModules();
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
});
/** One opening of the page: the data it was built with, and then the live reading, if there is one. */
async function opening(at: string, live: { state: OfferState; checked_at: string } | null): Promise<Change[]> {
  vi.resetModules();
  const [{ offers }, activity] = await Promise.all([import("./data"), import("./activity")]);
  Object.assign(offers[0]!, { state: "preorder", checked_at: "2026-12-30T08:00:00Z" });
  activity.visit(new Date(at));
  if (live) Object.assign(offers[0]!, live);
  activity.record(new Date(at));
  return activity.sinceLastVisit();
}

it("takes no opening of the page for a change, also when the live reading cannot be reached", async () => {
  const sold = { state: "sold_out", checked_at: "2026-12-31T08:00:00Z" } as const;
  expect(await opening("2026-12-31T09:00:00Z", sold)).toEqual([]);
  expect(await opening("2026-12-31T12:00:00Z", sold)).toEqual([]);
  expect(await opening("2026-12-31T15:00:00Z", null)).toEqual([]);
  expect(await opening("2026-12-31T18:00:00Z", sold)).toEqual([]);
  expect(await opening("2026-12-31T21:00:00Z", { state: "in_stock", checked_at: "2026-12-31T20:00:00Z" })).toMatchObject([{ kind: "restock" }]);
});

it("drops what an older version of the page wrongly kept as changes of offers", async () => {
  await opening("2026-12-31T09:00:00Z", null);
  const old = JSON.parse(kept.get("nt.snapshot")!) as Snapshot;
  const id = Object.keys(old.offers)[0]!;
  for (const o of Object.values(old.offers)) o.length = 3;
  kept.set("nt.snapshot", JSON.stringify(old));
  kept.set("nt.changes", JSON.stringify([{ kind: "offer_opened", id, seenAt: "2026-12-31T10:00:00Z" }, { kind: "event_new", id: "e", seenAt: "2026-12-31T10:00:00Z" }]));
  await opening("2026-12-31T10:05:00Z", null);
  expect((JSON.parse(kept.get("nt.changes")!) as Change[]).map((c) => c.kind)).toEqual(["event_new"]);
});

it("tells the page to draw again when it found news, also without the live readings", async () => {
  await opening("2026-12-31T09:00:00Z", null);
  const { record } = await import("./activity");
  expect(record(new Date("2026-12-31T10:00:00Z"))).toBe(false);
  const seen = JSON.parse(kept.get("nt.snapshot")!) as Snapshot;
  seen.suppliers.pop();
  kept.set("nt.snapshot", JSON.stringify(seen));
  expect(record(new Date("2026-12-31T10:05:00Z"))).toBe(true);
});
