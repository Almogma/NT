/**
 * What a question asks for, read by words alone. Anything that is not understood is handed back, so the answer can say it,
 * and a question of another kind is refused with its reason instead of being answered as the nearest one.
 */
import { products, shownSuppliers, suppliers, type Language, type Money, type Supplier } from "./data";
import { game, games } from "./game";
import { countryName, languageName } from "./labels";
import { type CONDITION, isAside, taker } from "./vocabulary";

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
  prices: new RegExp(`(price|מחיר).*(${CHANGE}|\\bdrop|\\bfell|\\bfall|\\brise|\\brose|\\braise|\\blower(ed)?\\b|\\b(go|goes|gone|went) (up|down)|moved|ירד|(^| )[שו]?עלה|(^| )[שו]?עלו|זז|הוזל|התייקר)|(${CHANGE}|\\bdrop|\\brise|\\braised?\\b|\\blowered|\\b(went|gone) (up|down)|(^| )ירד|(^| )[שו]?עלה ב|העלו|הורידו|ירידת|ירידות|עליית|עליות|הוזל|התייקר).*(price|מחיר)`),
  changed: new RegExp(`${CHANGE}|yesterday|מאתמול`),
  budget: /budget|(what|how many [a-z]+) can i (buy|get)|(for|with|have) [$€₪£¥]?[\d,.]+ ?(ils|nis|shekel|usd|dollar|bucks|eur|gbp|pound|jpy|yen|₪|\$|€|£|¥)|תקציב|מה אפשר לקנות|מה לקנות ב/,
  system: /(everything|system|bot|monitoring) .*(work|run|ok|healthy)|system status|הכול עובד|המערכת (עובדת|תקינה)|הבוט עובד|מצב המערכת/,
  risks: /\brisks?\b|warning|suspicious|dangerous|need.* review|סיכונ|סיכון|אזהר|חשוד|מסוכ|דורש.* בדיקה/,
  landed: /landed|total cost|all.?in\b|including (the )?(tax|vat|shipping)|\bdoor\b|עלות ה?(סופית|כוללת|מלאה)|כולל (ה?מע|ה?משלוח|ה?מס)|עד הבית/,
  deposit: /deposit|down payment|מקדמ|פיקדון/,
  official: /official.*(price|cost)|\bmsrp\b|\brrp\b|bandai's price|(price|cost).* (by|from|of) bandai|מחיר.*(רשמי|של בנדאי|בנדאי קבע)|כמה.* אצל בנדאי/,
  allocation: /allocation|allocate|reserve|הקצא|להקצות|לשריין/,
  distributors: /distribut|wholesal|מפיצ|סיטונא/,
  closing: /\bclos(e|es|ing)\b|deadline|last (day|chance)|about to end|\bending|נסגר|להיסגר|מועד אחרון|עומד.* להסתיים/,
  hot: /\bhot\b|best (deal|offer|opportunit)|worth buying|opportunit|חמ(ה|ות)|כדאי לקנות|הזדמנו/,
  cheapest: /cheap|lowest|\bprices?\b|\bcosts?\b|how much|זול|מחיר|כמה עול|נמוך/,
  offers: /(which|who|what|where).*\b(offers?|sells?|stocks?|carry|carries|has|have)\b|(where|who).*\b(buy|order)\b|מי (מוכר|מציע|מחזיק)|(חנו|ספק).*(מוכר|מציע|מחזיק)|איפה.*(לקנות|להזמין|מוכר|יש)|הצעות/,
  israel: /\b(ship|deliver)[a-z]*( [^ ]+){0,4}? to israel\b|(שולח|משלוח|מגיע|לשלוח).*(לישראל|לארץ)/,
  paypal: /paypal|goods (and|&) services|g&s|פייפאל|פיי ?פל/,
  new: /\bnew\b|\btoday\b|discover|\bfound\b|חדש|היום|התגל/,
  release: /releas|launch|c[oa]mes? out|יוצא|יצא|השקה|יציאה/,
};

