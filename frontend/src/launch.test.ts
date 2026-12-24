import { beforeEach, expect, it, vi } from "vitest";

const store = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
const { left, timing, reminder, releases, setStep, stepsOf, chooseStore, isChosen, progress, setBudget, readiness, clockOf, windowsOf, entrants } = await import("./launch");
const { formatIn, ISRAEL } = await import("./dates");

const sale = { id: "s", title: "Sale, one", start: "2027-01-08", end: "2027-01-17", kind: "sale", language: "ja", status: "verified", note: null, opens_at: "2027-01-08T19:00:00+09:00", closes_at: "2027-01-17T23:00:00+09:00", time_zone: "Asia/Tokyo", source: { url: "https://example.com/", checked_at: "2026-12-24T00:00:00Z", kind: "official_statement" } } as const;
const at = (iso: string) => Date.parse(iso);
beforeEach(() => store.clear());

it("opens and closes on the published hour, not at midnight", () => {
  expect(timing(sale, at("2027-01-08T09:59:59Z"))).toEqual({ phase: "before", next: "opens", at: sale.opens_at, day: "2027-01-08" });
  expect(timing(sale, at("2027-01-08T10:00:00Z"))).toMatchObject({ phase: "open", next: "closes", at: sale.closes_at });
  expect(timing(sale, at("2027-01-17T14:00:00Z")).phase).toBe("closed");
});

it("never makes up an hour when only the day is known", () => {
  const days = { ...sale, opens_at: null, closes_at: null };
  expect(timing(days, at("2027-01-05T12:00:00Z"))).toEqual({ phase: "before", next: "opens", at: null, day: "2027-01-08" });
  expect(timing(days, at("2027-01-17T12:00:00Z"))).toEqual({ phase: "open", next: "closes", at: null, day: "2027-01-17" });
  const deadline = { ...days, kind: "deadline" as const, end: null };
  expect(timing(deadline, at("2027-01-02T12:00:00Z"))).toMatchObject({ phase: "open", next: "closes", day: "2027-01-08" });
  expect(reminder(days, "x", "", at("2027-01-05T12:00:00Z"))).toContain("DTSTART;VALUE=DATE:20270108");
});

it("counts down to the second and stops at zero", () => {
  expect(left("2027-01-08T10:00:00Z", at("2027-01-06T07:58:57Z"))).toEqual([2, 2, 1, 3]);
  expect(left("2027-01-08T10:00:00Z", at("2027-01-09T00:00:00Z"))).toEqual([0, 0, 0, 0]);
});

it("shows the seller's hour on Israel's clock, in winter and in summer", () => {
  expect(formatIn(sale.opens_at, ISRAEL)).toContain("12:00");
  expect(formatIn("2027-06-25T19:00:00+09:00", ISRAEL)).toContain("13:00");
  expect(clockOf("JP")).toBe("Asia/Tokyo");
  expect(clockOf("US")).toBeNull();
});

it("writes a reminder for a day and for an hour before", () => {
  const ics = reminder(sale, "Sale, one: opens", "note", at("2027-01-01T00:00:00Z"));
  expect(ics).toContain("DTSTART:20270108T100000Z");
  expect(ics).toContain("TRIGGER:-PT1H");
  expect(ics).toContain("SUMMARY:Sale\\, one: opens");
});

it("keeps what was ticked for each store and counts it", () => {
  const release = releases("2026-12-24").find((r) => r.event.id === "launch-en")!;
  const before = progress(release, false);
  chooseStore("nosolomerch", true);
  setStep("nosolomerch", "login", true);
  setStep("nosolomerch", "account", true);
  setBudget("launch-en", true);
  expect(stepsOf("nosolomerch")).toEqual(["account", "login"]);
  expect(readiness(release, true)).toMatchObject({ budget: true, push: true, store: true });
  expect(progress(release, false).total).toBe(before.total + 5);
  setStep("nosolomerch", "login", false);
  expect(stepsOf("nosolomerch")).toEqual(["account"]);
  chooseStore("nosolomerch", false);
  expect(isChosen("nosolomerch")).toBe(false);
});

it("has the releases in order, each with its own products, windows and stores", () => {
  const all = releases("2026-12-24");
  expect(all.map((r) => r.event.start)).toEqual(all.map((r) => r.event.start).toSorted());
  for (const r of all) {
    expect(r.products.every((p) => p.language === r.event.language)).toBe(true);
    expect(windowsOf(r.event).every((w) => w.language === r.event.language)).toBe(true);
    expect(entrants(r).every((e) => e.offers.every((o) => o.state === "preorder" || o.state === "in_stock"))).toBe(true);
  }
});
