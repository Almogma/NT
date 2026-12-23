import { expect, test } from "vitest";
import { compose, LETTER_LANGS, LETTERS, languageFor, TONES, type Inquiry } from "./letters";

const ask: Inquiry = { kind: "inquiry", tone: "friendly", language: "en", store: "Test Shop", product: "nt-01-ja", unit: "booster_case", quantity: 3, topics: ["price", "shipping"] };

test("every letter names the product and the quantity, in every language and tone", () => {
  const seen = new Set<string>();
  for (const language of LETTER_LANGS) for (const tone of TONES) for (const kind of LETTERS) {
    const { subject, body } = compose({ ...ask, language, tone, kind });
    expect(subject).toContain("NT-01");
    expect(body).toContain("NARUTO CARD GAME NT-01");
    expect(body).toMatch(/\D3\D/);
    expect(body).not.toMatch(/\b(undefined|null)\b/);
    seen.add(body);
  }
  expect(seen.size).toBe(LETTER_LANGS.length * TONES.length * LETTERS.length);
});

test("only a first inquiry lists the questions", () => {
  expect(compose(ask).body).toContain("Whether you ship to Israel");
  expect(compose({ ...ask, kind: "refund" }).body).not.toContain("Whether you ship to Israel");
  expect(compose({ ...ask, kind: "refund" }).body).toContain("[order number]");
});

test("writes in the language of the store's country, and in English elsewhere", () => {
  expect([languageFor("JP"), languageFor("AT"), languageFor("ES"), languageFor("HK"), languageFor(null)]).toEqual(["ja", "de", "es", "en", "en"]);
});
