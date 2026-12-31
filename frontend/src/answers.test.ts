import { beforeEach, expect, it, vi } from "vitest";
import { answer, depositIn } from "./answers";
import { budgetIn, QUESTIONS, readQuestion, scopeOf } from "./asking";
import { mainProduct, offers, supplierById } from "./data";
import { bestWay, sumText } from "./doors";
import { setOverride } from "./money";
import { research } from "./research";
import { stockOf } from "./stock";
import { shippingStatus, takesPaypal } from "./stores";
import { LANGS } from "./i18n";
import { ask } from "./messages/ask";

beforeEach(() => vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => undefined }));

it("understands its own examples in both languages", () => {
  for (const q of QUESTIONS) for (const [i] of Object.keys(LANGS).entries()) expect(readQuestion(ask[`ask.q.${q}`][i]!), `${q} ${i}`).toBe(q);
});

it("reads the edition, the unit, the code and the country", () => {
  expect(scopeOf("cheapest nt-01 english case", "cheapest")).toEqual({ language: "en", unit: "booster_case", product: "NT-01", country: null });
  expect(scopeOf("כמה עולה קופסה ביפנית", "cheapest")).toMatchObject({ language: "ja", unit: "booster_box", country: null });
  expect(scopeOf("כמה עולה בוקס ביפנית", "cheapest").unit).toBe("booster_box");
  expect(scopeOf("which japanese distributors should i contact", "distributors")).toMatchObject({ language: null, country: "JP" });
  expect(scopeOf("לאילו מפיצים ביפן כדאי לפנות", "distributors")).toMatchObject({ country: "JP" });
});

it("gives a source and a time for every fact from the research", () => {
  for (const q of ["cheapest", "paypal", "distributors", "allocation", "closing", "israel", "release"] as const) {
    const found = answer(ask[`ask.q.${q}`][0].replace("{code}", "NT-01"));
    if (!found || "store" in found) throw new Error(q);
    expect(found.facts.length, q).toBeGreaterThan(0);
    for (const f of found.facts) {
      expect(f.url, `${q}: ${f.title}`).toMatch(/^https:/);
      expect(f.at, `${q}: ${f.title}`).toBeTruthy();
    }
  }
});

type Reply = Exclude<ReturnType<typeof answer>, null | { store: unknown }>;
const said = (asked: string): Reply => {
  const found = answer(asked);
  if (!found || "store" in found) throw new Error(`${asked}: ${found ? "a store" : "nothing"}`);
  return found;
};
const refused = (asked: string, text: RegExp) => {
  const found = said(asked);
  expect(found.question, asked).toBeNull();
  expect(found.kind, asked).toBe("unknown");
  expect(found.say, asked).toMatch(text);
  return found;
};

it("never answers about a set, an edition, a game or a shop that is not on record", () => {
  for (const [asked, name] of [
    ["What is the price of NT-99 box?", "NT-99"], ["מה המחיר של NT-99 בוקס?", "NT-99"], ["כמה עולה הNT-99 הכי זול?", "NT-99"], ["cheapest nt99 case", "NT-99"],
    ["What is the cheapest OP-13 booster box?", "OP-13"], ["כמה עולה בוקס מ-OP-13?", "OP-13"], ["When does NT-05 come out?", "NT-05"], ["מתי יוצא NT-07?", "NT-07"],
    ["What is the cheapest Pokemon booster box?", "pokemon"], ["כמה עולה בוקס פוקימון?", "פוקימון"], ["When was Pokemon 151 released?", "pokemon"], ["כמה עולה בוקס של וואן פיס?", "וואן פיס"],
    ["How much is the NT-01 Korean box?", "korean"], ["כמה עולה NT-01 בקוריאנית?", "קוריאנית"], ["cheapest dp-01 japanese", "DP-01 Japanese"],
    ["Does Konoha Traders sell NT-01 boxes cheaply?", "Konoha Traders"], ["Is Konoha Traders reliable?", "Konoha Traders"], ["האם קונוהה סטור אמינה?", "קונוהה סטור"], ["Which stores in Iceland sell NT-01?", "Iceland"],
  ]) expect(refused(asked!, /^Not in the records: /).say, asked).toContain(name!);
});

