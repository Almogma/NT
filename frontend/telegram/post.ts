/**
 * What a post that the owner forwards or pastes says, and whether to act on it. Fixed rules only:
 * Telegram bars using its content for a model. A post is a claim by whoever wrote it, so no verdict
 * says "safe", and neither the text nor a seller's name may be stored or published.
 *
 * Pure and quick, because it runs in the bot's worker. The names of products, packages and languages
 * come from data/recognition.json, as in identity.ts.
 */
import rules from "../../data/recognition.json";

export interface Known {
  products: { id: string; name: string; code: string | null; language: string }[];
  /** `site` is the shop's address. Without it only the shop's name can be found, and anyone can write a name. */
  shops: { id: string; name: string; site?: string | null }[];
}
export type Verdict = "do_not_pay" | "ask_first" | "reasonable";
export interface Post {
  /** False when it is not about this game. Then nothing else is read. */
  about: boolean;
  product: string | null;
  unit: string | null;
  language: string | null;
  quantity: number | null;
  /** Null when no price is stated, or several. */
  price: { minor: number; currency: string } | null;
  deadline: string | null;
  /** The shop whose own site the post links to. */
  shop: string | null;
  /** Shops that are only mentioned. */
  named: string[];
  missing: (keyof typeof MISSING)[];
  warnings: (keyof typeof WARNINGS)[];
  verdict: Verdict;
}
type Words = readonly [en: string, he: string];

export const VERDICTS = {
  do_not_pay: ["Do not pay", "לא לשלם"],
  ask_first: ["Ask first, pay nothing yet", "קודם לשאול, עוד לא לשלם"],
  reasonable: ["Looks reasonable. Order only on the shop's own site", "נראה סביר. להזמין רק באתר של החנות עצמה"],
} as const satisfies Record<Verdict, Words>;

export const WARNINGS = {
  friends_and_family: ["PayPal friends and family has no buyer protection", "בתשלום PayPal לחברים ומשפחה אין הגנת קונה"],
  crypto: ["A crypto payment cannot be taken back", "תשלום בקריפטו אי אפשר לבטל"],
  gift_card: ["Payment by gift card is a common scam", "תשלום בכרטיס מתנה הוא דרך הונאה נפוצה"],
  bank_transfer: ["A transfer is hard to get back if nothing arrives", "קשה להחזיר כסף שהועבר אם הסחורה לא מגיעה"],
  short_link: ["A short link hides where it leads. Do not log in or pay there", "קישור מקוצר מסתיר לאן הוא מוביל. לא להתחבר ולא לשלם שם"],
  pressure: ["The post presses you to hurry", "המודעה מלחיצה למהר"],
  private_chat: ["The deal moves to a private chat, outside a shop's checkout", "העסקה עוברת לשיחה פרטית, מחוץ לקופה של חנות"],
  not_genuine: ["It may not be a genuine product", "ייתכן שזה לא מוצר מקורי"],
  not_sealed: ["It may not be sealed", "ייתכן שהמוצר לא סגור"],
  empty_box: ["It may be only an empty box", "ייתכן שזה רק בוקס ריק"],
  mystery: ["A random or repacked product", "מוצר אקראי או ארוז מחדש"],
  digital: ["A digital item, not cards", "מוצר דיגיטלי, לא קלפים"],
  deposit: ["The amount may be a deposit and not the full price", "ייתכן שהסכום הוא מקדמה ולא המחיר המלא"],
  interest_only: ["This may be a list of interested buyers and not an order", "ייתכן שזו רשימת מתעניינים ולא הזמנה"],
  price_low: ["The price is far below the reference: a deposit, another item or a scam", "המחיר נמוך בהרבה ממחיר הייחוס: מקדמה, מוצר אחר או הונאה"],
} as const satisfies Record<string, Words>;

export const MISSING = {
  product: ["which product exactly", "איזה מוצר בדיוק"],
  unit: ["pack, box or case", "חבילה, בוקס או קייס"],
  language: ["English or Japanese", "אנגלית או יפנית"],
  price: ["one clear price with its currency", "מחיר אחד ברור עם מטבע"],
  shop: ["a link to the site of a shop we know", "קישור לאתר של חנות שאנחנו מכירים"],
  payment: ["payment with buyer protection", "תשלום עם הגנת קונה"],
  refund: ["a written refund if the allocation is cut", "התחייבות בכתב להחזר אם ההקצאה תקוצץ"],
  shipping: ["where it ships to and the cost", "לאן שולחים וכמה זה עולה"],
} as const satisfies Record<string, Words>;

