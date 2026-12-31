import { afterEach, expect, it } from "vitest";
import type { Change } from "./agent";
import { research } from "./research";
import { toggleFollow } from "./mine";
import { suppliers } from "./data";
import { allNews } from "./news";
import { newsCard } from "./views/news";
import { wanted } from "./watches";

const shop = suppliers[0]!.id;
const change = (over: Partial<Change>): Change => ({
  id: "a", at: "2026-12-30T10:00:00Z", record: "supplier", ref: shop, field: "credibility", before: "74", after: "69", before_he: null, after_he: null,
  title: { en: "Shop", he: "חנות" }, url: "https://shop.example", supplier: shop, product: null, method: "calculation", evidence: null, importance: "low", price: null, ...over,
});
afterEach(() => Object.assign(research, { loaded: false, changes: null }));

it("a score that only our own rules moved is said as that, and is no news of a followed shop", () => {
  toggleFollow("supplier", shop);
  Object.assign(research, { loaded: true, changes: { version: 1, items: [change({ rules: true }), change({ id: "b", importance: "medium" })] } });
  const [ours, real] = ["a", "b"].map((id) => allNews().find((n) => n.published?.id === id)!);
  expect([ours!.mine, ours!.importance, wanted(ours!)]).toEqual([false, "low", false]);
  expect([real!.mine, real!.importance]).toEqual([true, "high"]);
  expect(String(newsCard(ours!))).toContain("Our own rules changed");
  expect(String(newsCard(real!))).toContain("Calculated again from the evidence");
});
