/**
 * "May I pay at this shop?" Whoever sends a link gets the shop's score, its warning signs and an advice, all from
 * shops.json, which the monitoring makes with fixed rules (backend/ntintel/asked.py). The bot opens no address itself.
 * A shop without a score is never called safe. It is remembered here and passed on for a check, and the answer follows.
 */
import type { Sender } from "./deliver";
import { refused, send } from "./deliver";
import { TelegramError } from "./api";
import { assemble, bold, joined, links, meter, shopName, web, type Button, type Message } from "./render";
import type { Settings } from "./settings";
import type { Store } from "./store";
import { Voice, escape } from "./words";

export type Advice = "ok" | "careful" | "no" | "unknown";
export interface Warned { text: string; text_he: string; url: string | null }
export interface ShopAnswer {
  id: string;
  name: string;
  country: string | null;
  /** The host, and the path where the shop has only a part of a site. */
  site: string;
  score: number | null;
  advice: Advice;
  because: string[];
  warnings: Warned[];
  rating: number | null;
  reviews: number | null;
  checked_at: string | null;
}
export interface AskedShop {
  host: string;
  checked_at: string | null;
  checks: (Warned & { id: string; result: "passed" | "failed" | "unknown" })[];
}
export interface Shops {
  generated_at: string;
  shops: ShopAnswer[];
  left_out: { host: string; name: string; text: string; text_he: string; url: string }[];
  asked: AskedShop[];
}

