/** What stores say about customer accounts. Public facts only: whether the owner has one is never on this site. */
import accountsJson from "../../data/accounts.json";
import { supplierById, type Claim, type Supplier } from "./data";

export type BenefitKind = "buying" | "prices" | "early_access" | "invitations" | "wholesale" | "cases" | "coupons" | "points";
export interface AccountAccess {
  supplier: string;
  to_buy: "required" | "optional" | "unknown";
  audience: "anyone" | "business" | null;
  register_url: string | null;
  sign_in: "password" | "email_code" | null;
  evidence: Claim[];
  /** `free` is null when the store does not say. */
  benefits: { kind: BenefitKind; free: boolean | null; evidence: Claim }[];
  paid_membership: Claim | null;
  limits: Claim[];
  automation: "barred" | "not_stated" | "unchecked";
  automation_evidence: Claim | null;
}

export const accounts = accountsJson as AccountAccess[];
const bySupplier = new Map(accounts.map((a) => [a.supplier, a]));
export const accountOf = (id: string): AccountAccess | null => bySupplier.get(id) ?? null;

/** Where a store belongs on the page. A store for businesses only comes first: that decides whether one may register at all. */
export const ACCOUNT_GROUPS = ["needed", "worth", "business", "guest"] as const;
export type AccountGroup = (typeof ACCOUNT_GROUPS)[number];
export function groupOf(a: AccountAccess): AccountGroup {
  if (a.audience === "business" || supplierById.get(a.supplier)?.kind === "distributor") return "business";
  if (a.to_buy === "required") return "needed";
  return a.benefits.length > 0 ? "worth" : "guest";
}

export const withAccounts = (): { store: Supplier; access: AccountAccess }[] =>
  accounts.flatMap((access) => {
    const store = supplierById.get(access.supplier);
    return store ? [{ store, access }] : [];
  });
