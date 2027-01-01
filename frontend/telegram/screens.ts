/** The bot's own pages: menu, lists, a shop, prices, settings, status and the daily briefing. Pure, like the messages. */
import { CATEGORIES, CATEGORY_IDS, MODES, about, isCategory, type Category, type Mode } from "./categories";
import { SITE, assemble, bold, chunk, hash, headline, joined, line, links, picture, beside, renderCard, renderPage, reopened, shippingLine, shopLines, shopName, web, type Button, type Message } from "./render";
import { MISSING, VERDICTS, WARNINGS, measured, readPost } from "./post";
import { CURRENCIES, DESTINATIONS, DETAILS, FREQUENCIES, dayIn, encode, modeOf, silenced, type Marks, type Settings } from "./settings";
import { EXTRA } from "./radar";
import type { Planned } from "./plan";
import { ships } from "./shipping";
import { HOT, OPEN, best, englishFirst, isBlister, isCase, isNaruto, orderable, reliable, trusted, usable, vouched, wasOpen } from "./trust";
import type { Card, Cards, Event, Health, ListedShop } from "./types";
import { Voice, escape } from "./words";

/** Everything a page may need. The data is the site's own. */
export interface World {
  data: Cards;
  settings: Settings;
  marks: Marks;
  health: Health | null;
  /** News of the last day, newest first. */
  recent: Event[];
  /** Asked by a friend and not by the owner. */
  friend?: boolean;
  /** The owner's buying plan. Never set for a friend. */
  plan?: Planned | null;
  /** The reader turned on /radar. */
  radar?: boolean;
  delivery: { sent: number; waiting: number; failed: number };
  now: number;
}

