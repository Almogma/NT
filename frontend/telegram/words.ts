/** The bot's words, and how it writes prices, dates and names. Texts about offers are the site's own. */
import { agent } from "../src/messages/agent";
import { allocation } from "../src/messages/allocation";
import { common } from "../src/messages/common";
import { door } from "../src/messages/door";
import { identity } from "../src/messages/identity";
import { CATEGORIES, isCategory } from "./categories";
import type { Settings } from "./settings";
import { OPEN, readLately } from "./trust";
import type { Amount, Card } from "./types";

export const words = {
  "above.official": ["{n}% above the official price", "{n}% מעל המחיר הרשמי"],
  "below.official": ["{n}% below the official price", "{n}% מתחת למחיר הרשמי"],
  "at.official": ["At the official price", "במחיר הרשמי"],
  "above.estimate": ["{n}% above our estimate", "{n}% מעל האומדן שלנו"],
  "below.estimate": ["{n}% below our estimate", "{n}% מתחת לאומדן שלנו"],
  "at.estimate": ["At our estimate", "במחיר האומדן שלנו"],
  "reference.official": ["Bandai's price: {price}", "מחיר רשמי של Bandai: {price}"],
  "reference.calculated": ["Calculated from Bandai's price: {price}", "מחושב מהמחיר הרשמי של Bandai: {price}"],
  "reference.estimate": ["Our estimate: {price}. Bandai has published no price yet", "אומדן שלנו: {price}. Bandai עוד לא פרסמה מחיר"],
  "price.none": ["No price shown yet", "עוד לא מוצג מחיר"],
  "price.deposit": ["deposit only", "מקדמה בלבד"],
  "credibility": ["Credibility {n}/100", "אמינות {n}/100"],
  "credibility.none": ["No credibility score yet", "אין עדיין ציון אמינות"],
  "reviews": ["⭐ {rating} ({n} reviews)", "⭐ {rating} ({n} ביקורות)"],
  "ships.from": ["Ships from: {place}", "נשלח מ: {place}"],
  "to.israel": ["Israel", "ישראל"],
  "to.usa": ["USA", "ארה״ב"],
  "to.shipmycards": ["ShipMyCards", "ShipMyCards"],
  "shipping.cost": ["Shipping {price}", "משלוח {price}"],
  "state.was": ["Was open, last read {when}", "היה פתוח, נקרא לאחרונה {when}"],
  "quantity": ["{n} on offer", "{n} יחידות בהצעה"],
  "limit": ["up to {n} per customer", "עד {n} ללקוח"],
  "deposit": ["Deposit {price}", "מקדמה {price}"],
  "deadline": ["Orders close {date}", "ההזמנות נסגרות {date}"],
  "allocation": ["Allocation confidence: {level}", "ודאות ההקצאה: {level}"],
  "allocation.short": ["Allocation: {level}", "הקצאה: {level}"],
  "paypal.yes": ["PayPal accepted", "אפשר לשלם ב-PayPal"],
  "now.restock": ["Back in stock", "חזר למלאי"],
  "now.preorder": ["Pre-order opened", "נפתחה הזמנה מוקדמת"],
  "now.again": ["Pre-order open again", "שוב פתוח להזמנה מוקדמת"],
  "now.drop": ["Price drop", "ירידת מחיר"],
  "now.rise": ["Price rise", "עליית מחיר"],
  "now.hot": ["Hot deal", "הזדמנות חמה"],
  "now.good": ["Good price", "מחיר טוב"],
  "now.new": ["New offer", "הצעה חדשה"],
  "now.update": ["Update", "עדכון"],
  "grade.title": ["Class", "דירוג"],
  "grade.critical": ["Critical", "קריטית"],
  "grade.exceptional": ["Exceptional", "יוצאת דופן"],
  "grade.strong": ["Strong", "חזקה"],
  "grade.interesting": ["Interesting", "מעניינת"],
  "grade.standard": ["Standard listing", "מודעה רגילה"],
  "grade.insufficient_evidence": ["Insufficient evidence", "אין מספיק ראיות"],
  "grade.high_risk": ["High risk", "סיכון גבוה"],
  "why": ["Why it matters", "למה זה חשוב"],
  "watch": ["Worth knowing", "כדאי לדעת"],
  "checked": ["Checked {when}", "נבדק {when}"],
  "score": ["Offer score {n}/100", "ציון ההצעה {n}/100"],
  "sources": ["Sources", "מקורות"],
  "changed": ["What changed", "מה השתנה"],
  "updated": ["Updated {when}", "עודכן {when}"],
  "ended": ["This offer can no longer be ordered", "אי אפשר להזמין יותר את ההצעה הזאת"],
  "field.price": ["Price", "מחיר"],
  "field.state": ["Availability", "זמינות"],
  "field.israel": ["Shipping to Israel", "משלוח לישראל"],
  "field.usa": ["Shipping to the USA", "משלוח לארה״ב"],
  "field.shipmycards": ["Shipping to ShipMyCards", "משלוח ל-ShipMyCards"],
  "field.credibility": ["Credibility", "אמינות החנות"],
  "field.arizona": ["Shipping to a US warehouse", "משלוח למחסן בארה״ב"],
  "field.israel_rate": ["Shipping price to Israel", "מחיר המשלוח לישראל"],
  "field.origin": ["Ships from", "נשלח מ"],
  "field.max_per_customer": ["Limit per customer", "מגבלה ללקוח"],
  "field.payments": ["Payment methods", "אמצעי תשלום"],
  "field.paypal": ["PayPal", "PayPal"],
  "field.refund": ["Refund policy", "מדיניות החזרים"],
  "field.cancellation": ["Cancellation terms", "תנאי ביטול"],
  "field.shipping_cost": ["Shipping cost", "עלות משלוח"],
  "field.status": ["Status", "מצב"],
  "field.risks": ["Open risks", "סיכונים פתוחים"],
  "field.quantity": ["Quantity", "כמות"],
  "field.deposit": ["Deposit", "מקדמה"],
  "field.deadline": ["Deadline", "מועד אחרון"],
  "field.tier": ["Class", "סיווג"],
  "field.premium": ["Against the reference price", "מול מחיר הייחוס"],
  "ship.confirmed": ["confirmed", "מאושר"],
  "ship.no": ["no", "אין"],
  "ship.unknown": ["not confirmed", "לא אומת"],
  "none": ["none", "אין"],
  "example": ["Example only. The shop and the numbers are made up.", "דוגמה בלבד. החנות והמספרים מומצאים."],
  "test": ["Test message. This is how news arrives, with no press.", "הודעת בדיקה. כך מגיע חידוש, בלי שום לחיצה."],
  "also": ["More from this shop", "עוד מהחנות הזאת"],
  "also.more": ["and {n} more", "ועוד {n}"],
  "many": ["{n} updates", "{n} עדכונים"],

  "warn.unscored": ["Not verified: this seller has no credibility score. Do not pay in advance.", "לא מאומת: למוכר הזה אין ציון אמינות. לא לשלם מראש."],
  "warn.low": ["Not verified: this shop's credibility score is low. Do not pay in advance.", "לא מאומת: ציון האמינות של החנות הזאת נמוך. לא לשלם מראש."],
  "warn.open": ["This offer still needs to be verified.", "ההצעה הזאת עוד דורשת אימות."],

  "plan.fits.great": ["A great price for the plan, buy {n}", "מחיר מצוין לפי התוכנית, לקנות {n}"],
  "plan.fits.great.any": ["A great price for the plan", "מחיר מצוין לפי התוכנית"],
  "plan.fits.consider": ["Worth a thought, up to {n}", "שווה לשקול לפי התוכנית, עד {n}"],
  "plan.fits.consider.any": ["Worth a thought", "שווה לשקול לפי התוכנית"],
  "plan.maybe.great": ["May be a great price for the plan, up to {n}", "אולי מחיר מצוין לפי התוכנית, עד {n}"],
  "plan.maybe.great.any": ["May be a great price for the plan", "אולי מחיר מצוין לפי התוכנית"],
  "plan.maybe.consider": ["May be worth a thought, up to {n}", "אולי שווה לשקול לפי התוכנית, עד {n}"],
  "plan.maybe.consider.any": ["May be worth a thought", "אולי שווה לשקול לפי התוכנית"],
  "plan.edge": ["Probably too dear for the plan", "כנראה יקר מדי לתוכנית"],
  "plan.room.great": ["It stays great only if {parts} come to no more than {price}", "נשאר מצוין רק אם {parts} לא יעלו ביחד על {price}"],
  "plan.room.consider": ["Worth it only if {parts} come to no more than {price}", "שווה לשקול רק אם {parts} לא יעלו ביחד על {price}"],
  "plan.room.edge": ["And {parts} are still to be added", "ועוד לא כולל {parts}"],
  "plan.dear": ["Dear by the plan", "יקר לפי התוכנית"],
  "plan.budget": ["More than the plan's budget, skip it", "חורג מתקציב התוכנית, לדלג"],
  "plan.unknown": ["Cannot be measured against the plan", "אי אפשר לבדוק מול התוכנית"],
  "plan.dear.short": ["Dear", "יקר"],
  "plan.budget.short": ["Over the budget", "חורג מהתקציב"],
  "plan.unknown.short": ["Cannot be measured", "אי אפשר לבדוק"],
  "plan.sum": ["{price} to your door for {n}", "{price} עד הבית ל-{n}"],
  "plan.sum.one": ["{price} to your door", "{price} עד הבית"],
  "plan.verify": ["The offer itself still needs to be verified", "ההצעה עצמה עוד דורשת אימות"],
  "plan.over": ["{price} above your limit for one", "{price} מעל המקסימום ליחידה"],
  "plan.over.least": ["at least {price} above your limit for one", "לפחות {price} מעל המקסימום ליחידה"],
  "plan.left": ["{price} left", "נשארו {price}"],
  "plan.why.deposit": ["only a deposit is shown", "מוצגת רק מקדמה"],
  "plan.why.price": ["the price is not known", "המחיר לא ידוע"],
  "plan.why.door": ["the price to your door is not known", "המחיר עד הבית לא ידוע"],
  "plan.why.minimum": ["the shop's smallest order is larger than the plan", "ההזמנה הקטנה ביותר בחנות גדולה מהתוכנית"],
  "plan.enough": ["The number you wanted was bought already", "הכמות שרצית כבר נקנתה"],
  "plan.short": ["⚠️ After it {price} would be missing for the rest of the plan at great prices", "⚠️ אחרי הקנייה יחסרו {price} להשלמת שאר התוכנית במחיר מצוין"],
  "plan.short.least": ["⚠️ After it at least {price} would be missing for the rest of the plan at great prices", "⚠️ אחרי הקנייה יחסרו לפחות {price} להשלמת שאר התוכנית במחיר מצוין"],
  "plan.rest": ["All that is still wanted costs up to {price} at great prices", "כל מה שעוד חסר עולה עד {price} במחיר מצוין"],
  "plan.rest.over": ["⚠️ {price} more than what is left", "⚠️ {price} יותר ממה שנשאר"],
  "plan.ceiling": ["The budget that is left is enough for {n} at most", "התקציב שנשאר מספיק לכל היותר ל-{n}"],
  "plan.unset": ["not set", "לא נקבע"],
  "plan.limit": ["up to {price} to your door, at least {n}", "עד {price} עד הבית, לפחות {n}"],
  "plan.limit.any": ["up to {price} to your door, no set number", "עד {price} עד הבית, בלי כמות קבועה"],
  "plan.range": ["great up to {great}, worth a thought up to {price}", "מצוין עד {great}, לשקול עד {price}"],
  "plan.range.end": ["to your door, at least {n}", "עד הבית, לפחות {n}"],
  "plan.range.end.any": ["to your door, no set number", "עד הבית, בלי כמות קבועה"],
  "plan.have": ["{n} bought", "נקנו {n}"],
  "plan.budget.name": ["Budget", "תקציב"],
  "plan.spent": ["{price} spent, {left} left", "יצאו {price}, נשארו {left}"],
  "plan.languages.en": ["Only offers in English", "רק הצעות באנגלית"],
  "plan.languages.all": ["Offers in every language", "הצעות בכל השפות"],
  "plan.bought": ["Bought", "מה נקנה"],
  "plan.now": ["Fits now", "מתאים עכשיו"],
  "plan.now.none": ["None of the open offers fits the plan.", "אף אחת מההצעות הפתוחות לא מתאימה לתוכנית."],
  "plan.now.empty": ["No offer of this kind is open now.", "אין כרגע הצעה פתוחה מהסוג הזה."],
  "plan.how": ["To set or change", "איך קובעים ומשנים"],
  "plan.how.box": ["/plan box price count", "/plan בוקס מחיר כמות"],
  "plan.how.case": ["/plan case price count", "/plan קייס מחיר כמות"],
  "plan.how.budget": ["/plan budget sum", "/plan תקציב סכום"],
  "plan.how.bought": ["/plan bought box count sum", "/plan קניתי בוקס כמות סכום"],
  "plan.how.more": ["Two prices, such as 100-200, mean great up to the first and worth a thought up to the second. Prices are in shekels, to your door, for one. The plan is kept only in this bot, and friends do not see it. The bot never buys.", "שני מחירים, כמו 100-200, הם מצוין עד הראשון ולשקול עד השני. המחירים בשקלים, עד הבית, ליחידה אחת. התוכנית נשמרת רק בבוט הזה, וחברים לא רואים אותה. הבוט אף פעם לא קונה."],
  "plan.saved": ["The plan was saved", "התוכנית נשמרה"],
  "plan.bad": ["I did not understand, so nothing was changed.", "לא הבנתי, ולכן שום דבר לא השתנה."],
  "plan.button.all": ["🌍 Count every language", "🌍 לכלול את כל השפות"],
  "plan.button.en": ["🇬🇧 English only", "🇬🇧 רק אנגלית"],
  "plan.button.undo": ["↩️ Remove the last purchase", "↩️ מחיקת הקנייה האחרונה"],
  "plan.button.clear": ["🗑 Delete the plan", "🗑 מחיקת התוכנית"],
  "plan.button.sure": ["Yes, delete it with the purchases", "כן, למחוק עם הקניות"],
  "plan.button.bought": ["🧾 I bought it", "🧾 קניתי"],
  "plan.button.kept": ["↩️ Noted: {n}. Undo", "↩️ נרשם: {n}. ביטול"],
  "plan.toast.how": ["How many did you buy?", "כמה נקנו?"],
  "plan.toast.kept": ["Noted: {n}, about {price}", "נרשמו {n}, בערך {price}"],
  "plan.toast.already": ["This was noted already", "הקנייה כבר נרשמה"],
  "plan.toast.gone": ["Removed from the plan", "הקנייה נמחקה מהתוכנית"],

  "orders.number": ["order {n}", "הזמנה {n}"],
  "orders.allocated": ["{n} confirmed", "אושרו {n}"],
  "orders.today": ["today", "היום"],
  "orders.tomorrow": ["tomorrow", "מחר"],
  "orders.days": ["in {n} days", "בעוד {n} ימים"],
  "orders.a": ["The store has not confirmed the allocation yet. The release is on {day}, {left}.", "החנות עוד לא אישרה הקצאה. ההשקה ב-{day}, {left}."],
  "orders.a.todo": ["It is worth asking how much of the order is certain and when it is sent. You can ask Claude to write to the store.", "כדאי לשאול כמה מההזמנה מובטח ומתי היא תישלח. אפשר לבקש מ-Claude לכתוב לחנות."],
  "orders.s": ["Shipping is not paid yet: {price}.", "המשלוח עוד לא שולם: {price}."],
  "orders.s.todo": ["Pay only through the store's own page or PayPal invoice, and check the order number on it.", "לשלם רק דרך האתר של החנות או חשבונית PayPal שלה, ולוודא שמספר ההזמנה מופיע שם."],
  "orders.s.ask": ["The allocation is confirmed, and the shipping is not paid. No shipping price is recorded yet.", "ההקצאה אושרה, והמשלוח עוד לא שולם. עדיין לא רשום מחיר למשלוח."],
  "orders.s.ask.todo": ["If the store sent a price, tell Claude to record it. If not, it is worth asking for one.", "אם החנות שלחה מחיר, אפשר לבקש מ-Claude לרשום אותו. אם לא, כדאי לבקש אותו ממנה."],
  "orders.d": ["The last day to open a dispute about the payment is {day}, {left}.", "היום האחרון לפתוח מחלוקת על התשלום הוא {day}, {left}."],
  "orders.d.todo": ["If the goods have not arrived, ask the store in writing for a date or a refund, and open the dispute before that day. At PayPal it has to become a claim within 20 days of opening, or it closes.", "אם הסחורה לא הגיעה, לבקש מהחנות בכתב מועד או החזר, ולפתוח את המחלוקת לפני היום הזה. ב-PayPal צריך להפוך אותה לתביעה תוך 20 יום מהפתיחה, אחרת היא נסגרת."],
  "orders.d.release": ["The release is on {day}, so the goods will probably not arrive while a dispute is still possible.", "ההשקה ב-{day}, ולכן הסחורה כנראה לא תגיע בזמן שעוד אפשר לפתוח מחלוקת."],
  "orders.all": ["📦 All my orders", "📦 כל ההזמנות שלי"],
  "orders.mark.a": ["Mark: allocation confirmed", "לסמן שההקצאה אושרה"],
  "orders.mark.s": ["Mark: shipping paid", "לסמן שהמשלוח שולם"],
  "orders.mark.d": ["Mark: everything arrived", "לסמן שהכול הגיע"],
  "orders.undo.a": ["Undo: allocation confirmed", "ביטול הסימון שההקצאה אושרה"],
  "orders.undo.s": ["Undo: shipping paid", "ביטול הסימון שהמשלוח שולם"],
  "orders.undo.d": ["Undo: everything arrived", "ביטול הסימון שהכול הגיע"],
  "orders.toast.done": ["Marked. No more reminders about this.", "סומן. לא יגיעו עוד תזכורות על זה."],
  "orders.toast.undone": ["The mark was removed", "הסימון בוטל"],
  "orders.next": ["Reminder: {day}", "תזכורת: {day}"],
  "orders.next.none": ["No more reminders", "אין עוד תזכורות"],
  "orders.fresh": ["From now on reminders about these orders come here by themselves.", "מעכשיו התזכורות על ההזמנות האלה יגיעו לכאן לבד."],
  "orders.unread": ["The orders cannot be read right now, so reminders may be missing. Please tell Claude if this stays.", "אי אפשר לקרוא כרגע את ההזמנות, ולכן ייתכן שתזכורות לא יגיעו. אם זה נמשך, כדאי לכתוב ל-Claude."],
  "orders.none": ["No orders are recorded.", "אין הזמנות רשומות."],
  "orders.over": ["Settled, no more reminders", "הסתיים, אין עוד תזכורות"],
  "orders.a.done": ["Allocation confirmed", "ההקצאה אושרה"],
  "orders.a.waits": ["Allocation not confirmed yet", "ההקצאה עוד לא אושרה"],
  "orders.s.done": ["Shipping paid", "המשלוח שולם"],
  "orders.s.waits": ["Shipping not paid yet", "המשלוח עוד לא שולם"],
  "orders.s.later": ["Shipping is paid after the allocation. The reminder starts then", "המשלוח ישולם אחרי ההקצאה, והתזכורת תתחיל אז"],
  "orders.d.until": ["Dispute possible until {day}", "אפשר לפתוח מחלוקת עד {day}"],
  "orders.d.past": ["The time for a dispute ended on {day}", "המועד לפתיחת מחלוקת עבר ב-{day}"],
  "orders.note": ["A purchase noted with \"I bought it\" is not here until the order is recorded: send Claude the order number. Only you see this.", "קנייה שסומנה ב\"קניתי\" לא מופיעה כאן עד שההזמנה נרשמת: צריך לשלוח ל-Claude את מספר ההזמנה. הדף הזה גלוי רק לך."],
  "orders.app": ["🔒 The orders in the app", "🔒 ההזמנות באפליקציה"],

  "button.details": ["📋 All the details", "📋 כל הפרטים"],
  "button.app": ["✨ Open the full view", "✨ פתיחת התצוגה המלאה"],
  "mail.stock": ["{name} wrote about stock", "{name} כתבו על מלאי"],
  "mail.news": ["{name} wrote about Naruto or blisters", "{name} כתבו על נארוטו או בליסטרים"],
  "mail.unread": ["This is what the shop's mail says. We did not check the stock ourselves yet.", "כך כתוב במייל של החנות. את המלאי עוד לא בדקנו בעצמנו."],
  "mail.read": ["Our last reading: {state}, {when}", "הבדיקה האחרונה שלנו: {state}, {when}"],
  "mail.test": ["A test: shops' mails reach the bot", "בדיקה: המיילים של החנויות מגיעים לבוט"],
  "button.to_shop": ["🛒 Shop", "🛒 לחנות"],
  "button.more": ["📋 Details", "📋 פרטים"],
  "button.buy": ["🛒 To the shop's page", "🛒 לעמוד בחנות"],
  "button.source": ["🔗 To the source", "🔗 למקור"],
  "button.evidence": ["📋 Details and evidence", "📋 פרטים והוכחות"],
  "button.compare": ["📊 Compare prices", "📊 השוואת מחירים"],
  "button.shop": ["🏪 The shop", "🏪 החנות"],
  "button.reviews": ["⭐ Reviews", "⭐ ביקורות"],
  "button.shipping": ["🚚 Shipping", "🚚 משלוח"],
  "button.product": ["🃏 The product", "🃏 המוצר"],
  "button.site": ["🌐 The app", "🌐 לאפליקציה"],
  "button.follow": ["🔔 Follow product", "🔔 מעקב אחרי המוצר"],
  "button.followed": ["✅ Following", "✅ במעקב"],
  "button.save": ["🤍 Save", "🤍 שמירה"],
  "button.saved": ["❤️ Saved", "❤️ נשמר"],
  "button.mute": ["🔇 Mute shop", "🔇 השתקת חנות"],
  "button.muted": ["🔊 Unmute shop", "🔊 ביטול השתקה"],
  "button.menu": ["☰ Menu", "☰ תפריט"],
  "button.back": ["‹ Back", "‹ חזרה"],
  "button.next": ["More ›", "עוד ›"],
  "button.previous": ["‹ Previous", "‹ הקודם"],
  "button.health": ["🩺 Monitoring status", "🩺 מצב הניטור"],
} as const satisfies Record<string, readonly [string, string]>;

