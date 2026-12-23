import { expect, test } from "vitest";
import { accountOf, accounts, groupOf, withAccounts } from "./accounts";
import suppliersJson from "../../data/suppliers.json";

test("every account record belongs to a known store", () => {
  expect(withAccounts()).toHaveLength(accounts.length);
  expect(accountOf("nobody")).toBeNull();
});

test("a store for businesses is never offered as an ordinary registration", () => {
  expect(groupOf(accountOf("gts")!)).toBe("business");
  expect(groupOf(accountOf("nosolomerch")!)).toBe("needed");
  expect(groupOf(accountOf("gameology")!)).toBe("worth");
  expect(groupOf(accountOf("many-realms")!)).toBe("guest");
});

test("the public data holds store facts only, no fields for a customer", () => {
  const allowed = ["supplier", "to_buy", "audience", "register_url", "sign_in", "evidence", "benefits", "paid_membership", "limits", "automation", "automation_evidence"];
  for (const record of accounts) expect(allowed).toEqual(expect.arrayContaining(Object.keys(record)));
  expect(suppliersJson.length).toBeGreaterThanOrEqual(accounts.length);
});
