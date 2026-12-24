/** Draws the pictures of the bot's messages from the site's own art: `node telegram/draw-pictures.mjs`. Run it after a change of a product or of src/art.ts. */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { chromium } from "@playwright/test";

const root = fileURLToPath(new URL("..", import.meta.url));
const out = `${root}public/bot`;
/** What each kind of product is sold as. */
const PACKAGES = {
  booster_pack: ["booster_box", "booster_case", "blister", "blister_case"],
  starter_deck: ["starter_display", "starter_case"],
  double_pack: ["display", "double_case"],
};

const server = await createServer({ root, logLevel: "error", server: { port: 5199 } });
await server.listen();
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto("http://localhost:5199/");
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const jobs = await page.evaluate(async (packages) => {
  const { products } = await import("/src/data.ts");
  return products.flatMap((p) => [[p.id, p.id, p.kind], ...(packages[p.kind] ?? []).map((unit) => [`${p.id}-${unit}`, p.id, unit])]);
}, PACKAGES);
for (const [name, id, unit] of jobs) {
  await page.evaluate(async ([id, unit]) => {
    const { productArt, themeOf } = await import("/src/art.ts");
    const { productById } = await import("/src/data.ts");
    const product = productById.get(id);
    const [deep, main, light] = themeOf(product).colours;
    document.documentElement.dir = "ltr";
    document.body.innerHTML = `<div id="shot" style="position:fixed;inset:0;z-index:9999;display:grid;place-items:center;overflow:hidden;background:radial-gradient(circle at 50% 45%, ${main} 0, ${deep} 62%, #120e0b 120%)">
      <div style="position:absolute;width:640px;height:640px;border-radius:50%;border:90px solid ${light};opacity:.10"></div><div id="art" style="position:relative;width:840px;height:630px;filter:drop-shadow(0 24px 40px #0008)">${productArt(product, unit)}</div></div>`;
    const art = document.querySelector("#art > *");
    art.style.cssText = "display:block;width:100%;height:100%;background:none;border:0;margin:0";
    await document.fonts.ready;
    await Promise.all([...document.images].map((i) => { i.loading = "eager"; return i.decode().catch(() => {}); }));
  }, [id, unit]);
  await page.locator("#shot").screenshot({ path: `${out}/${name}.jpg`, type: "jpeg", quality: 82 });
}
writeFileSync(new URL("pictures.ts", import.meta.url), `/** Made by draw-pictures.mjs: the files in public/bot. */\nexport const PICTURES: readonly string[] = ${JSON.stringify(jobs.map(([name]) => name).toSorted(), null, 2)};\n`);
await browser.close();
await server.close();
console.log(`${jobs.length} pictures`);
