import { expect, it } from "vitest";

const texts = (files: Record<string, unknown>) => new Map(Object.entries(files as Record<string, string>).map(([path, text]) => [path.split("/").at(-1)!, text]));
const real = texts(import.meta.glob("../../data/*.json", { query: "?raw", import: "default", eager: true }));
const fixed = texts(import.meta.glob("../e2e/data/*.json", { query: "?raw", import: "default", eager: true }));

type Keys = Map<string, { every: string[]; any: string[] }>;
/** The keys that every record at a place has, and those that any of them has. */
function keysOf(value: unknown, at = "", found: Keys = new Map()): Keys {
  if (Array.isArray(value)) for (const v of value) keysOf(v, `${at}[]`, found);
  else if (value && typeof value === "object") {
    const keys = Object.keys(value), known = found.get(at);
    found.set(at, known ? { every: known.every.filter((k) => keys.includes(k)), any: [...new Set([...known.any, ...keys])] } : { every: keys, any: keys });
    for (const [key, v] of Object.entries(value)) keysOf(v, `${at}.${key}`, found);
  }
  return found;
}

// The keys of he.json are the sentences themselves.
it.each([...fixed.keys()].filter((f) => f !== "he.json"))("the fixed %s has the keys of the real one", (file) => {
  const [now, copy] = [real, fixed].map((all) => keysOf(JSON.parse(all.get(file)!))) as [Keys, Keys];
  const apart = [...now].flatMap(([at, { every, any }]) => {
    const old = copy.get(at);
    return old ? [...every.filter((k) => !old.every.includes(k)), ...old.any.filter((k) => !any.includes(k))].map((key) => `${at}.${key}`) : [];
  });
  expect(apart).toEqual([]);
});
