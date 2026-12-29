import { expect, it } from "vitest";
import { exampleEvent } from "./examples";
import { matchesTracking, trackingCommand } from "./tracking";
import type { Event } from "./types";

function owner() {
  const meta = new Map([["settings", "unchanged"]]);
  const store = {
    put: async (key: string, value: string) => meta.set(key, value),
    drop: async (key: string) => meta.delete(key),
  };
  return { meta, write: (text: string) => trackingCommand(store, meta, text, "he") };
}

function event(code: string, unit: string, shop: string): Event {
  const e = exampleEvent("restock");
  const card = e.card!;
  const game = code.startsWith("OP") ? "one-piece" : "naruto";
  return {
    ...e,
    game,
    card: { ...card, game, product: { ...card.product, code, unit }, supplier: { ...card.supplier!, id: shop } },
  };
}

const box = event("NT-01", "booster_box", "skyfox");
const sealed = event("OP-19", "booster_case", "oupi");
const blister = event("OP-19", "blister_case", "oupi");

it("tracking is optional, idempotent, and independent of radar activation", async () => {
  const { meta, write } = owner();
  expect(matchesTracking(box, meta)).toBe(true);
  expect(await write("/radar on")).toBeNull();
  expect((await write("/track NT-01"))?.text).toContain("/radar on");
  await write("/track@tcg_ma_bot nt1");
  expect(meta.size).toBe(2);
  expect(matchesTracking(box, meta)).toBe(true);
  expect(matchesTracking(sealed, meta)).toBe(false);
  expect((await write("/tracking"))?.text).toContain("• <code>NT-01</code>");
  await write("/untrack NT01");
  expect(matchesTracking(sealed, meta)).toBe(true);
  expect([...meta]).toEqual([["settings", "unchanged"]]);
});

it("matches any complete filter, never a different package, set or shop", async () => {
  const { meta, write } = owner();
  await write("/track OP-19 case @oupi");
  await write("/track NT-01 בוקס");
  expect(matchesTracking(sealed, meta)).toBe(true);
  expect(matchesTracking(blister, meta)).toBe(false);
  expect(matchesTracking(event("OP-19", "booster_case", "other"), meta)).toBe(false);
  expect(matchesTracking(event("OP-18", "booster_case", "oupi"), meta)).toBe(false);
  expect(matchesTracking(box, meta)).toBe(true);
  expect(matchesTracking({ ...box, card: null }, meta)).toBe(false);
  await write("/untrack OP-19 קייס @oupi");
  expect(matchesTracking(sealed, meta)).toBe(false);
  expect(matchesTracking(box, meta)).toBe(true);
});

it("can select all monitored products at a shop by ID, then clear filters only", async () => {
  const { meta, write } = owner();
  meta.set("radar_since", "1200");
  const reply = await write("/track shop Oupi");
  expect(reply?.text).not.toContain("/radar on");
  expect(matchesTracking(box, meta)).toBe(false);
  expect(matchesTracking(sealed, meta)).toBe(true);
  expect(matchesTracking(blister, meta)).toBe(true);
  await write("/track OP-19 box");
  await write("/untrack all");
  expect([...meta.keys()]).toEqual(["settings", "radar_since"]);
});

it("rejects incomplete instructions and unsafe markup without loosening filters", async () => {
  const { meta, write } = owner();
  await write("/track OP-19 case");
  for (const text of ["/untrack", "/track", "/track OP-19 cases", "/track shop", "/track @<bad>", "/track OP-19 case extra"]) {
    const response = await write(text);
    expect(response?.text).not.toContain("<bad>");
    expect(meta.size).toBe(2);
    expect(matchesTracking(box, meta)).toBe(false);
  }
  expect((await write("/tracking"))!.text).toContain("OP-19 case");
  expect(matchesTracking(sealed, meta)).toBe(true);
});
