import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Opportunity } from "./agent";
import { NO_PREFS, fitsPrefs, prefsFor, putTarget, reached, savePrefs, wishes, type HotPrefs } from "./hotprefs";
import { onShelf } from "./shelves";

const kept = new Map<string, string>();
beforeEach(() => {
  kept.clear();
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
});

const NOW = Date.parse("2026-12-24T09:00:00Z");
const offer = (over: object = {}): Opportunity =>
  ({
    id: "offer:x", product: "nt-01-en", language: "en", unit: "booster_box", supplier: null, country: "ES", credibility: 80, premium: null, price_minor: 12000, currency: "EUR",
    ships_to_israel: "confirmed", paypal: null, quantity: null, verified_at: "2026-12-24T05:00:00Z", stage: "active", state: "preorder", tier: "hot", flags: [], promising: false,
    prices: { msrp: null, multiplier: null, previous: null, lowest_minor: null, comparable: null, landed: null }, ...over,
  }) as unknown as Opportunity;
const ask = (over: Partial<HotPrefs>, item = offer()) => wishes(item, { ...NO_PREFS, ...over }, NOW).map((w) => w.met);

describe("personal rules", () => {
  it("ask for nothing until they are set", () => {
    expect(wishes(offer(), NO_PREFS, NOW)).toEqual([]);
    expect(fitsPrefs(offer())).toBe(true);
  });

  it("never count something unknown as met", () => {
    expect(ask({ paypal: true })).toEqual([null]);
    expect(ask({ quantity: 6 })).toEqual([null]);
    expect(ask({ trust: 70 }, offer({ credibility: null }))).toEqual([null]);
    savePrefs({ ...NO_PREFS, paypal: true });
    expect(fitsPrefs(offer())).toBe(false);
  });

  it("compare what is known", () => {
    expect(ask({ trust: 80, countries: ["ES"], languages: ["ja"], sealed: true, age: 3 })).toEqual([true, false, true, false, false]);
  });

  it("do not count a US warehouse as direct shipping", () => {
    const forwarded = offer({ ships_to_israel: "forwarder" });
    expect(ask({ direct: true }, forwarded)).toEqual([false]);
    expect(ask({ forwarding: false }, forwarded)).toEqual([false]);
    expect(ask({}, forwarded)).toEqual([]);
  });

  it("of one product replace the general ones", () => {
    savePrefs({ ...NO_PREFS, trust: 90 });
    savePrefs({ ...NO_PREFS, trust: 60 }, "nt-01-en");
    expect(prefsFor("nt-01-en").trust).toBe(60);
    expect(prefsFor("st-01-en").trust).toBe(90);
  });
});

describe("a target price", () => {
  it("is reached only by the same product and unit, at or under it", () => {
    putTarget({ id: "a", product: "nt-01-en", unit: "booster_box", price: { amount: 120, currency: "EUR" } });
    expect(reached(offer())?.id).toBe("a");
    expect(reached(offer({ price_minor: 12001 }))).toBeNull();
    expect(reached(offer({ unit: "booster_case" }))).toBeNull();
    expect(reached(offer({ stage: "expired" }))).toBeNull();
    expect(reached(offer({ price_minor: null }))).toBeNull();
  });
});

describe("the groups under the hot offers", () => {
  it("keep a pre-order that sold out and opened again among what came back", () => {
    const back = { flags: ["restocked" as const], verified_at: new Date().toISOString() };
    expect(onShelf.restocks(offer({ ...back, state: "preorder" }))).toBe(true);
    expect(onShelf.restocks(offer({ ...back, state: "in_stock" }))).toBe(true);
    expect(onShelf.restocks(offer({ ...back, state: "announced" }))).toBe(false);
    expect(onShelf.restocks(offer({ ...back, verified_at: new Date(Date.now() - 25 * 3_600_000).toISOString() }))).toBe(false);
  });
  it("leave out sellers that were not checked", () => {
    const drop = { prices: { ...offer().prices, previous: { minor: 14000, at: "2026-12-22T00:00:00Z", percent: -14 } } };
    expect(onShelf.drops(offer(drop))).toBe(true);
    expect(onShelf.drops(offer({ ...drop, tier: "needs_verification" }))).toBe(false);
    expect(onShelf.cases(offer({ unit: "booster_case", tier: "needs_verification" }))).toBe(false);
    expect(onShelf.preorders(offer({ tier: "expired" }))).toBe(false);
  });
});
