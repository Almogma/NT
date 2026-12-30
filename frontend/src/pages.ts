import type { Key } from "./i18n";
import type { Icon } from "./icons";
import type { View } from "./view";

interface Page {
  path: string;
  icon: Icon;
  title: Key;
  short?: Key;
  group: Key;
  load: () => Promise<View>;
}

/** The menu, the phone bar, the search and the router all read this one list. */
export const pages: Page[] = [
  { path: "command", icon: "home", title: "nav.command", group: "nav.group.main", load: () => import("./views/command").then((m) => m.command) },
  { path: "reliable", icon: "shield", title: "nav.reliable", short: "nav.reliable.short", group: "nav.group.main", load: () => import("./views/reliable").then((m) => m.reliableView) },
  { path: "products", icon: "cards", title: "nav.products", group: "nav.group.main", load: () => import("./views/products").then((m) => m.productsView) },
  { path: "hunter", icon: "target", title: "nav.hunter", short: "nav.hunter.short", group: "nav.group.main", load: () => import("./views/hunter").then((m) => m.hunterView) },
  { path: "radar", icon: "radar", title: "nav.radar", group: "nav.group.main", load: () => import("./views/radar").then((m) => m.radar) },
  { path: "opportunities", icon: "flame", title: "nav.opportunities", group: "nav.group.buy", load: () => import("./views/opportunities").then((m) => m.opportunitiesView) },
  { path: "prices", icon: "chart", title: "nav.prices", group: "nav.group.buy", load: () => import("./views/prices").then((m) => m.pricesView) },
  { path: "analytics", icon: "trend", title: "nav.analytics", group: "nav.group.buy", load: () => import("./views/analytics").then((m) => m.analyticsView) },
  { path: "calculator", icon: "calculator", title: "nav.calculator", group: "nav.group.buy", load: () => import("./views/calculator").then((m) => m.calculatorView) },
  { path: "launch", icon: "rocket", title: "nav.launch", group: "nav.group.buy", load: () => import("./views/launch").then((m) => m.launchView) },
  { path: "feed", icon: "rss", title: "nav.feed", group: "nav.group.news", load: () => import("./views/feed").then((m) => m.feedView) },
  { path: "changes", icon: "clock", title: "nav.changes", group: "nav.group.news", load: () => import("./views/changespage").then((m) => m.changesView) },
  { path: "calendar", icon: "calendar", title: "nav.calendar", group: "nav.group.news", load: () => import("./views/calendar").then((m) => m.calendarView) },
  { path: "reports", icon: "report", title: "nav.reports", group: "nav.group.news", load: () => import("./views/reports").then((m) => m.reportsView) },
  { path: "suppliers", icon: "store", title: "nav.suppliers", group: "nav.group.stores", load: () => import("./views/suppliers").then((m) => m.suppliersView) },
  { path: "verified", icon: "check", title: "nav.verified", group: "nav.group.stores", load: () => import("./views/verified").then((m) => m.verifiedView) },
  { path: "map", icon: "globe", title: "nav.map", group: "nav.group.stores", load: () => import("./views/map").then((m) => m.mapView) },
  { path: "accounts", icon: "card", title: "nav.accounts", group: "nav.group.stores", load: () => import("./views/accounts").then((m) => m.accountsView) },
  { path: "ebay", icon: "tag", title: "ebay.title", group: "nav.group.stores", load: () => import("./views/ebay").then((m) => m.ebayPage) },
  { path: "watchlist", icon: "star", title: "nav.watchlist", group: "nav.group.mine", load: () => import("./views/watchlist").then((m) => m.watchlistView) },
  { path: "crm", icon: "briefcase", title: "nav.crm", group: "nav.group.mine", load: () => import("./views/crm").then((m) => m.crmView) },
  { path: "collection", icon: "box", title: "nav.collection", group: "nav.group.mine", load: () => import("./views/collection").then((m) => m.collectionView) },
  { path: "alerts", icon: "bell", title: "nav.alerts", group: "nav.group.mine", load: () => import("./views/alerts").then((m) => m.alertsView) },
  { path: "ask", icon: "bot", title: "nav.ask", group: "nav.group.system", load: () => import("./views/ask").then((m) => m.askView) },
  { path: "agents", icon: "layers", title: "nav.agents", group: "nav.group.system", load: () => import("./views/agents").then((m) => m.agentsView) },
  { path: "sources", icon: "radar", title: "nav.sources", group: "nav.group.system", load: () => import("./views/sources").then((m) => m.sourcesView) },
  { path: "settings", icon: "sliders", title: "nav.settings", group: "nav.group.system", load: () => import("./views/settings").then((m) => m.settingsView) },
];

/** The owner's own page. It opens with a password, and stands apart from the rest of the menu. */
export const ordersPage: Page = { path: "orders", icon: "lock", title: "nav.orders", group: "nav.group.main", load: () => import("./views/orders").then((m) => m.ordersView) };

/** The pages used most. They stand first in the menu, and every other group is folded until it is needed. */
export const MAIN: Key = "nav.group.main";
export const ON_BAR = ["command", "reliable", "hunter", "products"];
export const pageAt = (path: string): Page => [...pages, ordersPage].find((p) => p.path === path) ?? pages[0]!;
