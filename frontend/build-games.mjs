/** Builds every other game that is ready into a folder of its own inside the site: node build-games.mjs [dist]. See GAMES.md. */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const out = process.argv[2] ?? "dist";
const games = JSON.parse(readFileSync(new URL("../games/games.json", import.meta.url), "utf8"));
for (const { id, path } of games.filter((g) => g.status === "ready" && g.path)) {
  execFileSync(process.execPath, ["node_modules/vite/bin/vite.js", "build", "--outDir", `${out}/${path}`], {
    cwd: new URL(".", import.meta.url),
    env: { ...process.env, VITE_GAME: id },
    stdio: "inherit",
  });
}
