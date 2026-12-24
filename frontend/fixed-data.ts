import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";

/** Most browser tests count on certain prices and stores, and research changes those every day. They run on a copy that stays the same. */
export const FIXED = process.env.NT_DATA === "fixed";
export const DATA = new URL(FIXED ? "./e2e/data/" : "../data/", import.meta.url);
export const fixedData: Plugin = {
  name: "fixed-data",
  enforce: "pre",
  resolveId: (source) => {
    const name = /^(?:\.\.\/)+data\/([a-z_]+\.json)$/.exec(source)?.[1];
    return name && fileURLToPath(new URL(name, DATA));
  },
};
