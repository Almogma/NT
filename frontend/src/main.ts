import "@fontsource/dela-gothic-one/400.css";
import "@fontsource-variable/instrument-sans";
import "@fontsource-variable/assistant";
import "@fontsource-variable/rubik";
import "./style.css";
import { isDark, mountActions, otherLang, setTheme, switchLang } from "./actions";
import { previousVisit, record, visit } from "./activity";
import { formatDate } from "./dates";
import { dressFilters } from "./filters";
import { finds } from "./finds";
import { game, gameHref, games } from "./game";
import { html } from "./html";
import { logo } from "./logo";
import { openProof } from "./views/glance";
import { dataNotice } from "./views/stale";
import { applyLang, LANGS, pick, t } from "./i18n";
import { icon } from "./icons";
import { connect } from "./live";
import { keepFolds } from "./folds";
import { CURRENCIES, rates, refreshRates } from "./money";
import { displayCurrency } from "./offers";
import { ON_BAR, ordersPage, pageAt, pages, PINNED, views } from "./pages";
import { mountPalette, openPalette } from "./palette";
import { load, save } from "./store";
import { drawFold, forgetFolds, options, params, path, rerender, toast, waiting } from "./view";

const currencySelect = () => html`<select data-currency>${options(CURRENCIES.map((c): [string, string] => [c, c]), displayCurrency())}</select>`;

/** Keeps both choices of a currency alike, and says once, under every page, what the two amounts of a price are. */
function showCurrency(): void {
  for (const chooser of document.querySelectorAll<HTMLSelectElement>("[data-currency]")) chooser.value = displayCurrency();
  const now = rates();
  document.querySelector("[data-rates]")!.textContent = now?.date ? t("app.rates", { currency: displayCurrency(), date: formatDate(now.date) }) : "";
}

