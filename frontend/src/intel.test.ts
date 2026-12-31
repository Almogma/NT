import { beforeEach, describe, expect, it, vi } from "vitest";
import sample from "./samples/intel.json";
import opportunities from "./samples/opportunities.json";
import type { Opportunity } from "./agent";
import { decide, DIMENSIONS, GRADES, gradeOf, groupOf, openReviews, ordered, withoutBlocked, type Intel, type IntelEvent } from "./intel";
import { messages } from "./messages";
import { verdictOf } from "./intel";

const kept = new Map<string, string>();
beforeEach(() => {
  kept.clear();
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
});
const file = sample as unknown as Intel;
const event = (over: Partial<IntelEvent>): IntelEvent => ({ id: "x", kind: "sold_out", title: { en: "A", he: "א" }, detected_at: "2026-12-24T08:00:00Z", confidence: "high", evidence: "shop_page", url: "https://a.example/", next: "follow", ...over });

describe("the command center's file", () => {
  it("has words for everything it can say", () => {
    const named = new Set(Object.keys(messages));
    const wanted = [
      ...file.events.flatMap((e) => [`event.kind.${e.kind}`, `event.step.${e.next}`, `event.sure.${e.confidence}`, `event.basis.${e.evidence}`]),
      ...file.reviews.flatMap((r) => [`review.kind.${r.kind}`, ...r.because.map((b) => `${r.kind === "risk" ? "signal" : "why"}.${b}`)]),
      ...file.operations.steps.flatMap((s) => [`ops.step.${s.id}`, `ops.state.${s.state}`, ...s.measures.map((m) => `ops.measure.${m.id}`)]),
      ...GRADES.map((g) => `grade.${g}`), ...DIMENSIONS.map((d) => `dim.${d}`),
    ];
    expect(wanted.filter((k) => !named.has(k))).toEqual([]);
  });
  it("gives every event a source, a time and a next step", () => {
    for (const e of file.events) {
      expect(e.url).toMatch(/^https:\/\//);
      expect(Date.parse(e.detected_at)).toBeGreaterThan(0);
      expect(e.next).toBeTruthy();
      expect(groupOf(e.kind)).toBeTruthy();
    }
  });
  it("puts what can be acted on first within a day, and newer days first", () => {
    const list = ordered([event({ id: "a" }), event({ id: "b", kind: "restock", detected_at: "2026-12-24T01:00:00Z" }), event({ id: "c", detected_at: "2026-12-25T01:00:00Z" })]);
    expect(list.map((e) => e.id)).toEqual(["c", "b", "a"]);
    const unsure = ordered([event({ id: "a", kind: "restock", confidence: "low" }), event({ id: "b" })]);
    expect(unsure.map((e) => e.id)).toEqual(["b", "a"]);
  });
  it("leaves out stores the reader blocked", () => {
    const supplier = file.events.find((e) => e.supplier)!.supplier!;
    const left = withoutBlocked(file, new Set([supplier]));
    expect(JSON.stringify([left.events.map((e) => e.supplier), left.allocations.map((a) => a.offer.split("/")[0])])).not.toContain(`"${supplier}"`);
  });
  it("says nothing about now from an old measurement", () => {
    const at = Date.parse(file.operations.at);
    expect(verdictOf(file, at + 60_000)).toBe(file.operations.state);
    expect(verdictOf(file, at + 5 * 3_600_000)).toBe("old");
  });
  it("keeps a decision here, and takes it back", () => {
    const id = file.reviews[0]!.id;
    decide(id, "fine");
    expect(openReviews(file).some((r) => r.id === id)).toBe(false);
    decide(id, null);
    expect(openReviews(file)).toHaveLength(file.reviews.length);
  });
});

it("an offer from before the grades keeps its older class", () => {
  const item = (opportunities as unknown as { items: Opportunity[] }).items[0]!;
  const { grade: _, ...old } = item;
  expect(gradeOf(old)).toBe(item.tier);
  expect(gradeOf({ ...old, grade: "high_risk" })).toBe("high_risk");
});
