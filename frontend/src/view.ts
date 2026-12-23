import type { Source } from "./data";
import { formatStamp } from "./dates";
import { href, html, type Html } from "./html";

/** One screen: its markup, and an optional hook that wires up events. */
export interface View {
  title: string;
  render(params: URLSearchParams): Html;
  mount?(root: HTMLElement): void;
}

export function header(title: string, lead: Html | string): Html {
  return html`<header class="page-head">
    <h1 tabindex="-1">${title}</h1>
    <p>${lead}</p>
  </header>`;
}

export function sourceLink(source: Pick<Source, "url" | "checked_at">, text?: string): Html {
  const host = new URL(source.url).hostname.replace(/^www\./, "");
  return html`<a class="source" href="${href(source.url)}" target="_blank" rel="noopener noreferrer"
    >${text ?? host}<span class="checked"> checked ${formatStamp(source.checked_at)}</span></a
  >`;
}

export function options(entries: [string, string][], selected: string): Html {
  return html`${entries.map(
    ([value, label]) => html`<option value="${value}" ${value === selected && "selected"}>${label}</option>`,
  )}`;
}

export function toast(message: string, action?: { label: string; run: () => void }): void {
  const region = document.querySelector("#toasts")!;
  const item = document.createElement("div");
  item.className = "toast";
  item.append(message);
  if (action) {
    const button = document.createElement("button");
    button.textContent = action.label;
    button.onclick = () => {
      item.remove();
      action.run();
    };
    item.append(button);
  } else {
    setTimeout(() => item.remove(), 4000);
  }
  region.append(item);
}

export function download(name: string, type: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Quotes every cell, and defuses text a spreadsheet would run as a formula. */
export function toCsv(rows: (string | number | null)[][]): string {
  const cell = (value: string | number | null): string => {
    const text = String(value ?? "");
    const safe = typeof value === "string" && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  return "\ufeff" + rows.map((row) => row.map(cell).join(",")).join("\r\n");
}
