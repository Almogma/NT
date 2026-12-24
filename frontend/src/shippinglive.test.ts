import { describe, expect, it } from "vitest";
import type { LaidShipping } from "./cloud";
import { supplierById, type Claim } from "./data";
import { destinationsOf } from "./destinations";
import { applyShipping, laidOver } from "./shippinglive";

const shop = supplierById.get("olli-baba")!;
const held = { shipping: shop.shipping, ships_to_israel: shop.ships_to_israel };
const now = "2027-01-02T08:00:00Z";
const claim = { ...shop.shipping.evidence[0]!, checked_at: now } satisfies Claim;
const lost: LaidShipping = { supplier: shop.id, israel: { status: "no", evidence: [claim] }, usa: null, reverify: false };

describe("the newest reading of shipping", () => {
  it("takes the place of what the site was built with, and leaves nothing behind when it is gone", () => {
    applyShipping([lost]);
    expect(shop.ships_to_israel).toBe(false);
    expect(destinationsOf(shop, "2027-01-02").israel).toMatchObject({ status: "unsupported", checkedAt: now });
    expect(shop.shipping.carriers).toEqual(held.shipping.carriers);
    applyShipping([]);
    expect(shop.shipping).toBe(held.shipping);
    expect(shop.ships_to_israel).toBe(held.ships_to_israel);
  });

  it("does not undo a later look by the research", () => {
    const old = { ...lost, israel: { status: "no" as const, evidence: [{ ...claim, checked_at: "2026-01-01T00:00:00Z" }] } };
    expect(laidOver(held, old).shipping.status).toBe(held.shipping.status);
  });

  it("asks for another look after failures, and keeps what was known", () => {
    applyShipping([{ supplier: shop.id, israel: null, usa: null, reverify: true }]);
    expect(destinationsOf(shop, "2026-12-25").israel).toMatchObject({ status: "reverify", before: "verified" });
    applyShipping([]);
  });
});
