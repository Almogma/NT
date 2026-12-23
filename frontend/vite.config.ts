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
      files = Object.keys(bundle).filter((name) => /\.(js|css|svg)$/.test(name) || /latin-wght|hebrew-wght/.test(name));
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
