import { expect, it } from "vitest";
import { href, html } from "./html";

it("escapes values but keeps nested templates", () => {
  const name = `<img src=x onerror="alert(1)">`;
  expect(String(html`<b>${name}</b>${[html`<i>${1}</i>`, null, false]}`)).toBe(
    "<b>&lt;img src=x onerror=&quot;alert(1)&quot;&gt;</b><i>1</i>",
  );
});

it("refuses links that are not https", () => {
  expect(href("javascript:alert(1)")).toBe("#");
  expect(href("https://example.com/a")).toBe("https://example.com/a");
});
