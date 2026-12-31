/** The sums of ways.ts with the stores and products of this site. */
import { productById, supplierById } from "./data";
import { ways } from "./ways";

export * from "./ways";
export const { routeCost, compareRoutes } = ways({
  shop: (id) => {
    const s = supplierById.get(id);
    return s && { country: s.country, israel: s.shipping.status, rates: s.shipping.rates ?? [], israel_rate: s.shipping.israel_rate, usa_duty: s.shipping.usa_duty?.paid };
  },
  product: (id) => productById.get(id),
});