const texts = {
  "menu.title": ["TCG MA · Naruto", "TCG MA · נארוטו"],
  "menu.lead": ["Offers, shops and news from the app, checked around the clock. Only what can be ordered now, at shops scored 70 or more.", "הצעות, חנויות וחדשות מהאפליקציה, בבדיקה לאורך כל היממה. רק מה שאפשר להזמין עכשיו, בחנויות עם ציון 70 ומעלה."],
  "menu.updated": ["Data from {when}", "הנתונים מ-{when}"],
  "hot": ["🔥 Hot", "🔥 חמות"],
  "latest": ["🆕 Latest", "🆕 אחרונות"],
  "english": ["🇬🇧 English", "🇬🇧 אנגלית"],
  "japanese": ["🇯🇵 Japanese", "🇯🇵 יפנית"],
  "cases": ["📦 Cases", "📦 קייסים"],
  "onepiece": ["🏴‍☠️ One Piece: blisters, anniversary set", "🏴‍☠️ וואן פיס: בליסטרים וסט יום השנה"],
  "prices": ["💰 Prices", "💰 מחירים"],
  "drops": ["📉 Price drops", "📉 ירידות מחיר"],
  "restocks": ["🔄 Restocks", "🔄 חזרו למלאי"],
  "israel": ["🇮🇱 Ship to Israel", "🇮🇱 שולחות לישראל"],
  "usa": ["🇺🇸 Ship to the USA", "🇺🇸 שולחות לארה״ב"],
  "shipmycards": ["📮 ShipMyCards", "📮 ShipMyCards"],
  "suppliers": ["🏪 Reliable shops", "🏪 חנויות אמינות"],
  "releases": ["📅 Releases", "📅 השקות"],
  "watchlist": ["❤️ My list", "❤️ הרשימה שלי"],
  "daily": ["📰 Briefing", "📰 תקציר"],
  "status": ["🩺 Status", "🩺 מצב"],
  "settings": ["⚙️ Settings", "⚙️ הגדרות"],
  "help": ["❓ Help", "❓ עזרה"],
  "site": ["🌐 Open the app", "🌐 פתיחת האפליקציה"],
  "count": ["{from}–{to} of {n}", "{from}–{to} מתוך {n}"],
  "at": ["{i} of {n}", "{i} מתוך {n}"],
  "next": ["Next ›", "‹ הבאה"],
  "previous": ["‹ Previous", "הקודמת ›"],
  "empty": ["Nothing here right now.", "אין כאן כלום כרגע."],
  "empty.hot": ["No offer passes every check right now. The bar is not lowered to fill the list.", "כרגע אין הצעה שעוברת את כל הבדיקות. הרף לא יורד כדי למלא את הרשימה."],
  "empty.hot.near": ["The closest ones:", "הכי קרובות לזה:"],
  "empty.watchlist": ["Press 🤍 under an offer to keep it here, or 🔔 to hear every change of a product.", "לחיצה על 🤍 מתחת להצעה שומרת אותה כאן, ו-🔔 שולח כל שינוי במוצר."],
  "gone": ["This offer has left the list.", "ההצעה הזאת כבר לא ברשימה."],
  "following": ["Followed products", "מוצרים במעקב"],
  "muted": ["Muted shops", "חנויות מושתקות"],
  "nodata": ["The data is not available at the moment. It is worth trying again in a few minutes.", "הנתונים לא זמינים כרגע. כדאי לנסות שוב בעוד כמה דקות."],
  "prices.lead": ["Cheapest open offers first", "ההצעות הפתוחות, מהזולה ליקרה"],
  "prices.pick": ["Which product?", "איזה מוצר?"],
  "releases.none": ["No date ahead is known.", "אין תאריך קרוב ידוע."],

  "status.ok": ["The monitoring is working", "הניטור פועל"],
  "status.late": ["The monitoring is late", "הניטור מאחר"],
  "status.stopped": ["The monitoring has stopped", "הניטור נעצר"],
  "key.refused": ["🔑 GitHub refuses the key that starts the checks every three minutes. It may have ended. The regular checks go on. To bring the quick ones back, make a new key in GitHub and save it in Cloudflare as the secret GITHUB_TOKEN.", "🔑 GitHub דוחה את המפתח שמפעיל את הבדיקות כל 3 דקות. ייתכן שפג תוקפו. הבדיקות הרגילות ממשיכות. כדי להחזיר את המהירות, צרו מפתח חדש ב-GitHub ושמרו אותו ב-Cloudflare כסוד בשם GITHUB_TOKEN."],
  "status.unknown": ["The state of the monitoring is not known", "מצב הניטור לא ידוע"],
  "status.last": ["Last check: {when}", "בדיקה אחרונה: {when}"],
  "status.next": ["Next check: {when}", "הבדיקה הבאה: {when}"],
  "status.sources": ["Pages: {ok} read, {failed} failing", "עמודים: {ok} נקראים, {failed} נכשלים"],
  "status.watched": ["Watched: {stores} shops, {products} products", "במעקב: {stores} חנויות, {products} מוצרים"],
  "status.verify": ["Waiting to be verified: {n}", "ממתינים לאימות: {n}"],
  "status.latency": ["From a change to a message: about {n} minutes", "משינוי ועד הודעה: בערך {n} דקות"],
  "status.delivery": ["Messages in the last day: {sent} sent, {waiting} waiting, {failed} failed", "הודעות ביממה האחרונה: {sent} נשלחו, {waiting} ממתינות, {failed} נכשלו"],
  "status.polling": ["Shops are read in rounds, not in real time. This bot answers at any hour.", "החנויות נקראות בסבבים, לא בזמן אמת. הבוט עצמו עונה בכל שעה."],
  "status.incidents": ["Recent faults", "תקלות אחרונות"],

  "round.title": ["Round-up", "סיכום"],
  "round.news": ["New since the last round-up", "חדש מאז הסיכום הקודם"],
  "round.quiet": ["Nothing new since the last round-up. The monitoring is working, last check {when}.", "אין חידושים מאז הסיכום הקודם. הניטור עובד, בדיקה אחרונה {when}."],
  "round.now": ["Can be ordered now", "אפשר להזמין עכשיו"],
  "round.watched": ["Offers at reliable shops: {open} open, {soon} not open yet, {out} sold out", "הצעות בחנויות אמינות: {open} פתוחות, {soon} עוד לא נפתחו, {out} אזלו"],
  "round.unread": ["{n} were open but not read for a day", "{n} היו פתוחות ולא נקראו כבר יממה"],
  "round.none": ["No box or case at a reliable shop can be ordered from Israel right now.", "כרגע אין בוקס או קייס בחנות אמינה שאפשר להזמין מישראל."],
  "round.more": ["and {n} more", "ועוד {n}"],
  "digest.title": ["Daily briefing", "התקציר היומי"],
  "digest.quiet": ["No news in the last day.", "אין חדשות מהיממה האחרונה."],
  "digest.best": ["Worth a look", "שווה מבט"],
  "digest.dates": ["Coming up", "מה מתקרב"],
  "digest.closes": ["{name} at {shop}: orders close", "{name} ב-{shop}: ההזמנות נסגרות"],
  "digest.failed": ["{n} pages could not be read", "{n} עמודים לא נקראו"],
  "digest.report": ["📄 The full report", "📄 הדוח המלא"],

  "set.title": ["Settings", "הגדרות"],
  "set.lead": ["Press a line to change it.", "לחיצה על שורה משנה אותה."],
  "set.mode": ["What to send", "מה לשלוח"],
  "mode.deals": ["🔥 Worth buying", "🔥 כדאי לקנות"],
  "mode.all": ["📡 Everything", "📡 הכול"],
  "mode.official": ["🏛 Official news", "🏛 הודעות רשמיות"],
  "mode.own": ["my own choice", "בחירה אישית"],
  "set.categories": ["🗂 Choose categories ({n})", "🗂 בחירת קטגוריות ({n})"],
  "set.language": ["🌍 Language: English", "🌍 שפה: עברית"],
  "set.currency": ["💱 Currency: {x}", "💱 מטבע: {x}"],
  "set.detail": ["📝 Detail: {x}", "📝 פירוט: {x}"],
  "detail.short": ["short", "קצר"],
  "detail.normal": ["normal", "רגיל"],
  "detail.full": ["full", "מלא"],
  "set.images": ["🖼 Pictures: {x}", "🖼 תמונות: {x}"],
  "set.frequency": ["⏱ Timing: {x}", "⏱ תזמון: {x}"],
  "frequency.instant": ["at once", "מיד"],
  "frequency.hourly": ["once an hour", "פעם בשעה"],
  "frequency.daily": ["once a day", "פעם ביום"],
  "set.quiet": ["🌙 Quiet hours: {x}", "🌙 שעות שקט: {x}"],
  "set.urgent": ["🚨 Urgent in quiet hours: {x}", "🚨 דחופות בשעות שקט: {x}"],
  "set.score": ["🎯 Lowest score: {x}", "🎯 ציון מזערי: {x}"],
  "set.premium": ["🏷 Over the reference price: {x}", "🏷 מעל מחיר הייחוס: {x}"],
  "premium.max": ["up to {n}%", "עד {n}%"],
  "set.destinations": ["🚚 Shipping: {x}", "🚚 משלוח: {x}"],
  "destinations.any": ["any", "הכול"],
  "destinations.reach": ["Israel or ShipMyCards", "ישראל או ShipMyCards"],
  "destinations.direct": ["direct to Israel", "ישיר לישראל"],
  "set.digest": ["📰 Daily briefing: {x}", "📰 תקציר יומי: {x}"],
  "on": ["on", "פועל"],
  "off": ["off", "כבוי"],
  "any": ["no limit", "ללא הגבלה"],
  "set.site": ["🖥 Preview on the site", "🖥 תצוגה מקדימה באתר"],
  "set.proposed": ["Use these settings?", "להחיל את ההגדרות האלה?"],
  "set.apply": ["✅ Use them", "✅ החלה"],
  "set.cancel": ["✖️ Keep mine", "✖️ להשאיר את שלי"],
  "set.applied": ["The settings were saved", "ההגדרות נשמרו"],
  "set.bad": ["This settings link is not valid.", "קישור ההגדרות הזה לא תקין."],

  "help.text": ["Commands work at any hour. Send a link to a shop to hear its score, its warning signs and whether to pay there. The address of a shop we do not know goes on the public list of shops to check, without who asked. You can also forward a sale post here, to see what it leaves out and what is risky. The post is not kept. The bot never buys, pays or writes to a shop.", "הפקודות עובדות בכל שעה. אפשר לשלוח קישור לחנות, ולקבל ציון, סימני אזהרה והמלצה אם לשלם שם. כתובת של חנות לא מוכרת נכנסת לרשימת הבדיקה הציבורית, בלי מי ששאל. אפשר גם להעביר לכאן פוסט מכירה, ולקבל מה חסר בו ומה מסוכן. הפוסט לא נשמר. הבוט אף פעם לא קונה, לא משלם ולא כותב לחנויות."],
  "paired": ["Connected. Only this chat can use the bot, and friends you invite with /invite.", "מחובר. רק הצ'אט הזה יכול להשתמש בבוט, וגם חברים שתזמין עם /invite."],
  "private": ["This is a private bot. To join, ask its owner for an invite link.", "זה בוט פרטי. כדי להצטרף צריך לבקש מבעל הבוט קישור הזמנה."],
  "invite": ["➕ Invite a friend", "➕ הזמנת חבר"],
  "invite.text": ["Send this link to one friend. It works once, within 24 hours. Whoever opens it first gets in, so send it only to them. If your friend only presses Start, without the link, you are asked here to approve them.", "את הקישור הזה שולחים לחבר אחד. הוא עובד פעם אחת, במשך 24 שעות. מי שפותח אותו ראשון נכנס, ולכן כדאי לשלוח רק לחבר עצמו. אם החבר רק לחץ Start בלי הקישור, תגיע לכאן בקשה לאשר אותו."],
  "invite.share": ["Join my card alerts bot", "הזמנה לבוט התראות הקלפים שלי"],
  "invite.send": ["📤 Send to a friend", "📤 שליחה לחבר"],
  "invite.bad": ["This link was used already, or its time is over. Ask for a new one.", "הקישור הזה כבר נוצל, או שהזמן שלו עבר. צריך לבקש קישור חדש."],
  "invite.own": ["This link is for a friend. You are in already, so it was not used up.", "הקישור הזה מיועד לחבר. אתה כבר בפנים, ולכן הוא לא נוצל."],
  "invite.full": ["There are {n} friends already, and that is the most. /friends removes one.", "כבר יש {n} חברים, וזה המקסימום. אפשר להסיר חבר ב-/friends."],
  "welcome": ["Welcome! New offers will arrive here by themselves. Your settings and saved offers are yours alone.", "ברוך הבא! הצעות חדשות יגיעו לכאן מעצמן. ההגדרות וההצעות ששומרים הם רק שלך."],
  "friends": ["👥 Friends", "👥 חברים"],
  "friends.none": ["Nobody was invited yet.", "עוד לא הוזמן אף אחד."],
  "friends.lead": ["They get the same alerts, with settings of their own. Press a name to remove it.", "הם מקבלים את אותן התראות, עם הגדרות משלהם. לחיצה על שם מסירה אותו."],
  "friends.since": ["since {day}", "מאז {day}"],
  "friends.blocked": ["blocked the bot", "חסם את הבוט"],
  "knock.sent": ["I asked the bot's owner to let you in. You will get a message here when they do.", "ביקשתי מבעל הבוט לאשר אותך. כשיאשר, תגיע לכאן הודעה."],
  "knock.asks": ["{name} wants to join the bot. Approve only if this is the friend you invited.", "{name} מבקש להצטרף לבוט. כדאי לאשר רק אם זה החבר שהזמנת."],
  "knock.yes": ["✅ Approve", "✅ אישור"],
  "knock.no": ["✖️ Refuse", "✖️ דחייה"],
  "knock.refused": ["{name} was not let in.", "{name} לא נכנס לבוט."],
  "knock.over": ["This request was answered already.", "הבקשה הזאת כבר טופלה."],
  "friends.joined": ["{name} joined the bot. /friends shows everyone.", "{name} הצטרף לבוט. את כולם רואים ב-/friends."],
  "friends.ask": ["Remove {name}? Their settings and saved offers are deleted. They can come back only with a new link.", "להסיר את {name}? ההגדרות וההצעות השמורות שלו יימחקו. הוא יוכל לחזור רק עם קישור חדש."],
  "friends.remove": ["Yes, remove", "כן, להסיר"],
  "friends.removed": ["Removed", "הוסר"],
  "post.title": ["The post you sent", "הפוסט ששלחת"],
  "post.other": ["I found nothing about the Naruto game in this text. Forward a sale post, or open the menu.", "לא מצאתי בטקסט משהו על המשחק של נארוטו. אפשר להעביר לכאן פוסט מכירה, או לפתוח את התפריט."],
  "post.empty": ["I read text only. Copy the words of the post and send them here.", "אני קורא רק טקסט. אפשר להעתיק את מילות הפוסט ולשלוח לכאן."],
  "post.risks": ["Warning signs", "סימני אזהרה"],
  "post.missing": ["Missing from the post", "חסר בפוסט"],
  "post.shop": ["Links to the site of {name}", "מקשר לאתר של {name}"],
  "post.named": ["Mentions {name}, which proves nothing", "מזכיר את {name}, וזה לא מוכיח כלום"],
  "post.kept": ["Fixed rules read the text. It was not saved.", "הטקסט נקרא לפי כללים קבועים ולא נשמר."],
  "stock": ["📦 Can be ordered, checked in the last hour", "📦 אפשר להזמין, נבדק בשעה האחרונה"],
  "urgent": ["⚡ Recent openings", "⚡ מוצרים שנפתחו להזמנה לאחרונה"],
  "monitorhealth": ["🩺 Stock check health", "🩺 מצב בדיקות המלאי"],
  "radar": ["📡 Stock alerts", "📡 התראות מלאי"],
  "reminders": ["⏱ Stock reminders", "⏱ תזכורות מלאי"],
  "ack": ["✅ Dismiss a reminder by reply", "✅ ביטול תזכורת בתגובה להודעה"],
  "track": ["🎯 Add a radar filter", "🎯 הוספת מסנן מלאי"],
  "tracking": ["📋 My radar filters", "📋 מסנני המלאי שלי"],
  "untrack": ["➖ Remove a radar filter", "➖ הסרת מסנן מלאי"],
  "plan": ["📐 My buying plan", "📐 תוכנית הקנייה שלי"],
  "orders": ["📦 My orders and reminders", "📦 ההזמנות שלי ותזכורות"],
  "check": ["🔎 Check a shop by its link", "🔎 בדיקת חנות לפי קישור"],
  "mail": ["📬 Shops' mails", "📬 מיילים מחנויות"],
  "mail.none": ["Not connected yet. The script in your Google account needs this address, and gives a /mail command to send here.", "עוד לא מחובר. התוכנית שבחשבון Google שלך צריכה את הכתובת הזאת, והיא נותנת פקודת /mail לשלוח לכאן."],
  "mail.ready": ["Connected. Last mail: {when}.", "מחובר. מייל אחרון: {when}."],
  "mail.passed": ["Last mail that was not passed on: from {name}. The shop is unknown, muted or scored below 70, or the mail is about another game or something you switched off.", "המייל האחרון שלא הועבר: מ-{name}. החנות לא מוכרת, מושתקת או עם ציון מתחת ל-70, או שהמייל על משחק אחר או על משהו שכיבית."],
  "mail.never": ["none yet", "עוד לא הגיע"],
  "mail.address": ["Address", "כתובת"],
  "unknown": ["I don't know this command.", "אני לא מכיר את הפקודה הזאת."],
  "toast.saved": ["Saved", "נשמר"],
  "toast.unsaved": ["Removed from the list", "הוסר מהרשימה"],
  "toast.followed": ["You will hear every change of this product", "כל שינוי במוצר יגיע לכאן"],
  "toast.unfollowed": ["No longer followed", "המעקב הופסק"],
  "toast.muted": ["This shop was muted", "החנות הושתקה"],
  "toast.unmuted": ["This shop is heard again", "החנות כבר לא מושתקת"],
} as const satisfies Record<string, readonly [string, string]>;
export type Text = keyof typeof texts;

