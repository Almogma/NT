import { createHash } from "node:crypto";
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import { dataFile, GAME, gameData, OFFICIAL_NAME } from "./game-data";

/** Gives the service worker this build's files, so every page works offline and a new build is noticed. */
function offline(): Plugin {
  let files: string[] = [];
  let out = "";
  return {
    name: "offline",
    apply: "build",
    configResolved(config) {
      out = resolve(config.root, config.build.outDir);
    },
    writeBundle(_, bundle) {
      // Every flag is built, but only those of countries in the data are worth keeping offline.
      const countries = new Set(["suppliers", "channels"].flatMap((name) => JSON.parse(readFileSync(dataFile(name), "utf8")).map((x: { country: string | null }) => x.country?.toLowerCase())));
      files = Object.keys(bundle).filter((name) => /\.(js|css)$/.test(name) || /latin-wght|hebrew-wght/.test(name) || countries.has(/([a-z]{2})-[^/]*\.svg$/.exec(name)?.[1]));
    },
    closeBundle(error) {
      if (error) return; // Else a missing sw.js hides what really failed
      if (existsSync(resolve(out, "logo.png"))) files.push("./logo.png");
      const path = resolve(out, "sw.js");
      const build = createHash("sha256").update(files.toSorted().join()).digest("hex").slice(0, 12);
      writeFileSync(path, readFileSync(path, "utf8").replace("__GAME__", GAME).replace("__BUILD__", build).replace('"__FILES__"', JSON.stringify(files.toSorted())));
    },
  };
}

/** The page's own description names the game before any script runs. */
const description: Plugin = {
  name: "description",
  transformIndexHtml: (page) => page.replace("Naruto Card Game releases", `${OFFICIAL_NAME} releases`),
};

/** Another game gets its own icon and name in place of Naruto's pictures, and none of those stay behind. */
function gameFiles(): Plugin {
  let out = "";
  return {
    name: "game-files",
    apply: (_, { command }) => command === "build" && GAME !== "naruto",
    configResolved(config) {
      out = resolve(config.root, config.build.outDir);
    },
    writeBundle() {
      for (const name of ["logo.png", "cover.jpg", "icon.svg", "icon-192.png", "icon-512.png", "icon-maskable.png", "sets", "bot"]) rmSync(resolve(out, name), { force: true, recursive: true });
      cpSync(new URL(`../games/${GAME}/public/`, import.meta.url), out, { recursive: true });
    },
  };
}

// Relative paths, so the build works under any GitHub Pages repository name.
export default defineConfig({
  base: "./",
  plugins: [gameData, description, gameFiles(), offline()],
  server: { fs: { allow: [".."] } },
  // Vitest keeps compiled modules, and those of one game must not answer for another.
  ...(process.env.VITEST && { test: { fsModuleCachePath: `node_modules/.vitest-cache/${GAME}` } }),
  build: {
    target: "es2022", assetsInlineLimit: 0, chunkSizeWarningLimit: 900,
    // tg/ is the page that opens inside Telegram. The bot is about Naruto only, so no other game has it.
    rolldownOptions: {
      ...(GAME === "naruto" && { input: ["index.html", "tg/index.html"] }),
      // Data and code change on their own days, so a reader who has one of them does not load it again with the other.
      output: { codeSplitting: { groups: [{ name: "stores", test: /\/data\/(suppliers|credibility)\.json/ }, { name: "records", test: /\/data\/(offers|channels|posts|events|watch|accounts|allocations|checkouts|listings|research_backlog)\.json/ }] } },
    },
  },
});
