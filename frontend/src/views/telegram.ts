/** The bot's messages as they will arrive, and what it should send. The bot's own code draws them, and its own store keeps the settings. */
import settingsFile from "../../../data/agent.json";
import { CATEGORIES, CATEGORY_IDS, MODES, isCategory, type Category, type Mode } from "../../telegram/categories";
import { exampleDay, exampleEvent } from "../../telegram/examples";
import { SITE, renderEvent, type Message } from "../../telegram/render";
import { briefing } from "../../telegram/screens";
import { CURRENCIES, DEFAULTS, DESTINATIONS, DETAILS, FREQUENCIES, LANGUAGES, decode, encode, modeOf, type Settings } from "../../telegram/settings";
import { game } from "../game";
import { Html, html } from "../html";
import { formatNumber, lang, t } from "../i18n";
import { icon } from "../icons";
import { languageName } from "../labels";
import { convert } from "../money";
import { load, save } from "../store";
import { kept, options, outside, section, select } from "../view";

const BOT = "https://t.me/tcg_ma_bot";
/** The bot answers commands only once its own Worker sends its messages. */
const answers = (settingsFile as { alerts: { telegram?: string } }).alerts.telegram === "worker";
const nameOf = (c: Category): string => `${CATEGORIES[c][0]} ${CATEGORIES[c][lang() === "he" ? 2 : 1]}`;
const hour = (n: number): string => `${String(n).padStart(2, "0")}:00`;
const HOURS = Array.from({ length: 24 }, (_, n): [string, string] => [String(n), hour(n)]);

/** A link from the bot carries what it holds now. Otherwise the last choices made here. */
const chosen = (params: URLSearchParams): Settings => decode(params.get("bot") ?? "") ?? decode(load("botSettings", "")) ?? DEFAULTS;

type Shown = Category | "daily";
let shown: Shown = "super_hot";

function example(what: Shown, s: Settings): Message {
  const ils = (currency: string): [string, number][] => { const n = convert({ amount: 1, currency }, "ILS"); return n === null ? [] : [[currency, n]]; };
  const rates = Object.fromEntries(CURRENCIES.flatMap(ils));
  if (what !== "daily") return renderEvent(exampleEvent(what), s, { rates, example: true });
  const data = { version: 1, generated_at: new Date().toISOString(), rates, cards: [], suppliers: [], products: [], releases: [] };
  const none = { followed: new Set<string>(), saved: new Set<string>(), muted: new Set<string>() };
  return briefing({ data, settings: s, marks: none, health: null, recent: exampleDay(), delivery: { sent: 0, waiting: 0, failed: 0 }, now: Date.now() }, true);
}

