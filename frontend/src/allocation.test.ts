import { describe, expect, it, test } from "vitest";
import { ALLOCATION_QUESTIONS, allocationOf, allocationTerms, assessAllocation, type AllocationTerms, type OwnRecord } from "./allocation";
import type { CredibilityRecord } from "./credibility";
import { offers, type Offer, type Risk, type SupplierStatus } from "./data";
import { messages } from "./messages";
import sample from "./samples/allocation_cases.json";

const run = (c: (typeof sample.cases)[number], own: OwnRecord | null = null) =>
  assessAllocation(
    c.state as Offer["state"],
    c.released_on,
    c.terms as unknown as AllocationTerms | null,
    { status: c.status as SupplierStatus, risks: c.risks as unknown as Risk[] },
    c.record as unknown as CredibilityRecord | null,
    sample.today,
    own,
  );
const named = (name: string) => sample.cases.find((c) => c.name === name)!;

it.each(sample.cases)("$name", (c) => {
  const result = run(c);
  expect(result).toMatchObject(c.expected);
  expect(result.reasons.map((r) => r.id)).toEqual(c.reasons);
});

describe("your own orders", () => {
  const nothing = named("nothing is known");
  it.each([
    ["all arrived", { orders: 2, asked: 10, allocated: 10, delivered: 10 }, "own_kept", 40],
    ["some were cut", { orders: 1, asked: 10, allocated: 6, delivered: null }, "own_cut", 15],
    ["allocated in full, then not delivered", { orders: 1, asked: 10, allocated: 10, delivered: 0 }, "own_broken", 0],
  ] as const)("%s", (_, own, reason, confidence) => {
    const result = run(nothing, own);
    expect(result.reasons.at(-1)?.id).toBe(reason);
    expect(result.confidence).toBe(confidence);
  });
  test("an order with no answer yet changes nothing", () => {
    expect(run(nothing, { orders: 1, asked: 10, allocated: null, delivered: null })).toEqual(run(nothing));
  });
  test("a good record does not turn a promise into a confirmation", () => {
    const result = run(named("without a confirmation it stays under the limit"), { orders: 5, asked: 50, allocated: 50, delivered: 50 });
    expect(result).toMatchObject({ kind: "expected", confidence: 60 });
  });
});

test("a stock number in an offer changes nothing", () => {
  const listed: Offer = { ...offers[0]!, state: "preorder", quantity: 5000 };
  const plain: Offer = { ...listed, quantity: null };
  expect(allocationOf(listed)).toEqual(allocationOf(plain));
});

test("everything the data and the rules can say has a text", () => {
  const keys = [
    ...allocationTerms.flatMap((r) => ALLOCATION_QUESTIONS.flatMap((q) => (r[q] ? [`allocation.question.${q}`, `allocation.answer.${q}.${r[q].value}`] : []))),
    ...offers.map((o) => allocationOf(o)).flatMap((a) => [`allocation.kind.${a.kind}`, `allocation.level.${a.level}`, ...a.reasons.map((r) => `allocation.reason.${r.id}`)]),
  ];
  expect([...new Set(keys)].filter((key) => !(key in messages))).toEqual([]);
});
