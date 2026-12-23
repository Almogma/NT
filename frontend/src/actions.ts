/** Buttons that work the same on every page. */
import { supplierById } from "./data";
import { LANGS, lang, setLang, t, type Lang } from "./i18n";
import { openInquiry } from "./inquiry";
import { blocked, load, save, setBlocked } from "./store";
import { isFollowed, toggleFollow, type Followed } from "./mine";
import { followText, kept, rerender, toast, type Layout } from "./view";

export const isDark = (): boolean => {
  const theme = document.documentElement.dataset.theme;
  return theme ? theme === "dark" : !matchMedia("(prefers-color-scheme: light)").matches;
};

export function setTheme(theme: "dark" | "light" | null): void {
  if (theme) document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
  save("theme", theme);
  document.querySelector<HTMLMetaElement>("meta[name=theme-color]")!.content = getComputedStyle(document.documentElement).backgroundColor;
}

export const otherLang = (): Lang => (Object.keys(LANGS) as Lang[]).find((l) => l !== lang())!;

/** The shell is drawn once, so a new language draws the whole page again. */
export function switchLang(next: Lang): void {
  kept(setLang(next));
  window.dispatchEvent(new Event("nt:language"));
}

export async function copy(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    toast(t("do.copied"));
  } catch {
    toast(text); // The browser refused, so show it for copying by hand.
  }
}

export function mountActions(): void {
  document.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLElement>("[data-follow],[data-copy],[data-inquire],[data-layout],[data-block]");
    if (!button) return;
    const { block, follow, inquire, layout } = button.dataset;
    if (layout) {
      const [page, kind] = layout.split(":") as [string, Layout];
      kept(save("layouts", { ...load<Record<string, Layout>>("layouts", {}), [page]: kind }));
      rerender();
      return;
    }
    if (block) {
      if (setBlocked(block, !blocked.has(block))) location.reload(); // Offers are left out while the page loads.
      else kept(false);
      return;
    }
    if (follow) {
      const at = follow.indexOf(":");
      const kind = follow.slice(0, at) as Followed;
      const id = follow.slice(at + 1);
      kept(toggleFollow(kind, id));
      const on = isFollowed(kind, id);
      for (const same of document.querySelectorAll<HTMLElement>(`[data-follow="${CSS.escape(follow)}"]`)) {
        same.setAttribute("aria-pressed", String(on));
        const text = same.querySelector("span");
        if (text) text.textContent = followText(kind, on);
      }
      if (button.closest("[data-follow-list]")) rerender();
    } else if (inquire !== undefined) {
      openInquiry(supplierById.get(inquire) ?? null, button.dataset.product);
    } else {
      void copy(button.dataset.copy!);
    }
  });
}
