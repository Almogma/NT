import { beforeEach, expect, it, vi } from "vitest";
import { credibilityOf, isIndependent } from "./credibility";
import { suppliers } from "./data";
import { identityProof, missing, nearlyVerified, sellsToAnyone, siteCheck, verifiedStores } from "./verified";

beforeEach(() => vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => undefined }));

it("lists only stores with a good score, a site that passed, outside proof of the business and no serious warning", () => {
  for (const s of verifiedStores()) {
    expect(credibilityOf(s.id).score, s.id).toBeGreaterThanOrEqual(75);
    expect(isIndependent(identityProof(s.id)!), s.id).toBe(true);
    expect(siteCheck(s.id)?.result, s.id).toBe("passed");
    expect(sellsToAnyone(s), s.id).toBe(true);
  }
});

it("never lists a distributor, or a store without a score", () => {
  const listed = [...verifiedStores(), ...nearlyVerified()];
  expect(listed.some((s) => s.kind === "distributor")).toBe(false);
  expect(suppliers.filter((s) => credibilityOf(s.id).score === null).every((s) => missing(s) === null)).toBe(true);
});

it("says what is missing for a store that only names itself", () => {
  const named = nearlyVerified().find((s) => { const p = identityProof(s.id); return p && !isIndependent(p); });
  if (named) expect(missing(named)).toContain("identity");
});

it("keeps a store out while its site has not been checked", () => {
  for (const s of suppliers.filter((x) => siteCheck(x.id) === null)) expect(missing(s)?.length, s.id).not.toBe(0);
});
