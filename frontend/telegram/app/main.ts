/** The offers as a designed page inside Telegram. It reads what the monitoring publishes, and holds nothing private. */
import "@fontsource-variable/instrument-sans";
import "@fontsource-variable/assistant";
import "@fontsource-variable/rubik";
import "./app.css";
import { Html, html } from "../../src/html";
import { icon, type Icon } from "../../src/icons";
import { doorLine, doorText } from "../door";
import { SITE, hash, links, picture, premium, web } from "../render";
import { CURRENCIES, DEFAULTS } from "../settings";
import { ships } from "../shipping";
import { HOT, OPEN, TRUSTED, best, isBlister, isCase, isNaruto, orderable, reliable, trusted } from "../trust";
import type { Card, Cards } from "../types";
import { Voice } from "../words";
import { hear, inside, mountLinks, tell } from "./telegram";

const DATA = "https://raw.githubusercontent.com/Almogma/NT/live-data/cards.json";
const flags = import.meta.glob<string>("../../node_modules/flag-icons/flags/4x3/??.svg", { query: "?url", import: "default", eager: true });

const asked = new URLSearchParams(location.search);
const language = asked.get("lang") === "en" ? "en" : "he";
const currency = CURRENCIES.find((c) => c === asked.get("cur")) ?? DEFAULTS.currency;
const he = language === "he";
const say = (en: string, hebrew: string): string => (he ? hebrew : en);

const LISTS = {
  cases: { name: say("Cases", "קייסים"), icon: "box", of: (c: Card) => isNaruto(c) && isCase(c) },
  boxes: { name: say("Boxes", "בוקסים"), icon: "layers", of: (c: Card) => isNaruto(c) && c.product.unit === "booster_box" },
  hot: { name: say("Hot", "חמות"), icon: "flame", of: (c: Card) => isNaruto(c) && HOT.has(c.tier) },
  all: { name: say("All", "הכול"), icon: "grid", of: isNaruto },
  onepiece: { name: say("One Piece", "וואן פיס"), icon: "card", of: isBlister },
} satisfies Record<string, { name: string; icon: Icon; of: (c: Card) => boolean }>;
type List = keyof typeof LISTS;

let list: List = Object.hasOwn(LISTS, asked.get("list") ?? "") ? (asked.get("list") as List) : "cases";
let edition = "";
let sort: "trust" | "price" = "trust";
let data: Cards | null = null;
let voice = new Voice({ language, currency });

const app = document.querySelector<HTMLElement>("#app")!;
document.documentElement.lang = language;
document.documentElement.dir = he ? "rtl" : "ltr";

// ---------- Parts ----------

const score = (c: Card): number | null => c.supplier?.credibility ?? null;
const flag = (country: string | null | undefined): Html | false => {
  const file = country && flags[`../../node_modules/flag-icons/flags/4x3/${country.toLowerCase()}.svg`];
  return file ? html`<img class="flag" src="${file}" alt="" width="20" height="15" />` : false;
};
const place = (country: string | null | undefined): string => voice.country(country)?.replace(/^\S+ /, "") ?? "";
const photo = (c: Card): string => (picture(c.product.id, c.product.unit) ?? `${SITE}bot/nt-01-en.jpg`).replace(SITE, "../");
const name = (c: Card): string => [c.product.code ?? c.product.name, voice.unit(c.product.unit)].filter(Boolean).join(" · ");

/** The ring fills with the score. Its colour says the same as the number beside it. */
function ring(n: number | null): Html {
  const kind = n === null ? "none" : n >= 85 ? "high" : n >= TRUSTED ? "good" : "low";
  return html`<span class="ring ${kind}" style="--n:${n ?? 0}" role="img" aria-label="${n === null ? say("No credibility score", "אין ציון אמינות") : say(`Credibility ${n} of 100`, `אמינות ${n} מתוך 100`)}"><b>${n ?? "?"}</b></span>`;
}

function amounts(c: Card): { main: string; other: string | null } | null {
  const { minor, currency: paid, ils } = c.price;
  if (minor === null || !paid) return null;
  const real = voice.money({ minor, currency: paid });
  const own = paid === currency ? null : voice.about(ils);
  return own ? { main: own, other: real } : { main: real, other: null };
}

