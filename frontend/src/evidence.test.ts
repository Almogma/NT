import { expect, test } from "vitest";
import sample from "./samples/evidence.json";
import { messages } from "./messages";
import {
  CONFIDENCES, EVIDENCE_FIELDS, EVIDENCE_METHODS,
  evidenceFile, evidenceOf, evidenceRefs, fetchEvidence, stepsOf,
  type EvidenceRecord, type Reading,
} from "./evidence";

const record = sample as EvidenceRecord;
const reading = (value: string | null, minor?: number, currency = "USD"): Reading => ({
  value, he: null, amount: minor ? { minor, currency } : null, url: "https://a.test", excerpt: null, first_at: "2026-12-24T10:00:00Z",
  last_at: "2026-12-24T10:00:00Z", times: 1, method: "research", connector: null, run: null, last_run: null, confidence: "high", fingerprint: "0",
});

test("every field, method and confidence has a text in both languages", () => {
  const keys = [
    ...EVIDENCE_FIELDS.map((k) => `log.field.${k}`),
    ...EVIDENCE_METHODS.map((k) => `evidence.method.${k}`),
    ...CONFIDENCES.flatMap((k) => [`evidence.confidence.${k}`, `evidence.confidence.${k}.help`]),
    ...["product_page", "collection_page", "product_sitemap", "stock_list", "shop_page", "official_page"].map((k) => `evidence.connector.${k}`),
  ];
  expect(keys.filter((key) => !(key in messages))).toEqual([]);
});

test("the published file has the shape the page expects", () => {
  const facts = evidenceOf(record);
  expect(facts.map((f) => f.field)).toContain("state");
  expect(facts.length).toBe(Object.keys(record.facts).length);
  const [state] = evidenceOf(record, "state");
  expect(state!.steps[0]).toMatchObject({ before: { value: "sold_out" }, after: { value: "announced" }, percent: null });
});

test("a price step says by how much, and only within one currency", () => {
  expect(stepsOf([reading("USD 150.00", 15000), reading("USD 120.00", 12000)])[0]!.percent).toBe(25);
  expect(stepsOf([reading("EUR 150.00", 15000, "EUR"), reading("USD 120.00", 12000)])[0]!.percent).toBeNull();
  expect(stepsOf([reading("the same"), reading("the same")])).toEqual([]);
});

test("a policy step keeps both values, and one that is gone stays null", () => {
  const steps = stepsOf([reading(null), reading("Non-refundable deposit"), reading("Refundable deposit")]);
  expect(steps.map((s) => [s.before.value, s.after.value])).toEqual([
    ["Non-refundable deposit", null],
    ["Refundable deposit", "Non-refundable deposit"],
  ]);
});

test("the change of payment methods leads to the evidence of each one", () => {
  const file = { ...record, facts: { "payments/paypal": [reading("yes")], "payments/card": [reading("yes")], israel: [reading("no")] } };
  expect(evidenceOf(file, "payments").map((f) => f.detail)).toEqual(["card", "paypal"]);
  expect(evidenceOf(file, "paypal").map((f) => f.detail)).toEqual(["paypal"]);
});

test("a change, a notification and an order all lead to their evidence", () => {
  const offer = { record: "opportunity", ref: "offer:shop/nt-01-en/booster_box" };
  expect(evidenceRefs({ record: "opportunity", ref: offer.ref, supplier: "shop", product: "nt-01-en" })[0]).toEqual(offer);
  expect(evidenceRefs({ supplier: "shop", product: "nt-01-en", unit: "booster_box" })).toEqual([
    offer, { record: "supplier", ref: "shop" }, { record: "product", ref: "nt-01-en" },
  ]);
  expect(evidenceRefs({ record: "source", ref: "x" })).toEqual([]);
});

test("the address of a file is safe", async () => {
  expect(evidenceFile({ record: "opportunity", ref: "offer:shop/nt-01-en/booster_box" })).toBe("evidence/opportunity/offer=shop~nt-01-en~booster_box.json");
  expect(await fetchEvidence({ record: "supplier", ref: "../state" })).toBeNull();
  expect(evidenceOf(null)).toEqual([]);
});
