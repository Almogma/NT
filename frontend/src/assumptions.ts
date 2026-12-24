/** The purchase someone is working out, shared by the calculator and by every page that shows a landed estimate. */
import { mainProduct, productById, type Money } from "./data";
import { today } from "./dates";
import { landedCost, type LandedCost, type Scenario } from "./landed";
import { rates } from "./money";
import { load, save } from "./store";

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
  lines: [], shipping: null, paymentFeePercent: null, conversionFeePercent: null, dutyPercent: null, vatPercent: 18,
  payOn: today(), expectedOn: launch ?? today(), depositPercent: null, rateShiftPercent: 5, shippingOptions: [],
});

export let draft: Draft = { ...blank(), ...load<Partial<Draft>>("draft", {}) };
export function setDraft(next: Partial<Draft>): boolean {
  draft = { ...blank(), ...next };
  return save("draft", draft);
}

/** One listed unit with the user's own fees and taxes. Shipping belongs to a whole order, so it is left out and reported. */
export const landedUnit = (price: Money): LandedCost | null =>
  landedCost({ ...draft, lines: [{ label: "", quantity: 1, price }], shipping: null }, rates());
