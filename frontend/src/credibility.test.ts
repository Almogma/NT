import { expect, it, test } from "vitest";
import sample from "./samples/credibility_cases.json";
import { assess, CATEGORIES, questions, records, recordOf, type CredibilityRecord } from "./credibility";
import { suppliers, supplierById, type Supplier } from "./data";
import { messages } from "./messages";

it.each(sample.cases)("$name", (c) => {
  const result = assess(c.supplier as unknown as Supplier, (c.record ?? undefined) as CredibilityRecord | undefined, sample.today, c.weights);
  expect(result).toMatchObject(c.expected);
});

test("missing evidence has no value, so it is never shown as zero", () => {
  const nothing = assess({ ...suppliers[0]!, status: "needs_verification", bandai_games: [], contacts: [], terms: [], links: [], payments: [], accepts_paypal: null, risks: [] }, undefined, sample.today);
  expect(CATEGORIES.map((c) => nothing.categories[c].value)).toEqual(CATEGORIES.map(() => null));
  expect(nothing).toMatchObject({ score: null, coverage: 0, checked: false });
});

test("every value in the research has a name in both languages", () => {
  const used = records.flatMap((r) => [
    ...r.reviews.flatMap((x) => [`platform.${x.platform}`, ...x.themes.map((theme) => `topic.${theme.topic}`)]),
    ...r.searched.map((x) => `platform.${x.place}`),
  ]);
  expect([...new Set(used)].filter((key) => !(key in messages))).toEqual([]);
});

test("asks about what the evidence leaves open", () => {
  const ask = (id: string) => questions(supplierById.get(id)!, recordOf.get(id));
  expect(ask("cardotaku")).not.toContain("protection");
  expect(ask("cardotaku")).not.toContain("references");
  expect(ask("nippon-tcg")).toEqual(expect.arrayContaining(["allocation", "company", "protection", "israel"]));
});