const LIMIT = 4000;
/** Further below the reference than this, a price is often a deposit or one pack, as in identity.ts. */
const LOW_PERCENT = -40;

const compiled = new Map<string, RegExp>();
/** Whole words only where the alphabet is Latin; Hebrew prefixes and Japanese have no such borders. */
const word = (source: string): string => `(?<![a-z])(?:${source})(?![a-z])`;
function search(source: string, text: string): RegExpExecArray | null {
  let found = compiled.get(source);
  if (!found) compiled.set(source, (found = new RegExp(source, "iu")));
  return found.exec(text);
}
const has = (source: string, text: string): boolean => search(source, text) !== null;

const STOP = ["friends_and_family", "crypto", "gift_card"] as const;
const SIGNALS: Partial<Record<keyof typeof WARNINGS, string>> = {
  friends_and_family: word("friends? ?(?:and|&|n|\\+|/) ?family|f ?& ?f|paypal (?:ff|friends)|חברים ומשפחה|חברים ובני משפחה"),
  crypto: word("crypto|cryptocurrency|bitcoin|btc|usdt|ethereum") + "|ביטקוין|קריפטו",
  gift_card: word("gift ?cards?|steam cards?") + "|גיפט ?קארד|כרטיסי? מתנה",
  bank_transfer: word("bank transfer|wire transfer|western union|zelle|cash ?app|venmo|wise|revolut|virement|überweisung|bonifico") + "|銀行振込|匯款|העברה בנקאית",
  short_link: "(?<![a-z.])(?:bit\\.ly|tinyurl\\.com|t\\.ly|cutt\\.ly|is\\.gd|rb\\.gy)/",
  pressure: word("last (?:one|few|chance)|only \\d{1,3} left|hurry|act (?:fast|now)|today only") + "|אחרונים במלאי|רק היום|מהרו",
  private_chat: word("whats ?app|telegram|wechat|dm me|pm me|dm to order|pm to order") + "|וואטסאפ|ווטסאפ|בפרטי",
};
const PROTECTED = word("goods ?(?:and|&) ?services|g ?& ?s|credit cards?|visa|mastercard") + "|כרטיס אשראי";
const REFUND = word("refund(?:s|ed|able)?|money back|erstattung|remboursement|reembolso") + "|返金|退款|החזר";
const SHIPPING = word("ships?|shipping|delivery|versand|livraison|envío") + "|送料|運費|משלוח";

export function readPost(text: string, known: Known, today = new Date()): Post {
  const plain = text.slice(0, LIMIT).normalize("NFKC").replace(/[\u2010-\u2015]/g, "-").replace(/[^\S\n]+/g, " ");
  const low = plain.toLowerCase();
  const post: Post = { about: false, product: null, unit: null, language: null, quantity: null, price: null, deadline: null, shop: null, named: [], missing: [], warnings: [], verdict: "ask_first" };

  const codes = [...new Set([...low.matchAll(new RegExp(rules.codes, "giu"))].map((m) => `${m[1]}-${m[2]}`.toUpperCase()))];
  const ours = has(rules.game, low) || codes.some((c) => c.startsWith(`${rules.own_code}-`));
  if (!ours || has(rules.other_games, low)) return post;
  post.about = true;

  const said = Object.entries(rules.language).filter(([, source]) => has(source, low)).map(([name]) => name);
  post.language = said.length === 1 ? said[0]! : null;
  Object.assign(post, readPackage(low));
  post.product = readProduct(low, codes, post.language, known.products);
  post.price = readPrice(plain);
  post.deadline = readDeadline(low, today);
  Object.assign(post, readShops(low, known.shops));

  const warn = (id: keyof typeof WARNINGS, when: boolean) => void (when && post.warnings.push(id));
  for (const [id, source] of Object.entries(SIGNALS)) warn(id as keyof typeof WARNINGS, has(source, low));
  for (const [id, source] of rules.suspicious as [keyof typeof WARNINGS, string][]) warn(id, has(source, low));
  warn("deposit", has(rules.price_kinds.deposit, low));
  warn("interest_only", has(rules.price_kinds.interest, low));

  const stated: Record<keyof typeof MISSING, boolean> = {
    product: post.product !== null || codes.length === 1,
    unit: post.unit !== null,
    language: post.language !== null,
    price: post.price !== null,
    shop: post.shop !== null,
    payment: has(PROTECTED, low),
    refund: has(REFUND, low),
    shipping: has(SHIPPING, low),
  };
  post.missing = (Object.keys(MISSING) as (keyof typeof MISSING)[]).filter((id) => !stated[id]);
  post.verdict = judge(post);
  return post;
}

