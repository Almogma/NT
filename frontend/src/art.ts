import type { Product } from "./data";
import { game } from "./game";
import { html, type Html } from "./html";

/**
 * Original package illustrations. Bandai's artwork may not be reproduced without permission,
 * so each product gets a drawing built from its kind, code and element instead.
 */
interface Theme {
  kanji: string;
  motif: "gust" | "bolt" | "dune" | "wave";
  /** Deep ground, main colour, light colour. */
  colours: [string, string, string];
}

const GUST: Theme = { kanji: "風", motif: "gust", colours: ["#5a1c06", "#f06a12", "#ffd08a"] };
const BOLT: Theme = { kanji: "雷", motif: "bolt", colours: ["#101a3f", "#3e63c9", "#c9dcff"] };
const DUNE: Theme = { kanji: "砂", motif: "dune", colours: ["#43280f", "#b9803a", "#f3dba6"] };
const WAVE: Theme = { kanji: "気", motif: "wave", colours: ["#06302f", "#1f8f86", "#b8f0e2"] };

const THEMES: Record<string, Theme> = {
  "NT-01": { ...GUST, kanji: "参" },
  "ST-01": GUST,
  "ST-02": BOLT,
  "ST-03": DUNE,
  "DP-01": { ...GUST, kanji: "双", colours: ["#4d0f0c", "#cf3d26", "#ffc08f"] },
};
/** The sea, a voyage, treasure and a flag. The colours tell the many sets of this game apart. */
const VOYAGE: Theme[] = [
  { kanji: "海", motif: "wave", colours: ["#06263f", "#1f78b4", "#bfe4ff"] },
  { kanji: "航", motif: "gust", colours: ["#4a0d10", "#c8372f", "#ffd2b0"] },
  { kanji: "宝", motif: "dune", colours: ["#46300a", "#c08a1e", "#ffe7a6"] },
  { kanji: "旗", motif: "bolt", colours: ["#241440", "#7549b8", "#e2d1ff"] },
  { kanji: "嵐", motif: "gust", colours: ["#06302f", "#1f8f86", "#b8f0e2"] },
];
const BY_KIND: Record<string, Theme> = {
  premium: WAVE,
  accessory: { kanji: "決", motif: "bolt", colours: ["#3a0b0f", "#b3262b", "#ffb59a"] },
  starter_set: { ...GUST, kanji: "忍" },
};
/** Sets that are not listed above still get a stable look of their own. */
const NEXT: Theme[] = game.id === "one-piece" ? VOYAGE : [WAVE, DUNE, BOLT, GUST].map((theme) => ({ ...theme, kanji: "忍" }));

export function themeOf(product: Pick<Product, "code" | "kind">): Theme {
  // The codes of starter decks repeat from game to game, so these looks are for Naruto's alone.
  const known = game.id === "naruto" && ((product.code && THEMES[product.code]) || BY_KIND[product.kind]);
  if (known) return known;
  const seed = [...(product.code ?? product.kind)].reduce((sum, c) => sum + c.charCodeAt(0), 0);
  return NEXT[seed % NEXT.length]!;
}

const MOTIFS: Record<Theme["motif"], string> = {
  gust: "M-10 150C40 120 60 170 110 140M-10 168C30 142 70 188 110 158M20 30C60 4 104 30 88 62 76 86 42 74 50 52 56 38 74 44 70 56",
  bolt: "M78-6 40 62 62 62 26 134 70 74 48 74 96 8M14-6-4 40M108 90 84 150 98 150 78 190",
  dune: "M-10 130C20 108 50 128 110 104M-10 146C30 124 60 146 110 122M-10 164C30 142 66 164 110 142M-10 182C30 162 66 182 110 162",
  wave: "M50 84m-14 0a14 14 0 1 0 28 0a14 14 0 1 0-28 0M50 84m-28 0a28 28 0 1 0 56 0a28 28 0 1 0-56 0M50 84m-44 0a44 44 0 1 0 88 0a44 44 0 1 0-88 0M50 84m-62 0a62 62 0 1 0 124 0a62 62 0 1 0-124 0",
};

let serial = 0;

