/** Lays the newest automatic readings of shipping over the supplier records of the site. */
import type { LaidShipping } from "./cloud";
import { supplierById, type Claim, type Supplier } from "./data";

type Record = Pick<Supplier, "shipping" | "ships_to_israel">;
/** What data/suppliers.json says, so that a reading that is gone leaves nothing behind. */
const original = new Map<string, Record>();

const newest = (evidence: Claim[]): number => Math.max(0, ...evidence.map((c) => Date.parse(c.checked_at)));

/** The site may hold a later look by the research than the last pass knew. */
const isNewer = (reading: Claim[], held: Claim[]): boolean => newest(reading) >= newest(held);

export function laidOver({ shipping, ships_to_israel }: Record, laid: LaidShipping): Record {
  const next = { ...shipping, reverify: laid.reverify };
  let israel = ships_to_israel;
  if (laid.israel && isNewer(laid.israel.evidence, shipping.evidence)) {
    Object.assign(next, laid.israel);
    israel = laid.israel.status === "confirmed";
  }
  if (laid.usa && isNewer(laid.usa.evidence, shipping.usa?.evidence ?? [])) next.usa = laid.usa;
  return { shipping: next, ships_to_israel: israel };
}

export function applyShipping(all: LaidShipping[]): void {
  for (const [id, record] of original) Object.assign(supplierById.get(id)!, record);
  for (const laid of all) {
    const supplier = supplierById.get(laid.supplier);
    if (!supplier) continue;
    if (!original.has(supplier.id)) original.set(supplier.id, { shipping: supplier.shipping, ships_to_israel: supplier.ships_to_israel });
    Object.assign(supplier, laidOver(original.get(supplier.id)!, laid));
  }
}
