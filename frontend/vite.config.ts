import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";

/** Gives the service worker this build's files, so every page works offline and a new build is noticed. */
function offline(): Plugin {
  let files: string[] = [];
  return {
    name: "offline",
    apply: "build",
    writeBundle(_, bundle) {
      // Every flag is built, but only those of countries in the data are worth keeping offline.
      const countries = new Set(["suppliers", "channels"].flatMap((name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), "utf8")).map((x: { country: string | null }) => x.country?.toLowerCase())));
      files = Object.keys(bundle).filter((name) => /\.(js|css)$/.test(name) || /latin-wght|hebrew-wght/.test(name) || countries.has(/([a-z]{2})-[^/]*\.svg$/.exec(name)?.[1]));
    },
    closeBundle() {
      const path = new URL("./dist/sw.js", import.meta.url);
      const build = createHash("sha256").update(files.toSorted().join()).digest("hex").slice(0, 12);
      writeFileSync(path, readFileSync(path, "utf8").replace("__BUILD__", build).replace('"__FILES__"', JSON.stringify(files.toSorted())));
    },
  };
}

// Relative paths, so the build works under any GitHub Pages repository name.
export default defineConfig({
  base: "./",
  plugins: [offline()],
  server: { fs: { allow: [".."] } },
  build: { target: "es2022", assetsInlineLimit: 0, chunkSizeWarningLimit: 900 },
});