/** The printed face, 100 by 176, that every package shape is made of. */
function face(theme: Theme, code: string, lang: string): Html {
  const id = `f${++serial}`;
  const [deep, main, light] = theme.colours;
  return html`<defs>
      <linearGradient id="${id}g" x1="0" y1="0" x2="0.7" y2="1"><stop stop-color="${main}" /><stop offset="1" stop-color="${deep}" /></linearGradient>
      <clipPath id="${id}c"><rect width="100" height="176" /></clipPath>
    </defs>
    <g clip-path="url(#${id}c)">
      <rect width="100" height="176" fill="url(#${id}g)" />
      <circle cx="50" cy="72" r="38" fill="${light}" opacity=".92" />
      <path d="${MOTIFS[theme.motif]}" fill="none" stroke="${light}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" opacity=".45" />
      <text x="50" y="93" text-anchor="middle" font-size="58" fill="${deep}" class="art-kanji">${theme.kanji}</text>
      <path d="M0 132 100 118V176H0Z" fill="${deep}" opacity=".88" />
      <text x="9" y="${code ? 156 : 158}" font-size="${code ? 21 : 13}" fill="#fff" class="art-code">${code || game.name.en.toUpperCase()}</text>
      <text x="9" y="169" font-size="8" fill="${light}" class="art-small">${lang === "ja" ? "日本語版" : "ENGLISH"}</text>
    </g>`;
}

const at = (transform: string, ...parts: Html[]): Html => html`<g transform="${transform}">${parts}</g>`;

const crimp = (y: number): Html =>
  html`<path d="M0 ${y}${Array.from({ length: 20 }, () => "l2.5-3 2.5 3").join("")}v8H0Z" fill="#fff" opacity=".28" />`;

function packShape(theme: Theme, code: string, lang: string): Html {
  return html`${face(theme, code, lang)}${crimp(4)}${crimp(169)}<path d="M0 0H22L4 176H0Z" fill="#fff" opacity=".16" />`;
}

/** A standing box: the face, and one side in shadow. */
function boxShape(theme: Theme, code: string, lang: string, depth: number): Html {
  const [deep, main] = theme.colours;
  return html`<path d="M100 0l${depth} 12v150l-${depth} 14Z" fill="${deep}" />
    <path d="M${100 + depth * 0.3} 20l${depth * 0.4} 4v124l-${depth * 0.4} 4Z" fill="${main}" opacity=".35" />
    ${face(theme, code, lang)}`;
}

/** A display box lying on its long side, with packs showing in the open lid. */
function displayShape(theme: Theme, code: string, lang: string): Html {
  const [deep, main, light] = theme.colours;
  return html`<path d="M0 52 34 16H226L196 52Z" fill="${main}" />
    <path d="M14 48 40 22H212L188 48Z" fill="${deep}" />
    ${[0, 1, 2, 3, 4, 5].map((i) => html`<path d="M${34 + i * 26} 46l12-22h18l-10 22Z" fill="${i % 2 ? light : main}" opacity=".9" />`)}
    <path d="M196 52l30-36v96l-30 40Z" fill="${deep}" />
    <clipPath id="d${++serial}"><rect y="52" width="196" height="100" /></clipPath>
    <g clip-path="url(#d${serial})">
      <rect y="52" width="196" height="100" fill="${main}" />
      <circle cx="140" cy="100" r="42" fill="${light}" opacity=".92" />
      <g transform="translate(92 22)"><path d="${MOTIFS[theme.motif]}" fill="none" stroke="${light}" stroke-width="4" opacity=".4" stroke-linecap="round" /></g>
      <text x="140" y="121" text-anchor="middle" font-size="60" fill="${deep}" class="art-kanji">${theme.kanji}</text>
      <path d="M0 52H84L58 152H0Z" fill="${deep}" opacity=".9" />
      <text x="10" y="106" font-size="22" fill="#fff" class="art-code">${code}</text>
      <text x="10" y="124" font-size="9" fill="${light}" class="art-small">${lang === "ja" ? "日本語版" : "ENGLISH"}</text>
    </g>`;
}

function cartonShape(theme: Theme, code: string): Html {
  const [, main] = theme.colours;
  return html`<path d="M0 40 44 6H220L180 40Z" fill="#d9b382" /><path d="M180 40 220 6V122L180 164Z" fill="#8d6538" />
    <rect y="40" width="180" height="124" fill="#bd9059" />
    <path d="M78 40 118 6h24L104 40v36H78Z" fill="#efd9b0" opacity=".75" />
    <circle cx="138" cy="112" r="30" fill="none" stroke="${main}" stroke-width="5" /><text x="138" y="125" text-anchor="middle" font-size="35" fill="${main}" class="art-kanji">${theme.kanji}</text>
    <text x="14" y="122" font-size="24" fill="#3c2811" class="art-code">${code}</text>
    <path d="M14 134h64M14 142h44" stroke="#3c2811" stroke-width="3" opacity=".5" />`;
}

