import type { Product } from "./data";

/** How many boxes a unit holds, or null when it is not a whole number of boxes. */
export function boxesIn(unit: string, product: { units: Pick<Product["units"][number], "kind" | "quantity">[] }): number | null {
  if (unit === "booster_box") return 1;
  if (unit === "booster_case") return product.units.find((u) => u.kind === unit)?.quantity ?? null;
  return null;
}
