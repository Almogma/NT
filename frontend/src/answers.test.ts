import { beforeEach, expect, it, vi } from "vitest";
import { answer, budgetIn, QUESTIONS, readQuestion, scopeOf } from "./answers";
import { mainProduct, offers } from "./data";
import { stockOf } from "./stock";
import { LANGS } from "./i18n";
import { ask } from "./messages/ask";

beforeEach(() => vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => undefined }));

it("understands its own examples in both languages", () => {
  for (const q of QUESTIONS) for (const [i] of Object.keys(LANGS).entries()) expect(readQuestion(ask[`ask.q.${q}`][i]!), `${q} ${i}`).toBe(q);
});

it("reads the edition, the unit, the code and the country", () => {
  expect(scopeOf("cheapest nt-01 english case", "cheapest")).toEqual({ language: "en", unit: "booster_case", product: "NT-01", country: null });
  expect(scopeOf("כמה עולה קופסה ביפנית", "cheapest")).toMatchObject({ language: "ja", unit: "booster_box", country: null });
  expect(scopeOf("כמה עולה בוקס ביפנית", "cheapest").unit).toBe("booster_box");
  expect(scopeOf("which japanese distributors should i contact", "distributors")).toMatchObject({ language: null, country: "JP" });
  expect(scopeOf("לאילו מפיצים ביפן כדאי לפנות", "distributors")).toMatchObject({ country: "JP" });
});

it("gives a source and a time for every fact from the research", () => {
  for (const q of ["cheapest", "paypal", "distributors", "allocation", "closing", "israel", "release"] as const) {
    const found = answer(ask[`ask.q.${q}`][0]);
    if (!found || "store" in found) throw new Error(q);
    expect(found.facts.length, q).toBeGreaterThan(0);
    for (const f of found.facts) {
      expect(f.url, `${q}: ${f.title}`).toMatch(/^https:/);
      expect(f.at, `${q}: ${f.title}`).toBeTruthy();
    }
  }
});

it("says it does not know rather than guess", () => {
  expect(answer("who will win the world cup")).toBeNull();
  expect(answer("")).toBeNull();
});

it("finds a store by its name", () => {
  expect(answer("Is NoSoloMerch any good?")).toMatchObject({ store: { id: "nosolomerch" } });
});

it("reads a sum of money, and not the number of a set", () => {
  expect(budgetIn("what can i buy with 3,000 shekels")).toEqual({ amount: 3000, currency: "ILS" });
  expect(budgetIn("nt-01 with $450.5")).toEqual({ amount: 450.5, currency: "USD" });
  expect(budgetIn("כמה אירו לתקציב")).toBeNull();
  expect(answer("budget for nt-01")).toMatchObject({ question: "budget", facts: [] });
  // Without rates or an open offer there is no plan, but the offers that were looked at are of the main set.
  vi.setSystemTime(Math.max(...offers.map((o) => Date.parse(o.checked_at))));
  const looked = answer("what can i buy with 5000 shekels");
  expect(looked).toMatchObject({ question: "budget" });
  if (offers.some((o) => o.product === mainProduct && stockOf(o) === "open")) expect(looked && "gap" in looked && (looked.gap || looked.facts.length)).toBeTruthy();
  vi.useRealTimers();
});
