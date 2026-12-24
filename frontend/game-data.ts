import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";

/** Most browser tests count on certain prices and stores, and research changes those every day. They run on a copy that stays the same. */
export const FIXED = process.env.NT_DATA === "fixed";

/** The game this build is for. See GAMES.md. */
export const GAME = process.env.VITE_GAME || "naruto";
const ROOT = new URL("../", import.meta.url);
const games = JSON.parse(readFileSync(new URL("games/games.json", ROOT), "utf8")) as { id: string; status: string; data: string; official_name: string }[];
const record = games.find((g) => g.id === GAME);
if (!record) throw new Error(`games/games.json has no game "${GAME}"`);

export const OFFICIAL_NAME = record.official_name;

/** About stores, money and shipping, so every game reads the same files. Keep in step with SHARED in backend/ntintel/games.py. */
const SHARED = new Set(["suppliers", "credibility", "accounts", "forwarders", "import_rules", "scoring", "monitoring"]);

/** Where a data file is. A game that lacks one of its own fails to build, so it can never show another game's facts. */
export function dataFile(name: string): URL {
  if (FIXED && GAME === "naruto") return new URL(`e2e/data/${name}.json`, import.meta.url);
  return new URL(`${SHARED.has(name) ? "data" : record!.data}/${name}.json`, ROOT);
}
const HEBREW = fileURLToPath(dataFile("he"));

/** What the private page shows of every game together. An order can be for any of them. */
const TOGETHER = new Set(["products", "offers", "events", "msrp", "estimates", "allocations", "he"]);
/** For the private page only, before gameData. Each product also says which game it is of. */
export const everyGame: Plugin = {
  name: "every-game",
  enforce: "pre",
  load: (id) => {
    const name = [...TOGETHER].find((n) => id === fileURLToPath(dataFile(n)));
    if (!name) return null;
    const read = (url: URL): object => JSON.parse(readFileSync(url, "utf8")) as object;
    const all = games.filter((g) => g.status === "ready").map((g) => ({ game: g.id, data: read(g.id === GAME ? dataFile(name) : new URL(`${g.data}/${name}.json`, ROOT)) }));
    if (name === "he") return JSON.stringify(Object.assign({}, ...all.toReversed().map((x) => x.data)));
    return JSON.stringify(all.flatMap(({ game, data }) => (data as object[]).map((row) => (name === "products" ? { ...row, game } : row))));
  },
};

export const gameData: Plugin = {
  name: "game-data",
  enforce: "pre",
  resolveId: (source) => {
    const name = /^(?:\.\.\/)+data\/([a-z_]+)\.json$/.exec(source)?.[1];
    return name && fileURLToPath(dataFile(name));
  },
  // The Hebrew of the shared files is in Naruto's he.json, so another game reads that too, under its own.
  load: (id) => {
    if (GAME === "naruto" || id !== HEBREW) return null;
    const read = (url: URL | string): object => JSON.parse(readFileSync(url, "utf8"));
    return JSON.stringify({ ...read(new URL("data/he.json", ROOT)), ...read(HEBREW) });
  },
};