/** Where the price stands against the reference, which is the middle of the line. */
function gauge(c: Card): Html | false {
  const text = premium(voice, c);
  if (!text || c.price.premium === null) return false;
  const at = Math.max(4, Math.min(96, 50 + c.price.premium / 2));
  const kind = c.price.premium <= 0 ? "low" : c.price.premium <= 15 ? "fair" : "high";
  return html`<div class="gauge ${kind}"><span class="track"><i style="inset-inline-start:${at}%"></i></span><span class="says">${text}</span></div>`;
}

/** The line of a push, without its picture and its bold letters. */
const home = (c: Card): Html | false => { const text = doorLine(voice, c)?.replace(/^🏠 |<\/?b>/g, ""); return text ? html`<span class="home">${icon("home")}${text}</span>` : false; };
function homeFull(c: Card): Html | false {
  const door = doorText(voice, c);
  return door !== null && html`<h3>${door.title}</h3>${door.none && html`<p>${door.none}</p>`}
    <dl>${door.ways.map((w) => html`<div><dt>${w.name}</dt><dd>${w.sum}${w.without && html`<small class="without">${w.without}</small>`}</dd></div>`)}</dl>
    ${door.made && html`<details><summary>${door.made.title}</summary><dl>${door.made.parts.map((p) => html`<div><dt>${p.name}</dt><dd>${p.price}</dd></div>`)}</dl></details>`}
    ${door.notes.length > 0 && html`<ul class="points">${door.notes.map((n) => html`<li>${icon("question")}${n}</li>`)}</ul>`}`;
}

const chip = (label: string, answer: boolean | null): Html => {
  const [kind, mark, means] = answer === null ? ["unknown", "question", say("not known", "לא ידוע")] as const : answer ? ["yes", "check", say("ships", "שולחת")] as const : ["no", "cross", say("does not ship", "לא שולחת")] as const;
  return html`<span class="chip ${kind}">${icon(mark)}${label}<span class="sr">: ${means}</span></span>`;
};
const shipping = (c: Card): Html => html`<div class="chips">${chip(voice.t("to.israel"), ships(c.shipping.israel))}${chip(voice.t("to.usa"), ships(c.shipping.usa))}${chip("ShipMyCards", ships(c.shipping.shipmycards))}</div>`;

const large = (c: Card): Html => {
  const cost = amounts(c);
  return html`<li><button type="button" class="card" data-offer="${hash(c.id)}">
    <span class="photo"><img src="${photo(c)}" alt="" width="1280" height="720" /><span class="state ${OPEN.has(c.purchase.state) && "open"}">${voice.stateOf(c)}</span><span class="edition">${voice.edition(c.product.language)}</span></span>
    <span class="body">
      <span class="what">${name(c)}${c.product.language_stated === false && html` · ${voice.site("lang.unstated")}`}</span>
      <span class="cost">${cost ? html`<b>${cost.main}</b>${cost.other && html`<small>${cost.other}</small>`}${c.price.kind === "deposit" && html`<small>${voice.t("price.deposit")}</small>`}` : html`<small>${voice.t("price.none")}</small>`}</span>
      ${home(c)}
      ${gauge(c)}
      <span class="shop">${ring(score(c))}<span><b>${c.supplier?.name}</b><small>${flag(c.supplier?.country)}${place(c.supplier?.country)}</small></span></span>
      ${shipping(c)}
    </span>
  </button></li>`;
};

// ---------- The page ----------

function shown(): Card[] {
  const found = data!.cards.filter((c) => orderable(c, Date.now()) && reliable(c.supplier) && LISTS[list].of(c) && (!edition || c.product.language === edition));
  const cheap = (a: Card, b: Card): number => (a.price.ils ?? 1e9) - (b.price.ils ?? 1e9);
  return found.toSorted((a, b) => (sort === "price" ? cheap(a, b) : best(a, b)));
}

