import { expect, test } from "vitest";
import { measured, MISSING, readPost, VERDICTS, WARNINGS, type Known } from "./post";

const known: Known = {
  products: [
    { id: "nt-01-en", name: "Enter: Naruto Uzumaki", code: "NT-01", language: "en" },
    { id: "nt-01-ja", name: "Naruto Uzumaki Arrives", code: "NT-01", language: "ja" },
    { id: "st-02-en", name: "Sasuke Uchiha", code: "ST-02", language: "en" },
  ],
  shops: [
    { id: "good-cards", name: "Good Cards", site: "https://www.goodcards.example/" },
    { id: "abc", name: "ABC", site: null },
  ],
};
const TODAY = new Date("2026-12-24T12:00:00Z");
const read = (text: string) => readPost(text, known, TODAY);

test("a full post by a known shop", () => {
  const post = read("Naruto Card Game NT-01 English booster box, €119,90\nPre-order closes 2 January. Ships worldwide, full refund.\nhttps://goodcards.example/nt01");
  expect(post).toMatchObject({ about: true, product: "nt-01-en", unit: "booster_box", language: "en", price: { minor: 11990, currency: "EUR" }, deadline: "2027-01-02", shop: "good-cards", warnings: [], missing: ["payment"], verdict: "reasonable" });
});

test("a name without a link proves nothing", () => {
  const post = read("Good Cards: Naruto NT-01 English case USD 900");
  expect(post).toMatchObject({ shop: null, named: ["good-cards"], unit: "booster_case", verdict: "ask_first" });
  expect(post.missing).toContain("shop");
});

test.each([
  ["PayPal friends and family only", "friends_and_family"],
  ["PayPal F&F", "friends_and_family"],
  ["we take USDT", "crypto"],
  ["תשלום בהעברה בנקאית", "bank_transfer"],
])("do not pay: %s", (words, id) => {
  const post = read(`Naruto NT-01 English box 80 USD, ${words}`);
  expect(post.warnings).toContain(id);
  expect(post.verdict).toBe("do_not_pay");
});

test("other games and other matters are not read", () => {
  expect(read("Pokemon box 100 USD").about).toBe(false);
  expect(read("Naruto Kayou box 100 USD").about).toBe(false);
});

test("what a package holds is not what is sold", () => {
  expect(read("Naruto NT-01 sealed case (12 boxes) JPN")).toMatchObject({ unit: "booster_case", product: "nt-01-ja" });
  expect(read("2 cases Naruto NT-01")).toMatchObject({ unit: "booster_case", quantity: 2, product: null });
  expect(read("Naruto NT-01: box 100 USD, case 1100 USD")).toMatchObject({ unit: null, price: null });
  expect(read("נארוטו NT-01 אנגלית בוקס 450 ₪")).toMatchObject({ unit: "booster_box", price: { minor: 45000, currency: "ILS" } });
});

test.each([
  ["HK$4,800", 480000, "HKD"],
  ["1.299,50 EUR", 129950, "EUR"],
  ["¥5,280", 5280, "JPY"],
  ["S$1900", 190000, "SGD"],
])("price %s", (words, minor, currency) => {
  expect(read(`Naruto NT-01 ${words}`).price).toEqual({ minor, currency });
});

test("an unclear price or date stays unknown", () => {
  expect(read("Naruto NT-01 $100").price).toBeNull();
  expect(read("Naruto NT-01 closes 05/06").deadline).toBeNull();
  expect(read("Naruto NT-01 closes 31 february").deadline).toBeNull();
  expect(read("ナルト NT-01 2027/01/15まで").deadline).toBe("2027-01-15");
});

test("a price far below the reference turns a good verdict", () => {
  const post = read("Naruto NT-01 English box 40 EUR https://goodcards.example/x");
  expect(post.verdict).toBe("reasonable");
  expect(measured(post, -10)).toEqual(post);
  expect(measured(post, -65)).toMatchObject({ verdict: "ask_first", warnings: ["price_low"] });
});

test("words in both languages, and never a promise", () => {
  for (const words of [VERDICTS, WARNINGS, MISSING].flatMap((x) => Object.values(x))) {
    expect(words[1]).toMatch(/[א-ת]/);
    expect(words.join()).not.toMatch(/\bsafe\b|בטוח/i);
  }
});

test("a long hostile text is read quickly", () => {
  const start = performance.now();
  for (const piece of ["naruto 1,", "naruto by ", "naruto (", "12 x sealed booster ", "naruto http://", "1.111.111"]) read(piece.repeat(4000));
  expect(performance.now() - start).toBeLessThan(300);
});
