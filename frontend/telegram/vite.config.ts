import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

/** Of the site's many texts the bot uses a few groups. The rest would only make it heavier to start. */
const USED = /^(opp\.(reason|limit|tier)|door|state|kind|lang|allocation\.level)\./;

/** One file for Cloudflare: `npm run build:bot`, then publish dist-bot/worker.js. */
export default defineConfig({
  publicDir: false,
  plugins: [{
    name: "fewer-texts",
    transform: (code, id) => (/src\/messages\/\w+\.ts$/.test(id) ? code.split("\n").filter((line) => { const key = /^\s+"([\w.]+)": \[/.exec(line)?.[1]; return !key || USED.test(key); }).join("\n") : null),
  }],
  build: {
    target: "es2023", outDir: fileURLToPath(new URL("../dist-bot", import.meta.url)), emptyOutDir: true, minify: true,
    lib: { entry: fileURLToPath(new URL("index.ts", import.meta.url)), formats: ["es"], fileName: () => "worker.js" },
  },
});