function draw(): void {
  if (!data) return;
  const found = shown();
  const good = found;
  const near = list === "hot" && !found.length ? data.cards.filter((c) => orderable(c, Date.now()) && isNaruto(c) && c.tier === "interesting" && reliable(c.supplier)).toSorted(best).slice(0, 3) : [];
  const press = (kind: string, value: string, label: string, on: boolean): Html => html`<button type="button" data-${new Html(kind)}="${value}" aria-pressed="${String(on)}">${label}</button>`;
  app.innerHTML = String(html`
    <header>
      <div><h1>${LISTS[list].name}</h1><p><i class="dot"></i>${say("Data from ", "נתונים מ-")}${voice.moment(data.generated_at)}</p></div>
      <img src="../icon.svg" alt="" width="44" height="44" />
    </header>
    <nav aria-label="${say("Lists", "רשימות")}">${(Object.keys(LISTS) as List[]).map((l) => html`<button type="button" data-list="${l}" aria-pressed="${String(l === list)}">${icon(LISTS[l].icon)}${LISTS[l].name}</button>`)}</nav>
    <main>
      <div class="tools">
        <div class="segment">${press("edition", "", say("Any language", "כל השפות"), !edition)}${press("edition", "en", voice.edition("en"), edition === "en")}${press("edition", "ja", voice.edition("ja"), edition === "ja")}</div>
        <div class="segment">${press("sort", "trust", say("Reliability", "אמינות"), sort === "trust")}${press("sort", "price", say("Price", "מחיר"), sort === "price")}</div>
      </div>
      <section>
        <h2>${icon("shield")}${say("Reliable shops", "חנויות אמינות")}<span>${good.length}</span></h2>
        ${good.length ? html`<ul class="cards">${good.map(large)}</ul>` : html`<p class="empty">${list === "hot" ? say("No offer passes every check right now. The bar is not lowered to fill the list.", "כרגע אין הצעה שעוברת את כל הבדיקות. הרף לא יורד כדי למלא את הרשימה.") : say(`No shop with a score of ${TRUSTED} or more offers this right now. The bot writes when one does.`, `כרגע אין הצעה כזאת בחנות עם ציון ${TRUSTED} ומעלה. הבוט יכתוב כשתהיה.`)}</p>`}
      </section>
      ${near.length > 0 && html`<section><h2>${icon("target")}${say("The closest ones", "הכי קרובות לזה")}<span>${near.length}</span></h2><ul class="cards">${near.map(large)}</ul></section>`}
    </main>
    <footer>${say("Only what can be ordered now, at shops with a score of 70 or more. An unofficial app. Shops are read in rounds, not in real time.", "מוצג רק מה שאפשר להזמין עכשיו, בחנויות עם ציון 70 ומעלה. אפליקציה לא רשמית. החנויות נקראות בסבבים, לא בזמן אמת.")}</footer>
    <dialog aria-label="${say("Offer", "הצעה")}"></dialog>`);
}

const said = (group: "reason" | "limit", items: { id: string; value?: number | string | null }[]): string[] =>
  items.map(({ id, value }) => voice.site(`opp.${group}.${id}`, { n: typeof value === "number" ? voice.number(value, id === "good_reviews" ? 1 : 0) : value ? voice.day(String(value)) : "" })).filter((x) => x !== undefined);

