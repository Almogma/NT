import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

/** One file for Cloudflare: `npm run build:bot`, then publish dist-bot/worker.js. */
export default defineConfig({
  publicDir: false,
  build: {
    target: "es2023", outDir: fileURLToPath(new URL("../dist-bot", import.meta.url)), emptyOutDir: true, minify: false,
    lib: { entry: fileURLToPath(new URL("worker.ts", import.meta.url)), formats: ["es"], fileName: () => "worker.js" },
  },
});
