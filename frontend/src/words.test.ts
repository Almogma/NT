import { expect, test } from "vitest";
import { inOwnersWords } from "./words";

test("published history is shown in the owner's words for a box and a case", () => {
  expect(inOwnersWords("NT-01 קופסת בוסטרים, 12 קופסאות בקרטון, מחיר לקופסה")).toBe("NT-01 בוקס בוסטרים, 12 בוקסים בקייס, מחיר לבוקס");
});
