import { expect, test } from "vitest";
import { offers, type Offer } from "./data";
import { toLead } from "./offers";
import { askedSet, bestStock, stockOf } from "./stock";

const now = Date.parse("2026-12-24T12:00:00Z");
const read = (state: Offer["state"], checked_at = "2026-12-24T06:00:00Z") => stockOf({ state, checked_at }, now);

test("each state of a listing says whether it can be ordered", () => {
  expect((["preorder", "in_stock", "announced", "interest_list", "sold_out", "unknown"] as const).map((s) => read(s))).toEqual(["open", "open", "soon", "soon", "out", "unknown"]);
});

test("an open listing is not called open a day after it was read, and a sold out one stays sold out", () => {
  expect(read("preorder", "2026-12-23T11:59:00Z")).toBe("lapsed");
  expect(read("sold_out", "2026-12-20T00:00:00Z")).toBe("out");
});

test("a store without a listing is unknown when it sells Naruto, and never sold out", () => {
  expect(bestStock([], true)).toBe("unknown");
  expect(bestStock([], false)).toBe("none");
  const lead = (state: Offer["state"]) => toLead({ ...offers[0]!, state, checked_at: new Date().toISOString() });
  expect(bestStock([lead("sold_out"), lead("preorder")], true)).toBe("open");
  expect(bestStock([lead("sold_out"), lead("unknown")], true)).toBe("out");
});

test("a set is found by the choice or by its code in the search", () => {
  const asked = (query: string) => askedSet(new URLSearchParams(query));
  expect(asked("set=nt-01")).toBe("nt-01");
  expect(asked("q=israel NT-01")).toBe("nt-01");
  expect(asked("q=nt01")).toBe("nt-01");
  expect(asked("q=tokyo")).toBeNull();
  expect(asked("set=op-99")).toBeNull();
});
