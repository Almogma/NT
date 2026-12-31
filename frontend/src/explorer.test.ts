import { expect, test, vi } from "vitest";
import { joined, type Collection } from "./collections";
import { offerName } from "./cards";
import { offers, productById, products, suppliers } from "./data";
import { languageName } from "./labels";
import { takesPaypal, unprotected, waysToPay, type CredibilityRecord } from "./credibility";
import { destinationsOf } from "./destinations";
import { answers, DESTINATION_CHOICES, factsOf, fairPrice, filterSuppliers, fit, matches, onlyPreorders, READY_SCORE, RELIABLE_SCORE, SORTS, tally } from "./explorer";
import { setOf } from "./stock";

vi.setSystemTime(new Date("2026-12-24T09:00:00Z"));

const ask = (query: string) => filterSuppliers(new URLSearchParams(query)).map((s) => s.id);

test("a count beside a filter is exactly what choosing it shows", () => {
  const now = new URLSearchParams("israel=1&edition=en");
  for (const [key, values] of Object.entries({ kind: ["retailer", "distributor"], country: ["JP", "GB"], sells: ["naruto", "cases"], to: [...DESTINATION_CHOICES] }))
    for (const [value, n] of tally(now, key, values)) expect(ask(`israel=1&edition=en&${key}=${value}`), `${key}=${value}`).toHaveLength(n);
});

test("two answers to one question widen the list, and another question narrows it", () => {
  const [jp, gb, both] = [ask("country=JP"), ask("country=GB"), ask("country=JP&country=GB")];
  expect(both).toHaveLength(jp.length + gb.length);
  expect(ask("country=JP,GB").toSorted()).toEqual(both.toSorted());
  expect(ask("country=JP&country=GB&israel=1").length).toBeLessThan(both.length);
});

test("links that were saved before the redesign still answer the same question", () => {
  expect([...answers(new URLSearchParams("only=wholesale&pay=paypal"))]).toEqual([["wholesale", ["1"]], ["pay", ["paypal"]]]);
  expect(ask("only=naruto").toSorted()).toEqual(suppliers.filter((s) => s.naruto_listed).map((s) => s.id).toSorted());
  expect(ask("cases=1")).toEqual(ask("sells=cases"));
});

test("where a store sits never stands in for where its parcels leave from", () => {
  const silent = suppliers.find((s) => s.country === "JP" && !s.shipping.origins?.length)!;
  expect(factsOf(silent).origins).toEqual([]);
  expect(ask("origin=JP")).not.toContain(silent.id);
  expect(ask("origin=unknown")).toContain(silent.id);
});

test("a store that ships to the USA counts for ShipMyCards, and an explicit refusal does not", () => {
  const found = new Set(ask("to=shipmycards"));
  for (const s of suppliers) {
    const to = destinationsOf(s);
    if (to.shipmycards.fromUsa) expect(found.has(s.id), s.id).toBe(to.usa.status === "verified" || to.usa.status === "policy");
    if (s.shipping.shipmycards?.status === "unsupported") expect(found.has(s.id), s.id).toBe(false);
  }
});

test("unknown shipping is never filed under no", () => {
  const no = new Set(ask("israel=no"));
  for (const s of suppliers) if (destinationsOf(s).israel.status === "unknown") expect(no.has(s.id), s.id).toBe(false);
});

test("search finds a store in Hebrew, English and Japanese", () => {
  const all = ask("q=osaka");
  expect(all).toContain("jct");
  for (const word of ["יפן", "japan", "日本"]) expect(ask(`q=${word}`), word).toContain("jct");
  expect(ask("q=nt-01").length).toBeGreaterThan(0);
});

test("every order keeps every store, and the default does not climb by a cheap price alone", () => {
  const all = ask("").toSorted();
  for (const sort of SORTS) expect(ask(`sort=${sort}`).toSorted(), sort).toEqual(all);
  const f = matches(new URLSearchParams()).find((x) => x.trust.score === null && x.leads.length > 0)!;
  expect(fit({ ...f, premium: -90 }, "all")).toBe(fit({ ...f, premium: null }, "all"));
});

test("joining collections keeps the later change, and a deleted one stays deleted", () => {
  const at = (updatedAt: string, over: Partial<Collection> = {}): Collection => ({ id: "a", name: "Mine", stores: ["jct"], createdAt: "2026-12-24", updatedAt, ...over });
  const gone = at("2026-12-25", { name: "", stores: [], deleted: true });
  expect(joined([at("2026-12-24")], [gone])).toEqual([gone]);
  expect(joined([gone], [at("2026-12-24"), at("2026-12-24", { id: "b" })])).toEqual([gone, at("2026-12-24", { id: "b" })]);
});


test("In stock shows only stores with a score of 65 or more that have stock, from the highest score to the lowest", () => {
  const found = matches(new URLSearchParams("ready=1"));
  const by = new Map(found.map((f) => [f.s.id, f.trust.score!]));
  for (const f of found) {
    expect(f.trust.score, f.s.id).toBeGreaterThanOrEqual(READY_SCORE);
    expect(f.open.length, f.s.id).toBeGreaterThan(0);
  }
  for (const f of matches(new URLSearchParams("stock=open"))) expect(by.has(f.s.id), f.s.id).toBe(f.trust.score !== null && f.trust.score >= READY_SCORE);
  const scores = ask("ready=1&sort=trust").map((id) => by.get(id)!);
  expect(scores).toEqual(scores.toSorted((a, b) => b - a));
});

