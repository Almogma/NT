/** What a reader opened or closed stays that way when the same page is drawn again, such as for new live data. */
import { drawFold } from "./view";

const words = (element: Element | null | undefined) => (element?.textContent ?? "").replace(/[\d\s.,]+/g, " ").trim();

/** Names each fold by the record it stands in and by its own title, without the numbers, because those are what new data changes. */
function named(root: ParentNode): Map<string, HTMLDetailsElement> {
  const all = new Map<string, HTMLDetailsElement>();
  const times = new Map<string, number>();
  for (const box of root.querySelectorAll("details")) {
    const summary = box.querySelector(":scope > summary");
    const record = box.parentElement?.closest("li,article");
    const name = [
      box.className,
      JSON.stringify(box.dataset),
      words(record?.querySelector(".lead-name,h2,h3,b")),
      words(summary?.querySelector(".lead-name") ?? summary),
    ].join("|");
    const n = times.get(name) ?? 0;
    times.set(name, n + 1);
    all.set(`${name}|${n}`, box);
  }
  return all;
}

export function keepFolds(before: ParentNode, after: ParentNode): void {
  const old = named(before);
  // A fold that is opened may hold folds of its own, so it goes on until nothing more opens.
  for (let more = true; more; ) {
    more = false;
    const fresh = named(after);
    for (const [name, box] of old) {
      const again = fresh.get(name);
      if (!again || again.open === box.open) continue;
      again.open = box.open;
      if (!box.open) continue;
      drawFold(again);
      more = true;
    }
  }
}