export const say = (settings: Pick<Settings, "language">, key: Text, values: Record<string, string | number> = {}): string =>
  texts[key][settings.language === "he" ? 1 : 0].replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ""));

const voice = (w: World): Voice => new Voice(w.settings, w.data.rates, w.now);
const go = (w: World, key: Text, to: string): Button => ({ text: say(w.settings, key), callback_data: to });
const menuRow = (w: World): Button[] => [{ text: voice(w).t("button.menu"), callback_data: "m" }];
const plain = (text: string, buttons: Button[][]): Message => ({ text, photo: null, buttons: buttons.filter((r) => r.length) });

// ---------- Menu ----------

export const COMMANDS = ["hot", "latest", "english", "japanese", "israel", "usa", "shipmycards", "cases", "onepiece", "prices", "drops", "restocks", "suppliers", "releases", "watchlist", "status", "daily", "settings", "help"] as const satisfies readonly Text[];
export type Command = (typeof COMMANDS)[number];
/** With the one that is no page: it makes a key. */
export const ALL_COMMANDS = [...COMMANDS, "plan", "orders", "check", "mail", "invite", "friends", "stock", "urgent", "monitorhealth", "radar", "reminders", "ack", "track", "tracking", "untrack"] as const satisfies readonly Text[];

export function menu(w: World): Message {
  const v = voice(w);
  const rows: Command[][] = [["hot", "latest"], ["english", "japanese", "cases"], ["prices", "drops", "restocks"], ["israel", "usa", "shipmycards"], ["onepiece"], ["suppliers", "releases"], ["watchlist", "daily"], ["status", "settings"]];
  const people: Button[][] = w.friend ? [] : [[{ text: say(w.settings, "plan"), callback_data: "pl" }, { text: say(w.settings, "friends"), callback_data: "fr" }], [{ text: say(w.settings, "orders"), callback_data: "or" }]];
  return plain(
    assemble(v, [[`🍥 ${bold(say(w.settings, "menu.title"))}`], [say(w.settings, "menu.lead")], w.data.generated_at ? [`🕐 ${say(w.settings, "menu.updated", { when: v.moment(w.data.generated_at) })}`] : []]),
    [...rows.map((r) => r.map((c) => go(w, c, `l:${c}:0`))), ...people, [{ text: v.t("button.app"), web_app: { url: links.app(w.settings, "cases") }, style: "primary" }], [{ text: say(w.settings, "site"), url: SITE }]],
  );
}