/** Telegram's few tags, with nothing else let through. */
export const telegramHtml = (text: string): Html => new Html(text.replace(/<a href="[^"]*">/g, "<u>").replaceAll("</a>", "</u>").replace(/<(?!\/?(?:b|i|u|s|code|blockquote)>|blockquote expandable>)/g, "&lt;").replaceAll("<blockquote expandable>", "<blockquote>").replace(/<\/blockquote>\n/g, "</blockquote>"));

function preview(what: Shown, s: Settings): Html {
  const m = example(what, s);
  // The page may load pictures from its own site only. In a game's folder the shared files are one step up.
  const photo = m.photo?.startsWith(SITE) ? `${game.path ? "../" : "./"}${m.photo.slice(SITE.length)}` : null;
  return html`<div class="tg-screen" dir="${s.language === "he" ? "rtl" : "ltr"}" lang="${s.language}">
    <div class="tg-bubble">${photo && html`<img src="${photo}" alt="" />`}<div class="tg-text">${telegramHtml(m.text)}</div></div>
    <div class="tg-buttons" inert aria-hidden="true">${m.buttons.map((row) => html`<div>${row.map((b) => html`<span class="${b.style && `tg-${b.style}`}">${b.text}</span>`)}</div>`)}</div>
  </div>
  ${what !== "daily" && !s.categories.includes(what) && html`<p class="notice">${t("tg.off")}</p>`}
  ${what === "daily" && s.digest === null && html`<p class="notice">${t("tg.off")}</p>`}`;
}

const send = (what: Shown, s: Settings): Html => answers
  ? html`<p>${outside(`${BOT}?start=test_${what}`, html`${icon("telegram")}${t("tg.test")}`, "button primary")}</p><p class="fine">${t("tg.test.how")}</p>
    <p>${outside(`${BOT}?start=set_${encode(s)}`, html`${icon("check")}${t("tg.apply")}`, "button")}</p><p class="fine">${t("tg.apply.how")}</p>`
  : html`<p class="notice">${t("tg.waiting")}</p>`;

const pick = (label: string, name: string, entries: [string, string][], now: string): Html => select(label, name, entries, new URLSearchParams({ [name]: now }));

export function telegramTab(params: URLSearchParams): Html {
  const s = chosen(params);
  const mode = modeOf(s);
  const check = (name: string, label: string, on: boolean, value = "1") => html`<label class="check"><input type="checkbox" name="${name}" value="${value}" ${on && "checked"} />${label}</label>`;
  const limit = (name: string, label: string, value: number | null, most: number) => html`<label>${label}<input type="number" inputmode="numeric" min="0" max="${most}" step="1" name="${name}" value="${value}" /></label>`;
  return html`<p>${t("tg.lead")}</p>
  <div class="tg">
    <section class="tg-side" aria-label="${t("tg.preview")}">
      <label class="tg-kind">${t("tg.kind")}<select data-tg-kind>${options([...CATEGORY_IDS.map((c): [string, string] => [c, nameOf(c)]), ["daily", `📰 ${t("tg.daily")}`]], shown)}</select></label>
      <div data-tg-preview>${preview(shown, s)}</div>
      <p class="fine">${t("tg.preview.note")}</p>
      <div data-tg-send>${send(shown, s)}</div>
    </section>
    <form class="tg-form stack">
      ${section(t("tg.settings"), html`<div class="segments tg-modes" role="group" aria-label="${t("tg.settings")}">${(Object.keys(MODES) as Mode[]).map((m) => html`<button type="button" data-tg-mode="${m}" aria-pressed="${String(mode === m)}">${t(`tg.mode.${m}`)}</button>`)}</div>
        <p class="warn" data-tg-none ${s.categories.length > 0 && "hidden"}>${t("tg.none")}</p>
        <details ${mode === null && "open"}><summary>${t("tg.categories")} <span class="tab-count" data-tg-count>${formatNumber(s.categories.length)}</span></summary><div class="checks">${CATEGORY_IDS.map((c) => check("categories", nameOf(c), s.categories.includes(c), c))}</div></details>`)}
      ${section(t("tg.when"), html`<div class="fields">
        ${pick(t("tg.frequency"), "frequency", FREQUENCIES.map((f): [string, string] => [f, t(`tg.frequency.${f}`)]), s.frequency)}
        ${pick(t("tg.digest"), "digest", [["", t("tg.digest.off")], ...HOURS], s.digest === null ? "" : String(s.digest))}</div>
        ${check("quiet", t("tg.quiet"), s.quiet !== null)}
        <div class="fields" data-tg-quiet ${s.quiet === null && "hidden"}>${pick(t("tg.quiet.from"), "from", HOURS, String(s.quiet?.from ?? 23))}${pick(t("tg.quiet.to"), "to", HOURS, String(s.quiet?.to ?? 7))}${check("urgent", t("tg.urgent"), s.urgent)}</div>
        <p class="fine">${t("tg.zone")}</p>`)}
      ${section(t("tg.look"), html`<div class="fields">
        ${pick(t("tg.language"), "language", LANGUAGES.map((l): [string, string] => [l, l === "he" ? "עברית" : languageName(l)]), s.language)}
        ${pick(t("tg.currency"), "currency", CURRENCIES.map((c): [string, string] => [c, c]), s.currency)}
        ${pick(t("tg.detail"), "detail", DETAILS.map((d): [string, string] => [d, t(`tg.detail.${d}`)]), s.detail)}</div>
        ${check("images", t("tg.images"), s.images)}`)}
      ${section(t("tg.limits"), html`<p class="muted">${t("tg.limits.help")}</p><div class="fields">
        ${limit("minScore", t("tg.score"), s.minScore, 100)}${limit("maxPremium", t("tg.premium"), s.maxPremium, 500)}
        ${pick(t("tg.to"), "destinations", DESTINATIONS.map((d): [string, string] => [d, t(`tg.to.${d}`)]), s.destinations)}</div>`)}
      <p><button type="button" data-tg-reset>${t("tg.reset")}</button></p>
    </form>
  </div>`;
}

export function mountTelegram(root: HTMLElement): void {
  const form = root.querySelector<HTMLFormElement>(".tg-form")!;
  const at = (name: string) => root.querySelector<HTMLElement>(`[data-tg-${name}]`)!;
  const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement;
  const boxes = [...form.querySelectorAll<HTMLInputElement>('[name="categories"]')];
  const read = (): Settings => {
    const data = new FormData(form);
    const text = (name: string) => String(data.get(name) ?? "");
    const number = (name: string, most: number) => (text(name) === "" || !Number.isFinite(Number(text(name))) ? null : Math.min(most, Math.max(0, Math.round(Number(text(name))))));
    const [from, to] = [Number(text("from")), Number(text("to"))];
    return {
      language: text("language") as Settings["language"], currency: text("currency") as Settings["currency"], detail: text("detail") as Settings["detail"], images: data.has("images"),
      categories: data.getAll("categories").map(String).filter(isCategory), frequency: text("frequency") as Settings["frequency"],
      quiet: data.has("quiet") && from !== to ? { from, to } : null, urgent: data.has("urgent"), minScore: number("minScore", 100), maxPremium: number("maxPremium", 500),
      destinations: text("destinations") as Settings["destinations"], digest: number("digest", 23),
    };
  };
  const draw = (): void => {
    const s = read();
    const mode = modeOf(s);
    at("preview").innerHTML = String(preview(shown, s));
    at("send").innerHTML = String(send(shown, s));
    at("none").hidden = s.categories.length > 0;
    at("quiet").hidden = !(field("quiet") as HTMLInputElement).checked;
    at("count").textContent = formatNumber(s.categories.length);
    for (const b of form.querySelectorAll<HTMLElement>("[data-tg-mode]")) b.setAttribute("aria-pressed", String(b.dataset.tgMode === mode));
  };
  const changed = (): void => {
    save("botSettings", encode(read()));
    // The settings that the bot sent along are no longer the ones on the page.
    if (location.hash.includes("bot=")) history.replaceState(null, "", "#/alerts?tab=telegram");
    draw();
  };
  form.addEventListener("input", changed);
  form.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLElement>("button");
    const mode = button?.dataset.tgMode as Mode | undefined;
    if (mode) {
      for (const box of boxes) box.checked = (MODES[mode] as readonly string[]).includes(box.value);
      changed();
    } else if (button && "tgReset" in button.dataset) {
      kept(save("botSettings", encode(DEFAULTS)));
      if (location.hash === "#/alerts?tab=telegram") window.dispatchEvent(new HashChangeEvent("hashchange"));
      else location.hash = "#/alerts?tab=telegram";
    }
  });
  at("kind").addEventListener("change", (event) => {
    shown = (event.target as HTMLSelectElement).value as Shown;
    draw();
  });
}
