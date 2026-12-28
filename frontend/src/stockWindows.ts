import type { History } from "./live";

/** Only observed sold-out → available → sold-out cycles count. A gap in readings
 * cannot tell us how many units sold or the exact time of a sellout. */
export function stockWindows(points: History["points"], now: number) {
  let start: number | null = null;
  let previous: History["points"][number] | undefined;
  const minutes: number[] = [];
  for (const point of points) {
    const at = Date.parse(point.at);
    if (!Number.isFinite(at) || at > now || (previous && at <= Date.parse(previous.at))) {
      start = null;
      previous = undefined;
      continue;
    }
    if (previous?.state === "sold_out" && point.state === "in_stock") start = at;
    if (start !== null && point.state === "sold_out") {
      minutes.push(Math.max(1, Math.round((at - start) / 60_000)));
    }
    if (point.state !== "in_stock") start = null;
    previous = point;
  }
  return minutes;
}