function shell(): void {
  applyLang();
  const item = (p: (typeof pages)[number], title = p.title) =>
    html`<a class="nav" href="#/${p.path}" data-path="${p.path}" title="${t(title)}">${icon(p.icon)}<span>${t(title)}</span></a>`;
  const orders = html`<a class="nav my-orders" href="#/orders" data-path="orders" title="${t("nav.orders")}. ${t("nav.orders.note")}">${icon(ordersPage.icon)}<span>${t(ordersPage.title)}<small>${t("nav.orders.note")}</small></span></a>`;
  const slim = load("railSlim", false);
  const mark = logo ? html`<img class="logo" src="${logo.src}" alt="${game.official_name}" width="${logo.width}" height="${logo.height}" />` : html`<img src="./icon.svg" alt="" width="36" height="36" />`;
  document.querySelector("#app")!.innerHTML = String(html`
    <button type="button" class="skip" data-skip>${t("app.skip")}</button>
    <nav class="rail" aria-label="${t("nav.main")}">
      <div class="rail-head"><a class="brand" href="#/command">${mark}<span>${t("app.short")}</span></a>
        <button type="button" class="icon-only fold" data-fold aria-expanded="${String(!slim)}" aria-label="${t(slim ? "nav.unfold" : "nav.fold")}" title="${t(slim ? "nav.unfold" : "nav.fold")}">${icon("sidebar")}</button></div>
      ${orders}
      ${item(pageAt(PINNED))}
      ${views.map(({ title, lead, inside }) => html`<div class="nav-group">${item(lead, title)}${inside.length > 1 && html`<div class="nav-sub">${inside.map((p) => item(p))}</div>`}</div>`)}
    </nav>
    <div class="page">
      <header class="topbar">
        <a class="brand small" href="#/command">${mark}<span>${t("app.short")}</span></a>
        <details class="games">
          <summary><span class="sr">${t("game.switch")}: </span><span>${pick(game.name)}</span>${icon("chevron")}</summary>
          <ul>${games.map((g) => html`<li>${g.status === "planned"
            ? html`<span class="game-later">${pick(g.name)} <small>${t("game.soon")}</small></span>`
            : g === game ? html`<a href="#/command" aria-current="true">${pick(g.name)}${icon("check")}</a>` : html`<a href="${gameHref(g, "command")}" data-game="${g.id}">${pick(g.name)}</a>`}</li>`)}</ul>
        </details>
        <button type="button" class="search-open" data-search aria-label="${t("bar.search")}">${icon("search")}<span>${t("bar.search")}</span><kbd>/</kbd></button>
        <label class="currency"><span class="sr">${t("bar.currency")}</span>${currencySelect()}</label>
        <button type="button" id="language" lang="${otherLang()}">${LANGS[otherLang()]}</button>
        <button type="button" id="theme" class="icon-only" aria-label="${t("bar.theme")}" title="${t("bar.theme")}">${icon("sun")}${icon("moon")}</button>
        <a class="button icon-only bell" href="#/alerts?tab=history" aria-label="${t("nav.alerts")}" title="${t("nav.alerts")}">${icon("bell")}</a>
      </header>
      <main id="main"></main>
      <footer><p data-rates></p>${t(logo ? (game.cover ? "app.footer" : "app.footer.logo") : "app.footer.drawn")}</footer>
    </div>
    <nav class="bar" aria-label="${t("nav.main")}">
      ${ON_BAR.map(pageAt).map((p) => html`<a href="#/${p.path}" data-path="${p.path}">${icon(p.icon)}<span>${t(p.short ?? p.title)}</span></a>`)}
      <button type="button" data-more>${icon("menu")}<span>${t("nav.more")}</span></button>
    </nav>
    <dialog id="more" class="sheet" aria-label="${t("nav.all")}">
      <div class="sheet-head"><h2>${t("nav.all")}</h2><button type="button" class="icon-only" data-close aria-label="${t("do.close")}">${icon("cross")}</button></div>
      ${orders}
      ${views.map(({ title, inside }) => html`<div class="more-group">${inside.length > 1 && html`<h3>${t(title)}</h3>`}<div class="more-grid">${inside.map((p) => item(p, inside.length > 1 ? p.title : title))}</div></div>`)}
      <label class="more-currency">${t("bar.currency")} ${currencySelect()}</label>
    </dialog>
    <dialog id="palette" aria-label="${t("search.title")}"></dialog>
    <dialog id="sheet" class="sheet"></dialog>
    <div id="toasts" role="status"></div>
  `);
  document.querySelector("#app")!.classList.toggle("slim", slim);
  document.querySelector("[data-fold]")!.addEventListener("click", () => {
    save("railSlim", !slim);
    shell();
    void render();
    document.querySelector<HTMLElement>("[data-fold]")!.focus();
  });
  const switcher = document.querySelector<HTMLDetailsElement>(".games")!;
  // The same page opens in the other game. Its filters and records belong to this one, so they stay behind.
  switcher.addEventListener("toggle", () => {
    for (const a of switcher.querySelectorAll<HTMLAnchorElement>("[data-game]")) a.href = gameHref(games.find((g) => g.id === a.dataset.game)!, pageAt(path()).path);
  });
  switcher.addEventListener("click", (event) => (event.target as Element).closest("a") && (switcher.open = false));
  switcher.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    switcher.open = false;
    switcher.querySelector("summary")!.focus();
  });
  const more = document.querySelector<HTMLDialogElement>("#more")!;
  document.querySelector("[data-more]")!.addEventListener("click", () => more.showModal());
  more.addEventListener("click", (event) => {
    if (event.target === more || (event.target as Element).closest("a,[data-close]")) more.close();
  });
  document.querySelector("[data-skip]")!.addEventListener("click", () => document.querySelector<HTMLElement>("#main h1")?.focus());
  document.querySelector("[data-search]")!.addEventListener("click", openPalette);
  document.querySelector("#language")!.addEventListener("click", () => switchLang(otherLang()));
  document.querySelector("#theme")!.addEventListener("click", () => setTheme(isDark() ? "light" : "dark"));
  for (const chooser of document.querySelectorAll<HTMLSelectElement>("[data-currency]")) chooser.addEventListener("change", () => {
    save("currency", chooser.value);
    rerender();
  });
  const main = document.querySelector<HTMLElement>("#main")!;
  main.addEventListener("input", (event) => {
    // A field may stand outside its form, and a chip that is taken off speaks for the form itself.
    const form = event.target instanceof HTMLFormElement ? event.target : (event.target as HTMLInputElement).form;
    if (!form?.matches("[data-filters]")) return;
    clearTimeout(typed);
    // While someone types, the page waits for a pause before it is drawn again.
    if (event.target instanceof HTMLInputElement && ["search", "text", "number"].includes(event.target.type)) typed = setTimeout(() => form.isConnected && void applyFilters(form), 150);
    else void applyFilters(form);
  });
  main.addEventListener("submit", (event) => event.preventDefault());
  mountPalette();
}

