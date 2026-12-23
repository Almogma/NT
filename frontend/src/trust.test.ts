import { expect, test } from "vitest";
import rules from "../../data/scoring.json";
import sample from "./samples/trust.json";
import { recordOf, type ReviewProfile } from "./credibility";
import { messages } from "./messages";
import type { Trust, TrustFlag, TrustReason } from "./trust";
import { trend } from "./views/trust";

const REASONS: TrustReason["kind"][] = ["first", "reviews", "finding", "finding_gone", "risk", "risk_gone", "part", "time", "method"];
const FLAGS: TrustFlag["kind"][] = ["rating_drop", "one_star_rise", "reviews_removed", "review_burst", "complaints", "score_drop"];

test("every reason, flag and finding has a text in both languages", () => {
  const findings = [...recordOf.values()].flatMap((r) => r.findings.map((f) => `finding.${f.topic}`));
  const keys = [...REASONS.map((k) => `reason.${k}`), ...FLAGS.map((k) => `flag.${k}`), ...Object.keys(rules.weights).map((p) => `part.${p}`), ...findings];
  expect(keys.filter((key) => !(key in messages))).toEqual([]);
});

test("the published file has the shape the report expects", () => {
  const trust = sample as Trust;
  const entries = trust.suppliers["jumpichiban"]!.entries;
  expect(entries.map((e) => e.at)).toEqual(entries.map((e) => e.at).toSorted().reverse());
  expect(entries.flatMap((e) => e.reasons.map((r) => r.kind)).every((k) => REASONS.includes(k))).toBe(true);
});

test("a review page shows its earlier readings, the newest first", () => {
  const page = recordOf.get("jumpichiban")!.reviews[0]!;
  expect(String(trend({ ...page, history: [] }))).not.toContain("<table");
  const old = { as_of: "2026-01-05T10:00:00Z", checked_at: "2026-01-05T10:00:00Z", rating: 4.8, count: 77, one_star_percent: null };
  const text = String(trend({ ...page, history: [old] } as ReviewProfile));
  expect(text.indexOf(">77<")).toBeGreaterThan(text.indexOf(`>${page.count}<`));
});
