/** Markup that is safe to insert: either a template's own text or already escaped. */
export class Html {
  constructor(readonly markup: string) {}
  toString(): string {
    return this.markup;
  }
}

type Part = Html | string | number | null | undefined | false | Part[];

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

function render(part: Part): string {
  if (part === null || part === undefined || part === false) return "";
  if (Array.isArray(part)) return part.map(render).join("");
  if (part instanceof Html) return part.markup;
  return String(part).replace(/[&<>"']/g, (c) => ESCAPES[c]!);
}

/** Tagged template that escapes every value, since the dataset quotes outside websites. */
export function html(strings: TemplateStringsArray, ...parts: Part[]): Html {
  return new Html(strings.reduce((out, s, i) => out + render(parts[i - 1]) + s));
}

/** A link target, limited to web addresses. */
export function href(url: string): string {
  return /^https:\/\//.test(url) ? url : "#";
}