/** What only the owner may do. */
export const OWNER_ONLY = new Set<string>(["plan", "orders", "mail", "invite", "friends"]);
export const FRIEND_COMMANDS = ALL_COMMANDS.filter((c) => !OWNER_ONLY.has(c));

export function invitePage(settings: Settings, link: string): Message {
  const share = `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(say(settings, "invite.share"))}`;
  return plain(assemble(new Voice(settings), [[bold(say(settings, "invite"))], [say(settings, "invite.text")], [`<code>${escape(link)}</code>`]]), [[{ text: say(settings, "invite.send"), url: share, style: "primary" }]]);
}
export function friendsPage(settings: Settings, friends: { chat: number; name: string; since: string; blocked: boolean }[], asked?: number): Message {
  const v = new Voice(settings);
  const one = friends.find((f) => f.chat === asked);
  if (one) return plain(say(settings, "friends.ask", { name: bold(v.keep(escape(one.name))) }), [[{ text: say(settings, "friends.remove"), callback_data: `fr:del:${one.chat}`, style: "danger" }, { text: v.t("button.back"), callback_data: "fr" }]]);
  const rows = friends.map((f) => `• ${bold(v.keep(escape(f.name)))} · ${say(settings, "friends.since", { day: v.day(f.since) })}${f.blocked ? ` · ${say(settings, "friends.blocked")}` : ""}`);
  return plain(assemble(v, [[bold(say(settings, "friends"))], rows.length ? [say(settings, "friends.lead")] : [say(settings, "friends.none")], rows]), [
    ...friends.map((f): Button[] => [{ text: `✖️ ${f.name}`, callback_data: `fr:ask:${f.chat}` }]),
    [{ text: say(settings, "invite"), callback_data: "fr:new", style: "primary" }],
    [{ text: v.t("button.menu"), callback_data: "m" }],
  ]);
}

/** The state of the shops' mails. Without a key it shows the address that the script needs. */
export function mailPage(settings: Settings, state: { ready: boolean; address: string; last: number | null; passed?: string }): Message {
  const v = new Voice(settings);
  const code = (value: string): string => `<code>${escape(value)}</code>`;
  return plain(assemble(v, [
    [bold(say(settings, "mail"))],
    state.ready ? [say(settings, "mail.ready", { when: state.last ? v.moment(new Date(state.last).toISOString()) : say(settings, "mail.never") })] : [say(settings, "mail.none"), code(state.address)],
    state.passed ? [say(settings, "mail.passed", { name: code(state.passed) })] : [],
  ]), []);
}

export function help(w: World): Message {
  const v = voice(w);
  return plain(assemble(v, [[bold(say(w.settings, "help"))], (w.friend ? FRIEND_COMMANDS : ALL_COMMANDS).map((c) => `/${c} · ${say(w.settings, c).replace(/^\S+ /, "")}`), [say(w.settings, "help.text")]]), [menuRow(w)]);
}

// ---------- Offers ----------

const cardsOf = (w: World, ids: string[]): Card[] => ids.map((id) => w.data.cards.find((c) => c.id === id)).filter((c) => c !== undefined);
/** Not One Piece with its switch off, nor what came only for the /radar of somebody else. */
const heard = (w: World, e: Event): boolean => !silenced(e, w.settings) && (w.radar === true || !e.tags?.includes(EXTRA));
const newsCards = (w: World, wanted: (e: Event) => boolean): Card[] => cardsOf(w, [...new Set(w.recent.filter((e) => wanted(e) && e.card && heard(w, e)).map((e) => e.card!.id))]);

function offers(w: World, list: string): Card[] | null {
  const cards = w.data.cards.filter((c) => reliable(c.supplier) || w.marks.saved.has(c.id));
  // Of the other game there is one list, and nothing of it in the rest.
  if (list === "onepiece") return cards.filter((c) => orderable(c, w.now) && isBlister(c)).toSorted(best);
  const open = cards.filter((c) => orderable(c, w.now) && isNaruto(c));
  switch (list) {
    case "hot": return open.filter((c) => HOT.has(c.tier)).toSorted(best);
    case "latest": return open.filter((c) => c.verification.found_at).toSorted((a, b) => Date.parse(b.verification.found_at!) - Date.parse(a.verification.found_at!)).slice(0, 30).toSorted(englishFirst);
    case "english": return open.filter((c) => c.product.language === "en").toSorted(best);
    case "japanese": return open.filter((c) => c.product.language === "ja").toSorted(best);
    case "cases": return open.filter(isCase).toSorted(best);
    case "drops": return open.filter((c) => (c.price.change ?? 0) < 0).toSorted((a, b) => englishFirst(a, b) || Number(trusted(b)) - Number(trusted(a)) || a.price.change! - b.price.change!);
    case "restocks": return newsCards(w, (e) => e.category === "restock" || reopened(e)).filter((c) => orderable(c, w.now)).toSorted(englishFirst);
    case "watchlist": return cards.filter((c) => w.marks.saved.has(c.id)).toSorted(best);
    default: return null;
  }
}

function pager(w: World, base: string, page: number, total: number, size: number): Button[] {
  const v = voice(w);
  return [
    ...(page > 0 ? [{ text: v.t("button.previous"), callback_data: `${base}:${page - 1}` }] : []),
    ...((page + 1) * size < total ? [{ text: v.t("button.next"), callback_data: `${base}:${page + 1}` }] : []),
  ];
}