test("the reliable list asks for a score of 70 and for reviews, and counts apart those that only have the score", () => {
  const all = matches(new URLSearchParams());
  const good = all.filter((f) => f.trust.score !== null && f.trust.score >= 70 && f.s.status !== "high_risk" && f.s.status !== "blacklisted" && !unprotected(f.s));
  expect(RELIABLE_SCORE).toBe(70);
  expect(ask("reliable=1").toSorted()).toEqual(good.filter((f) => f.reviews).map((f) => f.s.id).toSorted());
  expect(ask("reliable=no").toSorted()).toEqual(good.filter((f) => !f.reviews).map((f) => f.s.id).toSorted());
});

test("reliable stores that only take payments without protection have a list of their own", () => {
  const found = matches(new URLSearchParams("unprotected=1"));
  const reliable = new Set([...ask("reliable=1"), ...ask("reliable=no")]);
  for (const f of found) {
    expect(f.trust.score, f.s.id).toBeGreaterThanOrEqual(RELIABLE_SCORE);
    expect(unprotected(f.s)!.url, f.s.id).toMatch(/^https:/);
    expect(reliable.has(f.s.id), f.s.id).toBe(false);
  }
});

test("a store is there only by a page that says so, and only in the game that the page is about", () => {
  const s = { ...suppliers[0]!, risks: [], payments: [], accepts_paypal: null };
  const risk = { rule: "irreversible_payment_only", severity: 3, url: "https://a.example/pay", checked_at: "2026-12-24T08:00:00Z", kind: "retailer_page", text: "Bank transfer only." };
  const record = (risks: object[]) => ({ supplier: s.id, checked_at: "", reviews: [], findings: [], risks, searched: [] }) as unknown as CredibilityRecord;
  expect(unprotected(s, record([]))).toBeNull();
  expect(unprotected(s, record([{ ...risk, rule: "no_refunds" }]))).toBeNull();
  expect(unprotected(s, record([risk]), "one-piece")).toMatchObject(risk);
  expect(unprotected(s, record([{ ...risk, game: "naruto" }]), "naruto")).not.toBeNull();
  expect(unprotected(s, record([{ ...risk, game: "naruto" }]), "one-piece")).toBeNull();
});

test("PayPal for other goods, for later or for another item is no PayPal for this one", () => {
  const evidence = suppliers[0]!.claims[0]!;
  const s = { ...suppliers[0]!, risks: [], payments: [{ method: "paypal" as const, evidence, preorders: false }], accepts_paypal: true };
  const none = { supplier: s.id, checked_at: "", reviews: [], findings: [], risks: [], searched: [] } as CredibilityRecord;
  expect(takesPaypal(s, none)).toBe(false);
  expect(takesPaypal(s, none, { state: "in_stock" })).toBe(true);
  const all = { ...s, payments: [] };
  expect(takesPaypal(all, none)).toBe(true);
  expect(takesPaypal(all, none, { state: "preorder", payments: ["bank_transfer"] })).toBe(false);
  const bare = { ...none, risks: [{ rule: "irreversible_payment_only", severity: 3, url: "https://a.example/pay", checked_at: "2026-12-24T08:00:00Z", kind: "retailer_page" as const, text: "Bank transfer only.", text_he: null, quote: null }] };
  expect(takesPaypal(all, bare as CredibilityRecord)).toBe(false);
  expect([...waysToPay(all, bare as CredibilityRecord)]).toEqual(["irreversible"]);
  expect(takesPaypal({ ...all, accepts_paypal: null }, none)).toBeNull();
});

test("a listing is named with its language, and says so when the store does not", () => {
  for (const o of offers) {
    const p = productById.get(o.product)!;
    expect(offerName(p, o.unit, o)).toContain(languageName(p.language));
    expect(offerName(p, o.unit, { language_stated: false })).toMatch(/not stated by the store/);
    expect(offerName(p, o.unit, {})).not.toMatch(/not stated/);
  }
});

test("a price is reasonable up to the edge of slightly above, and unknown without a price", () => {
  const f = factsOf(suppliers[0]!);
  expect([null, -4, 25, 25.1].map((premium) => fairPrice({ ...f, premium }))).toEqual([null, true, true, false]);
});

test("an open pre-order counts as stock only until the first product is out", () => {
  const before = new URLSearchParams();
  const waiting = matches(before).filter((f) => f.open.length > 0);
  expect(onlyPreorders(before)).toBe(true);
  expect(waiting.every((f) => f.ready !== null)).toBe(true);
  const first = products.find((p) => p.release_date !== null)!;
  const date = first.release_date;
  first.release_date = "2026-12-01";
  try {
    // A set of its own, so that nothing kept from before is seen.
    const asked = new URLSearchParams({ set: setOf(first) });
    expect(onlyPreorders(asked)).toBe(false);
    for (const f of matches(asked)) expect(f.ready === "in_stock", f.s.id).toBe(f.open.some((l) => l.offer.state === "in_stock"));
  } finally { first.release_date = date; }
});