const texts = {
  "title": ["🔎 Shop check", "🔎 בדיקת חנות"],
  "result": ["🔎 The check of the shop you asked about", "🔎 תוצאת הבדיקה של החנות ששאלת עליה"],
  "ask": ["Send me the address of a shop, for example /check example.com, and I will say what is known about it and whether to pay there.", "אפשר לשלוח לי כתובת של חנות, למשל ‎/check example.com, ואגיד מה ידוע עליה ואם כדאי לשלם שם."],
  "advice.ok": ["👍 Fine to pay there, by credit card or PayPal", "👍 אפשר לשלם שם, בכרטיס אשראי או ב-PayPal"],
  "advice.careful": ["✋ Only with care", "✋ רק בזהירות"],
  "advice.no": ["⛔ Do not pay there", "⛔ לא לשלם שם"],
  "advice.unknown": ["❔ Not enough is known. Do not pay in advance", "❔ אין מספיק מידע. לא לשלם מראש"],
  "low_score": ["The score is low.", "הציון נמוך."],
  "middling_score": ["The score is below 70: a small order at most.", "הציון מתחת ל-70: לכל היותר הזמנה קטנה."],
  "few_reviews": ["The score rests on few reviews: a small order at most.", "הציון נשען על מעט ביקורות: לכל היותר הזמנה קטנה."],
  "orders_unknown": ["We found nothing on how it handles online orders: a small first order at most.", "לא מצאנו מידע על הזמנות אונליין אצלה: לכל היותר הזמנה ראשונה קטנה."],
  "no_protection": ["No payment with buyer protection is known there. Money that was sent is hard to get back.", "לא ידוע שם על תשלום עם הגנת קונה. קשה לקבל בחזרה כסף שהועבר."],
  "payment_unknown": ["Its payment methods were not confirmed. Pay only if a credit card or PayPal is offered.", "אמצעי התשלום לא אומתו. לשלם רק אם יש כרטיס אשראי או PayPal."],
  "preorders": ["Buyers report trouble with pre-orders: better to buy only what is in stock.", "קונים מדווחים על בעיות בהזמנות מוקדמות: עדיף לקנות רק מה שבמלאי."],
  "card": ["Pay by credit card or PayPal, not by transfer.", "לשלם בכרטיס אשראי או ב-PayPal, לא בהעברה."],
  "warnings": ["Warning signs", "סימני אזהרה"],
  "none": ["We found no warning signs in what we read.", "לא מצאנו סימני אזהרה במה שקראנו."],
  "source": ["source", "מקור"],
  "address": ["The address we know: {site}. Another one is not this shop.", "הכתובת שאנחנו מכירים: {site}. כתובת אחרת היא לא החנות הזאת."],
  "evidence": ["The score rests on evidence and is no guarantee. Evidence from {when}.", "הציון מבוסס על ראיות ואינו הבטחה. הראיות מ-{when}."],
  "new": ["We do not know this shop yet, so it has no score.", "אנחנו עוד לא מכירים את החנות הזאת, ולכן אין לה ציון."],
  "site.soon": ["The website itself is being checked now. The first result should come here within about 15 minutes.", "האתר עצמו נבדק עכשיו. תוצאה ראשונה אמורה להגיע לכאן בתוך כרבע שעה."],
  "research": ["The shop is first in line for the research, which runs every 6 hours. You will hear from me when it has a score.", "החנות בראש התור למחקר, שרץ כל 6 שעות. אעדכן אותך כשיהיה לה ציון."],
  "site": ["The website", "האתר עצמו"],
  "site.clean": ["This says nothing of the shop behind it. Until there is a score, do not pay in advance.", "זה לא אומר דבר על החנות שמאחוריו. עד שיש ציון, לא לשלם מראש."],
  "left": ["You decided to leave this shop out.", "החלטת להשאיר את החנות הזאת בחוץ."],
  "left.friend": ["This shop was left out of the bot on purpose.", "החנות הזאת הושארה בכוונה מחוץ לבוט."],
  "official": ["This is an address of Bandai, the maker of the cards, and not of a shop that we score.", "זו כתובת של Bandai, היצרנית של הקלפים, ולא של חנות שאנחנו נותנים לה ציון."],
  "market": ["This is a marketplace or a social network. What counts there is the seller and not the site, and I cannot score a seller from a link.", "זה אתר מסחר או רשת חברתית. מה שקובע שם הוא המוכר ולא האתר, ואי אפשר לתת ציון למוכר לפי קישור."],
  "market.pay": ["Pay only inside the site's own checkout, never by a transfer or in a private chat. You can also paste the seller's post here.", "לשלם רק בקופה של האתר עצמו, אף פעם לא בהעברה או בשיחה פרטית. אפשר גם להדביק לכאן את הפוסט של המוכר."],
  "short": ["A short link hides where it leads, so I did not open it. Do not log in or pay there. Send the shop's own address.", "קישור מקוצר מסתיר לאן הוא מוביל, ולכן לא פתחתי אותו. לא להתחבר ולא לשלם שם. אפשר לשלוח את הכתובת של החנות עצמה."],
  "bad": ["I did not find the address of a shop here.", "לא מצאתי כאן כתובת של חנות."],
  "many": ["You already have {n} shops waiting for a check. I will take this one when some are done.", "כבר יש לך {n} חנויות שמחכות לבדיקה. אפשר לשלוח את זאת שוב כשחלק מהן יסתיימו."],
  "nodata": ["The shops' data is not available at the moment. Until it is, do not pay there. It is worth trying again in a few minutes.", "נתוני החנויות לא זמינים כרגע. עד שיחזרו, לא לשלם שם. כדאי לנסות שוב בעוד כמה דקות."],
  "over": ["A month has passed, and there is still not enough evidence for a score. Do not pay there in advance.", "עבר חודש, ועדיין אין מספיק ראיות לציון. לא לשלם שם מראש."],
  "button.shop": ["🏪 The shop in the bot", "🏪 החנות בבוט"],
} as const satisfies Record<string, readonly [string, string]>;
type Text = keyof typeof texts;
const say = ({ language }: Pick<Settings, "language">, key: Text, values: Record<string, string | number> = {}): string =>
  texts[key][language === "he" ? 1 : 0].replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ""));

// ---------- Addresses ----------

