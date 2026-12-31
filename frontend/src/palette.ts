import { isDark, otherLang, setTheme, switchLang } from "./actions";
import { agenda } from "./agenda";
import { offerName, stateText } from "./cards";
import { offers, products, suppliers } from "./data";
import { formatRange } from "./dates";
import { html, type Html } from "./html";
import { LANGS, pick, t, term, tr, type Key } from "./i18n";
import { icon } from "./icons";
import { countryName, countryWords, kindName, languageName } from "./labels";
import { deals } from "./mine";
import { CURRENCIES, priceText } from "./money";
import { displayCurrency, offerKey, toLead } from "./offers";
import { pages } from "./pages";
import { allPosts } from "./finds";
import { channels } from "./social";
import { load, save } from "./store";
import { inStock, storeHas } from "./stock";
import { plain, typedWords } from "./typed";
import { link, rerender } from "./view";

type Group = "command" | "page" | "product" | "supplier" | "offer" | "event" | "post" | "deal";
interface Entry {
  id: string;
  group: Group;
  label: string;
  detail: string;
  /** Searched but not shown, such as the same words in the other language. */
  words?: string;
  hash?: string;
  run?: () => void;
  /** For goods and stores: whether they can be ordered now. */
  ready?: boolean;
}
const GROUPS: Group[] = ["page", "command", "product", "supplier", "offer", "event", "deal", "post"];

function index(): Entry[] {
  const other = otherLang();
  return [
    ...pages.map((p): Entry => ({ id: `page:${p.path}`, group: "page", label: t(p.title), detail: "", words: p.path, hash: `#/${p.path}` })),
    { id: "page:orders", group: "page", label: t("nav.orders"), detail: t("nav.orders.note"), words: "orders purchases private הזמנות רכישות", hash: "#/orders" },
    { id: "page:stand", group: "page", label: t("stand.tab"), detail: t("nav.orders.note"), words: "stores status summary חנויות סיכום מצב תשובות", hash: "#/orders?view=stores" },
    { id: "cmd:theme", group: "command", label: t("search.cmd.theme"), detail: "", words: "theme dark light מצב כהה בהיר", run: () => setTheme(isDark() ? "light" : "dark") },
    { id: "cmd:language", group: "command", label: t("search.cmd.language", { name: LANGS[other] }), detail: "", words: "language hebrew english שפה עברית אנגלית", run: () => switchLang(other) },
    { id: "cmd:deal", group: "command", label: t("search.cmd.deal"), detail: "", hash: "#/crm?new=1" },
    { id: "cmd:collection", group: "command", label: t("search.cmd.collection"), detail: "", words: "inventory מלאי", hash: "#/collection?new=1" },
    { id: "cmd:identify", group: "command", label: t("identity.tab"), detail: "", words: "barcode ברקוד UPC JAN title", hash: "#/products?view=identify" },
    { id: "cmd:routes", group: "command", label: t("calc.view.routes"), detail: "", words: "forwarder warehouse shipping משלוח מחסן", hash: "#/calculator?view=routes" },
    { id: "cmd:evidence", group: "command", label: t("evidence.vault"), detail: "", words: "proof source ראיה מקור", hash: "#/sources?tab=evidence" },
    { id: "cmd:find", group: "command", label: t("find.new"), detail: "", hash: "#/feed?add=1" },
    ...load<{ id: string; name: string; page: string; query: string }[]>("lists", []).map((l): Entry => ({ id: `list:${l.id}`, group: "page", label: l.name, detail: t("lists.title"), hash: `#/${l.page}?${l.query}` })),
    { id: "cmd:backup", group: "command", label: t("search.cmd.backup"), detail: "", hash: "#/settings" },
    ...CURRENCIES.filter((c) => c !== displayCurrency()).map((code): Entry => ({ id: `cmd:${code}`, group: "command", label: t("search.cmd.currency", { code }), detail: "", run: () => { save("currency", code); rerender(); } })),
    ...products.map((p): Entry => ({ id: `product:${p.id}`, group: "product", label: `${p.code ? `${p.code} ` : ""}${p.name}`, detail: [languageName(p.language), kindName(p.kind), p.name_ja].filter(Boolean).join(", "), words: `${p.kind.replaceAll("_", " ")} ${p.language === "en" ? "english אנגלית" : "japanese יפנית"} naruto נארוטו ${p.name.includes("Sasuke") ? "סאסקה" : ""} ${p.name.includes("Gaara") ? "גארה" : ""}`, hash: `#/products?id=${p.id}`, ready: offers.some((o) => o.product === p.id && inStock(o)) })),
    ...suppliers.map((s): Entry => ({ id: `supplier:${s.id}`, group: "supplier", label: s.name, detail: [kindName(s.kind), s.city, s.country ? countryName(s.country) : s.region].filter(Boolean).join(", "), words: `${countryWords(s.country)} ${s.kind}`, hash: `#/suppliers?id=${s.id}`, ready: storeHas(s.id) })),
    ...offers.map((o): Entry => { const l = toLead(o); return { id: `offer:${offerKey(o)}`, group: "offer", label: `${offerName(l.product, o.unit, o)}, ${l.supplier.name}`, detail: [o.price ? priceText(o.price) : t("price.none"), stateText(o), languageName(l.product.language)].join(", "), words: `${countryWords(l.supplier.country)} ${l.product.name} ${o.unit.replaceAll("_", " ")}`, hash: `#/hunter?supplier=${o.supplier}&product=${o.product}&unit=${o.unit}&state=all`, ready: inStock(o) }; }),
    ...agenda().filter((e) => e.origin !== "personal").map((e): Entry => ({ id: `event:${e.id}`, group: "event", label: tr(e.title), detail: formatRange(e.start, e.end), hash: `#/calendar?view=list&id=${e.id}` })),
    ...deals.map((d): Entry => ({ id: `deal:${d.id}`, group: "deal", label: d.supplierName, detail: t(`stage.${d.stage}`), words: d.log.map((l) => l.text).join(" "), hash: `#/crm?id=${d.id}` })),
    ...channels.map((c): Entry => ({ id: `channel:${c.id}`, group: "post", label: c.name, detail: [term("platform", c.platform), c.country && countryName(c.country)].filter(Boolean).join(", "), words: countryWords(c.country), hash: `#/feed?tab=channels&q=${encodeURIComponent(c.name)}` })),
    ...allPosts().map((p): Entry => ({ id: `post:${p.id}`, group: "post", label: pick(p.summary), detail: term("post.kind", p.kind), words: `${p.summary.en} ${p.summary.he} ${p.original}`, hash: `#/feed?q=${encodeURIComponent((p.original || pick(p.summary)).slice(0, 40))}` })),
  ];
}

