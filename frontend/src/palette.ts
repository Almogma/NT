import { products, suppliers } from "./data";
import { html } from "./html";
import { countryName, languageName } from "./labels";

interface Entry {
  label: string;
  detail: string;
  hash: string;
}

let entries: Entry[] = [];

export function openPalette(pages: Entry[]): void {
  entries = [
    ...pages,
    ...products.map((p) => ({
      label: `${p.code ? `${p.code} ` : ""}${p.name}`,
      detail: `${languageName[p.language]} product ${p.name_ja ?? ""}`,
      hash: `#/products?language=${p.language}&kind=${p.kind}`,
    })),
    ...suppliers.map((s) => ({
      label: s.name,
      detail: `Supplier, ${s.country ? countryName(s.country) : (s.region ?? "")}`,
      hash: `#/suppliers?id=${s.id}`,
    })),
  ];
  const dialog = document.querySelector<HTMLDialogElement>("#palette")!;
  if (dialog.open) return;
  dialog.showModal();
  const input = dialog.querySelector("input")!;
  input.value = "";
  show("");
}

function show(query: string): void {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = entries
    .filter((e) => words.every((w) => `${e.label} ${e.detail}`.toLowerCase().includes(w)))
    .slice(0, 12);
  document.querySelector("#palette-list")!.innerHTML = String(
    found.length
      ? html`${found.map((e, i) => html`<li><a href="${e.hash}" class="${i === 0 && "active"}"><b>${e.label}</b><span>${e.detail}</span></a></li>`)}`
      : html`<li class="empty">Nothing found.</li>`,
  );
}

export function mountPalette(): void {
  const dialog = document.querySelector<HTMLDialogElement>("#palette")!;
  const input = dialog.querySelector("input")!;
  input.addEventListener("input", () => show(input.value));
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog || (event.target as Element).closest("a")) dialog.close();
  });
  dialog.addEventListener("keydown", (event) => {
    const links = [...dialog.querySelectorAll("a")];
    const index = links.findIndex((l) => l.classList.contains("active"));
    if (event.key === "Enter" && event.target === input) {
      event.preventDefault();
      links[index]?.click();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = (index + (event.key === "ArrowDown" ? 1 : -1) + links.length) % links.length;
      links[index]?.classList.remove("active");
      links[next]?.classList.add("active");
      links[next]?.scrollIntoView({ block: "nearest" });
    }
  });
}
