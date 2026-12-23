import type { Money } from "./data";
import { addDays, daysBetween } from "./dates";
import { convert, type Rates } from "./money";

export interface Line {
  label: string;
  quantity: number;
  price: Money;
  /** The listing it came from, so the price can be measured against the official one. */
  offer?: string;
}

/** A null means "not known yet". It is reported as missing and never counted as zero. */
export interface Scenario {
  lines: Line[];
  shipping: Money | null;
  paymentFeePercent: number | null;
  conversionFeePercent: number | null;
  dutyPercent: number | null;
  vatPercent: number | null;
}

export type Part = "shipping" | "payment_fee" | "conversion_fee" | "duty" | "vat";

export interface LandedCost {
  goods: number;
  shipping: number | null;
  fees: number | null;
  duty: number | null;
  vat: number | null;
  /** Sum of the known parts, in shekels. */
  total: number;
  /** Parts the total leaves out. */
  missing: Part[];
}

/** Returns null when a line's currency has no exchange rate. */
export function landedCost(scenario: Scenario, rates: Rates | null): LandedCost | null {
  let goods = 0;
  for (const { price, quantity } of scenario.lines) {
    const each = convert(price, "ILS", rates);
    if (each === null) return null;
    goods += each * quantity;
  }
  const missing: Part[] = [];
  const known = (value: number | null, name: Part): number => {
    if (value === null) missing.push(name);
    return value ?? 0;
  };

  const shipping = scenario.shipping && convert(scenario.shipping, "ILS", rates);
  const shippingKnown = known(shipping, "shipping");
  const paid = goods + shippingKnown;

  const paymentFee = known(scenario.paymentFeePercent, "payment_fee");
  const conversionFee = known(scenario.conversionFeePercent, "conversion_fee");
  const fees =
    scenario.paymentFeePercent === null && scenario.conversionFeePercent === null
      ? null
      : (paid * (paymentFee + conversionFee)) / 100;

  const duty = scenario.dutyPercent === null ? null : (paid * scenario.dutyPercent) / 100;
  known(duty, "duty");
  // Import VAT applies to goods, shipping and duty together.
  const vat = scenario.vatPercent === null ? null : ((paid + (duty ?? 0)) * scenario.vatPercent) / 100;
  known(vat, "vat");

  return { goods, shipping, fees, duty, vat, total: paid + (fees ?? 0) + (duty ?? 0) + (vat ?? 0), missing };
}

/** PayPal accepts an "item not received" dispute up to 180 days after payment. */
export const PAYPAL_DISPUTE_DAYS = 180;

export function disputeWindow(paidOn: string, expectedOn: string): { endsOn: string; spareDays: number } {
  const endsOn = addDays(paidOn, PAYPAL_DISPUTE_DAYS);
  return { endsOn, spareDays: daysBetween(expectedOn, endsOn) };
}

export interface PaymentPlan {
  deposit: number;
  balance: number;
  /** The balance if exchange rates move against the buyer by the given share before it is due. */
  worst: number;
}
/** Splits an order into what is paid now and what is paid later, in shekels. */
export function paymentPlan(goods: number, depositPercent: number, rateShiftPercent: number): PaymentPlan {
  const deposit = (goods * depositPercent) / 100;
  const balance = goods - deposit;
  return { deposit, balance, worst: balance * (1 + rateShiftPercent / 100) };
}
