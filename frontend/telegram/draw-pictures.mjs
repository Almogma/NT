/** Draws the pictures of the bot's messages from the site's own art, over the official picture of a set where the owner chose one: `node telegram/draw-pictures.mjs`, and then the same with VITE_GAME=one-piece, which adds its blisters, premium sets, boxes and cases. Run both after a change of a product or of src/art.ts. */
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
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
  blister: ["blister_case"],
};

/** How far down a set's picture its faces are, in percent, where a quarter does not show them. */
const FACES = { "eb-02": 85, "eb-05": 0, "op-09": 45, "op-10": 75, "prb-01": 65 };

const server = await createServer({ root, logLevel: "error", server: { port: 5199 } });
await server.listen();
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 960 } });
const OTHER = process.env.VITE_GAME === "one-piece";
// Another game's own files are copied beside it by the build only.
if (OTHER) await page.route("**/sets/*.webp", (route) => route.fulfill({ path: `${root}../games/one-piece/public/sets/${route.request().url().split("/").at(-1)}` }));
await page.goto("http://localhost:5199/");
if (!OTHER) rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const jobs = await page.evaluate(async ([packages, only]) => {
  const { products } = await import("/src/data.ts");
  return products.filter((p) => !only || only.includes(p.kind)).flatMap((p) => [...(only && p.kind === "booster_pack" ? [] : [[p.id, p.id, p.kind]]), ...(packages[p.kind] ?? []).map((unit) => [`${p.id}-${unit}`, p.id, unit])]);
}, [OTHER ? { ...PACKAGES, booster_pack: ["booster_box", "booster_case"] } : PACKAGES, OTHER ? ["blister", "premium", "booster_pack"] : null]);
for (const [name, id, unit] of jobs) {
  // First the drawing alone, to see how much of its frame it fills.
  await page.evaluate(async ([id, unit]) => {
    const { drawing } = await import("/src/art.ts");
    const { productById } = await import("/src/data.ts");
    document.documentElement.dir = "ltr";
    document.body.innerHTML = `<div id="shot" style="position:fixed;inset:0;z-index:9999;overflow:hidden;background:#0f0"><div id="art" style="position:absolute;left:0;top:0;width:1280px;height:960px;transform-origin:0 0">${drawing(productById.get(id), unit)}</div></div>`;
    const svg = document.querySelector("#art > *");
    svg.style.cssText = "display:block;width:100%;height:100%;background:none;border:0;margin:0;max-width:none;max-height:none;filter:none";
    for (const shadow of svg.querySelectorAll(".art-shadow")) shadow.remove();
    await document.fonts.ready;
  }, [id, unit]);
  const alone = (await page.locator("#shot").screenshot()).toString("base64");
  await page.evaluate(async ([id, unit, alone, faces]) => {
    const { themeOf } = await import("/src/art.ts");
    const { productById, setOfProduct } = await import("/src/data.ts");
    const image = await createImageBitmap(new Blob([Uint8Array.from(atob(alone), (c) => c.charCodeAt(0))]));
    const canvas = new OffscreenCanvas(1280, 960).getContext("2d");
    canvas.drawImage(image, 0, 0);
    const { data } = canvas.getImageData(0, 0, 1280, 960);
    let [x, y, right, bottom] = [1280, 960, 0, 0];
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] < 8 && data[i + 1] > 247 && data[i + 2] < 8) continue;
      const [px, py] = [(i / 4) % 1280, Math.floor(i / 4 / 1280)];
      [x, y, right, bottom] = [Math.min(x, px), Math.min(y, py), Math.max(right, px), Math.max(bottom, py)];
    }
    const [w, h] = [right - x, bottom - y];
    const product = productById.get(id);
    const [deep, main, light] = themeOf(product).colours;
    const [W, H] = [1280, 480];
    const official = setOfProduct.get(id)?.picture;
    const shot = document.querySelector("#shot");
    // A low, wide picture keeps the message short on a phone.
    shot.style.cssText = `position:fixed;left:0;top:0;width:${W}px;height:${H}px;z-index:9999;overflow:hidden`;
    shot.style.background = official?.cut_out ? "#fff" : `radial-gradient(circle at 50% 45%, ${main} 0, ${deep} 62%, #120e0b 120%)`;
    shot.insertAdjacentHTML("afterbegin", official
      ? `<img src="./sets/${official.file}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:${official.cut_out ? "contain" : "cover"};object-position:50% ${faces[official.file.replace(".webp", "")] ?? 25}%">`
      : `<div style="position:absolute;left:210px;top:-190px;width:860px;height:860px;box-sizing:border-box;border-radius:50%;border:110px solid ${light};opacity:.10"></div>`);
    const art = document.querySelector("#art");
    // As large as the frame allows, or small in a corner of the set's own picture, where it says how the set is sold.
    const scale = Math.min((official ? 300 : 1060) / w, (official ? 300 : 400) / h);
    const [toX, toY] = official ? [W - 40 - w * scale, H - 30 - h * scale] : [(W - w * scale) / 2, (H - h * scale) / 2];
    art.style.transform = `translate(${toX - x * scale}px,${toY - y * scale}px) scale(${scale})`;
    art.style.filter = "drop-shadow(0 18px 30px #000a)";
    if (official && unit === product.kind && unit !== "blister") art.remove();
    await Promise.all([...document.images].map((i) => i.decode()));
  }, [id, unit, alone, FACES]);
  await page.locator("#shot").screenshot({ path: `${out}/${name}.jpg`, type: "jpeg", quality: 82 });
}
writeFileSync(new URL("pictures.ts", import.meta.url), `/** Made by draw-pictures.mjs: the files in public/bot. */\nexport const PICTURES: readonly string[] = ${JSON.stringify(readdirSync(out).map((name) => name.replace(/\.jpg$/, "")).toSorted(), null, 2)};\n`);
await browser.close();
await server.close();
console.log(`${jobs.length} pictures`);
