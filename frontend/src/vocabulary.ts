/**
 * The words an answer really takes into account, for each kind of question. A word that is not here for its question was not used,
 * so it is never passed over in silence: asking.ts hands it back, and there is no answer when it may change the meaning.
 */
import type { Question } from "./asking";

const words = (...lists: string[]): string[] => lists.flatMap((l) => l.split(/\s+/)).filter(Boolean);

/** Grammar and politeness. */
const PLAIN = words("a an the of for to in on at by from with and is are was were be been am do does did have has had can could should would i i'm i'd me my we our you your it its they them their this that these those there here please tell show find give list get which who whom whose what whats whos when where how much many any some as one per want like need know looking see hi hello hey thanks thank but both while",
  "ב ה ל מ ו ש מה מהו מהי מהם מהן מי איזה איזו אילו איפה היכן מתי כמה האם איך יש את של על עם גם לי אני אנחנו לנו זה זו זאת אלה כאן שם אפשר ניתן צריך רוצה רוצים אשר אל אצל הוא היא הם הן שלו שלה שלהם שלהן בבקשה נא תראה תראו תן תני תגיד תגידו שלום היי תודה אבל אך וגם הכי ביותר כל");
const NOW = words("now currently right today still", "עכשיו כרגע כעת היום עדיין");
const STORES = words("store stores shop shops seller sellers supplier suppliers vendor vendors place places website websites site sites", "חנות חנויות ספק ספקית ספקים ספקיות מוכר מוכרת מוכרים מוכרות אתר אתרים מקום מקומות");
const GOODS = words("product products item items set sets tcg booster boosters sealed edition version language", "מוצר מוצרים סט סטים משחק בוסטר בוסטרים מהדורה גרסה שפה סגור סגורה התחלה פתיחה");
const PRICE = words("cheap cheapest lowest low price prices priced cost costs costing asking ask asks charge charges pay", "זול זולה זולים זולות מחיר מחירים מחירו מחירה עולה עולים עולות עלות עלויות נמוך נמוכה נמוכים נמוכות יעלה אשלם לשלם");
const SELL = words("offer offers offered offering deal deals sell sells selling buy buying order ordering purchase available availability carry carries stocks open", "מציע מציעה מציעים מציעות הצעה הצעות לקנות קונים קנייה קניה להזמין מזמינים זמין זמינה זמינים זמינות פתוח פתוחה פתוחות פתוחים מחזיק מחזיקה מחזיקים מחזיקות נמכר");
const CHANGE = words("change changes changed changing update updates updated differ different difference since", "השתנה השתנו השתנתה שינו שינה שינתה שינוי שינויים עודכן עודכנו עדכון עדכונים מאז היה היו");
const TERMS = words("payment payments term terms condition conditions policy policies", "תשלום תשלומים תנאי תנאים מדיניות");
const DEPOSIT = words("deposit deposits down payment", "מקדמה מקדמות פיקדון");
const REPLY = words("not no haven't hasn't didn't yet answer answers answered reply replies replied respond responded unanswered waiting", "לא ענו ענה ענתה השיבו השיב הגיבו הגיב חזרו חזר ממתין ממתינה ממתינים ממתינות תשובה אליי אלי עוד");

