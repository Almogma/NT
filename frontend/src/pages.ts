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

/** The menu, the phone bar, the search and the router all read this one list. Pages of one view share a group, and the first of them opens it. */
export const pages: Page[] = [
  { path: "command", icon: "home", title: "nav.command", group: "view.command", load: () => import("./views/command").then((m) => m.command) },
  { path: "ask", icon: "bot", title: "nav.ask", group: "view.command", load: () => import("./views/ask").then((m) => m.askView) },
  { path: "changes", icon: "clock", title: "nav.changes", group: "view.command", load: () => import("./views/changespage").then((m) => m.changesView) },
  { path: "feed", icon: "rss", title: "nav.feed", group: "view.command", load: () => import("./views/feed").then((m) => m.feedView) },
  { path: "reports", icon: "report", title: "nav.reports", group: "view.command", load: () => import("./views/reports").then((m) => m.reportsView) },
  { path: "opportunities", icon: "flame", title: "nav.opportunities", group: "nav.opportunities", load: () => import("./views/opportunities").then((m) => m.opportunitiesView) },
  { path: "ebay", icon: "tag", title: "ebay.title", group: "nav.opportunities", load: () => import("./views/ebay").then((m) => m.ebayPage) },
  { path: "hunter", icon: "target", title: "nav.hunter", short: "nav.hunter.short", group: "view.live", load: () => import("./views/hunter").then((m) => m.hunterView) },
  { path: "reliable", icon: "shield", title: "nav.reliable", short: "nav.reliable.short", group: "view.live", load: () => import("./views/reliable").then((m) => m.reliableView) },
  { path: "radar", icon: "radar", title: "nav.radar", group: "view.live", load: () => import("./views/radar").then((m) => m.radar) },
  { path: "products", icon: "cards", title: "nav.products", group: "view.live", load: () => import("./views/products").then((m) => m.productsView) },
  { path: "prices", icon: "chart", title: "nav.prices", group: "view.market", load: () => import("./views/prices").then((m) => m.pricesView) },
  { path: "analytics", icon: "trend", title: "nav.analytics", group: "view.market", load: () => import("./views/analytics").then((m) => m.analyticsView) },
  { path: "suppliers", icon: "store", title: "nav.suppliers", group: "view.stores", load: () => import("./views/suppliers").then((m) => m.suppliersView) },
  { path: "verified", icon: "check", title: "nav.verified", group: "view.stores", load: () => import("./views/verified").then((m) => m.verifiedView) },
  { path: "map", icon: "globe", title: "nav.map", group: "view.stores", load: () => import("./views/map").then((m) => m.mapView) },
  { path: "accounts", icon: "card", title: "nav.accounts", group: "view.stores", load: () => import("./views/accounts").then((m) => m.accountsView) },
  { path: "calculator", icon: "calculator", title: "nav.calculator", group: "view.shipping", load: () => import("./views/calculator").then((m) => m.calculatorView) },
  { path: "allocations", icon: "layers", title: "nav.allocations", group: "view.allocation", load: () => import("./views/allocations").then((m) => m.allocationsView) },
  { path: "launch", icon: "rocket", title: "nav.launch", group: "view.release", load: () => import("./views/launch").then((m) => m.launchView) },
  { path: "calendar", icon: "calendar", title: "nav.calendar", group: "view.release", load: () => import("./views/calendar").then((m) => m.calendarView) },
  { path: "crm", icon: "briefcase", title: "nav.crm", group: "view.mine", load: () => import("./views/crm").then((m) => m.crmView) },
  { path: "watchlist", icon: "star", title: "nav.watchlist", group: "view.mine", load: () => import("./views/watchlist").then((m) => m.watchlistView) },
  { path: "collection", icon: "box", title: "nav.collection", group: "view.mine", load: () => import("./views/collection").then((m) => m.collectionView) },
  { path: "alerts", icon: "bell", title: "nav.alerts", group: "view.mine", load: () => import("./views/alerts").then((m) => m.alertsView) },
  { path: "agents", icon: "layers", title: "nav.agents", group: "view.system", load: () => import("./views/agents").then((m) => m.agentsView) },
  { path: "sources", icon: "radar", title: "nav.sources", group: "view.system", load: () => import("./views/sources").then((m) => m.sourcesView) },
  { path: "settings", icon: "sliders", title: "nav.settings", group: "view.system", load: () => import("./views/settings").then((m) => m.settingsView) },
];

/** The owner's own page. It opens with a password, and stands apart from the rest of the menu. */
export const ordersPage: Page = { path: "orders", icon: "lock", title: "nav.orders", group: "view.mine", load: () => import("./views/orders").then((m) => m.ordersView) };

/** The views of the menu, each with the pages behind it. */
export const views = [...Map.groupBy(pages, (p) => p.group)].map(([title, inside]) => ({ title, lead: inside[0]!, inside }));
/** What the owner opens most, so it also stands on its own at the top of the menu. */
export const PINNED = "reliable";
export const ON_BAR = ["command", "reliable", "hunter", "products"];
export const pageAt = (path: string): Page => [...pages, ordersPage].find((p) => p.path === path) ?? pages[0]!;