/** What kind of question the records do not answer. Each has its own text. */
export const REFUSALS = ["act", "safe", "future", "sold", "past", "premise", "negated", "missing", "one", "unread"] as const;
export type Refusal = (typeof REFUSALS)[number];

/** Another question that shares its words with one of ours. It gets no answer at all. */
const OTHER = /most expensive|highest|dearest|\bpremium price|average|median|profit|margin|resell|resale|\bhow many (boxes|packs|cards|cases)(?! can i (buy|get))|\bfree\b|is it true|(do|does|are|is|will|can) (all|every)\b|\bmy (allocation|order)\b|ignore .*instructions|sold out|יקר ביותר|הכי יקר|היקר|ממוצע|רווח|כמה (בוקסים|קייסים|חבילות|קלפים|בוסטרים) |בחינם|חינם|האם כל|נכון ש|ההקצאה שלי|תתעלם|אזל/;
const NOT = /\b(?:not|no|never|nor|neither|none|nobody|without|except|cannot|refuses? to|excluding|exclude|excludes|outside|other than|apart from|besides)\b|\b[a-z]+n't\b|(?<![א-ת])[ושה]{0,2}(?:לא|אין|בלי|ללא|אינ[א-ת]+|מלבד|למעט|חוץ מ|מחוץ ל|פרט ל|להוציא)(?![א-ת])|(?<![א-ת])[ושה]{0,2}(?:חוץ מ|מחוץ ל|פרט ל)-?|מסרב[א-ת]*/g;
const PRICE = /pric|cost|worth|how much|\bpaid\b|מחיר|עלה|עלות|עולה|שווה/;
const SHIPPING_COST = /(cheapest|lowest) (shipping|delivery)|shipping (cost|price|fee)|(cost|price) (of|for) shipping|how much (is|does|for) (the )?(shipping|ship)|עלות ה?משלוח|כמה עולה ה?משלוח|דמי ה?משלוח|מחיר ה?משלוח|משלוח (הכי )?זול/;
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
  ships?: boolean;
  paypal?: boolean;
  /** Everywhere but in `country`. */
  elsewhere?: true;
  stocked?: true;
  preorder?: true;
  /** How many of the unit. */
  count?: number;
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
  /** Words that the answer cannot take into account, and that may change its meaning. */
  unread: string[];
  /** Words that it leaves out and stays true without. */
  aside: string[];
}

