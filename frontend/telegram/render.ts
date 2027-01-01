/** Turns news into a Telegram message. The bot and the site's preview both call it, so what is previewed is what is sent. */
import { PICTURES } from "./pictures";
import type { Marks, Settings } from "./settings";
import { about } from "./categories";
import { judge, planLine, planMark, shortOf, type Planned, type Verdict } from "./plan";
import { doorLine, doorSum, doorText, type DoorText } from "./door";
import { ships } from "./shipping";
import { ONE_PIECE, OPEN, TRUSTED, englishFirst, readLately, trusted } from "./trust";
import type { Card, Change, Event, ListedShop, Said } from "./types";
import { GRADES } from "../src/grades";
import { Voice, escape, type Word } from "./words";

export const SITE = "https://almogma.github.io/NT/";
export interface Button {
  text: string;
  url?: string;
  callback_data?: string;
  /** Opens a page of the site inside Telegram. */
  web_app?: { url: string };
  style?: "primary" | "success" | "danger";
}
export interface Message {
  /** Telegram's HTML. */
  text: string;
  photo: string | null;
  /** A real photo with the text below it. Otherwise the picture is a link's preview, which allows a longer text. */
  large?: boolean;
  buttons: Button[][];
}
export interface Context {
  rates?: Record<string, number>;
  marks?: Marks;
  /** What is told is judged by its own time, and a page of the bot by this one. */
  now?: number;
  /** Made up, for the preview and the test message. */
  example?: boolean;
  /** The owner's own plan. A friend never has one here. */
  plan?: Planned | null;
  /** Rows added under the message's own buttons. */
  under?: Button[][];
}