export interface Address { host: string; path: string }
const HOST = /^(?=.{4,100}$)(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+(?:[a-z]{2,}|xn--[a-z0-9-]+)$/;
function address(text: string): Address | null {
  const url = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  if (!URL.canParse(url)) return null;
  const { hostname, pathname } = new URL(url);
  const host = hostname.replace(/^www\./, "").replace(/\.$/, "");
  return HOST.test(host) ? { host, path: pathname.replace(/\/+$/, "") } : null;
}
const LINK = /https?:\/\/[^\s<>"]+/gi;
/** The address in a message, and whether the message is nothing else. Without https:// a word counts only when it stands alone, or after /check. */
export function linkIn(text: string, behind: string[], bare = false): { found: Address | null; alone: boolean } {
  const plain = text.trim();
  const [first] = [...(plain.match(LINK) ?? []), ...behind];
  if (first) return { found: address(first.replace(/[).,;!?'\]]+$/, "")), alone: plain.replace(LINK, "").trim() === "" };
  const word = bare ? (plain.split(/\s+/)[0] ?? "") : plain;
  const found = /^[^\s@]+\.[^\s@]{2,}$/u.test(word) ? address(word) : null;
  return { found, alone: found !== null };
}

const SECOND = new Set(["ac", "co", "com", "gov", "net", "or", "org"]);
/** Every shop there has a name of its own before these. As SHARED in sites.py. */
const SHARED = new Set(["myshopify.com", "wixsite.com", "square.site", "blogspot.com", "weebly.com", "tcgplayerpro.com", "bigcartel.com", "wordpress.com", "github.io", "thebase.in", "base.shop", "stores.jp", "booth.pm", "sumupstore.com", "webnode.page", "company.site", "carrd.co"]);
const each = (name: string, ends: string): string[] => ends.split(" ").map((end) => `${name}.${end}`);
/** Whole domains and no names: ebay.shop would be somebody else's. */
const MARKETS = new Set([
  ...each("ebay", "com co.uk de fr it es ca com.au ie nl at ch be pl com.hk com.sg com.my ph"), ...each("amazon", "com co.uk de fr it es ca co.jp nl se pl com.au sg com.be"),
  ...each("carousell", "com sg com.my com.hk ph"), ...each("shopee", "sg com.my ph tw co.th co.id vn"), ...each("lazada", "sg com.my com.ph co.th co.id vn"), ...each("mercari", "com jp"),
  ...each("vinted", "com fr de it es nl pl co.uk"), ...each("allegro", "pl cz"),
  "etsy.com", "aliexpress.com", "alibaba.com", "temu.com", "walmart.com", "cardmarket.com", "tcgplayer.com", "whatnot.com", "rakuten.co.jp", "yad2.co.il", "facebook.com", "fb.com", "instagram.com", "tiktok.com", "x.com", "twitter.com",
  "reddit.com", "discord.com", "discord.gg", "whatsapp.com", "wa.me", "t.me", "telegram.me", "youtube.com", "youtu.be", "linktr.ee", "google.com",
]);
const SHORT = new Set(["bit.ly", "tinyurl.com", "t.ly", "cutt.ly", "is.gd", "rb.gy", "t.co", "goo.gl", "ow.ly", "buff.ly", "s.id", "shorturl.at", "lnkd.in", "fb.me", "amzn.to", "ebay.us"]);
const OFFICIAL = new Set(["naruto-cardgame.com", "onepiece-cardgame.com", "bandai.com", "bandai.co.jp", "bandai-tcg-plus.com", "p-bandai.com", "p-bandai.jp"]);

export function domainOf(host: string): string {
  const parts = host.split(".");
  const end = parts.length > 2 && parts.at(-1)!.length === 2 && SECOND.has(parts.at(-2)!) ? 3 : 2;
  const domain = parts.slice(-end).join(".");
  return SHARED.has(domain) ? host : domain;
}

export type Found =
  | { kind: "shop"; shop: ShopAnswer }
  | { kind: "left"; left: Shops["left_out"][number] }
  | { kind: "official" | "market" | "short" }
  | { kind: "new"; asked: AskedShop | null };

export function find(shops: Shops, { host, path }: Address): Found {
  const domain = domainOf(host);
  const whole = `${host}${path}`.toLowerCase();
  const part = shops.shops.find((s) => s.site.includes("/") && `${whole}/`.startsWith(`${s.site.toLowerCase()}/`));
  if (part) return { kind: "shop", shop: part };
  if (SHORT.has(domain)) return { kind: "short" };
  if (OFFICIAL.has(domain)) return { kind: "official" };
  if (MARKETS.has(domain)) return { kind: "market" };
  const left = shops.left_out.find((x) => domainOf(x.host) === domain);
  if (left) return { kind: "left", left };
  const own = shops.shops.filter((s) => !s.site.includes("/") && domainOf(s.site) === domain);
  const shop = own.find((s) => s.site === host) ?? own[0];
  return shop ? { kind: "shop", shop } : { kind: "new", asked: shops.asked.find((a) => domainOf(a.host) === domain) ?? null };
}
/** A shop without a score is worth a check. */
export const isOpen = (found: Found): boolean => found.kind === "new" || (found.kind === "shop" && found.shop.advice === "unknown");

// ---------- The answer ----------

const menu = (v: Voice): Button[] => [{ text: v.t("button.menu"), callback_data: "m" }];
const page = (text: string, buttons: Button[][]): Message => ({ text, photo: null, buttons });
const code = (v: Voice, text: string): string => v.keep(`<code>${escape(text)}</code>`);
const warned = (v: Voice, s: Settings, { text, text_he, url }: Warned): string => `${escape(v.he ? text_he : text)}${web(url) ? ` <a href="${escape(url!)}">${say(s, "source")}</a>` : ""}`;

function shopAnswer(v: Voice, s: Settings, shop: ShopAnswer, title: string, tail: string[]): Message {
  const low = shop.advice === "no" && shop.score !== null && shop.score < 60;
  const because = [...(low ? ["low_score"] : []), ...shop.because].filter((b): b is Text => Object.hasOwn(texts, b));
  const pays = shop.advice === "careful" && !shop.because.some((b) => b === "no_protection" || b === "payment_unknown");
  return page(assemble(v, [
    [title],
    [
      `🏪 ${bold(shopName(v, shop.name))}${shop.country ? ` · ${v.country(shop.country)}` : ""}`,
      joined([shop.score === null ? v.t("credibility.none") : `🛡 ${meter(shop.score)} ${v.keep(`${shop.score}/100`)}`, shop.rating !== null && shop.reviews ? v.t("reviews", { rating: v.number(shop.rating, 1), n: v.number(shop.reviews) }) : null]),
    ],
    [bold(say(s, `advice.${shop.advice}`)), ...because.map((b) => `• ${say(s, b)}`), ...(pays ? [`• ${say(s, "card")}`] : [])],
    shop.warnings.length ? [bold(say(s, "warnings")), ...shop.warnings.map((x) => `⚠️ ${warned(v, s, x)}`)] : shop.score === null ? [] : [say(s, "none")],
    tail,
    [`🔗 ${say(s, "address", { site: code(v, shop.site) })}`, shop.score !== null && shop.checked_at ? `<i>${say(s, "evidence", { when: v.day(shop.checked_at) })}</i>` : ""].filter(Boolean),
  ]), [[{ text: say(s, "button.shop"), callback_data: `s:${shop.id}` }, { text: v.t("button.reviews"), url: links.reviews(shop.id) }], menu(v)]);
}

const ICONS = { passed: "✅", failed: "⚠️", unknown: "❔" } as const;
function siteAnswer(v: Voice, s: Settings, host: string, asked: AskedShop | null, title: string, tail: string[]): Message {
  const blocked = asked?.checks.some((c) => c.id === "phishing_lists" && c.result === "failed");
  const checks = asked?.checked_at ? asked.checks : [];
  return page(assemble(v, [
    [title, `🔗 ${code(v, host)}`],
    [bold(say(s, blocked ? "advice.no" : "advice.unknown")), say(s, "new")],
    checks.length ? [bold(say(s, "site")), ...checks.map((c) => `${ICONS[c.result]} ${warned(v, s, c)}`), ...(blocked ? [] : [say(s, "site.clean")])] : [],
    tail,
  ]), [menu(v)]);
}

export type Queue = "waiting" | "full" | "no";
export function answer(settings: Settings, address: Address, found: Found, queue: Queue, more: { title?: "title" | "result"; friend?: boolean; over?: boolean } = {}): Message {
  const v = new Voice(settings);
  const title = bold(say(settings, more.title ?? "title"));
  const tail = more.over ? [say(settings, "over")] : queue === "full" ? [say(settings, "many", { n: MOST_ASKED })] : queue === "waiting" ? [say(settings, "research")] : [];
  switch (found.kind) {
    case "shop": return shopAnswer(v, settings, found.shop, title, tail);
    case "new": return siteAnswer(v, settings, address.host, found.asked, title, queue === "waiting" && !found.asked?.checked_at ? [say(settings, "site.soon"), ...tail] : tail);
    case "left": return page(assemble(v, [[title, `🏪 ${bold(shopName(v, found.left.name))}`], [bold(say(settings, "advice.no")), say(settings, more.friend ? "left.friend" : "left")], [`⚠️ ${warned(v, settings, found.left)}`]]), [menu(v)]);
    case "market": return page(assemble(v, [[title], [say(settings, "market")], [say(settings, "market.pay")]]), [menu(v)]);
    default: return page(assemble(v, [[title], [say(settings, found.kind)]]), [menu(v)]);
  }
}
export const plainAnswer = (settings: Settings, key: "ask" | "bad" | "nodata"): Message => page(assemble(new Voice(settings), [[bold(say(settings, "title"))], [say(settings, key)]]), [menu(new Voice(settings))]);

// ---------- What waits for a result ----------

/** Of one person. Each address is looked at by the monitoring and by the research, so there is an end to it. */
export const MOST_ASKED = 10;
const MINUTE = 60_000;
const DAY = 1440 * MINUTE;
const MONTH = 30 * DAY;
/** new: to be passed on. listed: the monitoring has it. checked: the first result was told, or there is none to tell. */
export interface Ask { host: string; chat: number; at: number; state: "new" | "listed" | "checked" }

/** What an address gets for an answer, and its place in the queue. */
export async function check(store: Store, chat: number, settings: Settings, shops: Shops | null, found: Address | null, friend: boolean, now: number): Promise<Message> {
  if (!found) return plainAnswer(settings, "bad");
  if (!shops) return plainAnswer(settings, "nodata");
  const what = find(shops, found);
  let queue: Queue = "no";
  if (isOpen(what)) {
    // What the answer shows already is not told again as news.
    const shown = what.kind === "new" && what.asked?.checked_at;
    const host = what.kind === "shop" ? what.shop.site : found.host;
    // A shop with only a part of a site has no address of its own to check.
    if (HOST.test(host)) queue = (await store.ask({ host, chat, at: now, state: shown ? "checked" : "new" }, MOST_ASKED)) ? "waiting" : "full";
  }
  return answer(settings, found, what, queue, { friend });
}

/** The addresses to pass on. One that the monitoring did not take within a day is not sent again. */
export const toPass = (asks: Ask[], now: number): string[] => [...new Set(asks.filter((a) => a.state === "new" && now - a.at < DAY).map((a) => a.host))].slice(0, 10);
/** Every three minutes while a first result is awaited, and then twice an hour. */
export const isTime = (asks: Ask[], last: number, now: number): boolean => asks.length > 0 && now - last >= (asks.some((a) => a.state !== "checked" && now - a.at < DAY) ? 3 : 30) * MINUTE;

export interface Asker { to: Sender; settings: Settings; friend: boolean }
/** Tells everybody what became of the shops they asked about. */
export async function followUp(store: Store, asks: Ask[], shops: Shops, people: Map<number, Asker>, now: number): Promise<void> {
  for (const ask of asks) {
    const who = people.get(ask.chat);
    if (!who) continue;
    const at: Address = { host: ask.host, path: "" };
    const found = find(shops, at);
    if (who.to.resting?.()) continue;
    const tell = (queue: Queue, over = false): Promise<unknown> => send(who.to, answer(who.settings, at, found, queue, { title: "result", friend: who.friend, over }));
    try {
      // Noted first, so that an answer that Telegram took late does not come again.
      if (!isOpen(found)) {
        await store.forgetAsk(ask);
        await tell("no");
      } else if (now - ask.at >= MONTH) {
        await store.forgetAsk(ask);
        await tell("no", true);
      } else if (ask.state !== "checked") {
        if (found.kind === "new" && found.asked?.checked_at) {
          await store.moveAsk(ask, "checked");
          await tell("waiting");
        } else if (shops.asked.some((a) => domainOf(a.host) === domainOf(ask.host))) await store.moveAsk(ask, found.kind === "new" ? "listed" : "checked");
      }
    } catch (error) {
      // Who blocked the bot is not asked again. Anything else is tried in the next run.
      if (error instanceof TelegramError && error.code === 403) await store.forgetAsk(ask);
      else if (refused(error)) await store.keepAsk(ask);
      console.error(error instanceof Error ? error.message : "error");
    }
  }
}
