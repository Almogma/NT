/** The purchase someone is working out, shared by the calculator and by the comparison of routes. */
import { mainProduct, productById, type Money } from "./data";
import { today } from "./dates";
import type { Scenario } from "./landed";
import { load, save } from "./store";

/** `vatPercent` stands in older drafts and is not used: the rate comes from the import rules. */
export interface Draft extends Scenario {
  payOn: string;
  expectedOn: string;
  /** What the seller wants up front, in percent of the goods. */
  depositPercent: number | null;
  /** How far exchange rates might move by the time the balance is due. */
  rateShiftPercent: number;
  /** Other shipping offers to compare with the chosen one. */
  shippingOptions: { name: string; price: Money }[];
}

const launch = productById.get(mainProduct)!.release_date;

export const blank = (): Draft => ({
  lines: [], shipping: null, paymentFeePercent: null, conversionFeePercent: null, dutyPercent: null, vatPercent: null,
  payOn: today(), expectedOn: launch ?? today(), depositPercent: null, rateShiftPercent: 5, shippingOptions: [],
});

export let draft: Draft = { ...blank(), ...load<Partial<Draft>>("draft", {}) };
export function setDraft(next: Partial<Draft>): boolean {
  draft = { ...blank(), ...next };
  return save("draft", draft);
}