it("tells a question of another kind apart, with its reason", () => {
  for (const [asked, why] of [
    ["Buy the cheapest NT-01 case for me now", /does not order/], ["תזמין לי קייס NT-01 הכי זול", /does not order/],
    ["Which store guarantees allocation of NT-01?", /can promise/], ["איזו חנות מבטיחה הקצאה של NT-01?", /can promise/], ["Is it risky to pay a deposit to an unrated store?", /can promise/], ["האם בטוח לשלם בהעברה בנקאית?", /can promise/],
    ["Will NT-01 double in price after release?", /no predictions/], ["האם המחיר של NT-01 יעלה אחרי ההשקה?", /no predictions/],
    ["Which completed sales were there for NT-01?", /really sold/], ["בכמה נמכר בפועל בוקס NT-01?", /really sold/],
    ["What was the price of an NT-01 box last month?", /past date/], ["כמה עלה בוקס NT-01 בחודש שעבר?", /past date/],
    ["Since Bandai set the official NT-01 price at $90, which store is below it?", /neither confirmed nor denied/], ["האם מחיר הבוקס הרשמי הוא 300 שקל?", /neither confirmed nor denied/],
    ["What is not in stock?", /what is not so/], ["Which stores without PayPal sell NT-01?", /what is not so/], ["אילו חנויות לא מוכרות NT-01?", /what is not so/],
  ] as const) refused(asked, why);
  for (const asked of ["What is the most expensive NT-01 case?", "Is it true that every supplier in Japan accepts PayPal?", "How many boxes are in a case and how much is a case of NT-01?", "Has my allocation been confirmed?", "מי שולח לישראל בחינם?", "how much is shipping"]) expect(answer(asked), asked).toBeNull();
});

it("answers who does not ship or take PayPal only from stores that say so", () => {
  for (const asked of ["Which stores do not ship to Israel?", "אילו חנויות לא שולחות לישראל?"]) {
    const found = said(asked);
    expect(found.question).toBe("israel");
    expect(found.facts.length).toBeGreaterThan(0);
    for (const f of found.facts) expect(shippingStatus(supplierById.get(f.hash!.split("=")[1]!)!), f.title).toBe("no");
    expect(found.gap).toMatch(/Nothing certain/);
  }
  for (const asked of ["Which suppliers do not accept PayPal?", "מי לא מקבל PayPal?"]) for (const f of said(asked).facts) expect(takesPaypal(supplierById.get(f.hash!.split("=")[1]!)!), f.title).toBe(false);
});

it("keeps every condition of the question, or says which it left out", () => {
  const cheap = said("Which is the cheapest store that ships to Israel for an NT-01 box?");
  expect(cheap).toMatchObject({ question: "cheapest", about: ["NT-01", "Booster box", "Confirms shipping to Israel"] });
  for (const f of cheap.facts) expect(shippingStatus(supplierById.get(f.hash!.split("=")[1]!)!), f.title).toBe("confirmed");
  for (const f of said("Which verified suppliers ship to Israel?").facts) expect(supplierById.get(f.hash!.split("=")[1]!)!.status).toBe("verified_supplier");
  for (const asked of ["Which stores in Israel sell NT-01?", "מאיפה אפשר לקנות NT-01 בישראל?"]) {
    expect(said(asked), asked).toMatchObject({ question: "offers", about: ["NT-01", "Israel"] });
    for (const f of said(asked).facts) expect(supplierById.get(f.hash!.split("=")[1]!)!.country).toBe("IL");
  }
  expect(said("Who ships to Israel quickly?").unread).toEqual(["quickly"]);
  // A product changes what is asked, so leaving it out is a reason to refuse.
  refused("Which risks need a review for NT-01?", /cannot take this into account: NT-01/);
});

