import liveSample from "../../backend/tests/samples/live.json";
import rulesSample from "../../backend/tests/samples/notify_rules.json";
import { describe, expect, it } from "vitest";
import { CHANNELS, ITEM_KINDS, pulse, type Live } from "./cloud";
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
      rules: [newRule({ max_price: { amount: 0, currency: "EUR" } })],
    };
    expect(findMistakes(wrong)).toEqual(["quiet.from", "quiet.timezone", "rules.0.max_price"]);
    expect(() => toSecret(wrong)).toThrow("quiet.from");
  });
});

it("makes push keys in the sizes push services expect", async () => {
  const keys = await makeKeys();
  expect(keys.public).toHaveLength(65);
  expect(keys.private).toMatch(/^[\w-]{43}$/);
});
