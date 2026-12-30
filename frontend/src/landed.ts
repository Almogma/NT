import { addDays, daysBetween } from "./dates";

export * from "./landedcost";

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