/** A list is leafed through, one offer at a time. */
export function offerList(w: World, list: Command, asked: number): Message {
  const v = voice(w);
  let found = offers(w, list) ?? [];
  const lead: string[] = [bold(say(w.settings, list))];
  if (!found.length) {
    lead.push(say(w.settings, list === "hot" ? "empty.hot" : list === "watchlist" ? "empty.watchlist" : "empty"));
    if (list === "hot") found = w.data.cards.filter((c) => orderable(c, w.now) && c.tier === "interesting" && isNaruto(c) && reliable(c.supplier)).toSorted(best).slice(0, 3);
    if (!found.length) return plain(assemble(v, [lead, ...(list === "watchlist" ? marked(w) : [])]), [[{ text: v.t("button.app"), web_app: { url: links.app(w.settings, "cases") } }], menuRow(w)]);
    lead.push(bold(say(w.settings, "empty.hot.near")));
  }
  const at = Math.min(asked, found.length - 1);
  const card = found[at]!;
  lead[0] += ` · ${say(w.settings, "at", { i: at + 1, n: found.length })}`;
  const go = (to: number, key: "next" | "previous"): Button => ({ text: say(w.settings, key), callback_data: `l:${list}:${to}` });
  const back = at > 0 ? [go(at - 1, "previous")] : [];
  const on = at + 1 < found.length ? [go(at + 1, "next")] : [];
  const buy = web(card.url);
  const under: Button[][] = [
    v.he ? [...on, ...back] : [...back, ...on],
    [...(buy ? [{ text: v.t("button.buy"), url: buy, ...(trusted(card) && { style: "primary" as const }) }] : []), { text: v.t("button.details"), callback_data: `c:${hash(card.id)}:${list}:${at}` }],
    [{ text: v.t("button.app"), web_app: { url: links.app(w.settings, APP_LISTS.has(list) ? list : "all", hash(card.id)) } }],
    menuRow(w),
  ];
  const message = renderPage(card, w.settings, { rates: w.data.rates, now: w.now, plan: w.plan, under }, v.lines(lead));
  const extra = list === "watchlist" ? marked(w) : [];
  return extra.some((x) => x.length) ? { ...message, text: `${message.text}\n\n${assemble(v, extra)}` } : message;
}
/** The lists that the full view has as well. */
const APP_LISTS = new Set<string>(["cases", "hot", "onepiece"]);

/** Followed products and muted shops, each with a way to undo it. */
function marked(w: World): string[][] {
  const v = voice(w);
  const products = w.data.products.filter((p) => w.marks.followed.has(p.id)).map((p) => `🔔 ${v.keep(escape(joined([p.code, p.name])))} · ${v.edition(p.language)}`);
  const shops = w.data.suppliers.filter((s) => w.marks.muted.has(s.id)).map((s) => `🔇 ${shopName(v, s.name)}`);
  return [products.length ? [bold(say(w.settings, "following")), ...products] : [], shops.length ? [bold(say(w.settings, "muted")), ...shops] : []];
}

export function card(w: World, id: string, list?: string, page?: string): Message {
  const found = w.data.cards.find((c) => hash(c.id) === id);
  const back: Button[] = [...(list ? [{ text: voice(w).t("button.back"), callback_data: `l:${list}:${page ?? 0}` }] : []), ...menuRow(w)];
  if (!found) return plain(say(w.settings, "gone"), [back]);
  return renderCard(found, w.settings, { rates: w.data.rates, now: w.now, marks: w.marks, plan: w.plan, under: [back] });
}

export function prices(w: World, product: string | null): Message {
  const v = voice(w);
  const open = w.data.cards.filter((c) => orderable(c, w.now) && isNaruto(c) && reliable(c.supplier) && c.price.minor !== null && c.price.kind !== "deposit");
  const groups = new Map<string, Card[]>();
  for (const c of open) {
    const key = `${c.product.id}|${c.product.unit ?? ""}`;
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }
  const name = (c: Card): string => joined([c.product.code ?? c.product.name, v.unit(c.product.unit), v.edition(c.product.language)]);
  const cheap = (list: Card[]): Card[] => list.toSorted((a, b) => (a.price.ils ?? Infinity) - (b.price.ils ?? Infinity));
  const chosen = product ? [...groups].find(([key]) => hash(key) === product)?.[1] : undefined;
  if (!chosen) {
    const ranked = [...groups].toSorted((a, b) => englishFirst(a[1][0], b[1][0]) || b[1].length - a[1].length).slice(0, 12);
    return plain(assemble(v, [[bold(say(w.settings, "prices"))], [say(w.settings, ranked.length ? "prices.pick" : "empty")]]), [
      ...ranked.map(([key, list]) => [{ text: `${name(list[0]!)} (${list.length})`, callback_data: `p:${hash(key)}` }]),
      menuRow(w),
    ]);
  }
  const sorted = cheap(chosen).slice(0, 8);
  const rows = sorted.map((c, i) => {
    const s = c.supplier;
    return [
      `${i + 1}. ${bold(v.both({ minor: c.price.minor!, currency: c.price.currency! }, c.price.ils))}${beside(v, c) ? ` · ${beside(v, c)}` : ""}`,
      joined([s && shopName(v, s.name), s && (s.credibility === null ? v.t("credibility.none") : v.t("credibility", { n: s.credibility })), c.product.language_stated === false && v.site("lang.unstated")]),
      shippingLine(v, { ...c.shipping, cost_ils: null }),
    ];
  });
  return plain(assemble(v, [[bold(escape(name(sorted[0]!))), say(w.settings, "prices.lead")], ...rows]), [
    ...chunk(sorted.map((c, i): Button => ({ text: `${i + 1}`, callback_data: `c:${hash(c.id)}:prices:0` })), 4),
    [{ text: v.t("button.compare"), url: links.prices(sorted[0]!.product.id) }],
    [{ text: v.t("button.back"), callback_data: "l:prices:0" }, ...menuRow(w)],
  ]);
}

// ---------- Shops ----------

const SHOPS = 8;
export function shops(w: World, list: "israel" | "usa" | "shipmycards" | "suppliers", asked: number): Message {
  const v = voice(w);
  const all = w.data.suppliers.filter((s) => reliable(s) && (list === "suppliers" || ships(s[list]) === true)).toSorted((a, b) => (b.credibility ?? -1) - (a.credibility ?? -1) || a.name.localeCompare(b.name));
  const page = Math.min(asked, Math.max(0, Math.ceil(all.length / SHOPS) - 1));
  const shown = all.slice(page * SHOPS, (page + 1) * SHOPS);
  const rows = shown.map((s, i) => `${page * SHOPS + i + 1}. ${bold(shopName(v, s.name))} ${joined([v.country(s.country), s.credibility === null ? v.t("credibility.none") : v.t("credibility", { n: s.credibility })])}`);
  return plain(assemble(v, [[bold(say(w.settings, list)), all.length ? say(w.settings, "count", { from: page * SHOPS + 1, to: page * SHOPS + shown.length, n: all.length }) : say(w.settings, "empty")], rows]), [
    ...chunk(shown.map((s, i): Button => ({ text: `${page * SHOPS + i + 1}`, callback_data: `s:${s.id}:${list}:${page}` })), 4),
    pager(w, `l:${list}`, page, all.length, SHOPS),
    menuRow(w),
  ]);
}

export function shop(w: World, id: string, list?: string, page?: string): Message {
  const v = voice(w);
  const back: Button[] = [...(list ? [{ text: v.t("button.back"), callback_data: `l:${list}:${page ?? 0}` }] : []), ...menuRow(w)];
  const found: ListedShop | undefined = w.data.suppliers.find((s) => s.id === id);
  if (!found) return plain(say(w.settings, "gone"), [back]);
  const here = w.data.cards.filter((c) => orderable(c, w.now) && c.supplier?.id === id).toSorted(best).slice(0, 5);
  const site = web(found.url);
  return plain(assemble(v, [shopLines(v, found), [shippingLine(v, found)], ...here.map((c, i) => [`${i + 1}. ${line(v, c)}`])]), [
    here.map((c, i): Button => ({ text: `${i + 1}`, callback_data: `c:${hash(c.id)}` })),
    site ? [{ text: v.t("button.buy"), url: site, style: "primary" }] : [],
    [{ text: v.t("button.shop"), url: links.shop(id) }, { text: v.t("button.reviews"), url: links.reviews(id) }, { text: v.t("button.shipping"), url: links.shipping(id) }],
    [{ text: v.t(w.marks.muted.has(id) ? "button.muted" : "button.mute"), callback_data: `mu:${id}` }],
    back,
  ]);
}