/** The same post, once its price was compared: `percent` above the reference, negative when below. */
export function measured(post: Post, percent: number | null): Post {
  if (percent === null || percent > LOW_PERCENT || post.warnings.includes("price_low")) return post;
  const next: Post = { ...post, warnings: [...post.warnings, "price_low"] };
  return { ...next, verdict: judge(next) };
}

function judge(post: Post): Verdict {
  if (STOP.some((id) => post.warnings.includes(id))) return "do_not_pay";
  if (!post.shop && post.warnings.includes("bank_transfer")) return "do_not_pay";
  // A known shop's own checkout and terms answer what a post leaves out about paying and shipping.
  const open = post.missing.some((id) => !["payment", "refund", "shipping"].includes(id));
  return open || post.warnings.length ? "ask_first" : "reasonable";
}

const COUNT = "(\\d{1,3}) ?[x×]? ?(?:sealed |booster |starter )*";
const BOXES = "(?:box(?:es)?|displays?|בוקסים|盒)";
const CASES = "(?:cases?|cartons?|קייסים|箱)";

/** Contents such as "12 boxes" describe a case; only when both are on offer is the package unclear. */
function readPackage(low: string): Pick<Post, "unit" | "quantity"> {
  const { levels } = rules;
  const isCase = has(levels.case, low);
  const bare = low.replace(new RegExp(`${COUNT}${BOXES}`, "giu"), " ").replace(/box(?:es)? (?=case|carton)/g, " ");
  const isBox = has(levels.box, isCase ? bare : low);
  if ((isCase && isBox) || has(rules.mixed_levels, low)) return { unit: null, quantity: null };
  const kind = rules.kinds.find(([, source]) => has(source!, low))?.[0];
  const chain = kind === "starter_deck" ? ["starter_case", "starter_display", "starter_deck"] : kind === "double_pack" ? ["double_case", "display", "double_pack"] : ["booster_case", "booster_box", "booster_pack"];
  if (kind === "starter_set") return { unit: kind, quantity: null };
  if (kind && !["starter_deck", "double_pack", "booster_pack"].includes(kind)) return { unit: null, quantity: null };
  const level = isCase ? 0 : isBox ? 1 : has(levels.single, low) ? 2 : null;
  if (level === null) return { unit: null, quantity: null };
  const count = level < 2 ? search(COUNT + (level ? BOXES : CASES), low) : null;
  return { unit: chain[level]!, quantity: count ? Number(count[1]) : null };
}

function readProduct(low: string, codes: string[], language: string | null, products: Known["products"]): string | null {
  let found = products.filter((p) => p.code && codes.includes(p.code.toUpperCase()));
  if (!codes.length) {
    const base = (id: string, lang: string) => id.replace(new RegExp(`-${lang}$`), "");
    const names = rules.names.filter(([, source]) => has(source!, low)).map(([id]) => id);
    const exact = names.length > 1 ? names.filter((id) => id !== rules.game_name) : names;
    if (exact.length === 1) found = products.filter((p) => base(p.id, p.language) === exact[0]);
  }
  if (new Set(found.map((p) => p.code ?? p.id)).size > 1) return null;
  if (language) found = found.filter((p) => p.language === language);
  return found.length === 1 ? found[0]!.id : null;
}