const table: Record<string, readonly [string, string]> = { ...common, ...identity, ...allocation, ...agent, ...door, ...words };
export type Word = keyof typeof words;
type Values = Record<string, string | number>;

/** Written by a person or a shop somewhere, so it may hold anything. */
export const escape = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Everything that depends on the reader: language, currency and direction. */
export class Voice {
  readonly he: boolean;
  private readonly locale: string;
  constructor(
    private readonly settings: Pick<Settings, "language" | "currency">,
    /** Shekels for one unit of each currency. */
    readonly rates: Record<string, number> = {},
    /** The moment that it speaks at. */
    readonly now: number = Date.now(),
  ) {
    this.he = settings.language === "he";
    this.locale = this.he ? "he-IL" : "en-GB";
  }

  t(key: Word, values: Values = {}): string {
    return this.site(key, values)!;
  }
  /** One of the site's texts, or undefined when it has none of this name. */
  site(key: string, values: Values = {}): string | undefined {
    return table[key]?.[this.he ? 1 : 0].replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ""));
  }
  category(id: string): { icon: string; name: string } {
    if (!isCategory(id)) return { icon: "📰", name: escape(id.replaceAll("_", " ")) };
    const [icon, en, he] = CATEGORIES[id];
    return { icon, name: this.he ? he : en };
  }
  pick = (text: { en: string; he: string }): string => (this.he ? text.he || text.en : text.en);

  /** A name or a number keeps its own direction inside a Hebrew line. */
  keep = (text: string): string => (this.he ? `\u2068${text}\u2069` : text);
  /** Telegram takes a line's direction from its first letter, which may belong to an English name. */
  lines(rows: (string | null | undefined | false)[]): string {
    return rows.filter((r) => typeof r === "string").map((r) => (this.he && r ? `\u200F${r}` : r)).join("\n");
  }

  number = (n: number, digits = 0): string => new Intl.NumberFormat(this.locale, { maximumFractionDigits: digits }).format(n);

  money({ minor, currency }: Amount): string {
    const whole = currency === "JPY" || currency === "KRW";
    return this.sum(minor / (whole ? 1 : 100), currency, whole || minor % 100 === 0 ? 0 : 2);
  }
  private sum(amount: number, currency: string, digits: number): string {
    let text: string;
    try {
      text = new Intl.NumberFormat("en", { style: "currency", currency, currencyDisplay: "narrowSymbol", minimumFractionDigits: digits, maximumFractionDigits: digits }).format(amount);
    } catch {
      return this.keep(`${amount} ${escape(currency)}`);
    }
    // Dollars and crowns share their signs, so the currency is named.
    return this.keep(/\$|kr/.test(text) ? `${text} ${currency}` : text);
  }
  /** Shekels in the reader's own currency, rounded because it is an estimate. Null without a rate. */
  about(ils: number | null | undefined): string | null {
    if (ils === null || ils === undefined) return null;
    const to = this.settings.currency;
    const rate = to === "ILS" ? 1 : this.rates[to];
    return rate ? this.sum(Math.round(ils / rate), to, 0) : null;
  }
  /** An amount as asked, and beside it what it is in the reader's currency. */
  both(amount: Amount, ils?: number | null): string {
    const factor = amount.currency === "JPY" || amount.currency === "KRW" ? 1 : 100;
    const rate = this.rates[amount.currency];
    const about = amount.currency === this.settings.currency ? null : this.about(ils ?? (rate ? (amount.minor / factor) * rate : null));
    return about ? `${this.money(amount)} (≈ ${about})` : this.money(amount);
  }

  /** The reader's currency first, and beside it the price that the shop asks. */
  price(amount: Amount, ils: number | null): string {
    const rate = this.rates[amount.currency];
    const own = amount.currency === this.settings.currency ? null : this.about(ils ?? (rate ? (amount.minor / (amount.currency === "JPY" || amount.currency === "KRW" ? 1 : 100)) * rate : null));
    return own ? `<b>${own}</b> · ${this.money(amount)}` : `<b>${this.money(amount)}</b>`;
  }

  day(iso: string): string {
    const when = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
    return Number.isNaN(+when) ? escape(iso) : new Intl.DateTimeFormat(this.locale, { timeZone: "Asia/Jerusalem", day: "numeric", month: "long", year: "numeric" }).format(when);
  }
  moment(iso: string): string {
    const when = new Date(iso);
    return Number.isNaN(+when) ? escape(iso) : new Intl.DateTimeFormat(this.locale, { timeZone: "Asia/Jerusalem", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }).format(when);
  }
  flag = (code: string | null | undefined): string | null => (code && /^[A-Z]{2}$/.test(code) ? String.fromCodePoint(...[...code].map((c) => 0x1f1a5 + c.charCodeAt(0))) : null);
  country(code: string | null | undefined): string | null {
    const flag = this.flag(code);
    return flag && `${flag} ${new Intl.DisplayNames([this.locale], { type: "region" }).of(code!) ?? code}`;
  }
  unit = (id: string | null): string | null => (id ? (this.site(`kind.${id}`) ?? escape(id.replaceAll("_", " "))) : null);
  edition = (id: string): string => this.site(`lang.${id}`) ?? escape(id);
  /** The language of an offer, and that the shop does not name it. */
  language = ({ language, language_stated }: Card["product"]): string => this.edition(language) + (language_stated === false ? ` (${this.site("lang.unstated")})` : "");
  state = (id: string): string => this.site(`state.${id}`) ?? escape(id.replaceAll("_", " "));
  /** The state of an offer. One that was open longer than a day ago is not called open. */
  stateOf = (card: Card): string => (OPEN.has(card.purchase.state) && !readLately(card, this.now) ? this.t("state.was", { when: this.moment(card.verification.verified_at) }) : this.state(card.purchase.state));
  list = (items: string[]): string => new Intl.ListFormat(this.locale, { type: "conjunction" }).format(items);
}