/** Lists and finds are worked on from several pages. Their code loads when first needed. */
document.addEventListener("click", async (event) => {
  const button = (event.target as Element).closest<HTMLElement>("[data-save-list],[data-find],[data-dest],[data-collect]");
  if (!button) return;
  if (button.dataset.find) {
    const { editFind } = await import("./findform");
    editFind(finds.find((f) => f.id === button.dataset.find)!);
  } else if (button.dataset.dest) (await import("./views/delivery")).openPlace(button.dataset.dest);
  else if (button.dataset.collect) (await import("./collectform")).openCollections(button.dataset.collect);
  else (await import("./listform")).saveList(pageAt(path()).path, (button as HTMLButtonElement).form!);
});

/** The evidence of a record is read only when its panel is opened. The event does not bubble, so it is caught on the way down. */
document.addEventListener("toggle", async (event) => {
  const box = event.target as HTMLDetailsElement;
  if (box.open) drawFold(box);
  if (box.open && "evidence" in box.dataset) await (await import("./views/evidence")).openEvidence(box);
  if (box.open && "proof" in box.dataset) openProof(box);
}, true);

/** Counts what is new since the last visit about anything followed, and anything critical. */
async function ring(): Promise<void> {
  const [{ newsSince }, { wanted }] = await Promise.all([import("./news"), import("./watches")]);
  const count = previousVisit() ? newsSince("visit").filter((n) => n.importance === "critical" || wanted(n)).length : 0;
  const bell = document.querySelector(".bell")!;
  bell.querySelector("b")?.remove();
  if (count) bell.insertAdjacentHTML("beforeend", String(html`<b>${count > 99 ? "99+" : count}</b>`));
}

/** The notice that stands on the page now. */
let said: string | null = null;
let filesFailed = false;
let typed: ReturnType<typeof setTimeout> | undefined;
let shown = "";
/** The address whose proof was already brought into view, so that a redraw does not pull the reader back to it. */
let led = "";
/** The address that stands on the page now. */
let drawn = "";
let turn = 0;
/** Pages that would look broken rather than empty in a game that no monitoring reads yet. */
const NEEDS_MONITORING = new Set(["command", "radar", "changes", "opportunities", "reports", "agents", "alerts"]);

