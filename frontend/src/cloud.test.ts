import liveSample from "./samples/live.json";
import rulesSample from "./samples/notify_rules.json";
import { describe, expect, it } from "vitest";
import { CHANNELS, ITEM_KINDS, pulse, type Live } from "./cloud";
import { applyOfficialReadings, msrpRecords } from "./msrp";
import { makeKeys } from "./push";
import { defaultSettings, findMistakes, newRule, toSecret, type NotifySettings } from "./rules";

describe("live data", () => {
  // Both files are checked against the backend's own models in backend/tests/test_cloud.py.
  const live = liveSample as Live;

  it("uses only kinds and channels this page knows", () => {
    expect(live.feed.filter((i) => !ITEM_KINDS.includes(i.kind))).toEqual([]);
    expect(live.channels.map((c) => c.channel)).toEqual([...CHANNELS]);
  });

  it("is called running only by the age of the last pass", () => {
    const ran = Date.parse(live.ran_at);
    const after = (minutes: number) => pulse(live, ran + minutes * 60_000);
    expect([after(0), after(60), after(120), after(600)]).toEqual(["running", "running", "late", "stopped"]);
  });
});

it("hands official prices to the premium engine", () => {
  const records = structuredClone(msrpRecords).map((r) => ({ ...r, source: { ...r.source, checked_at: "2026-12-01T00:00:00Z" } }));
  const reading = { ...(liveSample as Live).msrp[0]!, amount_minor: 4500 };
  applyOfficialReadings([reading], records);
  const [record] = records.filter((r) => r.product === reading.product && r.region === reading.region);
  expect(record!.price).toEqual({ amount: 45, currency: reading.currency });
  expect(record!.history.at(-1)!.price.amount).toBe(40);
});

describe("notification settings", () => {
  const full = rulesSample as NotifySettings;

  it("accepts what the backend accepts", () => {
    expect(findMistakes(full)).toEqual([]);
    expect(JSON.parse(toSecret(full))).toEqual(full);
    expect(findMistakes(defaultSettings("he"))).toEqual([]);
  });

  it("names each wrong field and refuses to export it", () => {
    const wrong: NotifySettings = {
      ...full,
      quiet: { from: "25:00", to: "07:00", urgent_passes: true, timezone: "Nowhere" },
      rules: [newRule({ max_price: { amount: 0, currency: "EUR" }, min_premium_drop: 0 })],
    };
    expect(findMistakes(wrong)).toEqual(["quiet.from", "quiet.timezone", "rules.0.max_price", "rules.0.min_premium_drop"]);
    expect(() => toSecret(wrong)).toThrow("quiet.from");
  });
});

it("makes push keys in the sizes push services expect", async () => {
  const keys = await makeKeys();
  expect(keys.public).toHaveLength(65);
  expect(keys.private).toMatch(/^[\w-]{43}$/);
});