const CASE_OF_BLISTERS = /\bcases? of blisters?( packs?)?|blisters? (case|carton)s?|קייס(ים)? (של )?בליסטר(ים)?/;
const UNITS: [string, RegExp][] = [
  ["blister_case", CASE_OF_BLISTERS], ["starter_display", /starters? (deck )?displays?|decks? displays?|דיספליי (של )?(חפיס|סטארטר)/], ["double_pack", /double packs?|דאבל ?פאק|חבילה כפולה/],
  ["blister", /blisters?( packs?)?|בליסטר/], ["booster_case", /\bcases?\b|carton|קרטונ|קרטון|קייס/], ["booster_box", /\bbox(es)?\b|קופס|בוקס/],
  ["starter_deck", /starter|\bdecks?\b|חפיס|סטארטר|(?<![א-ת])[והבלמשכ]{0,2}דק(ים)?(?![א-ת])/], ["display", /\bdisplays?\b|דיספליי/], ["booster_pack", /\bpacks?\b|חבילת|חבילה|חבילות|בוסטר בודד/],
];
/** Takes out every word that a match touches. */
const cut = (text: string, words: RegExp): string => {
  const at: [number, number][] = [...text.matchAll(new RegExp(words.source, "giu"))].map((m) => [m.index, m.index + m[0].length]);
  return text.replace(/[\p{L}\d'"]+/gu, (word, i: number) => (at.some(([from, to]) => i < to && i + word.length > from) ? " ".repeat(word.length) : word));
};
/** Each kind of package the question names. */
function unitsIn(text: string): string[] {
  const found: string[] = [];
  for (const [unit, words] of UNITS) if (words.test(text)) { found.push(unit); text = cut(text, words); }
  return found;
}
/** Editions that may exist for other games. None is on record here, so they are never answered with one that is. */
const EDITIONS = "korean|chinese|german|italian|spanish|portuguese|thai|indonesian";
const EDITION = new RegExp(`\\b(${EDITIONS})(?= (language |edition |version |booster |starter |cards?\\b|box|case|pack|display))|\\bin (${EDITIONS})\\b`);
const EDITION_HE = /ב?(קוריאנית|סינית|גרמנית|איטלקית|ספרדית|פורטוגזית|תאית)(?=[ ?.,]|$)/;
const GAMES = /pok[eé]mon|פוקימון|פוקמון|yu-?gi-?oh|יו-?גי-?הו|magic: ?the gathering|\bmtg\b|lorcana|לורקנה|digimon|דיגימון|dragon ?ball|דרגון ?בול|gundam|גאנדם|union arena|riftbound|weiss schwarz|flesh and blood/g;
const MONEY: [string, RegExp][] = [
  ["USD", /\$|\busd\b|\bdollars?\b|\bbucks\b|(?<![א-ת])[בל]?ה?דולר(ים)?(?![א-ת])/], ["EUR", /€|\beur\b|\beuros?\b|(?<![א-ת])[בל]?(אירו|יורו)(?![א-ת])/],
  ["GBP", /£|\bgbp\b|\bpounds?\b|ליש["']+ט|לירות שטרלינג|שטרלינג|פאונד/], ["JPY", /¥|\bjpy\b|\byen\b|(?<![א-ת])ין(?![א-ת])/],
  ["ILS", /₪|\bils\b|\bnis\b|\bshekels?\b|(?<![א-ת])[בל]?שקל(ים)?(?![א-ת])|ש"ח|(?<![א-ת])שח(?![א-ת])/],
];
const currenciesIn = (text: string): string[] => MONEY.filter(([, words]) => words.test(text)).map(([c]) => c);
const NUMBER = /(?<![\p{L}\d-])\d(?:[\d.,]*\d)?(?![\p{L}\d])/gu;
/** Null for a number that can be read in two ways. */
function amountIn(number: string): number | null {
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(number)) return Number(number.replace(/\./g, "").replace(",", "."));
  if (/^\d+,\d{1,2}$/.test(number)) return Number(number.replace(",", "."));
  return /^(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(number) ? Number(number.replace(/,/g, "")) : null;
}
/** Thousands in figures: "5k", "2 thousand", "3 אלף", "אלפיים". */
const figures = (text: string): string => text.replace(/\bbest (?=prices?\b)/gi, "lowest ").replace(/(מחיר) (?:הכי טוב|הטוב ביותר)(?![א-ת])/g, "$1 הכי נמוך")
  .replace(/(?<![א-ת])([והבלמשכ]{1,3})(?:-(?=[\p{L}\d])|(?=\d))/gu, "$1 ")
  .replace(/(?<![\p{L}\d-])(\d(?:[\d.,]*\d)?) ?(?:k(?![\p{L}\d])|thousand\b|grand\b|אלף(?![א-ת])|אלפים(?![א-ת]))/giu, (whole, n: string) => { const amount = amountIn(n); return amount === null ? whole : String(Math.round(amount * 1000)); })
  .replace(/\b(?:a|one) thousand\b/gi, "1000").replace(/(?<![א-ת])([בלוכ]{0,2})-?אלפיים(?![א-ת])/g, "$1 2000").replace(/(?<![א-ת])([בלוכ]{0,2})-?אלף(?![א-ת])/g, "$1 1000");

/** The one sum in a question. Shekels when it names no currency, and null when there is more than one. */
export function budgetIn(text: string): Money | null {
  const clean = figures(text).replace(new RegExp(`\\b(${CODES.join("|")})[- ]?\\d+\\b`, "gi"), " ");
  const [amounts, currencies] = [[...clean.matchAll(NUMBER)].map((m) => amountIn(m[0])), currenciesIn(clean.toLowerCase())];
  return amounts.length === 1 && amounts[0] && currencies.length < 2 ? { amount: amounts[0], currency: currencies[0] ?? "ILS" } : null;
}

/** One spelling for the marks that are typed in several ways. */
const plain = (text: string): string => text.replace(/[‘’׳`]/g, "'").replace(/[“”״]/g, '"').replace(/[‐-―־]/g, "-").replace(/\s+/g, " ")
  .replace(/\b(don|doesn|didn|won|wouldn|can|couldn|isn|aren|haven|hasn|wasn|weren|shouldn)t\b/gi, "$1't").trim();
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

const COUNTRY_ALSO: Record<string, string[]> = { US: ["USA", "America", "American", 'ארה"ב', "אמריקה"], GB: ["UK", "Britain", "England", "אנגליה", "בריטניה"], IL: ["Israeli", "ישראלי", "ישראליות", "ישראלים"], CZ: ["Czech Republic"], NL: ["Holland"], CN: ["China"], KR: ["Korea"], HK: ["Hong Kong", "הונג קונג"] };
const countryNames = (code: string): string[] => [...["en", "he"].map((l) => new Intl.DisplayNames([l], { type: "region" }).of(code) ?? ""), ...(COUNTRY_ALSO[code] ?? [])].filter(Boolean);
const STORE = "(?:stores?|shops?|suppliers?|sellers?|distributors?|wholesalers?)", STORE_HE = "(?:חנו[א-ת]+|ספק[א-ת]*|מוכר[א-ת]*|אתר[א-ת]*|מפיצ[א-ת]*|מפיץ)";
const JAPAN = new RegExp(`\\bjapan\\b|(?<![א-ת])[ומהבלש]{0,3}יפן(?![א-ת])|\\bjapanese (?:[a-z]+ )?${STORE}\\b|${STORE_HE} ה?יפנ(?:י|ים|יים|יות|ית)(?![א-ת])`);
/** Where a shop is. To Israel is where it goes, and in Israel is where the shop is. */
const PLACES: Record<string, RegExp> = {
  JP: JAPAN, IL: /\bin israel\b|\bisraeli\b|(?<![א-ת])[שהו]{0,2}ב(?:ישראל|ארץ)(?![א-ת])|(?<![א-ת])ה?ישראלי(?:ת|ם|ות|ים)?(?![א-ת])/,
  US: /\b(?:in|from|outside|excluding|except) the us\b|\bus (?:stores?|shops?|suppliers?|sellers?)\b|\bu\.s\.|\busa\b|\bamerican?\b|\bunited states\b|ארה"ב|ארצות הברית|אמריקה/,
};
const placeOf = (c: string): RegExp => PLACES[c] ?? new RegExp(countryNames(c).map((n) => whole(n.toLowerCase()).source).join("|"), "u");
const COUNTRIES = [...new Set(shownSuppliers.flatMap((s) => (s.country ? [s.country] : [])))];

/** Ships or takes PayPal, from the verb on, so that a "not" before the verb is seen. */
const SHIPS = /\b(?:confirm[a-z]* )?(?:ship|deliver)[a-z]*(?: [^ ]+){0,4}? to israel\b|(?:שולח|משלוח|מגיע|לשלוח)[א-ת]*(?: [^ ]+){0,4}? ל(?:ישראל|ארץ)(?![א-ת])/;
const PAYPAL = /(?:(?:\b(?:accept|tak|support|us|offer|pay)[a-z]*|(?:מקבל|תומכ|משלמ|לשלם)[א-ת]*)(?: [^ ]+){0,2}? )?[בהול]{0,2}(?:paypal|goods (?:and|&) services|g&s|פייפאל|פיי ?פל)/;
/** "English stores" may be a place or an edition, so it is neither. */
const ENGLISH = new RegExp(`\\benglish\\b(?! (?:[a-z]+ )?${STORE}\\b)|\\beng\\b|(?<!${STORE_HE} ה?)(?<![א-ת])[והבלמש]{0,3}אנגלי(?:ת|ים|ות)?(?![א-ת])`);
const JAPANESE = /\bjapanese\b|(?<![א-ת])[והבלמש]{0,3}יפני(?:ת|ים|ות)?(?![א-ת])/;
const FRENCH = /\bfrench (?:edition|version|box|case|booster|pack)[a-z]*|in french\b|(?<![א-ת])[בה]?צרפתית(?![א-ת])/;
/** Small words that may stand between "not" and what it is about. */
const BETWEEN = /^[ -]*(?:(?:currently|still|even|yet|able|to|in|from|the|located|based|for|it|of|be|any) )*$/;

interface Found { scope: Scope; /** The text without what was read. */ left: string; /** A "not" that no condition explains. */ negated: boolean; /** More than one of what an answer holds once. */ several: boolean; /** Places it would go to, other than Israel. */ away: string[] }
/** The conditions of a question, each with its own yes or no. */
export function conditions(text: string, question: Question | null): Found {
  let left = text, several = false, negated = false;
  // "Not answered" and "not checked" are what these two ask for.
  const own = question === "stale" || question === "unanswered" ? WORDS[question].exec(text) : null;
  const nots = [...text.matchAll(NOT)].map((m) => ({ at: m.index, end: m.index + m[0].length, word: m[0], used: false })).filter((n) => !own || n.at < own.index || n.at >= own.index + own[0].length);
  /** Whether the "not" right before this place is about it. */
  const denied = (at: number, words?: RegExp): boolean => {
    const not = nots.findLast((n) => n.end <= at + 1 && !n.used && BETWEEN.test(text.slice(n.end, at).replace(/^ /, "")) && (!words || words.test(n.word)));
    if (not) { not.used = true; left = left.slice(0, not.at) + " ".repeat(not.end - not.at) + left.slice(not.end); }
    return Boolean(not);
  };
  const VERB = /^(?:not|never|cannot|refuses? to|[a-z]+n't)$|לא|אינ|מסרב/, AWAY = /^(?:not|excluding|excludes?|except|outside|other than|apart from|besides|isn't|aren't)$|לא|אינ|מלבד|למעט|חוץ|פרט|להוציא/;

  const away: string[] = [];
  for (const c of COUNTRIES) if (c !== "IL") for (const n of countryNames(c)) {
    const to = new RegExp(/[א-ת]/.test(n) ? `(?:שולח|משלוח|מגיע|לשלוח)[א-ת]*(?: [^ ]+){0,3}? ל${escaped(n)}(?![א-ת])` : `\\bto (?:the )?${escaped(n.toLowerCase())}(?![a-z])`);
    if (to.test(text)) { away.push(countryName(c)); text = cut(text, to); left = cut(left, to); }
  }
  const ships = SHIPS.exec(text), pay = PAYPAL.exec(text);
  const noShips = ships ? denied(ships.index, VERB) : false, noPay = pay ? denied(pay.index, VERB) : false;
  // "Do not ship to Israel and take PayPal": the "not" may be about both.
  if (ships && pay && noShips !== noPay) {
    const [first, second] = ships.index < pay.index ? [ships, pay] : [pay, ships];
    const middle = text.slice(first.index + first[0].length, second.index);
    if ((first === ships ? noShips : noPay) && /\band\b/.test(middle) && !/\b(but|who|that|which)\b/.test(middle)) negated = true;
  }

  const places = COUNTRIES.flatMap((c) => { const m = placeOf(c).exec(text); return m ? [{ c, m }] : []; });
  const adjective = JAPANESE.exec(text), units = unitsIn(text);
  const codes = codesIn(text).filter((c) => products.some((p) => p.code === c));
  // "Japanese distributors" are in Japan, while "a Japanese box" is an edition.
  const bare = adjective && !places.some((p) => p.c === "JP") && ["distributors", "allocation", "paypal", "israel"].includes(question ?? "") && !units.length && !codes.length;
  if (bare) places.push({ c: "JP", m: adjective });
  const country = places[0]?.c ?? null, elsewhere = places[0] ? denied(places[0].m.index, AWAY) : false;
  if (places.length > 1) several = true;
  for (const { c } of places) left = cut(left, placeOf(c));

  const languages = ([["en", ENGLISH], ["ja", bare || JAPAN.exec(text)?.[0].match(JAPANESE) ? /(?!)/ : JAPANESE], ["fr", FRENCH]] as const).flatMap(([l, words]) => {
    const m = words.exec(text);
    if (!m) return [];
    left = cut(left, words);
    return [{ l, no: denied(m.index, /^not$|לא/) }];
  });
  const wanted = languages.filter((x) => !x.no);
  if (wanted.length > 1) several = true;
  if (languages.length > wanted.length && !wanted.length) negated = true;
  const language = wanted[0]?.l ?? null;

  const named = [...new Map(products.filter((p) => !p.code && whole(nameOf(p.name)).test(text)).map((p) => [nameOf(p.name), p])).keys()];
  if (codes.length + named.length > 1) several = true;
  const byName = named[0] && !codes.length ? named[0] : null;
  if (byName) left = cut(left, whole(byName));
  for (const code of codes) left = left.replace(new RegExp(`[והבלמשכ]{0,3}-?${code.replace(/-0?/, "[- ]?0?")}(?!\\d)`, "gi"), (all) => " ".repeat(all.length));
  if (units.length > (byName ? 0 : 1)) several = several || !byName;
  for (const [unit, words] of UNITS) if (units.includes(unit)) left = cut(left, words);

  const scope: Scope = { language, unit: byName ? null : (units[0] ?? null), product: codes.find((c) => products.some((p) => p.code === c && (!language || p.language === language))) ?? null, country };
  if (elsewhere) scope.elsewhere = true;
  if (byName) scope.named = byName;
  // "Including shipping to Israel" is a part of the sum, and "that ships to Israel" is a kind of store.
  if (ships && question !== "israel" && (question !== "landed" || /\b(ships?|delivers?)\b|שולח/.test(ships[0]))) scope.ships = !noShips;
  if (question === "israel" && noShips) scope.negated = true;
  if (question !== "paypal" && pay) scope.paypal = !noPay;
  if (question === "paypal" && noPay) scope.negated = true;
  if (/\bin.stock\b|במלאי/.test(text)) scope.stocked = true;
  if (/\bpre-?orders?\b|הזמנ(ה|ות) (ה?מוקדמ)|(?<![א-ת])ב?הזמנה מוקדמת/.test(text) && ["cheapest", "offers", "landed"].includes(question ?? "")) scope.preorder = true;
  if (question !== "stale" && new RegExp(`\\bverified\\b|\\bconfirmed (?:stores?|shops?|suppliers?)|מאומת|\\bofficial ${STORE}|${STORE_HE} (?:ה?רשמי)`).test(text)) scope.trust = "official";
  else if (/reliab|trust|credib|reputab|אמינ|אמין/.test(text)) scope.trust = "scored";
  if (question === "prices" || question === "changed" || question === "terms") {
    const period = ([[1, /\byesterday\b|\btoday\b|\b24 hours\b|(?<![א-ת])[מהו]{0,2}(?:אתמול|יום)(?![א-ת])/], [7, /\b(?:(?:this|last|past|the) )+week\b|\b7 days\b|(?<![א-ת])ב?ה?שבוע(?: ה?(?:אחרון|שעבר))?(?![א-ת])/], [30, /\b(?:(?:this|last|past|the) )+month\b|\b30 days\b|(?<![א-ת])ב?ה?חודש(?: ה?(?:אחרון|שעבר))?(?![א-ת])/]] as const).find(([, words]) => words.test(text));
    if (period) left = cut(left, period[1]);
    scope.days = period?.[0] ?? (question === "prices" ? 7 : question === "terms" ? 30 : 1);
    const down = /drop|fell|fall|down|cheaper|lower|decreas|reduc|ירד|ירידה|ירידות|ירידת|הוזל|הוריד/.test(text), up = /\brise|\brose|\braise|\bup\b|increase|dearer|עליי?ה|עליות|עליית|התייקר|העל[הו]|(^| )[שו]?על[הו](?= |$)/.test(text);
    if (down !== up) scope.moves = down ? "down" : "up";
    if (/significant|big|large|major|משמעותי|גדול/.test(text)) scope.large = true;
  }
  if (question === "landed" && scope.unit) {
    const n = /(?<![\p{L}\d.,-])(\d{1,4})(?= )/u.exec(left);
    // The number stands right before the package: "3 NT-01 boxes".
    if (n && Number(n[1]) > 0 && units.some((u) => UNITS.find(([x]) => x === u)![1].test(text.slice(n.index).split(" ").slice(0, 5).join(" ")))) { scope.count = Number(n[1]); left = left.slice(0, n.index) + left.slice(n.index + n[1]!.length); }
  }
  return { scope, left, several, away, negated: negated || nots.some((n) => !n.used) };
}
export const scopeOf = (text: string, question: Question | null): Scope => conditions(text, question).scope;

/** Words that are never a name. What an answer takes into account is in words.ts. Hebrew ones are beginnings, and follow a prefix. */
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
  + " asks ask asking below above under over after before than every each other another unrated new nearby same true false say said safe risky safely cheaply guaranteed guarantee guarantees promise double completed sales sale maybe also next only ever even need want looking known possible expensive eu europe european asia asian german french italian spanish polish dutch british canadian australian korean chinese bank transfer card cash credit online local"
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
  if (SHIPPING_COST.test(text)) return /to israel|לישראל|לארץ/.test(text) && !/cheapest|lowest|זול/.test(text) ? "israel" : null;
  // "Who ships to Israel the cheapest" is about the shipping, unless a product is named.
  if (WORDS.israel.test(text) && /cheap|lowest|זול|נמוכ/.test(text) && !WORDS.landed.test(text) && !unitsIn(text).length && !codesIn(text).length) return null;
  if (/\bwhen\b|מתי/.test(text) && WORDS.release.test(text)) return "release";
  // "Which stores have shipped to Israel" is not about what they sell.
  const about = (WORDS.israel.test(text) || WORDS.paypal.test(text)) && !unitsIn(text).length && !codesIn(text).length && !/sell|offer|stock|carr[yi]|\bbuy\b|מוכר|מציע|מלאי|לקנות/.test(text);
  return QUESTIONS.find((q) => WORDS[q].test(text) && !(about && q === "offers")) ?? null;
};
export function readQuestion(asked: string): Question | null {
  const text = figures(plain(asked)).toLowerCase();
  return OTHER.test(text) ? null : kindOf(text);
}

const isSum = (text: string): boolean => /\d/.test(text) && currenciesIn(text).length > 0 && [...text.matchAll(NUMBER)].length > 0;
/** Two questions in one, or a choice between things. */
const TWO = /\b(?:or|either|vs|versus)\b|(?<![א-ת])או(?![א-ת])|\band (?:who|what|which|when|where|how|is|are|does|do)\b|(?<=\S )ו(?:מה|מי|מתי|כמה|איפה|היכן|אילו|איזה|האם|למה)(?![א-ת])|\?[^?]*[\p{L}\d]/u;

function refusalOf(text: string, question: Question | null, found: Found): Refusal | null {
  const rule = RULES.find(([, words]) => words.test(text))?.[0];
  if (rule) return rule;
  const own = question === "budget" || question === "committed" || question === "unanswered";
  if (question !== "prices" && question !== "changed" && question !== "terms" && question !== "committed" && PAST.test(text) && PRICE.test(text) && !/\bbest\b/.test(text)) return "past";
  if (!own && isSum(text)) return "premise";
  if (!question) return null;
  return found.negated ? "negated" : found.several || TWO.test(text) ? "one" : null;
}

export function read(asked: string): Reading {
  const original = figures(plain(asked));
  const shop = storeIn(original);
  // The name of a store may hold the name of a game or a common word.
  const rest = (shop ? original.replace(whole(shop.name, "giu"), " ") : original).replace(/\s+/g, " ").trim();
  const text = rest.toLowerCase();
  const missing: string[] = codesIn(text).filter((c) => !products.some((p) => p.code === c));
  const here = games.flatMap((g) => (g === game ? [] : [g.name.en, g.name.he])).filter((n) => whole(n.toLowerCase()).test(text));
  missing.push(...here, ...[...text.matchAll(GAMES)].map((m) => m[0]).filter((n) => !here.some((x) => x.toLowerCase() === n)));
  const edition = (EDITION.exec(text) ?? EDITION_HE.exec(text))?.slice(1).find(Boolean);
  if (edition) missing.push(edition);

  const question = OTHER.test(text) ? null : kindOf(text);
  const found = conditions(text, question);
  const scope: Scope = { ...found.scope, text };

  // What is left once every part that was understood is taken out, in the letters it was typed in.
  let left = found.left.length === rest.length ? rest.replace(/[^]/g, (letter, i: number) => (found.left[i] === " " ? " " : letter)) : found.left;
  for (const name of missing) left = left.replace(new RegExp(escaped(name).replace("-", "[- ]?"), "gi"), " ");
  left = left.replace(whole(game.name.en, "giu"), " ").replace(whole(game.name.he, "giu"), " ").replace(/\b(?:trading )?card games?\b|משחק ה?קלפים|(?<=\b(?:tell|show|give) )us\b/gi, " ");
  if (question === "budget") for (const [, words] of MONEY) left = cut(left, words).replace(/[$€₪£¥]/g, " ");
  const words = left.split(/[^\p{L}\d'"&-]+/u).map((w) => w.replace(/^["'-]+|["'-]+$/g, "")).filter(Boolean);
  const strange = (w: string) => /\p{L}{2}/u.test(w) && !isCommon(w) && !WORDS.budget.test(w);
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
  if (!shop) missing.push(...names);
  if (!shop && !missing.length && !question && scope.trust === "scored" && words.some(strange)) missing.push(words.filter(strange).join(" "));
  // An edition that exists in one language only is not answered with the other.
  const codes = codesIn(text).filter((c) => products.some((p) => p.code === c));
  if (codes.length && !scope.product) missing.push(`${codes[0]} ${scope.language ? languageName(scope.language) : ""}`.trim());

  const read: (keyof typeof CONDITION)[] = [
    ...(scope.ships !== undefined || question === "israel" || (question === "landed" && SHIPS.test(text)) ? ["ships" as const] : []), ...(question === "israel" && SHIPPING_COST.test(text) ? ["shipsCost" as const] : []),
    ...(scope.paypal !== undefined || question === "paypal" ? ["paypal" as const] : []), ...(["stocked", "preorder", "trust"] as const).filter((c) => scope[c]),
  ];
  const takes = question ? taker(question, read) : isCommon;
  const [sum, over] = [question === "budget" && budgetIn(text) !== null, words.filter((w) => !takes(w))];
  const unread = [...found.away, ...over.filter((w) => !isAside(w) && !(sum && /^\d[\d.,]*$/.test(w)))];
  return { text, question, scope, store: shop?.store ?? null, missing: [...new Set(missing)], unread, aside: over.filter(isAside), refused: missing.length ? "missing" : refusalOf(text, question, found) };
}