function matShape(theme: Theme): Html {
  const id = `m${++serial}`;
  const other = BOLT.colours;
  return html`<clipPath id="${id}"><path d="M14 34H222L240 150H0Z" /></clipPath>
    <g clip-path="url(#${id})">
      <rect width="240" height="160" fill="${GUST.colours[1]}" /><path d="M132 20 104 160H240V20Z" fill="${other[1]}" />
      <circle cx="58" cy="92" r="36" fill="${GUST.colours[2]}" /><circle cx="184" cy="92" r="36" fill="${other[2]}" />
      <text x="58" y="112" text-anchor="middle" font-size="52" fill="${GUST.colours[0]}" class="art-kanji">風</text>
      <text x="184" y="112" text-anchor="middle" font-size="52" fill="${other[0]}" class="art-kanji">雷</text>
      <path d="M140 20 112 92h20l-18 68" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round" />
    </g>
    <path d="M14 34H222" stroke="${theme.colours[0]}" stroke-width="9" stroke-linecap="round" />`;
}

function shape(product: Product, unit: string): Html {
  const theme = themeOf(product);
  const code = product.code ?? "";
  const lang = product.language;
  switch (unit) {
    case "booster_case":
    case "starter_case":
    case "double_case":
      return at("translate(50 36)", cartonShape(theme, code));
    case "booster_box":
    case "display":
    case "starter_display":
      return at("translate(44 40)", displayShape(theme, code, lang));
    case "booster_pack":
      return html`${at("translate(88 44) rotate(-9 50 88) scale(.94)", packShape(theme, code, lang))}${at("translate(136 30) rotate(5 50 88)", packShape(theme, code, lang))}`;
    case "double_pack":
      return html`${at("translate(74 40) rotate(-8 50 88) scale(.95)", packShape(...(game.id === "naruto" ? [GUST, "NT-01"] as const : [theme, code] as const), lang))}${at("translate(148 36) rotate(8 50 88) scale(.95)", packShape(theme, code, lang))}`;
    case "starter_set":
      if (game.id !== "naruto") return at("translate(98 32)", boxShape(theme, code, lang, 26));
      return html`${at("translate(50 38) scale(.98)", boxShape(GUST, "ST-01", lang, 22))}${at("translate(164 38) scale(.98)", boxShape(BOLT, "ST-02", lang, 22))}`;
    case "premium":
      return html`${[-16, 0, 16].map((angle, i) => at(`translate(${74 + i * 36} ${38 + Math.abs(i - 1) * 10}) rotate(${angle} 50 170) scale(.92)`, html`<rect x="-4" y="-4" width="108" height="184" rx="8" fill="#f4eee6" />`, face({ ...theme, kanji: ["火", "気", "水"][i]! }, "", lang)))}`;
    case "single":
      return at("translate(108 34) rotate(3 50 88)", html`<rect x="-4" y="-4" width="108" height="184" rx="8" fill="#f4eee6" />${face(theme, "", lang)}`);
    case "graded":
      return at("translate(106 24)", html`<rect x="-14" y="-6" width="128" height="196" rx="10" fill="#dfe6ec" opacity=".92" /><rect x="-6" y="2" width="112" height="24" rx="4" fill="${theme.colours[1]}" />${at("translate(8 32) scale(.84)", face(theme, "", lang))}`);
    case "accessory":
      return at("translate(40 38)", matShape(theme));
    default:
      return at("translate(98 32)", boxShape(theme, code, lang, 26));
  }
}

/** Decorative: the product's name always stands beside it as text. */
export function productArt(product: Product, unit: string = product.kind): Html {
  return html`<svg class="art" viewBox="0 0 320 240" aria-hidden="true" focusable="false">
    <ellipse cx="160" cy="218" rx="112" ry="9" class="art-shadow" />
    ${shape(product, unit)}
  </svg>`;
}

