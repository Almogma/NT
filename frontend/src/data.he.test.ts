import { expect, test } from "vitest";
import he from "../../data/he.json";
import { events, forwarders, importRules, monitoring, offers, products, suppliers, watch, type Claim } from "./data";

/** Names that stay as they are in both languages. */
const isName = (text: string) => !/[a-z]{3,} [a-z]{3,}/.test(text) || text.split(" ").length <= 4;
const missing = (texts: (string | null)[]) => [...new Set(texts)].filter((text) => text && !(text in he));

test("every sentence in the data has a Hebrew version", () => {
  expect(missing([
    ...products.flatMap((p) => [p.note, ...p.contents.map((c) => c.text)]),
    ...events.flatMap((e) => [e.title, e.note]),
    ...offers.map((o) => o.note),
    ...monitoring.flatMap((m) => [m.limits, m.needs_from_you]),
    ...watch.map((w) => w.terms_note),
    ...suppliers.flatMap((s) => (s.shipping.origins ?? []).map((o) => o.scope)),
  ])).toEqual([]);
  expect(missing(monitoring.map((m) => m.method)).filter((text) => !isName(text!))).toEqual([]);
});

test("every claim about a store has a Hebrew version", () => {
  const claims: Claim[] = [
    ...suppliers.flatMap((s) => {
      const { evidence, cost, delivery_time, minimum_order, restrictions, insurance, tracking } = s.shipping;
      const single = [cost, delivery_time, minimum_order, restrictions, insurance, tracking].filter((c) => c !== null);
      const { usa, europe, arizona, shipmycards, origins } = s.shipping;
      const places = [usa, europe, arizona, shipmycards].flatMap((p) => (p ? [...p.evidence, p.cost, p.delivery_time] : [])).filter((c) => c != null);
      return [...places, ...(origins ?? []), ...(s.premises ?? []), ...s.claims, ...s.risks, ...s.terms, ...evidence, ...single, ...s.payments.map((p) => p.evidence)];
    }),
    ...forwarders.flatMap((f) => [...f.evidence, ...f.fees, ...(f.tariff ?? []), ...f.restrictions]),
    ...importRules,
  ];
  expect(missing(claims.filter((c) => !c.text_he).map((c) => c.text))).toEqual([]);
});
