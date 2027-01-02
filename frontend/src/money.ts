import type { Money } from "./data";
import { exchange, type Rates } from "./exchange";
import { html, type Html } from "./html";
import { lang, locale } from "./i18n";
import { load, save } from "./store";

export type { Rates };

export const CURRENCIES = ["USD", "ILS", "EUR", "JPY", "GBP", "AUD", "CAD", "SGD", "MYR", "PHP", "HKD", "THB"];

/** Stores ask in these too. They are converted, and not offered as a currency to show prices in. */
const ASKED_IN = ["PLN", "SEK", "NOK", "DKK", "CHF", "MXN", "NZD", "KRW", "TWD", "PEN", "CLP", "HUF", "CZK", "RON"];
/** Every currency a rate is asked for. */
export const RATED = [...CURRENCIES, ...ASKED_IN];

interface Row {
  date: string;
  quote: string;
  rate: number;
}

/** The feed quotes how much of each currency one shekel buys. */
export function parseRates(rows: Row[]): Rates {
  const ilsPer: Record<string, number> = { ILS: 1 };
  for (const { quote, rate } of rows) if (rate > 0) ilsPer[quote.toUpperCase()] = 1 / rate;
  const date = rows.map((r) => r.date).toSorted().at(-1);
  if (!date || !ilsPer.USD) throw new Error("The rate feed returned no usable rates");
  return { ilsPer, date, source: "frankfurter.dev" };
}

/** The currency the reader sees prices in. */
export const displayCurrency = (): string => load("currency", "ILS");

let feed: Rates | null = load<Rates | null>("rates", null);
export let overrides = load<Record<string, number>>("rateOverrides", {});

/** Current rates with the user's own on top, or null when there are none yet. */
export function rates(): Rates | null {
  if (!feed && !Object.keys(overrides).length) return null;
  return {
    ilsPer: { ILS: 1, ...feed?.ilsPer, ...overrides },
    date: feed?.date ?? "",
    source: feed?.source ?? "your own rates",
  };
}

export function setOverride(currency: string, ilsPerUnit: number | null): void {
  const next = { ...overrides };
  if (ilsPerUnit && ilsPerUnit > 0) next[currency] = ilsPerUnit;
  else delete next[currency];
  overrides = next;
  save("rateOverrides", next);
}

export async function refreshRates(): Promise<void> {
  const quotes = RATED.filter((c) => c !== "ILS").join(",");
  const response = await fetch(`https://api.frankfurter.dev/v2/rates?base=ILS&quotes=${quotes}`);
  if (!response.ok) throw new Error(`Rate feed answered ${response.status}`);
  feed = parseRates((await response.json()) as Row[]);
  save("rates", feed);
}

export const convert = (money: Money, to: string, table = rates()): number | null => exchange(money, to, table);

/** Keeps an amount in one piece when it stands inside text of the other direction. */
const isolate = (text: string): string => (lang() === "he" ? `\u2068${text}\u2069` : text);

export function formatMoney(amount: number, currency: string): string {
  const whole = currency === "JPY" || Number.isInteger(amount);
  return isolate(
    new Intl.NumberFormat(lang() === "he" ? locale() : "en", {
      style: "currency",
      currency,
      currencyDisplay: "narrowSymbol",
      minimumFractionDigits: whole ? 0 : 2,
      maximumFractionDigits: whole ? 0 : 2,
    }).format(amount),
  );
}

/** Dollars, pesos and crowns share their signs, so name the currency wherever it could be misread. */
export function formatPrice({ amount, currency }: Money): string {
  const price = formatMoney(amount, currency);
  return /\$|kr/.test(price) || currency === "CNY" ? isolate(`${price} ${currency}`) : price;
}

/** Converted amounts are estimates, so they are shown without cents. */
export const formatAbout = (amount: number, currency: string): string => formatMoney(Math.round(amount), currency);

/** The reader's currency first, and beside it what the shop itself asks. Without a rate the shop's own price stands alone. */
function twoPrices(price: Money): { main: string; own: string | null } {
  const [currency, own] = [displayCurrency(), formatPrice(price)];
  const mine = price.currency === currency ? null : convert(price, currency);
  return mine === null ? { main: own, own: null } : { main: formatAbout(mine, currency), own };
}

/** Only the amount in the reader's currency, for an earlier price that stands beside the one of today. */
export const shortPrice = (price: Money): string => twoPrices(price).main;

export function showPrice(price: Money): Html {
  const { main, own } = twoPrices(price);
  return html`<span class="price"><span>${main}</span>${own !== null && html` <small>(${own})</small>`}</span>`;
}

/** The same in plain text, for a sentence, a menu or a title. */
export function priceText(price: Money): string {
  const { main, own } = twoPrices(price);
  return own === null ? main : `${main} (${own})`;
}