// ---------- Dates, status, briefing ----------

/** Bandai gives the Japanese and English editions the same title on different days. Its page's address says which one it is. */
function releaseTitle(w: World, r: Cards["releases"][number]): string {
  const title = voice(w).pick(r.title);
  if (w.data.releases.filter((other) => voice(w).pick(other.title) === title).length < 2) return escape(title);
  const edition = /naruto-cardgame\.com\/(jp|en)\//.exec(r.url ?? "")?.[1];
  return escape(title) + (edition ? ` ${edition === "jp" ? "🇯🇵" : "🇬🇧"}` : "");
}

export function releases(w: World): Message {
  const v = voice(w);
  const today = dayIn(w.now);
  const ahead = w.data.releases.filter((r) => r.date >= today).toSorted((a, b) => a.date.localeCompare(b.date)).slice(0, 12);
  return plain(assemble(v, [[bold(say(w.settings, "releases"))], ...(ahead.length ? ahead.map((r) => [`${bold(v.day(r.date))}`, `${web(r.url) ? `<a href="${escape(r.url)}">${releaseTitle(w, r)}</a>` : releaseTitle(w, r)}`]) : [[say(w.settings, "releases.none")]])]), [menuRow(w)]);
}

export function status(w: World): Message {
  const v = voice(w);
  const h = w.health;
  const state = h?.worker.status ?? null;
  const n = h?.counts;
  return plain(
    assemble(v, [
      [`${state === "ok" ? "🟢" : state === "late" ? "🟡" : state === "stopped" ? "🔴" : "⚪"} ${bold(say(w.settings, state ? `status.${state}` : "status.unknown"))}`],
      [
        h?.worker.last_ok_at ? say(w.settings, "status.last", { when: v.moment(h.worker.last_ok_at) }) : null,
        h?.worker.next_at ? say(w.settings, "status.next", { when: v.moment(h.worker.next_at) }) : null,
        n ? say(w.settings, "status.watched", { stores: n.stores, products: n.products }) : null,
        n ? say(w.settings, "status.sources", { ok: n.sources_ok, failed: n.sources_failing }) : null,
        n ? say(w.settings, "status.verify", { n: n.pending_verification }) : null,
        h?.latency_minutes?.median ? say(w.settings, "status.latency", { n: Math.round(h.latency_minutes.median) }) : null,
      ],
      [say(w.settings, "status.delivery", { ...w.delivery })],
      h?.incidents?.length ? [bold(say(w.settings, "status.incidents")), ...h.incidents.slice(0, 3).map((i) => `• ${v.moment(i.at)}: ${escape(v.pick(i.what))}`)] : [],
      [`<i>${say(w.settings, "status.polling")}</i>`],
    ]),
    [[{ text: v.t("button.health"), url: links.health }], menuRow(w)],
  );
}

/** What is worth a line of the round-up. A price that rose, or a small correction, is not. */
const WORTH = new Set(["super_hot", "hot_deal", "good_price", "shipmycards_deal", "new_product", "new_preorder", "restock", "price_drop", "sealed_case", "wholesale", "new_supplier", "shipping_update", "official", "deadline", "news", "risk", "one_piece"]);
const SEALED = new Set(["booster_box", "booster_case", "starter_display", "display"]);
/** Every three hours: what is new, and the best that can be ordered now by somebody in Israel. */
export function roundup(w: World, since: number): Message {
  const v = voice(w);
  const cards = new Map(w.data.cards.map((c) => [c.id, c]));
  // An offer that closed after its news is no news any more.
  const still = (e: Event): boolean => !e.card || orderable(cards.get(e.card.id) ?? e.card, w.now) || e.category === "risk";
  const news = [...new Map(w.recent.filter((e) => still(e) && heard(w, e) && vouched(e) && Date.parse(e.at) >= since && about(e).some((c) => WORTH.has(c)) && !w.marks.muted.has(e.card?.supplier?.id ?? e.supplier?.id ?? "") && !e.tags?.some((t) => t === "test" || t === "roundup")).toReversed().map((e) => [e.key, e])).values()].toSorted((a, b) => a.priority - b.priority || b.at.localeCompare(a.at));
  const reach = (c: Card): number => (ships(c.shipping.israel) || ships(c.shipping.shipmycards) ? 2 : ships(c.shipping.israel) === false && ships(c.shipping.shipmycards) !== null ? 0 : 1);
  const buyable = (kind: (c: Card) => boolean, most: number): Card[] => w.data.cards
    .filter((c) => orderable(c, w.now) && kind(c) && reliable(c.supplier) && c.price.minor !== null && c.price.kind !== "deposit" && reach(c) > 0 && !w.marks.muted.has(c.supplier?.id ?? ""))
    .toSorted((a, b) => englishFirst(a, b) || Number(trusted(b)) - Number(trusted(a)) || (a.price.premium ?? 999) - (b.price.premium ?? 999) || reach(b) - reach(a) || (a.price.ils ?? 1e9) - (b.price.ils ?? 1e9))
    .slice(0, most);
  const now = buyable((c) => isNaruto(c) && SEALED.has(c.product.unit ?? ""), 3);
  const blisters = w.settings.categories.includes("one_piece") ? buyable(isBlister, 2) : [];
  const all = [...now, ...blisters];
  const row = (c: Card): string[] => [`${all.indexOf(c) + 1}. ${line(v, c)}`, shippingLine(v, { ...c.shipping, cost_ils: null })];
  const watched = w.data.cards.filter((c) => reliable(c.supplier) && (isNaruto(c) || (isBlister(c) && w.settings.categories.includes("one_piece"))));
  const count = (kind: (state: string) => boolean): number => watched.filter((c) => kind(c.active ? c.purchase.state : "sold_out")).length;
  const unread = watched.filter((c) => wasOpen(c) && !orderable(c, w.now)).length;
  const last = w.health?.worker.last_ok_at ?? w.data.generated_at;
  const shown = news.slice(0, 5);
  const today = dayIn(w.now);
  const next = w.data.cards.filter((c) => orderable(c, w.now) && isNaruto(c) && reliable(c.supplier) && c.purchase.deadline && c.purchase.deadline >= today && c.purchase.deadline <= dayIn(w.now + 3 * 86_400_000)).toSorted((a, b) => a.purchase.deadline!.localeCompare(b.purchase.deadline!)).slice(0, 2);
  return {
    ...plain(
      assemble(v, [
        [`🧭 ${bold(say(w.settings, "round.title"))} · ${v.moment(new Date(w.now).toISOString())}`],
        news.length ? [bold(say(w.settings, "round.news")), ...shown.map((e) => `${v.category(e.category).icon} ${headline(v, e)}`), news.length > shown.length ? say(w.settings, "round.more", { n: news.length - shown.length }) : ""].filter(Boolean) : [say(w.settings, "round.quiet", { when: v.moment(last) })],
        ...(now.length ? [] : [[say(w.settings, "round.none")]]),
        ...(now.length ? [[bold(say(w.settings, "round.now"))], ...now.map(row)] : []),
        ...(blisters.length ? [[bold(say(w.settings, "onepiece"))], ...blisters.map(row)] : []),
        [`👀 ${say(w.settings, "round.watched", { open: watched.filter((c) => orderable(c, w.now)).length, soon: count((s) => !OPEN.has(s) && s !== "sold_out"), out: count((s) => s === "sold_out") })}${unread ? `, ${say(w.settings, "round.unread", { n: unread })}` : ""}`],
        next.map((c) => `⏰ ${v.day(c.purchase.deadline!)}: ${say(w.settings, "digest.closes", { name: joined([escape(c.product.code ?? c.product.name), v.unit(c.product.unit), v.language(c.product)]), shop: shopName(v, c.supplier?.name ?? "") })}`),
      ]),
      [all.map((c, i) => ({ text: `${i + 1}`, callback_data: `c:${hash(c.id)}` })), [{ text: v.t("button.app"), web_app: { url: links.app(w.settings, "boxes") }, style: "primary" }], menuRow(w)],
    ),
    photo: w.settings.images && now[0] ? picture(now[0].product.id, now[0].product.unit) : null,
  };
}