const TAKEN: Record<Question, string[]> = {
  unanswered: [...STORES, ...REPLY],
  stale: [...STORES, ...words("not n't never haven't hasn't weren't wasn't recently verified checked read longest long ago oldest least", "לא אומת אומתו נבדק נבדקו נקרא נקראו לאחרונה מזמן זמן")],
  committed: words("commit committed commitment owe outstanding deposit deposits paid money spent total so far still", "התחייבתי התחייבות התחייבויות שילמתי חייב חייבת הוצאתי כסף יתרה מקדמות עד"),
  why: [...STORES, ...SELL, ...words("why opportunity opportunities rank ranked ranking score scored grade graded rated rating hot receive received got first top specific its", "למה מדוע הזדמנות הזדמנויות דירוג דורג דורגה מדורג מדורגת ציון חמה קיבל קיבלה ראשון ראשונה")],
  terms: [...STORES, ...CHANGE, ...TERMS, ...DEPOSIT, ...words("refund refunds cancel cancellation cancellations", "החזר החזרים ביטול ביטולים")],
  prices: [...STORES, ...GOODS, ...CHANGE, ...words("price prices drop drops dropped fall falls fell down rise rises rose raise raised raises up go goes gone went moved increase increased decrease decreased lower lowered reduce reduced cheaper dearer significant significantly big large major", "מחיר מחירים ירד ירדה ירדו ירידה ירידות ירידת עלה עלתה עלו עלייה עליה עליות עליית זז זזו הוזל הוזלו הוזלה התייקר התייקרו התייקרה העלה העלו הוריד הורידו משמעותי משמעותית משמעותיים גדול גדולה גדולים")],
  changed: [...CHANGE, ...words("new", "חדש")],
  budget: [...SELL, ...words("budget spend money total sum up", "תקציב כסף סכום אוכל לי")],
  system: [...NOW, ...words("everything all system bot monitoring status work works working run runs running ok okay healthy fine", "הכול הכל מערכת בוט ניטור מצב עובד עובדת תקין תקינה בסדר")],
  risks: [...STORES, ...NOW, ...words("risk risks sign signs warning warnings suspicious dangerous need needs review check", "סיכון סיכונים סימן סימני אזהרה אזהרות חשוד חשודה חשודות מסוכן מסוכנת דורש דורשים דורשות בדיקה")],
  landed: [...STORES, ...GOODS, ...PRICE, ...SELL, ...NOW, ...words("landed total complete full final sum all-in all including include includes included tax taxes vat customs duty shipping delivered delivery door home", "סופי סופית כולל כוללת מלא מלאה סך משלוח מס מיסים מע\"מ מעמ מכס עד בית דלת")],
  deposit: [...STORES, ...DEPOSIT, ...words("low lowest smallest minimum require requires required requiring need needs ask asks take takes", "דורש דורשת דורשים דורשות נדרש נדרשת מבקש מבקשת מבקשים מבקשות נמוך נמוכה מינימלית קטנה")],
  official: [...GOODS, ...words("official officially price prices cost costs msrp rrp bandai", "רשמי רשמית רשמיים מחיר מחירים בנדאי קבעה עולה")],
  allocation: [...STORES, ...GOODS, ...SELL, ...NOW, ...words("allocation allocations allocate request requests requesting reserve contact contacts contacting about upcoming manually pre-order pre-orders preorder preorders", "הקצאה הקצאות להקצות לבקש בקשה בקשות לשריין לפנות פנייה לגבי קרוב קרובה קרובות כדאי ידנית הזמנה הזמנות מוקדמת מוקדמות")],
  distributors: [...STORES, ...words("distributor distributors distribution wholesale wholesaler wholesalers contact contacts contacting", "מפיץ מפיצה מפיצים מפיצות סיטונאי סיטונאים סיטונאית סיטונאות לפנות פנייה כדאי")],
  closing: [...words("now currently close closes closing deadline deadlines end ends ending last day chance about soon next nearest pre-order pre-orders preorder preorders order orders offers", "עכשיו כרגע נסגר נסגרת נסגרים נסגרות להיסגר סגירה מועד אחרון עומד עומדת עומדים עומדות להסתיים בקרוב הזמנה הזמנות מוקדמת מוקדמות הצעות")],
  hot: [...GOODS, ...SELL, ...NOW, ...words("hot best worth opportunity opportunities", "חם חמה חמות הזדמנות הזדמנויות כדאי טוב טובה")],
  cheapest: [...STORES, ...GOODS, ...PRICE, ...SELL, ...NOW],
  offers: [...STORES, ...GOODS, ...SELL, ...NOW],
  israel: [...STORES, ...NOW, ...words("confirm confirms confirmed", "מאשר מאשרת מאשרים מאשרות")],
  paypal: [...STORES, ...NOW],
  new: [...words("new found discovered today", "חדש חדשה חדשים חדשות התגלה התגלו נמצא נמצאו היום נתגלה")],
  release: [...GOODS, ...words("release releases released releasing launch launches launched launching come comes coming out date dates", "יוצא יוצאת יוצאים יצא יצאה יצאו שיצא השקה יציאה תאריך תאריכי")],
};
/** Words of a condition, when that condition was read. */
export const CONDITION = {
  ships: words("ship ships shipping shipped deliver delivers delivery delivering israel able confirm confirms", "שולח שולחת שולחים שולחות לשלוח משלוח משלוחים מגיע מגיעה מגיעים מגיעות ישראל ארץ"),
  shipsCost: words("cost costs price fee", "עלות מחיר עולה דמי"),
  paypal: words("paypal accept accepts accepted accepting take takes taking support supports pay paying payment payments use using goods services g s", "פייפאל פיי פל מקבל מקבלת מקבלים מקבלות לשלם תשלום משלמים"),
  stocked: words("stock", "מלאי"),
  preorder: words("pre-order pre-orders preorder preorders", "הזמנה הזמנות מוקדמת מוקדמות"),
  trust: words("reliable reliably trust trusted trustworthy credible credibility reputable verified confirmed official", "אמין אמינה אמינים אמינות מאומת מאומתת מאומתים מאומתות רשמי רשמית רשמיים רשמיות"),
  /** Not taken into account, and the answer stays true without them. It says so. */
  aside: words("quickly quick fast only just maybe really exactly approximately roughly", "מהר רק אולי באמת בדיוק בערך"),
};

const holds = (list: ReadonlySet<string>, word: string): boolean => {
  const w = word.toLowerCase().replace(/'s$/, "");
  // Hebrew joins small words to the next one.
  return list.has(w) || (/^[א-ת]/.test(w) && [1, 2, 3].some((n) => /^[והבלמשכ]+$/.test(w.slice(0, n)) && w.length > n + 1 && list.has(w.slice(n))));
};
export const isAside = (word: string): boolean => holds(new Set(CONDITION.aside), word);
/** Whether the answer to this question takes a word into account. */
export function taker(question: Question, conditions: (keyof typeof CONDITION)[]): (word: string) => boolean {
  const list = new Set([...PLAIN, ...TAKEN[question], ...conditions.flatMap((c) => CONDITION[c])]);
  return (word) => holds(list, word);
}
