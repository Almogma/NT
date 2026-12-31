import { existsSync, readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

const read = (path: string): unknown => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"));
/** The keys that every record at a place has, and those that any of them has. */
function keysOf(value: unknown, at = "", found = new Map<string, { every: Set<string>; any: Set<string> }>()): typeof found {
  if (Array.isArray(value)) for (const v of value) keysOf(v, `${at}[]`, found);
  else if (value && typeof value === "object") {
    const keys = new Set(Object.keys(value)), known = found.get(at);
    found.set(at, known ? { every: known.every.intersection(keys), any: known.any.union(keys) } : { every: keys, any: keys });
    for (const [key, v] of Object.entries(value)) keysOf(v, `${at}.${key}`, found);
  }
  return found;
}

// The keys of he.json are the sentences themselves.
it.each(readdirSync(new URL("../e2e/data", import.meta.url)).filter((f) => f !== "he.json"))("the frozen %s has the keys of the real one", (file) => {
  expect(existsSync(new URL(`../../data/${file}`, import.meta.url))).toBe(true);
  const [real, frozen] = [keysOf(read(`../data/${file}`)), keysOf(read(`e2e/data/${file}`))];
  const apart = [...real].flatMap(([at, { every, any }]) => {
    const copy = frozen.get(at);
    return copy ? [...every.difference(copy.every), ...copy.any.difference(any)].map((key) => `${at}.${key}`) : [];
  });
  expect(apart).toEqual([]);
});
