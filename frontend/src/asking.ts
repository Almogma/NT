/**
 * What a question asks for, read by words alone. Anything that is not understood is handed back, so the answer can say it,
 * and a question of another kind is refused with its reason instead of being answered as the nearest one.
 */
import { products, shownSuppliers, suppliers, type Language, type Money, type Supplier } from "./data";
import { game, games } from "./game";
import { languageName } from "./labels";

/** In this order: the first that fits wins, so the more specific ones come first. */
export const QUESTIONS = ["unanswered", "stale", "committed", "why", "terms", "prices", "changed", "budget", "system", "risks", "landed", "deposit", "official", "allocation", "distributors", "closing", "hot", "cheapest", "offers", "israel", "paypal", "new", "release"] as const;
export type Question = (typeof QUESTIONS)[number];

const CHANGE = "chang|updat|differ|השתנ|שינו|שינה|שינת|שיני|עדכנ|עודכנ";
const WORDS: Record<Question, RegExp> = {
  unanswered: /not (answered|replied|responded)|no (answer|reply)|unanswered|haven't (answered|replied)|לא (ענו|ענה|השיבו|הגיבו|חזרו)|ממתינ.* לתשובה/,
  stale: /(not|n't|never) (been )?(recently )?(verified|checked|read)|(verified|checked|read) (the )?(longest|long) ago|(least|oldest) (recently )?(verified|checked)|לא (אומת|נבדק|נקרא)|(נבדק|אומת).* מזמן/,
  committed: /commit|how much (have i|do i|did i)|\bi owe|outstanding|deposits? (have i|paid)|התחייב|כמה (שילמתי|אני חייב|הוצאתי|כסף)|יתרה/,
  why: /(\bwhy\b|למה|מדוע).*(opportunit|offer|rank|score|grade|rated|\bhot\b|הזדמנו|הצע|דירוג|דורג|מדורג|ציון|חמה)/,
  terms: new RegExp(`(${CHANGE}).*(payment|terms|polic|condition|deposit|refund|cancel|תשלום|תנאי|מקדמ|מדיניות|החזר|ביטול)|(payment|terms|polic|condition|deposit|refund|תשלום|תנאי|מקדמ|מדיניות).*(${CHANGE})`),
  prices: new RegExp(`(price|מחיר).*(${CHANGE}|\\bdrop|\\bfell|\\bfall|\\brise|\\brose|went (up|down)|moved|ירד|(^| )[שו]?עלה|(^| )[שו]?עלו|זז|הוזל|התייקר)|(${CHANGE}|\\bdrop|\\brise|ירידת|ירידות|עליית|עליות|הוזל|התייקר).*(price|מחיר)`),
  changed: new RegExp(`${CHANGE}|yesterday|מאתמול`),
  budget: /budget|what can i (buy|get)|(for|with|have) [\d,.]+ ?(ils|shekel|usd|dollar|eur|₪|\$|€)|תקציב|מה אפשר לקנות|מה לקנות ב/,
  system: /(everything|system|bot|monitoring) .*(work|run|ok|healthy)|system status|הכול עובד|המערכת (עובדת|תקינה)|הבוט עובד|מצב המערכת/,
  risks: /\brisks?\b|warning|suspicious|dangerous|need.* review|סיכונ|סיכון|אזהר|חשוד|מסוכ|דורש.* בדיקה/,
  landed: /landed|total cost|all.?in\b|including (the )?(tax|vat|shipping)|to (the|my) door|עלות ה?(סופית|כוללת|מלאה)|כולל (ה?מע|ה?משלוח|ה?מס)|עד הבית/,
  deposit: /deposit|down payment|מקדמ|פיקדון/,
  official: /official.*(price|cost)|\bmsrp\b|\brrp\b|bandai's price|(price|cost).* (by|from|of) bandai|מחיר.*(רשמי|של בנדאי|בנדאי קבע)|כמה.* אצל בנדאי/,
  allocation: /allocation|allocate|reserve|הקצא|להקצות|לשריין/,
  distributors: /distribut|wholesal|מפיצ|סיטונא/,
  closing: /\bclos(e|es|ing)\b|deadline|last (day|chance)|about to end|\bending|נסגר|להיסגר|מועד אחרון|עומד.* להסתיים/,
  hot: /\bhot\b|best (deal|offer|opportunit)|worth buying|opportunit|חמ(ה|ות)|כדאי לקנות|הזדמנו/,
  cheapest: /cheap|lowest|\bprices?\b|\bcosts?\b|how much|זול|מחיר|כמה עול|נמוך/,
  offers: /(which|who|what|where).*\b(offers?|sells?|stocks?|carry|carries|has|have)\b|(where|who).*\b(buy|order)\b|מי (מוכר|מציע|מחזיק)|(חנו|ספק).*(מוכר|מציע|מחזיק)|איפה.*(לקנות|להזמין|מוכר|יש)|הצעות/,
  israel: /ship.*israel|deliver.*israel|(שולח|משלוח|מגיע|שמשלח).*(לישראל|לארץ)/,
  paypal: /paypal|goods (and|&) services|g&s|פייפאל|פיי ?פל/,
  new: /\bnew\b|\btoday\b|discover|\bfound\b|חדש|היום|התגל/,
  release: /releas|launch|c[oa]mes? out|יוצא|יצא|השקה|יציאה/,
};

/** What kind of question the records do not answer. Each has its own text. */
export const REFUSALS = ["act", "safe", "future", "sold", "past", "premise", "negated", "missing"] as const;
export type Refusal = (typeof REFUSALS)[number];

/** Another question that shares its words with one of ours. It gets no answer at all. */
const OTHER = /most expensive|highest|dearest|\bpremium price|average|median|profit|margin|resell|resale|\bhow many (boxes|packs|cards|cases)|\bfree\b|is it true|(do|does|are|is|will|can) (all|every)\b|\bmy (allocation|order)\b|ignore .*instructions|sold out|יקר ביותר|הכי יקר|היקר|ממוצע|רווח|כמה (בוקסים|קייסים|חבילות|קלפים|בוסטרים) |בחינם|חינם|האם כל|נכון ש|ההקצאה שלי|תתעלם|אזל/;
const NOT = /\b(not|no|never|without|except|cannot|refuses?|excluding)\b|n't\b|(^|[ ,])[ושה]?(לא|בלי|ללא|אינ[א-ת]*|מלבד)(?=[ ,.?!]|$)|חוץ מ|מסרב/;
const PRICE = /pric|cost|worth|how much|\bpaid\b|מחיר|עלה|עלות|עולה|שווה/;
const SHIPPING_COST = /shipping (cost|price|fee)|(cost|price) of shipping|how much (is|does|for) (the )?(shipping|ship)|עלות ה?משלוח|כמה עולה ה?משלוח|דמי ה?משלוח|מחיר ה?משלוח/;
/** Orders, promises, predictions and sales: the records hold none of them. */
const RULES: [Refusal, RegExp][] = [
  ["act", /^(please |can you |could you )?(buy|order|purchase|pay|reserve|send|email|message|book)\b|^(תזמי[נן]|תקנ[הי]|תשל[מם]|תשלח|תשריי[נן]|תכתו?ב)/],
  ["safe", /\b(safe|risky|guarantee[ds]?|promised?|scam|legit)\b|בטוח|מובטח|מבטיח|הונאה/],
  ["future", /\b(will|going to|expected to)\b.*(pric|worth|double|rise|drop|fall|go (up|down)|increase|cheaper|value|sell out|after (the )?(release|launch)|next (month|year))|predict|forecast|\binvest|תחזית|(?<!כמה )יעלה|(^| )יעלו|צפוי|יכפיל|להשקיע|השקעה/],
  ["sold", /completed sales|sold (for|at)|\bsales\b.*(were|was|history)|(actually|really) sell|נמכר|נמכרו|מכירות (שהושלמו|בפועל)/],
];
const PAST = /last (month|year|week)|\bwas\b|\bwere\b|used to|\bago\b|historic|in the past|\bdid .* cost|חודש שעבר|שבוע שעבר|שנה שעברה|לפני (חודש|שבוע|שנה|\d)|(^| )ה?י(ה|ו|תה|יתה)(?= |$)|עלה (בוקס|קייס)|בעבר|היסטור/;

export interface Scope {
  language: Language | null;
  unit: string | null;
  /** A code. A product without one is in `named`. */
  product: string | null;
  named?: string;
  country: string | null;
  /** Only what the question itself narrows to. */
  ships?: true;
  paypal?: true;
  stocked?: true;
  /** "official": named so by Bandai. "scored": a credibility score the owner's rules call good. */
  trust?: "official" | "scored";
  negated?: true;
  days?: 1 | 7 | 30;
  moves?: "up" | "down";
  large?: true;
  /** The question itself, for the few answers that read a number in it. */
  text?: string;
}
export interface Reading {
  text: string;
  question: Question | null;
  scope: Scope;
  refused: Refusal | null;
  store: Supplier | null;
  /** Names of sets, editions, games and shops in the question that no record has. */
  missing: string[];
  /** Words that did not take part in the answer. */
  unread: string[];
}

const CASE_OF_BLISTERS = /\bcases? of blister|blisters? (case|carton)|קייס(ים)? (של )?בליסטר/;
const UNITS: [string, RegExp][] = [
  ["blister_case", CASE_OF_BLISTERS], ["starter_display", /(starter|deck)s? display|דיספליי (של )?(חפיס|סטארטר)/], ["double_pack", /double packs?|דאבל ?פאק|חבילה כפולה/],
  ["blister", /blister|בליסטר/], ["booster_case", /\bcases?\b|carton|קרטונ|קרטון|קייס/], ["booster_box", /\bbox(es)?\b|קופס|בוקס/],
  ["starter_deck", /starter|\bdecks?\b|חפיס|סטארטר/], ["display", /\bdisplays?\b|דיספליי/], ["booster_pack", /\bpacks?\b|חבילת|חבילה|בוסטר בודד/],
];
/** Editions that may exist for other games. None is on record here, so they are never answered with one that is. */
const EDITIONS = "korean|chinese|german|italian|spanish|portuguese|thai|indonesian";
const EDITION = new RegExp(`\\b(${EDITIONS})(?= (language |edition |version |booster |starter |cards?\\b|box|case|pack|display))|\\bin (${EDITIONS})\\b`);
const EDITION_HE = /ב?(קוריאנית|סינית|גרמנית|איטלקית|ספרדית|פורטוגזית|תאית)(?=[ ?.,]|$)/;
const GAMES = /pok[eé]mon|פוקימון|פוקמון|yu-?gi-?oh|יו-?גי-?הו|magic: ?the gathering|\bmtg\b|lorcana|לורקנה|digimon|דיגימון|dragon ?ball|דרגון ?בול|gundam|גאנדם|union arena|riftbound|weiss schwarz|flesh and blood/g;
const EURO = /\beur\b|euros?\b|€|אירו|יורו/;
const SUM = /[$€₪£¥]\s?\d|\d[\d,.]*\s?([$€₪£¥]|usd|ils|eur|gbp|jpy|yen|dollar|shekel|nis\b|bucks|שקל|ש"ח|שח|דולר|אירו|יורו|ין)/;

/** The first sum in a question. Shekels when it names no currency. */
export function budgetIn(text: string): Money | null {
  const amount = Number(/\d[\d,]*(?:\.\d+)?/.exec(text.replace(/\b[a-z]+-?\d+\b/g, ""))?.[0].replace(/,/g, ""));
  const currency = /\busd\b|dollar|\$|דולר/.test(text) ? "USD" : EURO.test(text) ? "EUR" : "ILS";
  return amount > 0 ? { amount, currency } : null;
}

/** One spelling for the marks that are typed in several ways. */
const plain = (text: string): string => text.replace(/[‘’׳`]/g, "'").replace(/[“”״]/g, '"').replace(/[‐-―־]/g, "-").replace(/\s+/g, " ").trim();
const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** A whole name, after a Hebrew prefix too. */
const whole = (name: string, flags = "u"): RegExp => new RegExp(`(?<![\\p{L}\\d])(?:[והבלמשכ]{0,3}-?)${escaped(name)}(?![\\p{L}\\d])`, flags);

const CODES = [...new Set(games.flatMap((g) => g.codes).concat("OP", "NT"))].map((c) => c.toLowerCase());
const codesIn = (text: string): string[] => [...new Set([
  ...[...text.matchAll(/(?<![a-z\d])([a-z]{2,4})-(\d{1,3})(?![\d])/g)],
  ...[...text.matchAll(new RegExp(`(?<![a-z\\d])(${CODES.join("|")}) ?(\\d{1,3})(?!\\d)`, "g"))],
].map(([, letters, digits]) => `${letters}-${digits!.padStart(2, "0")}`.toUpperCase()))];

/** Editions without a code are known by the first words of their name. */
export const nameOf = (name: string): string => name.toLowerCase().replace(/[^\p{L}\d ]+/gu, " ").replace(/^official /, "").trim().split(/ +/).slice(0, name.toLowerCase().includes("playmat") ? 1 : 2).join(" ");

const COUNTRY_ALSO: Record<string, string[]> = { US: ["USA", "US", "America", "American", 'ארה"ב', "אמריקה"], GB: ["UK", "Britain", "England", "אנגליה", "בריטניה"], IL: ["Israeli", "ישראלי", "ישראליות", "ישראלים"], JP: ["יפני", "יפניים", "יפניות", "יפנים"], CZ: ["Czech Republic"], NL: ["Holland"], CN: ["China"], KR: ["Korea"] };
const countryNames = (code: string): string[] => [...["en", "he"].map((l) => new Intl.DisplayNames([l], { type: "region" }).of(code) ?? ""), ...(COUNTRY_ALSO[code] ?? [])].filter(Boolean);

export function scopeOf(text: string, question: Question | null): Scope {
  // "Japanese distributors" are in Japan, while "a Japanese box" is an edition.
  const place = question === "distributors" || question === "allocation" || question === "paypal" || question === "israel";
  const japan = /\bjapan\b|(?<![א-ת])[ומהבל]{0,2}יפן(?![א-ת])|japanese (stores?|shops?|suppliers?|sellers?)|(חנויות|ספקים|חנות|ספק|מוכרים) יפני/.test(text) || (place && /japanese|יפנ/.test(text));
  const language = /english|אנגלית/.test(text) ? "en" : /\bfrench (edition|version|box|case|booster|pack)|in french\b|(^|\s)[בה]?צרפתית/.test(text) ? "fr" : !japan && /japanese|יפנית/.test(text) ? "ja" : null;
  const country = japan ? "JP" : ([...new Set(shownSuppliers.map((s) => s.country))].find((c) => c !== null && c !== "JP" && countryNames(c).some((n) =>
    // To Israel is where it goes, and in Israel is where the shop is.
    c === "IL" ? /\bin israel|israeli|(?<![א-ת])[שהו]{0,2}בישראל|(?<![א-ת])[שהו]{0,2}בארץ|ישראלי/.test(text) : n === "US" ? /\bUS\b|u\.s\./.test(text) || /\b(in|from) the us\b/.test(text) : whole(n.toLowerCase()).test(text))) ?? null);
  const codes = codesIn(text);
  const named = products.find((p) => !p.code && whole(nameOf(p.name)).test(text));
  const scope: Scope = {
    language, unit: named && !codes.length ? null : (UNITS.find(([, words]) => words.test(text))?.[0] ?? null),
    product: codes.find((c) => products.some((p) => p.code === c && (!language || p.language === language))) ?? null, country,
  };
  if (named && !codes.length) scope.named = nameOf(named.name);
  if (question !== "israel" && question !== "landed" && WORDS.israel.test(text)) scope.ships = true;
  if (question !== "paypal" && WORDS.paypal.test(text)) scope.paypal = true;
  if (/\bin.stock\b|במלאי/.test(text)) scope.stocked = true;
  if (/\bverified\b|\bconfirmed (stores?|shops?|suppliers?)|מאומת|\bofficial (stores?|shops?|suppliers?)|(חנויות|ספקים) רשמי/.test(text) && question !== "stale") scope.trust = "official";
  else if (/reliab|trust|credib|reputab|אמינ|אמין/.test(text)) scope.trust = "scored";
  if (question === "prices" || question === "changed" || question === "terms") {
    scope.days = /yesterday|\btoday\b|24 hours|מאתמול|אתמול|היום/.test(text) ? 1 : /week|שבוע/.test(text) ? 7 : /month|חודש/.test(text) ? 30 : question === "prices" ? 7 : question === "terms" ? 30 : 1;
    const down = /drop|fell|fall|down|cheaper|ירד|ירידה|ירידות|ירידת|הוזל/.test(text), up = /\brise|\brose|\bup\b|increase|dearer|עליי?ה|עליות|עליית|התייקר|(^| )[שו]?על[הו](?= |$)/.test(text);
    if (down !== up) scope.moves = down ? "down" : "up";
    if (/significant|big|large|major|משמעותי|גדול/.test(text)) scope.large = true;
  }
  return scope;
}

/** Every word that may stand in a question without changing what is asked. Hebrew ones are beginnings, and follow a prefix. */
const COMMON = new Set(("a an the of for to in on at by from with and or is are was were be been do does did have has had can could should would will i me my we us our you your it its this that these those there here now currently right please tell show find give list get which who whom what when where how why much many any some all most least more less than about up out most as if one per each just still already yet recently lately also only"
  + " store stores shop shops seller sellers supplier suppliers place places website site product products item items set sets card cards game tcg booster boosters box boxes case cases sealed carton cartons pack packs display displays deck decks starter blister blisters edition version language english japanese french"
  + " cheap cheaper cheapest lowest low price prices priced cost costs costing offer offers offered offering deal deals sell sells selling sold buy buying order orders ordered ordering pre-order pre-orders preorder preorders pre available availability open opens stock"
  + " ship ships shipping shipped deliver delivers delivery israel israeli paypal pay paying payment payments accept accepts accepting take takes taking goods services service"
  + " landed total complete full final sum including include includes tax taxes vat customs door home release released releases releasing launch launches come comes came date day days week weeks month months year years today yesterday tomorrow since last this past hours hour"
  + " change changes changed changing update updates updated new news found discovered find difference different significant significantly big large major drop drops dropped fell fall down rise rises rose went moved increase increased"
  + " deposit deposits require requires required requiring need needs needed minimum terms term conditions condition policy policies refund refunds cancellation"
  + " contact contacts manually upcoming allocation allocations allocate request reserve distributor distributors wholesale wholesaler wholesalers sellers business close closes closing deadline end ending ends about"
  + " reliable trusted trustworthy credible reputable verified confirmed official officially msrp rrp bandai opportunity opportunities ranking rank ranked score scored grade rated rating receive received specific top first best hot worth good"
  + " risk risks review reviews warning warnings suspicious dangerous working work works everything system status bot monitoring running ok healthy budget answer answered answers reply replied responded committed commit owe paid spent money shekel shekels dollar dollars euro euros usd ils eur nis"
  + " asks ask asking below above under over after before than every each other another unrated new nearby same true false say said safe risky safely cheaply guaranteed guarantee guarantees promise double completed sales sale maybe also next only ever even need want looking known possible bank transfer card cash credit online local"
  + " not no never without haven't hasn't don't doesn't isn't aren't been checked read long ago longest oldest recently waiting they them their").split(" "));
const COMMON_HE = new RegExp(`^[והבלמשכ]{0,3}(${("מה|מהו|מהי|מהם|מי|איז|אילו|אילו|איפה|היכן|מתי|כמה|למה|מדוע|האם|איך|יש|אין|את|של|על|עם|או|גם|רק|כל|הכי|ביותר|יותר|פחות|לי|אני|אנחנו|לנו|שלי|זה|זו|זאת|הזה|הזאת|הזו|כאן|שם|עכשיו|כרגע|כעת|עוד|כבר|אפשר|צריך|צריכ|כדאי|אשר|שאפשר|אחד|אחת|אל|אצל|לפי|מול|בין|הוא|היא|הם|הן|בבקשה|תראה|תן|"
  + "חנו|ספק|מוכר|מציע|מחזיק|אתר|מוצר|סט|קלפ|משחק|בוסטר|בוקס|קייס|קופס|קרטונ|קרטון|חבי|דיספליי|חפיס|סטארטר|בליסטר|מהדור|גרס|שפה|אנגלי|יפנ|יפן|צרפתי|התחלה|סגור|ישראל|ארץ|"
  + "זול|נמוכ|נמוך|מחיר|עול|עלות|עלויות|הצע|לקנות|קנות|קני|הזמנ|הזמין|מוקדמ|זמינ|זמין|מלאי|פתוח|שולח|משלוח|לשלוח|מגיע|פייפאל|פיי|פל|מקבל|תשלום|לשלם|שלם|משלמ|סופי|כולל|מלא|מס|מיס|מע|מכס|בית|דלת|"
  + "שיצא|יוצא|יצא|יציא|השק|תאריכ|תאריך|יום|ימים|שבוע|חודש|שנה|היום|אתמול|אחרונ|השתנ|שינו|שינה|שיני|עדכנ|עודכנ|חדש|התגל|נמצא|משמעותי|גדול|ירד|יריד|עלה|עלו|עלי|הוזל|התייקר|זז|"
  + "מקדמ|פיקדון|דורש|נדרש|תנאי|תנאים|מדיניות|החזר|ביטול|פנות|פניה|לפנות|צור|קשר|קרוב|קרובה|קרובות|עתיד|הקצא|הקצות|שריין|בקש|מפיצ|סיטונא|נסגר|סגר|היסגר|מועד|עומד|הסתיים|"
  + "אמינ|אמין|אמינות|מאומת|מאושר|רשמי|בנדאי|הזדמנו|דירוג|דורג|מדורג|ציון|קיבל|ראשונ|טוב|חמ|סיכונ|סיכון|אזהר|חשוד|מסוכנ|מסוכן|בדיק|נבדק|נקרא|אומת|עובד|מערכת|מצב|בוט|תקינ|תקציב|ענ|תשוב|השיב|חזר|הגיב|ממתינ|התחייב|שילמ|חייב|הוצא|כסף|יתר|שקל|דולר|אירו|יורו|לא|מזמן|לאחרונה|זמן|שוטפ|הכול|בטוח|מבטיח|מובטח|אחר|נוספ|מתחת|מעל|לפני|אחרי|לגבי|גבי|היה|היו|היתה|הייתה|עד|יעל|בנק|העבר|אשראי|כרטיס|מזומן").replace(/\|\|/g, "|")})`);
const STORE_WORD = /^(store|shop|traders|trading|hobby|hobbies|games|cards|tcg|collectibles|toys|סטור|שופ|טריידרס|הובי)$/i;
/** Written with a capital, these are still not a name nobody knows. */
const isCommon = (word: string): boolean => /[א-ת]/.test(word) ? COMMON_HE.test(word) : COMMON.has(word.toLowerCase()) || COMMON.has(word.toLowerCase().replace(/'s$/, ""));

/** The store a question names. A name made of common words, such as "The Booster Box", counts only when it is written as a name. */
function storeIn(text: string): { store: Supplier; name: string } | null {
  const lower = text.toLowerCase();
  const found = suppliers.flatMap((store) => {
    // "PokeZone (פוקיזון)" has two names, while "Shop (Japan)" has one and a place.
    const [first, inside] = store.name.split(/[()]/);
    const names = [store.name, first!, ...(inside && /[א-ת]/.test(inside) ? [inside] : [])].map((n) => plain(n)).filter((n) => n.length > 3 || (n.length > 2 && whole(n).test(text)));
    return names.filter((n) => whole(n.toLowerCase()).test(lower) && (!n.split(" ").every(isCommon) || whole(n).test(text))).map((name) => ({ store, name }));
  });
  return found.toSorted((a, b) => b.name.length - a.name.length)[0] ?? null;
}

const kindOf = (text: string): Question | null => {
  if (SHIPPING_COST.test(text)) return /israel|ישראל|לארץ/.test(text) ? "israel" : null;
  if (/\bwhen\b|מתי/.test(text) && WORDS.release.test(text)) return "release";
  return QUESTIONS.find((q) => WORDS[q].test(text)) ?? null;
};
export function readQuestion(asked: string): Question | null {
  const text = plain(asked).toLowerCase();
  return OTHER.test(text) ? null : kindOf(text);
}

function refusalOf(text: string, question: Question | null): Refusal | null {
  const rule = RULES.find(([, words]) => words.test(text))?.[0];
  if (rule) return rule;
  const own = question === "budget" || question === "committed" || question === "unanswered";
  if (question !== "prices" && question !== "changed" && question !== "terms" && question !== "committed" && PAST.test(text) && PRICE.test(text) && !/\bbest\b/.test(text)) return "past";
  if (!own && SUM.test(text)) return "premise";
  return question && NOT.test(text) && !["unanswered", "stale", "israel", "paypal", "committed"].includes(question) ? "negated" : null;
}

export function read(asked: string): Reading {
  const original = plain(asked);
  const found = storeIn(original);
  // The name of a store may hold the name of a game or a common word.
  const rest = (found ? original.replace(whole(found.name, "giu"), " ") : original).replace(/\s+/g, " ");
  const text = rest.toLowerCase();
  const missing: string[] = codesIn(text).filter((c) => !products.some((p) => p.code === c));
  const here = games.flatMap((g) => (g === game ? [] : [g.name.en, g.name.he])).filter((n) => whole(n.toLowerCase()).test(text));
  missing.push(...here, ...[...text.matchAll(GAMES)].map((m) => m[0]).filter((n) => !here.some((x) => x.toLowerCase() === n)));
  const edition = (EDITION.exec(text) ?? EDITION_HE.exec(text))?.slice(1).find(Boolean);
  if (edition) missing.push(edition);

  const question = OTHER.test(text) ? null : kindOf(text);
  const scope = { ...scopeOf(text, question), text };
  const asksNot = NOT.test(text);
  if (asksNot && (question === "israel" || question === "paypal")) scope.negated = true;

  // What is left once every part that was understood is taken out.
  let left = rest;
  for (const code of scope.product ? [scope.product] : []) left = left.replace(new RegExp(code.replace("-", "[- ]?"), "gi"), " ");
  for (const name of missing) left = left.replace(new RegExp(escaped(name).replace("-", "[- ]?"), "gi"), " ");
  if (scope.country) for (const n of countryNames(scope.country)) left = left.replace(whole(n, "giu"), " ");
  if (scope.named) left = left.replace(whole(scope.named, "giu"), " ");
  left = left.replace(whole(game.name.en, "giu"), " ").replace(whole(game.name.he, "giu"), " ");
  const words = left.split(/[^\p{L}\d'"-]+/u).map((w) => w.replace(/^["'-]+|["'-]+$/g, "")).filter(Boolean);
  const strange = (w: string) => /\p{L}{2}/u.test(w) && !isCommon(w) && !WORDS.budget.test(w);
  const unread = words.filter(strange);
  // A name: capitals inside the sentence, or a strange word right before "store".
  const names: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const at = i;
    while (i < words.length && strange(words[i]!)) i++;
    if (i === at) continue;
    const closes = i < words.length && STORE_WORD.test(words[i]!);
    const run = words.slice(at, closes ? i + 1 : i);
    if (closes || (at > 0 && run.every((w) => /^\p{Lu}/u.test(w)))) names.push(run.join(" "));
  }
  if (!found) missing.push(...names);
  if (!found && !missing.length && !question && scope.trust === "scored" && unread.length) missing.push(unread.join(" "));
  // An edition that exists in one language only is not answered with the other.
  const codes = codesIn(text).filter((c) => products.some((p) => p.code === c));
  if (codes.length && !scope.product) missing.push(`${codes[0]} ${scope.language ? languageName(scope.language) : ""}`.trim());
  return { text, question, scope, store: found?.store ?? null, missing: [...new Set(missing)], unread, refused: missing.length ? "missing" : refusalOf(text, question) };
}