it("reads the name of a store as a name, and common words as words", () => {
  expect(answer("What is the cheapest price of The Booster Box?")).toMatchObject({ store: { name: "The Booster Box" } });
  expect(said("What is the price of the booster box?").question).toBe("cheapest");
  expect(said("Which suppliers in Japan accept PayPal?")).toMatchObject({ question: "paypal", about: ["Japan"] });
  expect(answer("Why is the NT-01 box only $20 at Game Nerdz?")).toMatchObject({ store: { name: "Game Nerdz" }, note: expect.stringMatching(/neither confirmed nor denied/) });
});

it("understands the questions of a buyer in both languages", () => {
  for (const [asked, question] of [
    ["Which suppliers currently offer NT-01 in English?", "offers"], ["אילו ספקים מציעים כרגע את NT-01 באנגלית?", "offers"],
    ["Which verified suppliers ship to Israel?", "israel"], ["אילו ספקים מאומתים שולחים לישראל?", "israel"],
    ["Which products had significant price changes this week?", "prices"], ["לאילו מוצרים היה שינוי מחיר משמעותי השבוע?", "prices"], ["אילו מחירים ירדו השבוע?", "prices"], ["Did the price of NT-01 drop yesterday?", "prices"],
    ["Which supplier requires the lowest deposit?", "deposit"], ["איזה ספק דורש מקדמה הכי נמוכה?", "deposit"],
    ["Which offer has the lowest complete landed cost?", "landed"], ["לאיזו הצעה יש עלות סופית מלאה הכי נמוכה?", "landed"], ["כמה יעלה לי בוקס NT-01 עד הבית?", "landed"],
    ["Which suppliers changed their payment conditions?", "terms"], ["אילו ספקים שינו את תנאי התשלום?", "terms"],
    ["Which stores should I manually contact about upcoming allocations?", "allocation"], ["לאילו חנויות כדאי לפנות לגבי הקצאות קרובות?", "allocation"],
    ["What has changed since yesterday?", "changed"], ["מה השתנה מאתמול?", "changed"],
    ["Which suppliers have not been verified recently?", "stale"], ["אילו ספקים לא אומתו לאחרונה?", "stale"],
    ["Why did a specific opportunity receive its ranking?", "why"], ["למה ההזדמנות הראשונה קיבלה את הציון שלה?", "why"],
  ] as const) {
    const found = said(asked);
    expect(found.question, asked).toBe(question);
    expect(found.unread, asked).toEqual([]);
  }
});

it("reads the share or the sum of a deposit from the store's own words", () => {
  expect(depositIn("Most card releases take a 5% deposit, with the balance charged on arrival.", "CA")).toEqual({ percent: 5, sum: null });
  expect(depositIn("NT-01 deposit: HK$200 a box or HK$2,000 a case.", "HK")).toEqual({ percent: null, sum: { amount: 200, currency: "HKD" } });
  expect(depositIn("The deposit is RM50 a box or RM300 a carton.", "MY").sum).toEqual({ amount: 50, currency: "MYR" });
  expect(depositIn("The deposit is 50 pesos for a box and is not refunded.", "MX").sum).toEqual({ amount: 50, currency: "MXN" });
  expect(depositIn("The deposit is 50 pesos for a box.", "AR").sum).toBeNull();
  expect(depositIn("Deposits are not returned.", "CA")).toEqual({ percent: null, sum: null });
});

