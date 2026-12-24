import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { FIXED, fixedData } from "../fixed-data";

/** Builds the private page's own files beside a copy of the page: `node desk/rates.mjs /tmp/rates.json && DESK_RATES=/tmp/rates.json npm run build:desk`, then publish dist-desk. */
const here = (path: string): string => fileURLToPath(new URL(path, import.meta.url));
/** Made up, for desk/check.mjs. */
const SAMPLE = { ilsPer: { ILS: 1, USD: 3, EUR: 3.5, JPY: 0.02, GBP: 4, AUD: 2, CAD: 2.2 }, date: "2026-12-24", source: "sample" };
const rates = FIXED ? SAMPLE : process.env.DESK_RATES ? JSON.parse(readFileSync(process.env.DESK_RATES, "utf8")) : null;
export default defineConfig({
  root: here("."),
  base: "./",
  publicDir: false,
  define: { __RATES__: JSON.stringify(rates), __FACTS__: JSON.stringify(new Date().toISOString().slice(0, 10)) },
  plugins: [...(FIXED ? [fixedData] : []), { name: "page", generateBundle(_, bundle) {
    // The site's labels can load a flag for each country. The page shows none, so the files stay out.
    for (const file of Object.keys(bundle)) if (/^desk-[a-z]{2}\.js$/.test(file)) delete bundle[file];
    this.emitFile({ type: "asset", fileName: "index.html", source: readFileSync(here("../../account-desk/index.html"), "utf8") });
  } }],
  build: {
    target: "es2022", outDir: here("../dist-desk"), emptyOutDir: true, assetsInlineLimit: 0, modulePreload: false, chunkSizeWarningLimit: 3000, cssCodeSplit: false,
    rollupOptions: { input: here("main.ts"), output: { entryFileNames: "desk.js", chunkFileNames: "desk-[name].js", assetFileNames: (a) => (a.names[0]?.endsWith(".css") ? "desk.css" : "desk-[name].js") } },
  },
});
