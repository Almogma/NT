import { expect, it, vi } from "vitest";
import { offers, supplierById } from "./data";
import { doorLine as botLine, doorOf } from "../telegram/door";
import type { Card } from "../telegram/types";
import { Voice } from "../telegram/words";

const RATES = { ILS: 1, EUR: 4, USD: 3, JPY: 0.02, GBP: 5, PLN: 0.9, CAD: 2.2, SGD: 2.4, HKD: 0.4, MYR: 0.7, SEK: 0.3, DKK: 0.5, PHP: 0.05, AUD: 2, THB: 0.1, CHF: 4, NOK: 0.3, MXN: 0.2, NZD: 2, KRW: 0.002, TWD: 0.1 };
vi.mock("./money", async (real) => ({ ...(await real<typeof import("./money")>()), rates: () => ({ ilsPer: RATES, date: "2026-12-30", source: "test" }) }));
const { doorDetails, doorFor, doorLine } = await import("./doors");

it("has an answer for every offer with a full price", () => {
  const priced = offers.filter((o) => o.state !== "sold_out" && o.price && o.price_kind !== "deposit" && o.price.currency in RATES);
  expect(priced.length).toBeGreaterThan(20);
  for (const o of priced) {
    expect(doorFor(o), `${o.supplier} ${o.product}`).not.toBeNull();
    expect(String(doorLine(o))).toContain("door-line");
    expect(String(doorDetails(o))).not.toMatch(/undefined|NaN|\{\w+\}/);
  }
});

it("never sends anything through a store that refuses forwarders", () => {
  const refusing = offers.filter((o) => ["unsupported", "restricted"].includes(supplierById.get(o.supplier)!.shipping.shipmycards?.status ?? ""));
  for (const o of refusing) expect(doorFor(o)?.ways.every((w) => w.way === "direct") ?? true).toBe(true);
});

it("never costs less than the store's own price", () => {
  for (const o of offers) for (const w of doorFor(o)?.ways ?? []) expect(w.total).toBeGreaterThanOrEqual(o.price!.amount * RATES[o.price!.currency as keyof typeof RATES] - 0.01);
});

it("agrees with the bot, which reads the same facts from its own file", () => {
  const o = offers.find((x) => x.price && x.price_kind !== "deposit" && supplierById.get(x.supplier)!.shipping.rates?.some((r) => r.to === "NL" && r.price) && doorFor(x)?.ways[0]?.way === "redbox_eu");
  if (!o) return;
  const s = supplierById.get(o.supplier)!;
  const card = { price: { minor: Math.round(o.price!.amount * 100), currency: o.price!.currency, kind: "full" }, product: { language: "en", unit: o.unit }, supplier: { country: s.country }, shipping: { israel: "no", usa: "no", shipmycards: "no", netherlands: true, rates: s.shipping.rates } } as unknown as Card;
  expect(doorOf(card, RATES)!.ways[0]!.total).toBeCloseTo(doorFor(o)!.ways.find((w) => w.way === "redbox_eu")!.total);
});

it("puts no import tax on goods that are in Israel already", () => {
  const local = offers.filter((o) => supplierById.get(o.supplier)!.country === "IL" && o.price && o.price_kind !== "deposit");
  for (const o of local) for (const w of doorFor(o)?.ways ?? []) expect(w.parts.map((p) => p.key), o.supplier).not.toContain("vat");
});

it("keeps the bot's line short, with its warning", () => {
  const card = { price: { minor: 110000, currency: "USD", kind: "full" }, product: { language: "en", unit: "booster_box" }, supplier: { country: "US" }, shipping: { israel: "no", usa: "yes", shipmycards: "yes" } } as unknown as Card;
  for (const language of ["en", "he"] as const) {
    const line = botLine(new Voice({ language, currency: "ILS" }, RATES), card)!;
    expect(line, language).toContain("⚠️");
    expect(line, language).not.toMatch(/undefined|\{\w+\}/);
    expect(line.replace(/<[^>]+>/g, "").length, line).toBeLessThan(230);
  }
});