function readShops(low: string, shops: Known["shops"]): Pick<Post, "shop" | "named"> {
  const host = (url: string): string => (URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, "") : "");
  const linked = new Set([...low.matchAll(/https?:\/\/[^\s<>()[\]"']+/g)].map(([url]) => host(url)));
  const own = shops.filter((s) => s.site && linked.has(host(s.site)));
  const shop = own.length === 1 ? own[0]!.id : null;
  const named = shops.filter((s) => {
    if (s.id === shop || s.name.length < 5) return false;
    const at = low.indexOf(s.name.toLowerCase());
    return at >= 0 && !/[\p{L}\p{N}]/u.test(`${low[at - 1] ?? " "}${low[at + s.name.length] ?? " "}`);
  });
  return { shop, named: named.map((s) => s.id) };
}

/** "$" alone is left out: it is also the sign of the Singapore, Canadian and other dollars. */
const SIGNS: Record<string, string> = { "US$": "USD", "S$": "SGD", "SG$": "SGD", "HK$": "HKD", "NT$": "TWD", "CA$": "CAD", "C$": "CAD", "A$": "AUD", "AU$": "AUD", RM: "MYR", "€": "EUR", "£": "GBP", "₪": "ILS", 'ש"ח': "ILS", "¥": "JPY", "円": "JPY", "฿": "THB", "₩": "KRW" };
const CODES = "USD|EUR|GBP|ILS|NIS|JPY|SGD|HKD|TWD|CAD|AUD|MYR|THB|KRW|PHP|IDR|CHF|PLN|RON|SEK";
const WHOLE = new Set(["JPY", "KRW"]);
const MARK = `${Object.keys(SIGNS).toSorted((a, b) => b.length - a.length).map((s) => s.replace("$", "\\$")).join("|")}|${CODES}`;
const NUMBER = "\\d{1,3}(?:[,.]\\d{3}){1,2}(?:[.,]\\d{2})?(?!\\d)|\\d{1,8}(?:[.,]\\d{1,2})?(?!\\d)";
const PRICE = new RegExp(`(?<![A-Za-z])(${MARK}) ?(${NUMBER})|(?<![\\d.,-])(${NUMBER}) ?(${MARK})(?![A-Za-z])`, "gi");

/** The one price in the post. With several, which is for what is not for a rule to guess. */
function readPrice(plain: string): Post["price"] {
  const found = new Map<string, NonNullable<Post["price"]>>();
  for (const [, before, amount, first, after] of plain.matchAll(PRICE)) {
    const mark = (before ?? after)!.toUpperCase();
    const currency = SIGNS[mark] ?? (mark === "NIS" ? "ILS" : mark);
    const minor = toMinor((amount ?? first)!, currency);
    if (minor) found.set(`${minor} ${currency}`, { minor, currency });
  }
  return found.size === 1 ? [...found.values()][0]! : null;
}

function toMinor(amount: string, currency: string): number {
  const [, whole, cents] = /^(.*?)(?:[.,](\d{1,2}))?$/.exec(amount)!;
  const units = Number(whole!.replace(/[.,]/g, ""));
  return WHOLE.has(currency) ? units : units * 100 + Number((cents ?? "").padEnd(2, "0"));
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const NAMES = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]{0,6}";
const DAY = `(20\\d\\d)[-/.年](\\d{1,2})[-/.月](\\d{1,2})|(\\d{1,2})(?:st|nd|rd|th)? (${NAMES})(?:,? (20\\d\\d))?|(${NAMES}) (\\d{1,2})(?!\\d)(?:st|nd|rd|th)?(?:,? (20\\d\\d))?`;
const DEADLINES = [
  new RegExp(`(?:(?<![a-z])(?:deadline|clos(?:es?|ing)|ends?|until|before|by)(?![a-z])|締切|〆切|截止|עד)[^\\n\\d]{0,25}?(?:${DAY})`, "i"),
  new RegExp(`(?:${DAY})[^\\n\\d]{0,8}?(?:締切|〆切|まで|截止)`, "i"),
];

/** A date beside a word for closing. 05/06 is left alone: it is May or June, by country. */
function readDeadline(low: string, today: Date): string | null {
  const now = today.toISOString().slice(0, 10);
  for (const rule of DEADLINES) {
    const m = rule.exec(low);
    if (!m) continue;
    const name = m[5] ?? m[7];
    const month = name ? MONTHS.indexOf(name.slice(0, 3)) + 1 : Number(m[2]);
    const day = Number(m[3] ?? m[4] ?? m[8]);
    const year = m[1] ?? m[6] ?? m[9];
    const date = (y: number) => new Date(Date.UTC(y, month - 1, day)).toISOString().slice(0, 10);
    if (month < 1 || month > 12 || new Date(Date.UTC(2028, month - 1, day)).getUTCDate() !== day) continue;
    const found = date(Number(year ?? now.slice(0, 4)));
    return !year && found < now ? date(Number(now.slice(0, 4)) + 1) : found; // "2 January", written in December
  }
  return null;
}