function openOffer(id: string): void {
  const c = data!.cards.find((x) => hash(x.id) === id);
  const dialog = app.querySelector("dialog")!;
  if (!c) return;
  const cost = amounts(c);
  const { supplier: shop, purchase: p, verification: seen } = c;
  const buy = web(c.url);
  const facts: [string, string | null][] = [
    [say("Availability", "זמינות"), voice.stateOf(c)],
    [say("Reference", "ייחוס"), c.price.reference && voice.t(`reference.${c.price.reference.kind}`, { price: voice.both(c.price.reference) })],
    [say("Deposit", "מקדמה"), p.deposit_minor && p.deposit_currency ? voice.both({ minor: p.deposit_minor, currency: p.deposit_currency }) : null],
    [say("Orders close", "ההזמנות נסגרות"), p.deadline && voice.day(p.deadline)],
    [say("Limit", "מגבלה"), p.max_per_customer ? voice.t("limit", { n: p.max_per_customer }) : null],
    [say("Reviews", "ביקורות"), shop?.rating && shop.reviews ? `${voice.number(shop.rating, 1)} / 5 (${voice.number(shop.reviews)})` : null],
    [say("Checked", "נבדק"), voice.moment(seen.verified_at)],
  ];
  const why = said("reason", seen.why);
  const but = said("limit", seen.but);
  const out = (to: string, label: string, sign: Icon, kind = ""): Html => html`<a class="button ${kind}" href="${to}" target="_blank" rel="noreferrer">${icon(sign)}${label}</a>`;
  dialog.innerHTML = String(html`
    <button type="button" class="close" data-close aria-label="${say("Close", "סגירה")}">${icon("cross")}</button>
    <img class="top" src="${photo(c)}" alt="" width="1280" height="720" />
    <div class="body">
      ${!trusted(c) && html`<p class="caution">${voice.t(score(c) === null ? "warn.unscored" : score(c)! < TRUSTED ? "warn.low" : "warn.open")}</p>`}
      <span class="what">${name(c)} · ${voice.language(c.product)}</span>
      <span class="cost">${cost ? html`<b>${cost.main}</b>${cost.other && html`<small>${cost.other}</small>`}${c.price.kind === "deposit" && html`<small>${voice.t("price.deposit")}</small>`}` : html`<small>${voice.t("price.none")}</small>`}</span>
      ${gauge(c)}
      <span class="shop">${ring(score(c))}<span><b>${shop?.name}</b><small>${flag(shop?.country)}${[place(shop?.country), shop?.city].filter(Boolean).join(" · ")}</small></span></span>
      ${shipping(c)}
      <dl>${facts.filter(([, x]) => x).map(([k, x]) => html`<div><dt>${k}</dt><dd>${x}</dd></div>`)}</dl>
      ${homeFull(c)}
      ${why.length > 0 && html`<h3>${voice.t("why")}</h3><ul class="points good">${why.map((x) => html`<li>${icon("check")}${x}</li>`)}</ul>`}
      ${but.length > 0 && html`<h3>${voice.t("watch")}</h3><ul class="points">${but.map((x) => html`<li>${icon("question")}${x}</li>`)}</ul>`}
      <div class="actions">
        ${buy && out(buy, say("To the shop's page", "לעמוד בחנות"), "store", trusted(c) ? "main" : "")}
        ${out(links.evidence(c.id, c.game), say("Evidence", "הוכחות"), "note")}
        ${out(links.prices(c.product.id, c.game), say("Compare", "השוואה"), "scale")}
        ${shop?.id && out(links.reviews(shop.id, c.game), say("The shop's report", "דוח החנות"), "shield")}
      </div>
    </div>`);
  dialog.showModal();
  dialog.scrollTop = 0;
  tell("web_app_setup_back_button", { is_visible: true });
}

const close = (): void => app.querySelector("dialog")?.close();
app.addEventListener("close", () => tell("web_app_setup_back_button", { is_visible: false }), true);
app.addEventListener("click", (event) => {
  const target = event.target as Element;
  if (target.matches("dialog") || target.closest("[data-close]")) return close();
  const button = target.closest<HTMLElement>("[data-list],[data-edition],[data-sort],[data-offer],[data-again]");
  if (!button) return;
  const { list: to, edition: only, sort: by, offer } = button.dataset;
  if (offer) return openOffer(offer);
  if (button.matches("[data-again]")) return void start();
  if (to) list = to as List;
  if (only !== undefined) edition = only;
  if (by) sort = by as typeof sort;
  const kept = (["list", "edition", "sort"] as const).find((k) => button.dataset[k] !== undefined)!;
  draw();
  if (to) scrollTo(0, 0);
  app.querySelector<HTMLElement>(`[data-${kept}="${CSS.escape(button.dataset[kept]!)}"]`)?.focus({ preventScroll: true });
});

async function start(): Promise<void> {
  app.innerHTML = String(html`<div class="wait" role="status"><img src="../icon.svg" alt="" width="64" height="64" /><p>${say("Loading the offers", "טוען את ההצעות")}</p></div>`);
  try {
    const answer = await fetch(DATA, { signal: AbortSignal.timeout(15_000) });
    if (!answer.ok) throw new Error(String(answer.status));
    data = (await answer.json()) as Cards;
  } catch {
    app.innerHTML = String(html`<div class="wait" role="alert"><p>${say("The offers could not be loaded.", "אי אפשר לטעון את ההצעות כרגע.")}</p><button type="button" class="button main" data-again>${say("Try again", "לנסות שוב")}</button></div>`);
    return;
  }
  voice = new Voice({ language, currency }, data.rates);
  draw();
  const offer = asked.get("offer");
  if (offer) openOffer(offer);
}

if (inside) {
  tell("web_app_ready");
  tell("web_app_expand");
  tell("web_app_set_header_color", { color: "#0b0b0d" });
  tell("web_app_set_background_color", { color: "#0b0b0d" });
  hear("back_button_pressed", close);
}
mountLinks();
void start();