async function render(wait = (): boolean => false): Promise<void> {
  const mine = ++turn;
  const page = pageAt(path());
  const main = document.querySelector<HTMLElement>("#main")!;
  // A fresh element each time drops the previous view's listeners with it.
  const root = document.createElement("div");
  root.className = `view view-${page.path}`;
  // A page whose code is still on its way shows shapes, but only if it takes long enough to notice.
  // A page that is drawn again, such as for new live data, stays up until its next drawing is ready.
  const again = main.querySelector(`:scope > .view-${page.path}`) !== null;
  const slow = setTimeout(() => mine === turn && !again && main.replaceChildren(document.createRange().createContextualFragment(String(waiting(t("app.loading"))))), 200);
  try {
    const view = await page.load().finally(() => clearTimeout(slow));
    if (mine !== turn) return; // The reader has moved on while this page was loading.
    if (again && drawn === location.hash && wait()) return; // Or began to type on the page that stands.
    forgetFolds();
    root.innerHTML = String(view.render(params()));
    if (game.live === null && NEEDS_MONITORING.has(page.path)) (root.querySelector(".next-step") ?? root.querySelector(".page-head"))?.insertAdjacentHTML("afterend", String(html`<p class="quiet unwatched">${t("game.unwatched")}</p>`));
    said = dataNotice(filesFailed);
    if (said) root.insertAdjacentHTML("afterbegin", String(html`<p class="notice data-notice" role="status">${said}</p>`));
    dressFilters(root);
    const before = main.querySelector(`:scope > .view-${page.path}`);
    if (before && drawn === location.hash) keepFolds(before, root);
    drawn = location.hash;
    main.replaceChildren(root);
    // A table wider than the screen has to scroll from the keyboard too.
    for (const box of root.querySelectorAll<HTMLElement>(".table-wrap:not([tabindex])")) if (box.scrollWidth > box.clientWidth) box.tabIndex = 0;
    view.mount?.(root);
    // A link from a message can lead straight to the proof.
    const proof = params().get("open") === "evidence" && root.querySelector<HTMLDetailsElement>("details[data-evidence]");
    if (proof) proof.open = true;
    void ring();
    const opened = params();
    if (load("lists", []).length) void import("./lists").then((m) => m.markSeen(page.path, opened));
  } catch (error) {
    if (mine !== turn) return;
    console.error(error);
    root.innerHTML = String(html`<div class="empty"><h1 tabindex="-1">${t("app.failed")}</h1><p>${t("app.failed.help")}</p><button type="button">${t("app.reload")}</button></div>`);
    root.querySelector("button")!.onclick = () => location.reload();
    main.replaceChildren(root);
  }
  document.title = `${t(page.title)} · ${t("app.name")}`;
  for (const link of document.querySelectorAll<HTMLElement>("[data-path]")) {
    if (link.dataset.path === page.path) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  // The pages of the open view are unfolded, so the menu always shows where the reader is.
  for (const group of document.querySelectorAll(".rail .nav-group")) group.classList.toggle("open", group.querySelector("[aria-current]") !== null);
  showCurrency();
  const place = `${page.path}#${params().get("id") ?? params().get("report") ?? ""}`;
  if (shown && shown !== place) {
    root.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
    scrollTo(0, 0);
  }
  const wanted = params().get("open") === "evidence" ? location.hash : "";
  const evidence = wanted && wanted !== led && root.querySelector("details[data-evidence]");
  if (evidence) evidence.scrollIntoView();
  if (evidence || !wanted) led = wanted;
  shown = place;
}

/** Filters live in the address, so a filtered page can be shared and the back button works. */
async function applyFilters(form: HTMLFormElement): Promise<void> {
  const next = new URLSearchParams();
  for (const [key, value] of new FormData(form)) if (value) next.append(key, String(value));
  history.replaceState(null, "", `#/${pageAt(path()).path}${next.size ? `?${next}` : ""}`);
  const active = document.activeElement as HTMLInputElement | null;
  const { name, value, type } = active ?? { name: "", value: "", type: "" };
  const caret = type === "search" ? active!.selectionStart : null;
  await render();
  const fields = [...(document.querySelector<HTMLFormElement>("#main [data-filters]")?.elements ?? [])] as HTMLInputElement[];
  const again = name ? fields.find((f) => f.name === name && ((type !== "checkbox" && type !== "radio") || f.value === value)) : undefined;
  again?.focus({ preventScroll: true });
  if (caret !== null) again?.setSelectionRange(caret, caret);
}

document.addEventListener("click", (event) => {
  const open = document.querySelector<HTMLDetailsElement>(".games[open]");
  if (open && !open.contains(event.target as Node)) open.open = false;
});

document.documentElement.dataset.game = game.id;
visit();
shell();
mountActions();
setTheme((document.documentElement.dataset.theme as "dark" | "light" | undefined) ?? null);
void render();

window.addEventListener("hashchange", (event) => {
  // The address has already moved on, and its own event follows. Drawing it now would open its form twice,
  // and closing the first of the two would take the address back.
  if (event.newURL && event.newURL !== location.href) return;
  // The back button closes a form that is open over the page. A redraw of the same page has no old address.
  // Its listeners go with it: they take the address back when a reader closes the form, and here it has already changed.
  const sheet = event.oldURL && document.querySelector<HTMLDialogElement>("#sheet[open]");
  if (sheet) {
    const empty = sheet.cloneNode(false) as HTMLDialogElement;
    empty.removeAttribute("open");
    sheet.replaceWith(empty);
  }
  void render();
});
window.addEventListener("nt:language", () => {
  shell();
  void render();
});
document.addEventListener("keydown", (event) => {
  const typing = (event.target as Element).closest?.("input,textarea,select,dialog");
  if ((event.key === "k" && (event.metaKey || event.ctrlKey)) || (event.key === "/" && !typing)) {
    event.preventDefault();
    openPalette();
  }
});

/** A redraw must not take away what someone is typing, or a window they have open. */
const typing = () =>
  Boolean(document.querySelector("dialog[open]")) ||
  Boolean(document.activeElement?.closest("main input, main textarea, main select"));
/** The budget plans keep everything in the address, so they can follow new readings. The other calculators hold what was typed. */
const busy = () => (path() === "calculator" && params().get("view") !== "budget") || typing();
/** Draws the page for news that came by itself, unless the reader is at work on it, or starts before it is ready. */
const renew = (wait = busy): void => void (wait() || render(wait));
/** A filter that was chosen a while ago keeps the focus, and would otherwise stop the stock page from ever being drawn again. */
const FORGOTTEN = 45_000;
let touched = 0;
for (const kind of ["pointerdown", "keydown", "input", "focusin"]) document.addEventListener(kind, () => (touched = Date.now()), true);
const restingFilter = (): HTMLFormElement | null =>
  path() === "radar" && !document.querySelector("dialog[open]") && Date.now() - touched >= FORGOTTEN
    ? document.activeElement?.closest<HTMLFormElement>("main [data-filters]") ?? null
    : null;

connect((news) => {
  record();
  const resting = restingFilter();
  if (resting) {
    const last = touched;
    void applyFilters(resting).then(() => (touched = last)); // Giving the focus back is not the reader's touch.
  } else renew();
  if (news[0]) {
    const text = news.length === 1 ? pick(news[0].title) : t("feed.news", { n: news.length });
    toast(text, { label: t("feed.open"), run: () => (location.hash = "#/feed") });
  }
}, () => path() === "radar", () => { if (record()) renew(); });

/** The agents publish on their own schedule, apart from the live readings. */
const followAgents = () =>
  document.visibilityState === "visible" &&
  void import("./research").then(async (m) => {
    const fresh = await m.refresh();
    filesFailed = m.research.failed;
    if (fresh) renew();
  });
followAgents();
setInterval(followAgents, 5 * 60_000);
// A page that is left open grows old by itself.
setInterval(() => dataNotice(filesFailed) !== said && renew(), 60_000);

const day = 86_400_000;
if (!rates()?.date || Date.now() - Date.parse(rates()!.date) > day) {
  // Without any rates the calculator has nothing to show, so the first ones are drawn there too.
  const first = !rates();
  refreshRates()
    .then(() => renew(first ? typing : busy))
    .catch(() => undefined); // Each page already says when rates are missing or how old they are.
}

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  const updating = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener("controllerchange", () => updating && location.reload());
  navigator.serviceWorker.register("./sw.js").then((registration) => {
    const offer = (worker: ServiceWorker | null) =>
      worker &&
      navigator.serviceWorker.controller &&
      toast(t("app.update"), { label: t("app.update.do"), run: () => worker.postMessage("activate") });
    if (!registration) return; // A browser that blocks service workers.
    offer(registration.waiting);
    registration.addEventListener("updatefound", () => {
      const worker = registration.installing;
      worker?.addEventListener("statechange", () => worker.state === "installed" && offer(worker));
    });
  });
}