const AHEAD = 14 * 86_400_000;
export function briefing(w: World, example = false): Message {
  const v = voice(w);
  const recent = w.recent.filter((e) => { const shop = e.card?.supplier ?? e.supplier; return usable(e) && heard(w, e) && (!shop || reliable(shop)); });
  const counts = new Map<Category, number>();
  // One offer that changed twice under one heading is one line of the briefing.
  for (const e of new Map(recent.map((e) => [`${e.category}|${e.key}`, e])).values()) if (isCategory(e.category)) counts.set(e.category, (counts.get(e.category) ?? 0) + 1);
  const summary = CATEGORY_IDS.filter((c) => counts.has(c)).map((c) => `${v.category(c).icon} ${v.category(c).name}: ${bold(String(counts.get(c)))}`);
  const worth = [...new Map(recent.filter((e) => e.card && orderable(e.card, w.now) && e.category !== "needs_verification").map((e) => [e.card!.id, e])).values()].toSorted((a, b) => a.priority - b.priority || best(a.card!, b.card!)).slice(0, 5);
  const plainNews = recent.filter((e) => !e.card && ["official", "new_product", "risk", "shipping_update"].includes(e.category)).slice(0, 5);
  const today = dayIn(w.now);
  const until = dayIn(w.now + AHEAD);
  const dates = [
    ...w.data.releases.filter((r) => r.date >= today && r.date <= until).map((r) => ({ date: r.date, text: releaseTitle(w, r) })),
    ...w.data.cards.filter((c) => orderable(c, w.now) && isNaruto(c) && reliable(c.supplier) && c.purchase.deadline && c.purchase.deadline >= today && c.purchase.deadline <= until).map((c) => ({ date: c.purchase.deadline!, text: say(w.settings, "digest.closes", { name: joined([escape(c.product.code ?? c.product.name), v.unit(c.product.unit), v.language(c.product)]), shop: shopName(v, c.supplier?.name ?? "") }) })),
  ].toSorted((a, b) => a.date.localeCompare(b.date)).slice(0, 6);
  const failed = w.health?.counts?.sources_failing;
  return plain(
    assemble(v, [
      [example && `🧪 <i>${v.t("example")}</i>`, `📰 ${bold(say(w.settings, "digest.title"))} · ${v.day(new Date(w.now).toISOString())}`].filter((r): r is string => Boolean(r)),
      summary.length ? summary : [say(w.settings, "digest.quiet")],
      worth.length ? [bold(say(w.settings, "digest.best")), ...worth.map((e, i) => `${i + 1}. ${line(v, e.card!)}`)] : [],
      plainNews.map((e) => `${v.category(e.category).icon} ${headline(v, e)}`),
      dates.length ? [bold(say(w.settings, "digest.dates")), ...dates.map((d) => `📅 ${v.day(d.date)}: ${d.text}`)] : [],
      failed ? [`⚠️ ${say(w.settings, "digest.failed", { n: failed })}`] : [],
    ]),
    [example ? [] : worth.map((e, i) => ({ text: `${i + 1}`, callback_data: `c:${hash(e.card!.id)}` })), [{ text: say(w.settings, "digest.report"), url: links.report(today) }], menuRow(w)],
  );
}

// ---------- Settings ----------

const hour = (n: number): string => `${String(n).padStart(2, "0")}:00`;
const onOff = (s: Settings, x: boolean): string => say(s, x ? "on" : "off");

/** Each line of the settings, with what pressing it does. */
const LINES: { id: string; text: (s: Settings) => string; press: (s: Settings) => Partial<Settings> }[] = [
  { id: "language", text: (s) => say(s, "set.language"), press: (s) => ({ language: s.language === "he" ? "en" : "he" }) },
  { id: "currency", text: (s) => say(s, "set.currency", { x: s.currency }), press: (s) => ({ currency: after(CURRENCIES, s.currency) }) },
  { id: "detail", text: (s) => say(s, "set.detail", { x: say(s, `detail.${s.detail}`) }), press: (s) => ({ detail: after(DETAILS, s.detail) }) },
  { id: "images", text: (s) => say(s, "set.images", { x: onOff(s, s.images) }), press: (s) => ({ images: !s.images }) },
  { id: "frequency", text: (s) => say(s, "set.frequency", { x: say(s, `frequency.${s.frequency}`) }), press: (s) => ({ frequency: after(FREQUENCIES, s.frequency) }) },
  { id: "digest", text: (s) => say(s, "set.digest", { x: s.digest === null ? say(s, "off") : hour(s.digest) }), press: (s) => ({ digest: after([null, 7, 8, 9, 12, 18, 20, 21], s.digest) }) },
  { id: "quiet", text: (s) => say(s, "set.quiet", { x: s.quiet ? `\u2066${hour(s.quiet.from)}–${hour(s.quiet.to)}\u2069` : say(s, "off") }), press: (s) => ({ quiet: QUIET[(QUIET.findIndex((q) => q?.from === s.quiet?.from && q?.to === s.quiet?.to) + 1) % QUIET.length]! }) },
  { id: "urgent", text: (s) => say(s, "set.urgent", { x: onOff(s, s.urgent) }), press: (s) => ({ urgent: !s.urgent }) },
  { id: "score", text: (s) => say(s, "set.score", { x: s.minScore ?? say(s, "any") }), press: (s) => ({ minScore: after([null, 60, 70, 80, 90], s.minScore) }) },
  { id: "premium", text: (s) => say(s, "set.premium", { x: s.maxPremium === null ? say(s, "any") : say(s, "premium.max", { n: s.maxPremium }) }), press: (s) => ({ maxPremium: after([null, 0, 10, 25, 50], s.maxPremium) }) },
  { id: "destinations", text: (s) => say(s, "set.destinations", { x: say(s, `destinations.${s.destinations}`) }), press: (s) => ({ destinations: after(DESTINATIONS, s.destinations) }) },
];
const QUIET = [null, { from: 23, to: 7 }, { from: 22, to: 8 }, { from: 0, to: 6 }];
/** The next choice. A value that only the site offers goes on to the first. */
function after<T>(choices: readonly T[], now: T): T {
  return choices[(choices.indexOf(now) + 1) % choices.length]!;
}