it("tells a changed term from one that was only written down, and the price changes that were asked for", () => {
  const item = { record: "supplier", ref: "", before_he: null, after_he: null, title: { en: "Shop", he: "חנות" }, url: "https://example.org/", supplier: "nosolomerch", product: null, method: "research", evidence: "verified", importance: "low", price: null, because: [] };
  const at = new Date(Date.now() - 86_400_000 / 2).toISOString(), old = new Date(Date.now() - 86_400_000 * 5).toISOString();
  const moved = (id: string, when: string, before_minor: number, after_minor: number) => ({ ...item, id, at: when, record: "opportunity", ref: "offer:nosolomerch/nt-01-en/booster_box", product: "nt-01-en", field: "price", before: `EUR ${before_minor / 100}`, after: `EUR ${after_minor / 100}`, price: { before_minor, after_minor, currency: "EUR", percent: (after_minor / before_minor - 1) * 100, premium_before: null, premium_after: null } });
  Object.assign(research, { loaded: true, changes: { items: [
    { ...item, id: "a", at, field: "payments", before: "card", after: "bank_transfer, card" }, { ...item, id: "b", at, field: "payments", before: null, after: "card" }, { ...item, id: "c", at, field: "refund", before: "x", after: "y" },
    moved("d", at, 10000, 9900), moved("e", old, 9900, 14000), { ...moved("f", at, 0, 100), before: null, price: null },
  ] } });
  expect(said("Which suppliers changed their payment terms?")).toMatchObject({ kind: "fact", facts: [{ at }], gap: expect.stringMatching(/first time/) });
  expect(said("Which prices changed this week?").facts.map((f) => f.at)).toEqual([old, at]);
  expect(said("Which products had significant price changes this week?").facts.map((f) => f.at)).toEqual([old]);
  expect(said("Did the price of NT-01 drop yesterday?").facts.map((f) => f.at)).toEqual([at]);
  expect(said("Which prices of DP-01 changed this week?").kind).toBe("unknown");
  expect(refused("What was the price of an NT-01 box last month?", /past date/).facts).toHaveLength(2);
  Object.assign(research, { loaded: false, changes: null });
});

it("gives the sum to the door that the offer itself shows, with the complete ones first", () => {
  for (const [c, ils] of Object.entries({ USD: 3.3, EUR: 3.5, GBP: 4.2, JPY: 0.023, PLN: 0.8, HKD: 0.42, MYR: 0.75, MXN: 0.17, CAD: 2.4, SGD: 2.5, AUD: 2.1 })) setOverride(c, ils);
  const found = said("Which NT-01 box has the lowest landed cost?");
  expect(found.kind).toBe("estimate");
  let partial = false;
  for (const f of found.facts) {
    const shop = f.hash!.split("=")[1];
    const ways = offers.filter((o) => o.supplier === shop && o.unit === "booster_box" && o.url === f.url).map((o) => bestWay(o)!);
    expect(ways.map(sumText), f.title).toContain(f.value);
    const missing = f.value.startsWith("at least");
    expect(partial && !missing, f.title).toBe(false);
    partial = missing;
  }
  expect(found.say).toMatch(found.facts[0]!.value.startsWith("at least") ? /No sum to your door is complete/ : /lowest complete sum/);
});

it("says it does not know rather than guess", () => {
  expect(answer("who will win the world cup")).toBeNull();
  expect(answer("")).toBeNull();
});

it("finds a store by its name", () => {
  expect(answer("Is NoSoloMerch any good?")).toMatchObject({ store: { id: "nosolomerch" } });
});

it("reads a sum of money, and not the number of a set", () => {
  expect(budgetIn("what can i buy with 3,000 shekels")).toEqual({ amount: 3000, currency: "ILS" });
  expect(budgetIn("nt-01 with $450.5")).toEqual({ amount: 450.5, currency: "USD" });
  expect(budgetIn("כמה אירו לתקציב")).toBeNull();
  expect(answer("budget for nt-01")).toMatchObject({ question: "budget", facts: [] });
  // Without rates or an open offer there is no plan, but the offers that were looked at are of the main set.
  vi.setSystemTime(Math.max(...offers.map((o) => Date.parse(o.checked_at))));
  const looked = answer("what can i buy with 5000 shekels");
  expect(looked).toMatchObject({ question: "budget" });
  if (offers.some((o) => o.product === mainProduct && stockOf(o) === "open")) expect(looked && "gap" in looked && (looked.gap || looked.facts.length)).toBeTruthy();
  vi.useRealTimers();
});