/** The spelling that a search is compared with, made once for each entry. */
const spelled = (e: Entry): Entry & { seen: Pick<Entry, "label" | "detail" | "words"> } => ({ ...e, seen: { label: plain(e.label), detail: plain(e.detail), words: plain(e.words ?? "") } });
/** Every word must appear. A match at the start of the name counts most, then inside the name, then elsewhere. */
export function rank(entry: Pick<Entry, "label" | "detail" | "words">, words: string[]): number {
  const label = entry.label;
  const rest = `${entry.detail} ${entry.words ?? ""}`;
  let score = 0;
  for (const word of words) {
    if (label.startsWith(word)) score += 5;
    else if (label.includes(word)) score += 3;
    else if (rest.includes(word)) score += 1;
    else return 0;
  }
  return score;
}

const RECENT = 6;
let entries: ReturnType<typeof spelled>[] = [];
let stocked = false;
let group: Group | "" = "";

export function openPalette(): void {
  const dialog = document.querySelector<HTMLDialogElement>("#palette")!;
  if (dialog.open) return;
  entries = index().map(spelled);
  stocked = false;
  group = "";
  dialog.showModal();
  const input = dialog.querySelector("input")!;
  input.value = "";
  show();
}

function show(): void {
  const dialog = document.querySelector<HTMLDialogElement>("#palette")!;
  const typed = dialog.querySelector("input")!.value.trim();
  const words = typedWords(typed);
  const inGroup = entries.filter((e) => (!group || e.group === group) && (!stocked || e.ready));
  const recent = load<string[]>("recent", []);
  let found: [string, Entry[]][];
  if (!words.length && !group && !stocked) {
    const last = recent.map((id) => entries.find((e) => e.id === id)).filter((e) => e !== undefined);
    found = [[t("search.recent"), last], [t("search.group.page"), entries.filter((e) => e.group === "page" && !last.includes(e))]];
  } else {
    const scored = inGroup.map((e) => ({ e, score: words.length ? rank(e.seen, words) : 1 })).filter((x) => x.score > 0).toSorted((a, b) => b.score - a.score);
    const best = new Map<Group, number>();
    for (const { e, score } of scored) best.set(e.group, Math.max(best.get(e.group) ?? 0, score));
    found = GROUPS.filter((g) => best.has(g)).toSorted((a, b) => best.get(b)! - best.get(a)!)
      .map((g) => [t(`search.group.${g}`), scored.filter((x) => x.e.group === g).slice(0, group ? 30 : 5).map((x): Entry => x.e).concat(g === "offer" && words.length ? [{ id: "all", group: "offer", label: t("search.offers.all"), detail: typed, hash: link("hunter", new URLSearchParams(), { q: typed, instock: stocked ? "1" : "" }) }] : [])]);
  }
  const row = (e: Entry): Html => html`<li><a href="${e.hash ?? "#"}" data-entry="${e.id}"><b>${e.label}</b><span>${e.detail}</span></a></li>`;
  const some = found.some(([, list]) => list.length);
  dialog.querySelector("#palette-list")!.innerHTML = String(some ? html`${found.filter(([, list]) => list.length).map(([title, list]) => html`<h3>${title}</h3><ul>${list.map(row)}</ul>`)}` : html`<p class="quiet">${t("search.none")}</p>`);
  dialog.querySelector("#palette-list a")?.classList.add("active");
  dialog.querySelector("[data-stocked]")!.setAttribute("aria-pressed", String(stocked));
  for (const button of dialog.querySelectorAll<HTMLElement>("[data-group]")) button.setAttribute("aria-pressed", String(button.dataset.group === group));
}

