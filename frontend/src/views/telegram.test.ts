import { expect, test } from "vitest";
import { telegramHtml } from "./telegram";

test("only Telegram's own tags reach the page", () => {
  expect(String(telegramHtml('<b>a</b> <img src=x onerror=alert(1)> <blockquote expandable>q</blockquote>\n<a href="x">l</a>')))
    .toBe('<b>a</b> &lt;img src=x onerror=alert(1)> <blockquote>q</blockquote>&lt;a href="x">l&lt;/a>');
});
