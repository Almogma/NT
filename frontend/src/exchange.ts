/** Money from one currency to another. It knows nothing of the page or the browser, so the Telegram bot uses it too. */
import type { Money } from "./data";

/** ILS value of one unit of each currency, with where it came from. */
export interface Rates {
  ilsPer: Record<string, number>;
  date: string;
  source: string;
}

/** Null when a currency has no rate. */
export function exchange(money: Money, to: string, table: Rates | null): number | null {
  if (money.currency === to) return money.amount;
  const from = table?.ilsPer[money.currency];
  const target = table?.ilsPer[to];
  return from && target ? (money.amount * from) / target : null;
}