export function mountPalette(): void {
  const dialog = document.querySelector<HTMLDialogElement>("#palette")!;
  const names: [Group | "", Key][] = [["", "search.all"], ...GROUPS.map((g): [Group, Key] => [g, `search.group.${g}`])];
  dialog.innerHTML = String(html`
    <div class="palette-field">${icon("search")}<input type="search" placeholder="${t("search.placeholder")}" aria-label="${t("search.title")}" autocomplete="off" /></div>
    <div class="palette-groups" role="group" aria-label="${t("filter.show")}"><button type="button" class="small" data-stocked title="${t("instock.why")}">${icon("check")}${t("quick.ready")}</button>${names.map(([g, key]) => html`<button type="button" class="small" data-group="${g}">${t(key)}</button>`)}</div>
    <div id="palette-list"></div>
    <p class="fine">${t("search.keys")}</p>`);
  const input = dialog.querySelector("input")!;
  input.addEventListener("input", show);
  dialog.addEventListener("click", (event) => {
    const target = event.target as Element;
    const button = target.closest<HTMLElement>("[data-group]");
    if (button) {
      group = button.dataset.group as Group | "";
      show();
      return input.focus();
    }
    if (target.closest("[data-stocked]")) {
      stocked = !stocked;
      show();
      return input.focus();
    }
    const chosen = target.closest<HTMLElement>("[data-entry]");
    if (event.target !== dialog && !chosen) return;
    if (chosen) {
      const entry = entries.find((e) => e.id === chosen.dataset.entry);
      if (!entry) return dialog.close();
      save("recent", [entry.id, ...load<string[]>("recent", []).filter((id) => id !== entry.id)].slice(0, RECENT));
      if (entry.run) {
        event.preventDefault();
        dialog.close();
        return entry.run();
      }
    }
    dialog.close();
    // The page that opens may have the same address path, and then nothing else moves the focus into it.
    if (chosen) window.addEventListener("hashchange", () => setTimeout(() => document.querySelector<HTMLElement>("#main h1")?.focus({ preventScroll: true }), 50), { once: true });
  });
  dialog.addEventListener("keydown", (event) => {
    const links = [...dialog.querySelectorAll<HTMLElement>("#palette-list a")];
    const now = links.findIndex((l) => l.classList.contains("active"));
    if (event.key === "Enter" && event.target === input) {
      event.preventDefault();
      links[now]?.click();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = (now + (event.key === "ArrowDown" ? 1 : -1) + links.length) % links.length;
      links[now]?.classList.remove("active");
      links[next]?.classList.add("active");
      links[next]?.scrollIntoView({ block: "nearest" });
    }
  });
}
