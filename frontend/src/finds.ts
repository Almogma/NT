/** Offers and posts the user found and added by hand, for the groups and chats no program may read. Kept in this browser. */
import { offers, products, type Money } from "./data";
import { posts, type Post, type PostKind } from "./social";
import { load, save } from "./store";

export interface Find {
  id: string;
  /** Empty when there is no link, as with a private chat. */
  url: string;
  seller: string;
  country: string | null;
  text: string;
  note: string;
  products: string[];
  kind: PostKind;
  unit: string | null;
  quantity: number | null;
  price: Money | null;
  deposit: Money | null;
  deadline: string | null;
  addedAt: string;
}

export const finds = load<Find[]>("finds", []);
const PREFIX = "mine-";

export const newFind = (over: Partial<Find> = {}): Find => ({
  id: crypto.randomUUID(), url: "", seller: "", country: null, text: "", note: "", products: [], kind: "preorder",
  unit: null, quantity: null, price: null, deposit: null, deadline: null, addedAt: new Date().toISOString(), ...over,
});

export function putFind(find: Find): boolean {
  const index = finds.findIndex((f) => f.id === find.id);
  if (index < 0) finds.unshift(find);
  else finds[index] = find;
  return save("finds", finds);
}

export function removeFind(id: string): boolean {
  finds.splice(0, finds.length, ...finds.filter((f) => f.id !== id));
  return save("finds", finds);
}

export const findOf = (post: Post): Find | undefined =>
  post.id.startsWith(PREFIX) ? finds.find((f) => PREFIX + f.id === post.id) : undefined;

const languageOf = (text: string): string => (/[\u0590-\u05ff]/.test(text) ? "he" : /[\u3040-\u30ff\u4e00-\u9fff]/.test(text) ? "ja" : "en");

function toPost(f: Find): Post {
  const line = f.note || f.text.split("\n")[0]!.slice(0, 160) || f.seller || new URL(f.url).hostname;
  return {
    id: PREFIX + f.id, channel: "", url: f.url, also_at: [], published_on: null, discovered_at: f.addedAt, checked_at: f.addedAt,
    language: languageOf(f.text || line), original: f.text, summary: { en: line, he: line }, products: f.products, kind: f.kind,
    price: f.price, unit: f.unit, quantity: f.quantity, deposit: f.deposit, deadline: f.deadline, status: "unverified",
  };
}

/** The researched posts and the user's own, in one list. */
export const allPosts = (): Post[] => [...finds.map(toPost), ...posts];

/** The same page without tracking parameters, for spotting a link that is already known. */
const bare = (url: string): string => {
  try {
    const { hostname, pathname } = new URL(url);
    return hostname.replace(/^(www|m)\./, "") + pathname.replace(/\/$/, "");
  } catch {
    return "";
  }
};
export function alreadyKnown(url: string, except = ""): boolean {
  const page = bare(url);
  if (!page) return false;
  return [...posts.flatMap((p) => [p.url, ...p.also_at]), ...offers.map((o) => o.url), ...finds.filter((f) => f.id !== except).map((f) => f.url)].some((u) => bare(u) === page);
}

const SIGNS: [RegExp, string][] = [
  [/HK\$|HKD/i, "HKD"], [/S\$|SGD/i, "SGD"], [/A\$|AU\$|AUD/i, "AUD"], [/C\$|CA\$|CAD/i, "CAD"], [/RM|MYR/, "MYR"], [/₱|PHP/i, "PHP"], [/฿|THB/i, "THB"],
  [/€|EUR/i, "EUR"], [/£|GBP/i, "GBP"], [/₪|ILS|NIS|ש"ח|שקל/i, "ILS"], [/¥|円|JPY/i, "JPY"], [/US\$|USD|\$/i, "USD"],
];
const SIGN = String.raw`(?:HK\$|S\$|AU?\$|CA?\$|US\$|RM|[$€£₪¥₱฿]|(?:HKD|SGD|AUD|CAD|MYR|PHP|THB|EUR|GBP|ILS|NIS|JPY|USD)\b|円|ש"ח|שקל)`;
const AMOUNT = String.raw`\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?`;

/** "1,299.50" and "1.299,50" are the same amount: a last group of one or two digits is the cents. */
function toNumber(text: string): number {
  const cents = /[.,](\d{1,2})$/.exec(text);
  const whole = (cents ? text.slice(0, cents.index) : text).replace(/[.,]/g, "");
  return Number(cents ? `${whole}.${cents[1]}` : whole);
}

/** Suggests form values from pasted text by fixed rules. The user sees and corrects them before saving. */
export function readText(text: string): Partial<Find> {
  const found: Partial<Find> = {};
  const url = /https?:\/\/[^\s<>"]+/.exec(text)?.[0].replace(/[).,]+$/, "");
  if (url) found.url = url.replace(/^http:/, "https:");
  const body = text.replace(/https?:\/\/\S+/g, " ");

  const priced = new RegExp(`(${SIGN})\\s?(${AMOUNT})|(${AMOUNT})\\s?(${SIGN})`, "i").exec(body);
  if (priced) {
    const currency = SIGNS.find(([sign]) => sign.test(priced[1] ?? priced[4]!))?.[1];
    if (currency) found.price = { amount: toNumber(priced[2] ?? priced[3]!), currency };
  }
  const japanese = /japan|\bJP\b|日本|יפני/i.test(body) || languageOf(body) === "ja";
  const codes = [...new Set((body.match(/\bNT[A-Z]{0,2}[-\s]?\d{2}\b/gi) ?? []).map((c) => c.toUpperCase().replace(/[-\s]/g, "")))];
  const named = products.filter((p) => p.code && codes.includes(p.code.toUpperCase().replace(/[-\s]/g, "")) && p.language === (japanese ? "ja" : "en"));
  if (named.length) found.products = named.map((p) => p.id);
  if (/\bcases?\b|carton|קרטון|カートン|箱入/i.test(body)) found.unit = "booster_case";
  else if (/\bbox(es)?\b|display|קופס|ボックス|BOX/i.test(body)) found.unit = "booster_box";
  if (/restock|back in stock|חזר למלאי|再入荷/i.test(body)) found.kind = "restock";
  else if (/allocation|הקצא/i.test(body)) found.kind = "allocation";
  else if (/waiting list|waitlist|interest|רשימת המתנה/i.test(body)) found.kind = "interest_list";
  return found;
}