/** A ship on the open sea, in the colours of the same scene. */
function seaScene(): Html {
  const swell = (y: number, step: number, rise: number) => `M-${step} ${y}${Array.from({ length: Math.ceil(1200 / step) + 2 }, () => `q${step / 4}-${rise} ${step / 2} 0t${step / 2} 0`).join("")}V420H-${step}Z`;
  return html`<svg class="scene" viewBox="0 0 1200 420" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop class="sky-a" /><stop class="sky-b" offset="1" /></linearGradient>
      <radialGradient id="sun"><stop class="sun-a" /><stop class="sun-b" offset="1" /></radialGradient>
    </defs>
    <rect width="1200" height="420" fill="url(#sky)" />
    <circle cx="880" cy="190" r="130" fill="url(#sun)" />
    <g class="clouds">${[[150, 90, 1], [470, 60, 0.7], [1060, 100, 0.9]].map(([x, y, s]) => html`<path transform="translate(${x!} ${y!}) scale(${s!})" d="M-70 20a22 22 0 0 1 10-42 34 34 0 0 1 62-8 26 26 0 0 1 44 18 17 17 0 0 1 4 32Z" />`)}</g>
    <path class="ridge ridge-1" d="M560 312 600 262 634 276 668 226 706 268 742 252 790 312Z" />
    <path class="ridge ridge-1" d="${swell(306, 150, 9)}" />
    <g class="ship" transform="translate(600 322) scale(.74)"><path class="ridge ridge-3" d="M-92-22H96L70 26H-62ZM-4-22V-168H4V-22ZM-58-22V-112H-52V-22Z" /><path class="sail" d="M-46-150H48C62-118 62-86 48-54H-46C-34-86-34-118-46-150ZM-84-100H-32C-24-82-24-60-32-42H-84C-78-60-78-82-84-100Z" /><path class="flag" d="M4-190H44L34-179 44-168H4Z" /></g>
    <path class="ridge ridge-2" d="${swell(340, 200, 16)}" />
    <path class="ridge ridge-3" d="${swell(382, 260, 16)}" />
  </svg>`;
}

/** The village at sunrise behind the countdown. Drawn for this site. */
export function heroScene(): Html {
  if (game.id !== "naruto") return seaScene();
  const roof = (x: number, y: number, s: number) =>
    html`<path transform="translate(${x} ${y}) scale(${s})" d="M-46 0C-30-4-20-14-14-26H14C20-14 30-4 46 0L40 6H-40ZM-30 6H30V34H-30ZM-36 34C-24 32-16 26-12 20H12C16 26 24 32 36 34L62 42H-62ZM-44 42H44V90H-44Z" />`;
  return html`<svg class="scene" viewBox="0 0 1200 420" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop class="sky-a" /><stop class="sky-b" offset="1" /></linearGradient>
      <radialGradient id="sun"><stop class="sun-a" /><stop class="sun-b" offset="1" /></radialGradient>
    </defs>
    <rect width="1200" height="420" fill="url(#sky)" />
    <g class="sun"><circle cx="880" cy="190" r="140" fill="url(#sun)" />
      <path d="M880 190m-12 0c0-16 26-18 30 0 4 26-34 36-54 14-22-30 4-70 44-66 50 6 70 62 38 100-40 42-112 28-128-28-14-64 40-124 108-114" fill="none" class="sun-line" stroke-width="7" stroke-linecap="round" /></g>
    <path class="ridge ridge-1" d="M0 300 120 232 210 270 340 180 450 262 560 214 700 284 820 226 930 276 1060 196 1200 268V420H0Z" />
    <path class="ridge ridge-2" d="M0 344 150 290 280 330 430 268 590 336 740 296 900 346 1040 288 1200 332V420H0Z" />
    <g class="ridge ridge-3"><path d="M0 380C200 350 420 386 640 372S1040 356 1200 378V420H0Z" />${roof(640, 316, 0.8)}${roof(760, 296, 1.05)}${roof(902, 322, 0.75)}${roof(1010, 306, 0.95)}${roof(1130, 326, 0.7)}</g>
    <g class="leaves">${[[180, 90, 12], [420, 60, -30], [610, 130, 40], [1010, 70, 15], [330, 170, 70]].map(([x, y, r]) => html`<path transform="translate(${x!} ${y!}) rotate(${r!})" d="M0 0C10-12 26-12 34 0 26 10 10 10 0 0Z" />`)}</g>
  </svg>`;
}

/** Initials in place of a shop's logo, which belongs to the shop. */
export function monogram(name: string): Html {
  const words = name.replace(/[^\p{L}\p{N} ]/gu, " ").split(/\s+/).filter(Boolean);
  const letters = (words.length > 1 ? words[0]![0]! + words[1]![0]! : name.slice(0, 2)).toUpperCase();
  const hue = [...name].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 360, 7);
  return html`<span class="monogram" style="--h:${hue}" aria-hidden="true">${letters}</span>`;
}