/** What a press on the settings page changes. Null when there is no such line. */
export function press(s: Settings, what: string, value = ""): Settings | null {
  if (what === "mode") return Object.hasOwn(MODES, value) ? { ...s, categories: [...MODES[value as Mode]] } : null;
  if (what === "category") return isCategory(value) ? { ...s, categories: CATEGORY_IDS.filter((c) => (c === value) !== s.categories.includes(c)) } : null;
  const found = LINES.find((x) => x.id === what);
  return found ? { ...s, ...found.press(s) } : null;
}

const summary = (v: Voice, s: Settings): string[] => {
  const mode = modeOf(s);
  return [`${say(s, "set.mode")}: ${bold(say(s, mode ? `mode.${mode}` : "mode.own"))}`, ...(mode ? [] : [s.categories.map((c) => v.category(c).name).join(", ") || say(s, "off")]), ...LINES.map((x) => x.text(s))];
};

export function settingsPage(w: World): Message {
  const s = w.settings;
  const mode = modeOf(s);
  return plain(assemble(voice(w), [[`⚙️ ${bold(say(s, "set.title"))}`, say(s, "set.lead")], [`${say(s, "set.mode")}: ${bold(say(s, mode ? `mode.${mode}` : "mode.own"))}`]]), [
    (Object.keys(MODES) as Mode[]).map((m) => ({ text: say(s, `mode.${m}`), callback_data: `st:mode:${m}`, ...(m === mode && { style: "success" as const }) })),
    [{ text: say(s, "set.categories", { n: s.categories.length }), callback_data: "sc" }],
    ...chunk(LINES.map((x): Button => ({ text: x.text(s), callback_data: `st:${x.id}` })), 1),
    [{ text: say(s, "set.site"), url: `${SITE}#/alerts?bot=${encode(s)}` }],
    menuRow(w),
  ]);
}

export function categoriesPage(w: World): Message {
  const s = w.settings;
  const v = voice(w);
  const buttons = CATEGORY_IDS.map((c): Button => ({ text: `${s.categories.includes(c) ? "✅" : "▫️"} ${CATEGORIES[c][s.language === "he" ? 2 : 1]}`, callback_data: `st:category:${c}` }));
  return plain(assemble(v, [[bold(say(s, "set.categories", { n: s.categories.length }))], [say(s, "set.lead")]]), [...chunk(buttons, 2), [{ text: v.t("button.back"), callback_data: "l:settings:0" }, ...menuRow(w)]]);
}

/** Settings that came with a link from the site. Anyone can write such a link, so nothing changes before a press. */
export function proposal(proposed: Settings): Message {
  return plain(assemble(new Voice(proposed), [[bold(say(proposed, "set.proposed"))], summary(new Voice(proposed), proposed)]), [
    [{ text: say(proposed, "set.apply"), callback_data: `ap:${encode(proposed)}`, style: "success" }, { text: say(proposed, "set.cancel"), callback_data: "l:settings:0" }],
  ]);
}

// ---------- A post the owner sent ----------

/** What a forwarded post leaves out and what is risky in it, beside our own prices. */
export function postAnswer(w: World, text: string, host = ""): Message {
  const v = voice(w);
  const s = w.settings;
  const read = readPost(text, { products: w.data.products, shops: w.data.suppliers.map((x) => ({ id: x.id, name: x.name, site: x.url })) }, new Date(w.now));
  if (!read.about) return plain(say(s, "post.other"), [menuRow(w)]);
  const either = (pair: readonly [string, string]): string => pair[v.he ? 1 : 0];
  const shopNamed = (id: string): string => shopName(v, w.data.suppliers.find((x) => x.id === id)?.name ?? id);
  const same = w.data.cards.find((c) => c.product.id === read.product && c.product.unit === read.unit && c.price.reference);
  const reference = same?.price.reference ?? null;
  const ils = (m: { minor: number; currency: string }): number | null => {
    const rate = m.currency === "ILS" ? 1 : w.data.rates[m.currency];
    return rate ? (m.minor / (m.currency === "JPY" || m.currency === "KRW" ? 1 : 100)) * rate : null;
  };
  // A price of several boxes together must not be measured against one.
  const asked = read.price && (read.quantity ?? 1) === 1 ? ils(read.price) : null;
  const fair = reference && ils(reference);
  const percent = asked !== null && fair ? (asked / fair - 1) * 100 : null;
  const post = measured(read, percent);
  const product = w.data.products.find((p) => p.id === post.product);
  const against = percent === null || !reference ? null : { ...same!, price: { ...same!.price, premium: percent } };
  const icon = { do_not_pay: "⛔", ask_first: "✋", reasonable: "👍" }[post.verdict];
  return plain(
    assemble(v, [
      [say(s, "post.title"), `${icon} ${bold(either(VERDICTS[post.verdict]))}`],
      [
        joined([product && v.keep(escape(product.code ?? product.name)), v.unit(post.unit), post.language && v.edition(post.language), post.quantity && `×${post.quantity}`]) || null,
        post.price && `💰 ${bold(v.both(post.price))}${against ? ` · ${beside(v, against)}` : ""}`,
        post.deadline && `⏰ ${v.t("deadline", { date: v.day(post.deadline) })}`,
        post.shop && `🏪 ${say(s, "post.shop", { name: shopNamed(post.shop) })}`,
        ...post.named.slice(0, 3).map((id) => `🏪 ${say(s, "post.named", { name: shopNamed(id) })}`),
      ],
      post.warnings.length ? [bold(say(s, "post.risks")), ...post.warnings.map((x) => `⚠️ ${either(WARNINGS[x])}`)] : [],
      post.missing.length ? [bold(say(s, "post.missing")), ...post.missing.map((x) => `• ${either(MISSING[x])}`)] : [],
      [`<i>${say(s, "post.kept")}</i>`],
    ]),
    [
      [...(post.product ? [{ text: v.t("button.compare"), url: links.prices(post.product) }] : []), ...(post.shop ? [{ text: v.t("button.shop"), callback_data: `s:${post.shop}` }] : [])],
      // A button holds 64 bytes.
      host && host.length <= 60 ? [{ text: say(s, "check"), callback_data: `ck:${host}` }] : [],
      menuRow(w),
    ],
  );
}

/** The page of a command, or null when there is none. */
export function open(w: World, name: string, page = 0): Message | null {
  switch (name) {
    case "start": case "menu": return menu(w);
    case "help": return help(w);
    case "prices": return prices(w, null);
    case "israel": case "usa": case "shipmycards": case "suppliers": return shops(w, name, page);
    case "releases": return releases(w);
    case "status": return status(w);
    case "daily": return briefing(w);
    case "settings": return settingsPage(w);
    default: return offers(w, name) ? offerList(w, name as Command, page) : null;
  }
}
