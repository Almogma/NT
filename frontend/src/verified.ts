/** Which stores belong on the page of verified businesses. A store enters or leaves it by its evidence alone. */
import siteJson from "../../data/site_checks.json";
import { accountOf } from "./accounts";
import { credibilityOf, isIndependent, openRisks, recordOf, type Finding } from "./credibility";
import { suppliers, type Claim, type Supplier } from "./data";

/** What a look at the store's own site found: phishing lists, a look-alike address, a missing certificate. */
export interface SiteCheck {
  supplier: string;
  url: string;
  checked_at: string;
  /** "incomplete" when a part could not be checked. It is never read as safe. */
  result: "passed" | "failed" | "incomplete";
  checks: (Pick<Claim, "url" | "checked_at" | "text" | "text_he"> & { id: string; result: "passed" | "failed" | "unknown" })[];
}
const sites = new Map((siteJson as SiteCheck[]).map((c) => [c.supplier, c]));
export const siteCheck = (id: string): SiteCheck | null => sites.get(id) ?? null;

/** Such as pre-orders cancelled, or recent complaints about delivery. */
const SERIOUS = 3;
const IDENTITY = ["registration", "premises", "address", "legal_notice"] as const;
type Proof = (typeof IDENTITY)[number];

/** The strongest finding on who runs the store. Findings from outside the store come before what it says itself. */
export function identityProof(id: string): (Finding & { topic: Proof }) | null {
  const found = (recordOf.get(id)?.findings ?? []).filter((f): f is Finding & { topic: Proof } => f.direction === "supports" && (IDENTITY as readonly string[]).includes(f.topic));
  return found.toSorted((a, b) => Number(isIndependent(b)) - Number(isIndependent(a)) || IDENTITY.indexOf(a.topic) - IDENTITY.indexOf(b.topic))[0] ?? null;
}

/** Whether an ordinary buyer can order. A wholesaler counts only when it says that anyone may. */
export const sellsToAnyone = (s: Supplier): boolean => {
  const audience = accountOf(s.id)?.audience ?? null;
  return audience !== "business" && (s.kind === "retailer" || (s.kind === "wholesaler" && audience === "anyone"));
};

export type Missing = "identity" | "risk" | "site" | "site_failed";
/** What keeps a store with a good score off the list. Null when the score itself is missing or low, or it sells to businesses only. */
export function missing(s: Supplier): Missing[] | null {
  const { band } = credibilityOf(s.id);
  if ((band !== "high" && band !== "credible") || !sellsToAnyone(s) || s.status === "high_risk" || s.status === "blacklisted") return null;
  const proof = identityProof(s.id);
  const out: Missing[] = [];
  if (!proof || !isIndependent(proof)) out.push("identity");
  if (openRisks(s, recordOf.get(s.id)).some((r) => r.severity >= SERIOUS)) out.push("risk");
  const site = siteCheck(s.id)?.result;
  if (site !== "passed") out.push(site === "failed" ? "site_failed" : "site");
  return out;
}

const byScore = (a: Supplier, b: Supplier): number => credibilityOf(b.id).score! - credibilityOf(a.id).score!;
export const verifiedStores = (): Supplier[] => suppliers.filter((s) => missing(s)?.length === 0).toSorted(byScore);
export const nearlyVerified = (): Supplier[] => suppliers.filter((s) => (missing(s)?.length ?? 0) > 0).toSorted((a, b) => missing(a)!.length - missing(b)!.length || byScore(a, b));
