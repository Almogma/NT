import { defineConfig, devices } from "@playwright/test";

const [REAL, FIXED] = ["http://localhost:4173/", "http://localhost:4174/"];
/** These open every page with the data that is about to be published. All others use the copy in e2e/data. */
const ON_REAL_DATA = /(published|access|games)\.spec\.ts/;

export default defineConfig({
  testDir: "e2e",
  forbidOnly: Boolean(process.env.CI),
  webServer: [
    { command: "npm run build && npm run preview -- --port 4173 --strictPort --bypass-lock", url: REAL },
    { command: "npx vite build --outDir dist-fixed && npm run preview -- --outDir dist-fixed --port 4174 --strictPort --bypass-lock", url: FIXED, env: { NT_DATA: "fixed" } },
  ],
  projects: [
    { name: "desktop", testIgnore: ON_REAL_DATA, use: { ...devices["Desktop Chrome"], baseURL: FIXED } },
    { name: "phone", testIgnore: ON_REAL_DATA, use: { ...devices["Pixel 7"], baseURL: FIXED } },
    { name: "real data, desktop", testMatch: ON_REAL_DATA, use: { ...devices["Desktop Chrome"], baseURL: REAL } },
    { name: "real data, phone", testMatch: ON_REAL_DATA, use: { ...devices["Pixel 7"], baseURL: REAL } },
  ],
});