/** Every game has the site's pages in a folder of its own. */
type Game = string | null | undefined;
const page = (path: string, query: Record<string, string>, game?: Game): string => `${SITE}${game === ONE_PIECE ? "one-piece/" : ""}#/${path}?${new URLSearchParams(query)}`;
export const links = {
  evidence: (id: string, game?: Game) => page("opportunities", { id, open: "evidence" }, game),
  product: (id: string, game?: Game) => page("products", { id }, game),
  shop: (id: string, game?: Game) => page("suppliers", { id }, game),
  shipping: (id: string, game?: Game) => page("suppliers", { id, tab: "shipping" }, game),
  reviews: (id: string, game?: Game) => page("suppliers", { report: id }, game),
  prices: (product: string, game?: Game) => page("prices", { product }, game),
  report: (date: string) => page("reports", { date }),
  health: `${SITE}#/agents`,
  changes: (game?: Game) => `${SITE}${game === ONE_PIECE ? "one-piece/" : ""}#/changes`,
  /** The designed list inside Telegram. See app/. */
  app: (s: Pick<Settings, "language" | "currency">, list: string, offer?: string) => `${SITE}tg/?${new URLSearchParams({ list, lang: s.language, cur: s.currency, ...(offer && { offer }) })}`,
};
/** Only a web address may stand behind a button, whatever a file says. */
export const web = (url: string | null | undefined): string | null => (url && /^https:\/\/[^\s"<>]+$/.test(url) ? url : null);

/** Short enough for a button's 64 bytes, where an offer's own id may not be. */
export function hash(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

export function picture(product: string, unit: string | null): string | null {
  const name = [`${product}-${unit}`, product].find((n) => PICTURES.includes(n));
  // Telegram and Discord keep a picture by its address: raise the number when the pictures are drawn again.
  return name ? `${SITE}bot/${name}.jpg?v=3` : null;
}

export const bold = (text: string): string => `<b>${text}</b>`;
export const joined = (parts: (string | number | null | undefined | false)[]): string => parts.filter(Boolean).join(" · ");
const COLOUR: Record<string, Button["style"]> = { super_hot: "success", hot_deal: "success", good_price: "success", shipmycards_deal: "success" };

export const shopName = (v: Voice, name: string): string => v.keep(escape(name));
export function productLines(v: Voice, { product }: Card): string[] {
  return [bold(v.keep(escape((v.he && product.name_he) || product.name))), joined([product.code && v.keep(escape(product.code)), v.unit(product.unit), v.language(product)])];
}

export function premium(v: Voice, { price }: Card): string | null {
  if (price.premium === null || !price.reference) return null;
  const kind = price.reference.kind === "estimate" ? "estimate" : "official";
  const n = Math.round(price.premium);
  return v.t(`${n > 0 ? "above" : n < 0 ? "below" : "at"}.${kind}`, { n: Math.abs(n) });
}

/** From here on a price is far above what it is measured against, and the message has to show it at a glance. */
export const FAR_ABOVE = 50;
const isFar = ({ price }: Card): boolean => price.premium !== null && Math.round(price.premium) >= FAR_ABOVE;
/** The comparison with its mark: on a line of its own, or inside another. */
const against = (v: Voice, card: Card): string | null => { const text = premium(v, card); return text && `${isFar(card) ? "🔴" : "🎯"} ${text}`; };
export const beside = (v: Voice, card: Card): string | null => { const text = premium(v, card); return text && (isFar(card) ? `🔴 ${text}` : text); };

function priceLines(v: Voice, card: Card, full: boolean, told = false): (string | null)[] {
  const { price } = card;
  if (price.minor === null || !price.currency) return [`💰 ${v.t("price.none")}`];
  const now = { minor: price.minor, currency: price.currency };
  const before = !told && price.previous_minor && price.previous_minor !== price.minor ? { minor: price.previous_minor, currency: price.currency } : null;
  return [
    `💰 ${v.price(now, price.ils)}${price.kind === "deposit" ? ` · ${v.t("price.deposit")}` : ""}`,
    before && `${price.minor < before.minor ? "📉" : "📈"} ${arrow(v, v.money(before), v.money(now))}${price.change === null ? "" : ` (${v.keep(`${price.change > 0 ? "+" : "−"}${v.number(Math.abs(price.change), 1)}%`)})`}`,
    against(v, card),
    full && price.reference ? `🏷 ${v.t(`reference.${price.reference.kind}`, { price: v.both(price.reference) })}` : null,
  ];
}

/** The arrow points the way the line is read. */
const arrow = (v: Voice, before: string, after: string): string => `${before} ${v.he ? "←" : "→"} ${after}`;

export function shopLines(v: Voice, shop: Card["supplier"] | ListedShop): (string | null)[] {
  if (!shop) return [];
  const place = joined([v.country(shop.country), shop.city && v.keep(escape(shop.city))]);
  return [
    `🏪 ${bold(shopName(v, shop.name))}${place ? ` · ${place}` : ""}`,
    joined([
      shop.credibility === null ? v.t("credibility.none") : `🛡 ${meter(shop.credibility)} ${v.keep(`${shop.credibility}/100`)}`,
      shop.rating !== null && shop.reviews ? v.t("reviews", { rating: v.number(shop.rating, 1), n: v.number(shop.reviews) }) : null,
    ]),
    shop.ships_from?.length ? `📍 ${v.t("ships.from", { place: v.list(shop.ships_from.map((c) => v.country(c) ?? v.keep(escape(c)))) })}` : null,
  ];
}

const MARKS = { true: "✅", false: "❌", null: "❔" } as const;
const mark = (answer: string | null): string => MARKS[`${ships(answer)}`];
export function shippingLine(v: Voice, s: { israel: string | null; usa: string | null; shipmycards: string | null; cost_ils?: number | null }): string {
  const cost = v.about(s.cost_ils);
  return `🚚 ${(["israel", "usa", "shipmycards"] as const).map((to) => `${v.t(`to.${to}`)} ${mark(s[to])}`).join(" · ")}${cost ? ` · ${v.t("shipping.cost", { price: cost })}` : ""}`;
}

const doorWays = ({ title, ways, none }: DoorText): string[] => [`🏠 ${bold(title)}`, ...ways.map((w) => `• ${w.name}: ${bold(w.sum)}${w.without ? ` (${w.without})` : ""}`), ...(none ? [none] : [])];
const doorMore = ({ made, notes }: DoorText): string[] => [...(made ? [bold(made.title), ...made.parts.map((p) => `• ${p.name}: ${p.price}`)] : []), ...notes.map((n) => `ℹ️ ${n}`)];

function purchaseLines(v: Voice, card: Card, full: boolean): (string | null)[] {
  const { purchase: p } = card;
  return [
    `📦 ${joined([v.stateOf(card), p.quantity && v.t("quantity", { n: v.number(p.quantity) }), p.max_per_customer && v.t("limit", { n: p.max_per_customer })])}`,
    p.deadline ? `⏰ ${v.t("deadline", { date: v.day(p.deadline) })}` : null,
    p.deposit_minor && p.deposit_currency ? `💳 ${v.t("deposit", { price: v.both({ minor: p.deposit_minor, currency: p.deposit_currency }) })}` : null,
    full && p.allocation ? `📊 ${v.t("allocation", { level: v.site(`allocation.level.${p.allocation.level}`) ?? escape(p.allocation.level) })}` : null,
    full && p.paypal ? `🅿️ ${v.t("paypal.yes")}` : null,
  ];
}

function said(v: Voice, group: "reason" | "limit", items: Said[], most: number): string[] {
  const rows: string[] = [];
  for (const { id, value } of items) {
    const n = typeof value === "number" ? v.number(value, id === "good_reviews" ? 1 : 0) : value ? v.day(String(value)) : "";
    const text = v.site(`opp.${group}.${id}`, { n });
    if (text) rows.push(text);
    if (rows.length === most) break;
  }
  return rows;
}

const FOLD = "\u0000";
/** The parts of a message with an empty line between them. A long one folds what matters less. */
export function assemble(v: Voice, parts: (string | null)[][]): string {
  return parts
    .map((rows) => rows.filter((r): r is string => Boolean(r)))
    .filter((rows) => rows.length)
    .map((rows) => (rows[0] === FOLD ? `<blockquote expandable>${v.lines(rows.slice(1))}</blockquote>` : v.lines(rows)))
    .join("\n\n");
}

const ANSWERS = { true: "ship.confirmed", false: "ship.no", null: "ship.unknown" } as const;
const SHIPS = new Set(["israel", "usa", "shipmycards", "arizona"]);
function changeLines(v: Voice, changes: Change[], currency: string | null): string[] {
  const value = (field: string, x: Change["before"]): string => {
    if (SHIPS.has(field)) return v.t(ANSWERS[`${ships(x === null ? null : String(x))}`]);
    if (x === null || x === "") return v.t("none");
    if (typeof x === "object") return v.money(x);
    const text = String(x);
    // The monitoring writes "USD 1,390.00", or the smallest unit alone.
    const [, code, amount] = /^([A-Z]{3}) ([\d,]+(?:\.\d+)?)$/.exec(text) ?? [];
    if (code) return v.money({ minor: Math.round(Number(amount!.replaceAll(",", "")) * (code === "JPY" || code === "KRW" ? 1 : 100)), currency: code });
    if (field === "price" && currency && /^\d+$/.test(text)) return v.money({ minor: Number(text), currency });
    if (field === "state") return v.state(text);
    if (field === "tier") return v.site(`opp.tier.${text}`) ?? escape(text);
    if (field === "deadline") return v.day(text);
    if (field === "credibility") return v.keep(`${escape(text)}/100`);
    if (/^true$/i.test(text)) return v.t("ship.confirmed");
    if (/^false$/i.test(text)) return v.t("ship.no");
    return v.keep(escape(text.length > 120 ? `${text.slice(0, 120)}…` : text));
  };
  return changes.map((c) => `${v.site(`field.${c.field}`) ?? escape(c.field.replaceAll("_", " "))}: ${arrow(v, value(c.field, c.before), bold(value(c.field, c.after)))}`);
}

/** `told`: the change of the price stands above already. */
export function cardBody(v: Voice, card: Card, settings: Settings, told = false): (string | null)[][] {
  const full = settings.detail === "full";
  const { verification: seen } = card;
  const why = said(v, "reason", seen.why ?? [], full ? 6 : 3).map((r) => `✔️ ${r}`);
  const but = said(v, "limit", seen.but ?? [], full ? 8 : 4).map((r) => `• ${r}`);
  const grade = GRADES.find((g) => g === seen.grade);
  const sources = (seen.sources ?? []).map(web).filter((u) => u !== null).slice(0, 4);
  const checked = joined([`🕐 ${v.t("checked", { when: v.moment(seen.verified_at) })}`, seen.score !== null && v.t("score", { n: seen.score })]);
  if (settings.detail === "short") return [productLines(v, card), [...priceLines(v, card, false, told).slice(0, 3), told ? null : doorLine(v, card)], [shopLines(v, card.supplier)[0] ?? null, shopLines(v, card.supplier)[1] ?? null, shippingLine(v, card.shipping)], [checked]];
  const door = doorText(v, card);
  const more = [
    ...(door ? doorMore(door) : []),
    ...(full ? [] : priceLines(v, card, true).slice(3)),
    ...(full ? [] : purchaseLines(v, card, true).slice(3)),
    grade ? `🏷 ${v.t("grade.title")}: ${v.t(`grade.${grade}`)}` : null,
    but.length ? bold(v.t("watch")) : null,
    ...but,
    sources.length ? `${v.t("sources")}: ${sources.map((u, i) => `<a href="${escape(u)}">${i + 1}. ${escape(new URL(u).hostname.replace(/^www\./, ""))}</a>`).join(", ")}` : null,
  ];
  return [
    productLines(v, card),
    priceLines(v, card, full, told),
    [...shopLines(v, card.supplier), shippingLine(v, card.shipping)],
    door ? doorWays(door) : [],
    purchaseLines(v, card, full),
    why.length ? [bold(v.t("why")), ...why] : [],
    more.some(Boolean) ? [FOLD, ...more] : [],
    [checked],
  ];
}

export function markButtons(v: Voice, card: Card, marks?: Marks): Button[][] {
  const shop = card.supplier?.id;
  const on = (key: Word, then: Word, set: Set<string> | undefined, id: string): string => v.t(set?.has(id) ? then : key);
  return [
    [
      { text: on("button.save", "button.saved", marks?.saved, card.id), callback_data: `sv:${hash(card.id)}` },
      { text: on("button.follow", "button.followed", marks?.followed, card.product.id), callback_data: `fo:${card.product.id}` },
    ],
    shop ? [{ text: on("button.mute", "button.muted", marks?.muted, shop), callback_data: `mu:${shop}` }] : [],
  ];
}

/** The buttons of an offer. An example has none that lead to a shop or an offer, because there is none. */
export function cardButtons(v: Voice, card: Card, context: Context, category = ""): Button[][] {
  const style = COLOUR[category] ?? "primary";
  if (context.example) return [[{ text: v.t("button.compare"), url: links.prices(card.product.id, card.game) }, { text: v.t("button.product"), url: links.product(card.product.id, card.game) }]];
  const buy = web(card.url);
  const shop = card.supplier;
  return [
    buy ? [{ text: v.t("button.buy"), url: buy, style }] : [],
    [{ text: v.t("button.evidence"), url: links.evidence(card.id, card.game) }, { text: v.t("button.compare"), url: links.prices(card.product.id, card.game) }],
    shop?.id ? [{ text: v.t("button.shop"), url: links.shop(shop.id, card.game) }, { text: v.t("button.reviews"), url: links.reviews(shop.id, card.game) }, { text: v.t("button.shipping"), url: links.shipping(shop.id, card.game) }] : [],
    ...markButtons(v, card, context.marks),
  ];
}

/** What the plan says of an offer, by the moment that the message speaks at. */
const verdictOf = (v: Voice, card: Card, { plan, rates = {}, example }: Context): Verdict | null => (example ? null : judge(card, plan, rates, v.now));

const finish = (rows: Button[][], context: Context): Button[][] => [...rows, ...(context.under ?? [])].filter((r) => r.length);

/** One offer as a command shows it. */
export function renderCard(card: Card, settings: Settings, context: Context = {}): Message {
  const v = new Voice(settings, context.rates, context.now);
  const icon = { super_hot: "🔥", hot: "⚡", hot_forwarding: "📮", needs_verification: "🔎" }[card.tier] ?? "🃏";
  const head = `${icon} ${bold(v.site(`opp.tier.${card.tier}`) ?? escape(String(card.tier)))}`;
  return { text: assemble(v, [[head, card.game === ONE_PIECE ? "🏴‍☠️ One Piece" : null], [card.held ? `⚠️ ${v.site(`opp.gate.${card.held}`) ?? ""}` : null], warning(v, card), [planLine(v, verdictOf(v, card, context))], ...cardBody(v, card, settings)]), photo: settings.images ? picture(card.product.id, card.product.unit) : null, buttons: finish(cardButtons(v, card, context), context) };
}

const NOW: Record<string, Word> = {
  restock: "now.restock", new_preorder: "now.preorder", price_drop: "now.drop", price_rise: "now.rise", super_hot: "now.hot", hot_deal: "now.hot",
  shipmycards_deal: "now.hot", good_price: "now.good", new_product: "now.new", sealed_case: "now.new", trusted_offer: "now.new", one_piece: "now.new", wholesale: "now.new",
};
const CLOSED = new Set(["sold_out"]);

/** What the news already says of the order, so that it is not said twice. */
const IMPLIED: Record<string, string> = { restock: "in_stock", new_preorder: "preorder" };

/** An opening of a sealed case is told as a case. A bargain keeps its own words. */
const OPENS = new Set(["new_preorder", "sealed_case", "wholesale"]);
/** Before the release nothing is in stock, so a pre-order that sold out and opened again is what coming back means. */
export const reopened = (event: Event): boolean => event.changes?.some((c) => c.field === "state" && c.before === "sold_out" && c.after === "preorder") ?? false;

/** Whether the payment can be protected, how sure the goods are when that is known, and when the page was read. */
function factsLine(v: Voice, { purchase: p, verification }: Card, open: boolean, radar: boolean): string {
  // What is in stock needs no allocation.
  const level = open && p.state !== "in_stock" && p.allocation?.level !== "unknown" ? p.allocation?.level : null;
  return joined([
    open && `💳 PayPal ${MARKS[`${p.paypal ?? null}`] ?? "❔"}`,
    level && `📊 ${v.t("allocation.short", { level: v.site(`allocation.level.${level}`) ?? escape(level) })}`,
    `${radar ? "📡" : "🕐"} ${v.moment(verification.verified_at)}`,
  ]);
}

/** News of an offer in a few short lines: shop and status, product, price and code, credibility and shipping, payment and time. */
function alertLines(v: Voice, event: Event, card: Card, settings: Settings, ended: boolean): (string | null)[] {
  const { product, supplier: shop, price, purchase, shipping } = card;
  const open = !ended && OPEN.has(purchase.state) && readLately(card, v.now);
  const closed = ended || CLOSED.has(purchase.state);
  const again = OPENS.has(event.category) && reopened(event);
  const says = v.t(again ? "now.again" : NOW[event.category] ?? "now.update");
  const status = ended ? v.t("ended") : (again ? "preorder" : IMPLIED[event.category]) === purchase.state ? says : `${says} / ${v.stateOf(card)}`;
  const named = (v.he && product.name_he) || product.name;
  const title = joined([card.game === ONE_PIECE && v.keep("One Piece"), v.unit(product.unit), v.keep(escape(product.unit ? named.replace(/^(?:Booster Pack|Blister) /i, "") : named))]);
  const url = web(card.url);
  const now = price.minor !== null && price.currency ? { minor: price.minor, currency: price.currency } : null;
  const told = event.changes?.some((c) => c.field === "price") ? changeLines(v, event.changes.filter((c) => c.field === "price"), price.currency)[0]! : null;
  const cost = now ? joined([v.price(now, price.ils), price.kind === "deposit" && v.t("price.deposit")]) : v.t("price.none");
  return [
    joined([shop && `${v.flag(shop.country) || "🏪"} ${bold(shopName(v, shop.name))}`, `${open ? "🟢" : closed ? "🔴" : "🟡"} ${bold(status)}`]),
    url ? `<a href="${escape(url)}">${title}</a>` : title,
    joined([`💰 ${cost}`, [product.code && `<code>${escape(product.code)}</code>`, v.language(product)].filter(Boolean).join(" ")]),
    settings.detail !== "short" && told ? `${event.category === "price_rise" ? "📈" : "📉"} ${told}` : null,
    against(v, card),
    closed ? null : doorLine(v, card),
    purchase.deadline && open ? `⏳ ${v.t("deadline", { date: v.day(purchase.deadline) })}` : null,
    `🛡 ${shop?.credibility == null ? v.t("credibility.none") : `${shop.credibility}/100`} · 🚚 ${(["israel", "usa"] as const).map((to) => `${v.t(`to.${to}`)} ${mark(shipping[to])}`).join(" ")}`,
    factsLine(v, card, open, event.tags?.includes("radar") ?? false),
  ];
}
/** One row: the shop, and the whole offer, where it can also be saved and its shop muted. */
function alertButtons(v: Voice, card: Card, context: Context, event: Event): Button[][] {
  const { category } = event;
  if (context.example) return cardButtons(v, card, context, category);
  const buy = web(card.url);
  // Only blisters have a details callback in the main bot's One Piece catalogue.
  if (event.tags?.includes("radar-only")) return cardButtons(v, card, context, category).slice(0, 2);
  return [[...(buy ? [{ text: v.t("button.to_shop"), url: buy, style: COLOUR[category] ?? ("primary" as const) }] : []), { text: v.t("button.more"), callback_data: `c:${hash(card.id)}` }]];
}
/** Under an offer that fits the plan: a way to note that it was bought, so that the next messages know what is left. */
function boughtRow(v: Voice, card: Card, verdict: Verdict | null): Button[] {
  return verdict?.is === "fits" || verdict?.is === "maybe" ? [{ text: v.t("plan.button.bought"), callback_data: `pb:${shortOf(card)}:${verdict.count}:${Math.round(verdict.way.total / verdict.count)}` }] : [];
}
const MOST_ALSO = 8;
const MOST_LISTED = 15;
/** Telegram takes 4,096 signs, and the addresses count until the message is cut. */
const ALSO_LENGTH = 2400;
/** The other news under this one. What does not fit is counted, with the way to all of it. */
function alsoLines(v: Voice, { also, key, game }: Event): string[] {
  if (!also?.length) return [];
  const list = key === "rest";
  const lines: string[] = [];
  let length = 0;
  for (const { title, url } of also.slice(0, list ? MOST_LISTED : MOST_ALSO)) {
    const to = web(url);
    const text = escape(v.pick(title));
    const line = `• ${to ? `<a href="${escape(to)}">${text}</a>` : text}`;
    if (lines.length && (length += line.length) > ALSO_LENGTH) break;
    lines.push(line);
  }
  const left = also.length - lines.length;
  return [...(list ? [] : [bold(v.t("also"))]), ...lines, ...(left ? [`<a href="${links.changes(game)}">${v.t("also.more", { n: left })}</a>`] : [])];
}

/** What Telegram counts: the text without its tags. */
const length = (text: string): number => text.replace(/<[^>]*>/g, "").replace(/&\w+;/g, "&").length;
const CAPTION = 1024;

/** One piece of news. `ended` marks an old message whose offer closed since. */
export function renderEvent(event: Event, settings: Settings, context: Context = {}, ended = false): Message {
  const v = new Voice(settings, context.rates, Date.parse(event.at));
  const { icon, name } = v.category(about(event).includes("news") ? "news" : event.category);
  const { card, supplier } = event;
  const marks = [event.tags?.includes("test") && `🧪 <i>${v.t("test")}</i>`, context.example && `🧪 <i>${v.t("example")}</i>`].filter((r): r is string => Boolean(r));
  const head = [...marks, `${icon} ${bold(name)}`, ...(event.game === ONE_PIECE ? ["🏴‍☠️ One Piece"] : [])];
  const also = alsoLines(v, event);
  const changes = event.changes?.length ? [bold(v.t("changed")), ...changeLines(v, event.changes, card?.price.currency ?? null)] : [];
  if (card) {
    const verdict = ended ? null : verdictOf(v, card, context);
    const more = settings.detail === "full" ? cardBody(v, card, settings, true).slice(1).flat().filter((r): r is string => Boolean(r) && r !== FOLD) : [];
    const text = assemble(v, [marks, ended || context.example ? [] : warning(v, card), [planLine(v, verdict)], alertLines(v, event, card, settings, ended), more.length ? [FOLD, ...more] : [], also]);
    const photo = settings.images ? picture(card.product.id, card.product.unit) : null;
    return {
      text,
      photo,
      large: photo !== null && length(text) <= CAPTION,
      buttons: finish([...alertButtons(v, card, context, event), boughtRow(v, card, verdict)], context),
    };
  }
  const shop = supplier ? [...shopLines(v, supplier), shippingLine(v, supplier)] : [];
  const source = web(event.url);
  const buttons: Button[][] = [];
  if (!context.example) {
    if (source) buttons.push([{ text: v.t(source.startsWith(SITE) ? "button.site" : "button.source"), url: source, style: event.category === "risk" ? "danger" : "primary" }]);
    if (event.category === "health") buttons.push([{ text: v.t("button.health"), url: links.health }]);
    if (supplier) {
      buttons.push([{ text: v.t("button.shop"), url: links.shop(supplier.id, event.game) }, { text: v.t("button.reviews"), url: links.reviews(supplier.id, event.game) }, { text: v.t("button.shipping"), url: links.shipping(supplier.id, event.game) }]);
      buttons.push([{ text: v.t(context.marks?.muted.has(supplier.id) ? "button.muted" : "button.mute"), callback_data: `mu:${supplier.id}` }]);
    }
  }
  return { text: assemble(v, [head, [bold(escape(v.pick(event.title)))], changes, shop, also, [`🕐 ${v.moment(event.at)}`]]), photo: null, buttons: finish(buttons, context) };
}

/** Ten steps, filled from the side the line is read from. */
export const meter = (n: number): string => "▰".repeat(Math.round(n / 10)) + "▱".repeat(10 - Math.round(n / 10));

function warning(v: Voice, card: Card): string[] {
  const score = card.supplier?.credibility ?? null;
  return trusted(card) ? [] : [`⚠️ ${bold(v.t(score === null ? "warn.unscored" : score < TRUSTED ? "warn.low" : "warn.open"))}`];
}

/** One offer of a list, short enough to be read at a glance and leafed through. */
export function renderPage(card: Card, settings: Settings, context: Context, head: string): Message {
  const v = new Voice(settings, context.rates, context.now);
  const { price, product, supplier: shop, purchase } = card;
  const amount = price.minor !== null && price.currency ? { minor: price.minor, currency: price.currency } : null;
  const score = shop?.credibility ?? null;
  return {
    text: assemble(v, [
      [head],
      warning(v, card),
      [`${bold(joined([product.code && v.keep(escape(product.code)), v.unit(product.unit), v.language(product)]) || v.keep(escape(product.name)))}`],
      [amount ? `💰 ${v.price(amount, price.ils)}${price.kind === "deposit" ? ` · ${v.t("price.deposit")}` : ""}` : `💰 ${v.t("price.none")}`, amount && against(v, card), doorLine(v, card), planLine(v, verdictOf(v, card, context))],
      shop ? [`🏪 ${bold(shopName(v, shop.name))}${shop.country ? ` · ${v.country(shop.country) ?? ""}` : ""}`, score === null ? null : `🛡 ${meter(score)} ${v.keep(`${score}/100`)}`] : [],
      [shippingLine(v, card.shipping), `📦 ${v.stateOf(card)}`, purchase.deadline ? `⏰ ${v.t("deadline", { date: v.day(purchase.deadline) })}` : null],
      [`🕐 ${v.t("checked", { when: v.moment(card.verification.verified_at) })}`],
    ]),
    photo: settings.images ? picture(product.id, product.unit) : null,
    buttons: finish([], context),
  };
}

/** Several pieces of news that waited, in one message with a button for each offer. */
export function renderBundle(events: Event[], settings: Settings, context: Context = {}): Message {
  const v = new Voice(settings, context.rates, context.now);
  const shown = events.toSorted((a, b) => a.priority - b.priority || englishFirst(a.card, b.card)).slice(0, 10);
  const rows = shown.map((e, i) => {
    const { icon } = v.category(e.category);
    if (!e.card) return `${i + 1}. ${icon} ${headline(v, e)}`;
    return `${i + 1}. ${icon} ${line(v, e.card)}${[doorSum(v, e.card), planMark(v, verdictOf(v, e.card, context))].filter(Boolean).map((x) => ` · ${x}`).join("")}`;
  });
  const open = shown.flatMap((e, i): Button[] => {
    if (e.card && e.tags?.includes("radar-only") && web(e.card.url)) return [{ text: `${i + 1}`, url: e.card.url }];
    if (e.card) return [{ text: `${i + 1}`, callback_data: `c:${hash(e.card.id)}` }];
    return web(e.url) ? [{ text: `${i + 1} 🔗`, url: web(e.url)! }] : [];
  });
  return { text: assemble(v, [[`📬 ${bold(v.t("many", { n: events.length }))}`], ...rows.map((r) => [r])]), photo: null, buttons: finish(chunk(open, 5), context) };
}

/** An offer in two short lines, for lists. */
export function line(v: Voice, card: Card): string {
  const { price, product, supplier } = card;
  const name = joined([product.code && v.keep(escape(product.code)), v.unit(product.unit), v.language(product)]) || v.keep(escape(product.name));
  const amount = price.minor !== null && price.currency ? bold(v.both({ minor: price.minor, currency: price.currency }, price.ils)) : v.t("price.none");
  const where = supplier ? `${shopName(v, supplier.name)}${supplier.credibility === null ? "" : ` (${supplier.credibility}/100)`}` : null;
  return `${bold(name)}\n${v.he ? "\u200F" : ""}${joined([amount, price.minor !== null && price.kind === "deposit" && v.t("price.deposit"), beside(v, card)])}\n${v.he ? "\u200F" : ""}${joined([where, v.stateOf(card)])}`;
}

/** The title of news in one line, where no card says the language. */
export const headline = (v: Voice, { title, card }: Event): string => joined([escape(v.pick(title)), card && v.language(card.product)]);

export const chunk = <T>(items: T[], size: number): T[][] => Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));
