import "@fontsource/dela-gothic-one/400.css";
import "@fontsource-variable/instrument-sans";
import "./style.css";
import { html } from "./html";
import { CURRENCIES, rates, refreshRates } from "./money";
import { connect, live } from "./live";
import { displayCurrency } from "./offers";
import { mountPalette, openPalette } from "./palette";
import { save } from "./store";
import { options, toast, type View } from "./view";
import { calculatorView } from "./views/calculator";
import { calendarView } from "./views/calendar";
import { command } from "./views/command";
import { feedView } from "./views/feed";
import { pricesView } from "./views/prices";
import { productsView } from "./views/products";
import { sourcesView } from "./views/sources";
import { suppliersView } from "./views/suppliers";

// Each page's kanji: command, report, trade, price, calculate, goods, calendar, source.
// The feed needs the backend, so the published site does not list it.
const pages: { path: string; kanji: string; view: View; onBar: boolean; needsBackend?: true }[] = [
  { path: "command", kanji: "令", view: command, onBar: true },
  { path: "feed", kanji: "報", view: feedView, onBar: false, needsBackend: true },
  { path: "suppliers", kanji: "商", view: suppliersView, onBar: true },
  { path: "prices", kanji: "価", view: pricesView, onBar: true },
  { path: "calculator", kanji: "算", view: calculatorView, onBar: true },
  { path: "products", kanji: "品", view: productsView, onBar: false },
  { path: "calendar", kanji: "暦", view: calendarView, onBar: false },
  { path: "sources", kanji: "源", view: sourcesView, onBar: false },
];

document.querySelector("#app")!.innerHTML = String(html`
  <nav class="rail" aria-label="Main">
    <a class="brand" href="#/command"><img src="./icon.svg" alt="" width="36" height="36" /><span>NT Command</span></a>
    ${pages.map(
      (p) => html`<a class="nav ${!p.onBar && "nav-more"}" href="#/${p.path}" data-path="${p.path}" ${p.needsBackend && "hidden"}><span class="kanji" aria-hidden="true">${p.kanji}</span><span>${p.path === "command" ? html`Command<span class="wide"> Center</span>` : p.view.title}</span></a>`,
    )}
    <button type="button" class="nav nav-search" data-search><span class="kanji" aria-hidden="true">探</span><span>Search</span><kbd>/</kbd></button>
  </nav>
  <div class="page">
    <div class="topbar">
      <label>Show prices in <select id="currency">${options(CURRENCIES.map((c): [string, string] => [c, c]), displayCurrency())}</select></label>
      <button type="button" id="theme">Switch theme</button>
    </div>
    <main id="main"></main>
    <footer>Independent fan-made tool, not affiliated with Bandai. Your notes, saved suppliers and scenarios stay in this browser.</footer>
  </div>
  <dialog id="palette" aria-label="Search">
    <input type="search" placeholder="Search pages, products and suppliers" aria-label="Search" />
    <ul id="palette-list"></ul>
  </dialog>
  <div id="toasts" role="status"></div>
`);

const main = document.querySelector<HTMLElement>("#main")!;
const route = () => {
  const [path, query] = location.hash.replace(/^#\/?/, "").split("?");
  return { page: pages.find((p) => p.path === path) ?? pages[0]!, params: new URLSearchParams(query) };
};

let shown = "";
function render(): void {
  const { page, params } = route();
  // A fresh element each time drops the previous view's listeners with it.
  const root = document.createElement("div");
  root.className = `view view-${page.path}`;
  root.innerHTML = String(page.view.render(params));
  main.replaceChildren(root);
  page.view.mount?.(root);
  document.title = `${page.view.title} · NT Command Center`;
  for (const link of document.querySelectorAll<HTMLElement>("[data-path]")) {
    if (link.dataset.path === page.path) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  if (shown && shown !== page.path) {
    root.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
    if (!params.has("id")) scrollTo(0, 0);
  }
  shown = page.path;
}

/** Filters live in the address, so a filtered page can be shared and the back button works. */
function applyFilters(form: HTMLFormElement): void {
  const params = new URLSearchParams();
  for (const [key, value] of new FormData(form)) if (value) params.set(key, String(value));
  history.replaceState(null, "", `#/${route().page.path}${params.size ? `?${params}` : ""}`);
  const active = document.activeElement as HTMLInputElement | null;
  const { name, selectionStart } = active ?? { name: "", selectionStart: null };
  render();
  const again = name ? main.querySelector<HTMLInputElement>(`[data-filters] [name="${name}"]`) : null;
  again?.focus();
  if (selectionStart !== null) again?.setSelectionRange?.(selectionStart, selectionStart);
}

main.addEventListener("input", (event) => {
  const form = (event.target as Element).closest<HTMLFormElement>("[data-filters]");
  if (form) applyFilters(form);
});
main.addEventListener("submit", (event) => event.preventDefault());
window.addEventListener("hashchange", render);

const listed = () => pages.filter((p) => !p.needsBackend || live.connected);
const search = () => openPalette(listed().map((p) => ({ label: p.view.title, detail: "Page", hash: `#/${p.path}` })));
document.querySelector("[data-search]")!.addEventListener("click", search);
document.addEventListener("keydown", (event) => {
  const typing = (event.target as Element).closest?.("input,textarea,select,dialog");
  if ((event.key === "k" && (event.metaKey || event.ctrlKey)) || (event.key === "/" && !typing)) {
    event.preventDefault();
    search();
  }
});

document.querySelector<HTMLSelectElement>("#currency")!.addEventListener("change", (event) => {
  save("currency", (event.target as HTMLSelectElement).value);
  render();
});
document.querySelector("#theme")!.addEventListener("click", () => {
  const root = document.documentElement;
  const dark = root.dataset.theme ? root.dataset.theme === "dark" : !matchMedia("(prefers-color-scheme: light)").matches;
  root.dataset.theme = dark ? "light" : "dark";
  save("theme", root.dataset.theme);
});

mountPalette();
render();

const typing = () => document.activeElement?.closest("main input, main textarea, main select") !== null;
connect((news) => {
  for (const p of pages) {
    if (p.needsBackend) document.querySelector<HTMLElement>(`[data-path="${p.path}"]`)!.hidden = false;
  }
  if (!typing() && route().page.path !== "calculator") render();
  if (news[0]) {
    const text = news.length === 1 ? news[0].title : `${news.length} new items in the live feed.`;
    toast(text, { label: "Open feed", run: () => (location.hash = "#/feed") });
  }
});

const day = 86_400_000;
if (!rates()?.date || Date.now() - Date.parse(rates()!.date) > day) {
  refreshRates()
    // Not while someone is typing in the calculator: it has its own button.
    .then(() => route().page.path !== "calculator" && render())
    .catch(() => undefined); // Each page already says when rates are missing or how old they are.
}

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  const updating = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener("controllerchange", () => updating && location.reload());
  navigator.serviceWorker.register("./sw.js").then((registration) => {
    const offer = (worker: ServiceWorker | null) =>
      worker &&
      navigator.serviceWorker.controller &&
      toast("A new version is ready.", { label: "Update", run: () => worker.postMessage("activate") });
    offer(registration.waiting);
    registration.addEventListener("updatefound", () => {
      const worker = registration.installing;
      worker?.addEventListener("statechange", () => worker.state === "installed" && offer(worker));
    });
  });
}
