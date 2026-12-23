import type { Key } from "./i18n";
import type { View } from "./view";

interface Page {
  path: string;
  /** Each page's sign: command, hunt, chance, report, day, calendar, map, trade, ledger, goods, price, calculate, star, bell, ninja, source, settings. */
  kanji: string;
  title: Key;
  short?: Key;
  group: Key | null;
  load: () => Promise<View>;
}

/** The menu, the phone bar, the search and the router all read this one list. */
export const pages: Page[] = [
  { path: "command", kanji: "令", title: "nav.command", short: "nav.command.short", group: null, load: () => import("./views/command").then((m) => m.command) },
  { path: "hunter", kanji: "狩", title: "nav.hunter", short: "nav.hunter.short", group: "nav.group.intel", load: () => import("./views/hunter").then((m) => m.hunterView) },
  { path: "opportunities", kanji: "機", title: "nav.opportunities", group: "nav.group.intel", load: () => import("./views/opportunities").then((m) => m.opportunitiesView) },
  { path: "feed", kanji: "報", title: "nav.feed", short: "nav.feed.short", group: "nav.group.intel", load: () => import("./views/feed").then((m) => m.feedView) },
  { path: "reports", kanji: "日", title: "nav.reports", group: "nav.group.intel", load: () => import("./views/reports").then((m) => m.reportsView) },
  { path: "calendar", kanji: "暦", title: "nav.calendar", group: "nav.group.intel", load: () => import("./views/calendar").then((m) => m.calendarView) },
  { path: "map", kanji: "図", title: "nav.map", group: "nav.group.intel", load: () => import("./views/map").then((m) => m.mapView) },
  { path: "products", kanji: "品", title: "nav.products", group: "nav.group.goods", load: () => import("./views/products").then((m) => m.productsView) },
  { path: "prices", kanji: "価", title: "nav.prices", group: "nav.group.goods", load: () => import("./views/prices").then((m) => m.pricesView) },
  { path: "calculator", kanji: "算", title: "nav.calculator", group: "nav.group.goods", load: () => import("./views/calculator").then((m) => m.calculatorView) },
  { path: "suppliers", kanji: "商", title: "nav.suppliers", short: "nav.suppliers.short", group: "nav.group.trade", load: () => import("./views/suppliers").then((m) => m.suppliersView) },
  { path: "crm", kanji: "帳", title: "nav.crm", group: "nav.group.trade", load: () => import("./views/crm").then((m) => m.crmView) },
  { path: "watchlist", kanji: "星", title: "nav.watchlist", group: "nav.group.mine", load: () => import("./views/watchlist").then((m) => m.watchlistView) },
  { path: "alerts", kanji: "鈴", title: "nav.alerts", group: "nav.group.mine", load: () => import("./views/alerts").then((m) => m.alertsView) },
  { path: "agents", kanji: "忍", title: "nav.agents", group: "nav.group.mine", load: () => import("./views/agents").then((m) => m.agentsView) },
  { path: "sources", kanji: "源", title: "nav.sources", group: "nav.group.mine", load: () => import("./views/sources").then((m) => m.sourcesView) },
  { path: "settings", kanji: "設", title: "nav.settings", group: "nav.group.mine", load: () => import("./views/settings").then((m) => m.settingsView) },
];

export const ON_BAR = ["command", "hunter", "feed", "suppliers"];
export const pageAt = (path: string): Page => pages.find((p) => p.path === path) ?? pages[0]!;
