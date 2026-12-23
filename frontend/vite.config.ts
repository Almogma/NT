import { defineConfig } from "vite";

// Relative paths, so the build works under any GitHub Pages repository name.
export default defineConfig({
  base: "./",
  server: { fs: { allow: [".."] } },
  build: { target: "es2022", assetsInlineLimit: 0 },
});
