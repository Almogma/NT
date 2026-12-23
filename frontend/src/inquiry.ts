import { productById, products, type Supplier } from "./data";
import { html } from "./html";
import { t } from "./i18n";
import { icon } from "./icons";
import { kindName, languageName } from "./labels";
import { openSheet } from "./sheet";
import { options } from "./view";

export const TOPICS = ["price", "case", "allocation", "deposit", "shipping", "payment", "wholesale"] as const;
type Topic = (typeof TOPICS)[number];
export interface Inquiry {
  language: "en" | "ja";
  store: string | null;
  product: string;
  unit: string;
  quantity: number;
  topics: Topic[];
}

const UNITS_JA: Record<string, string> = {
  booster_pack: "パック", booster_box: "BOX", booster_case: "カートン", starter_deck: "個", starter_display: "BOX",
  starter_set: "セット", double_pack: "個", display: "BOX", premium: "個", accessory: "個",
};
const UNITS_EN: Record<string, string> = {
  booster_pack: "booster pack(s)", booster_box: "booster box(es)", booster_case: "sealed case(s)", starter_deck: "starter deck(s)",
  starter_display: "starter deck display(s)", starter_set: "set(s)", double_pack: "double pack(s)", display: "display(s)", premium: "set(s)", accessory: "piece(s)",
};
const EN: Record<Topic, string> = {
  price: "The price per unit, and whether you still have stock or pre-order slots",
  case: "How many boxes come in a sealed case, and whether cases ship unopened",
  allocation: "Whether my quantity would be a guaranteed allocation, or could be reduced",
  deposit: "The deposit you need, when the balance is due, and your refund terms if the release is delayed or cut",
  shipping: "Whether you ship to Israel, with which carrier, and what it costs. If not, whether you ship to a forwarding address in your country",
  payment: "Whether you accept PayPal (Goods and Services) or a credit card",
  wholesale: "Whether you offer wholesale terms, and what you need to open an account",
};
const JA: Record<Topic, string> = {
  price: "単価と、在庫または予約枠の有無",
  case: "1カートンあたりのBOX数と、未開封カートンでの発送が可能かどうか",
  allocation: "希望数量が確約となるか、減数の可能性があるか",
  deposit: "前金の有無、残金のお支払い時期、および発売延期や減数の場合の返金条件",
  shipping: "イスラエルへの発送の可否、配送業者と送料。不可の場合は、日本国内の転送業者の住所への発送の可否",
  payment: "PayPalまたはクレジットカードでのお支払いの可否",
  wholesale: "卸売でのお取引の可否と、口座開設に必要な書類",
};

export function compose(q: Inquiry): { subject: string; body: string } {
  const product = productById.get(q.product)!;
  if (q.language === "ja") {
    const name = `NARUTO CARD GAME ${product.code ?? ""} ${product.name_ja ?? product.name}（${product.language === "ja" ? "日本語版" : "英語版"}）`.replace("  ", " ");
    return {
      subject: `NARUTO CARD GAME ${product.code ?? ""} のご予約について`.replace("  ", " "),
      body: `${q.store ? `${q.store} ご担当者様` : "ご担当者様"}

はじめてご連絡いたします。イスラエル在住の[お名前]と申します。
下記商品の購入を検討しております。

商品：${name}
希望数量：${q.quantity}${UNITS_JA[q.unit] ?? "個"}

恐れ入りますが、以下の点についてお教えいただけますでしょうか。
${q.topics.map((topic) => `・${JA[topic]}`).join("\n")}

お忙しいところ恐縮ですが、ご返信をお待ちしております。
どうぞよろしくお願いいたします。

[お名前]`,
    };
  }
  const name = `NARUTO CARD GAME ${product.code ? `${product.code} ` : ""}${product.name} (${product.language === "ja" ? "Japanese" : "English"} edition)`;
  return {
    subject: `Pre-order inquiry: NARUTO CARD GAME ${product.code ?? product.name}`,
    body: `Hello${q.store ? ` ${q.store} team` : ""},

I am a buyer in Israel and I would like to order:

${name}
Quantity: ${q.quantity} ${UNITS_EN[q.unit] ?? "unit(s)"}

Could you please tell me:
${q.topics.map((topic) => `- ${EN[topic]}`).join("\n")}

Thank you, and I look forward to your reply.

[Your name]`,
  };
}

export function openInquiry(supplier: Supplier | null, productId = "nt-01-en"): void {
  const email = supplier?.contacts.find((c) => c.channel === "email")?.value ?? null;
  const first = productById.get(productId) ?? products[0]!;
  const units = (id: string) => {
    const p = productById.get(id)!;
    return [...new Set([...(p.kind === "booster_pack" ? ["booster_box", "booster_case"] : []), ...p.units.map((u) => u.kind), p.kind])];
  };
  const sheet = openSheet(
    supplier ? t("inquiry.title.to", { name: supplier.name }) : t("inquiry.title"),
    html`<p class="muted">${t("inquiry.lead")}</p>
      <form class="stack">
        <div class="fields">
          <label>${t("inquiry.language")}<select name="language">${options([["en", t("lang.en")], ["ja", t("lang.ja")]], supplier?.country === "JP" ? "ja" : "en")}</select></label>
          <label>${t("filter.product")}<select name="product">${options(products.map((p): [string, string] => [p.id, `${p.code ? `${p.code} ` : ""}${p.name}, ${languageName(p.language)}`]), first.id)}</select></label>
          <label>${t("inquiry.unit")}<select name="unit"></select></label>
          <label>${t("inquiry.quantity")}<input type="number" name="quantity" min="1" step="1" value="1" inputmode="numeric" /></label>
        </div>
        <fieldset class="checks"><legend>${t("inquiry.ask")}</legend>
          ${TOPICS.map((topic) => html`<label><input type="checkbox" name="topic" value="${topic}" ${topic !== "wholesale" && "checked"} />${t(`inquiry.ask.${topic}`)}</label>`)}
        </fieldset>
        <label>${t("inquiry.text")}<textarea name="text" rows="16" dir="ltr"></textarea></label>
        <div class="actions">
          <button type="button" class="primary" data-copy="">${icon("copy")}${t("do.copy")}</button>
          ${email && html`<a class="button" data-mail>${icon("mail")}${t("inquiry.email")}</a>`}
          <a class="button" data-close href="#/crm?new=1&supplier=${supplier?.id ?? ""}">${icon("note")}${t("do.track")}</a>
        </div>
      </form>`,
  );
  const form = sheet.querySelector("form")!;
  const field = <T extends HTMLElement>(name: string) => form.querySelector<T>(`[name="${name}"]`)!;
  const text = field<HTMLTextAreaElement>("text");
  const product = field<HTMLSelectElement>("product");
  const fillUnits = () => {
    field<HTMLSelectElement>("unit").innerHTML = String(options(units(product.value).map((u): [string, string] => [u, kindName(u)]), ""));
  };
  let subject = "";
  const ready = () => {
    sheet.querySelector<HTMLElement>("[data-copy]")!.dataset.copy = text.value;
    const mail = sheet.querySelector<HTMLAnchorElement>("[data-mail]");
    if (mail) mail.href = `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text.value)}`;
  };
  const write = () => {
    const data = new FormData(form);
    const draft = compose({
      language: data.get("language") as "en" | "ja",
      store: supplier?.name ?? null,
      product: product.value,
      unit: String(data.get("unit")),
      quantity: Math.max(1, Math.round(Number(data.get("quantity")) || 1)),
      topics: data.getAll("topic") as Topic[],
    });
    subject = draft.subject;
    text.value = draft.body;
    text.lang = String(data.get("language"));
    ready();
  };
  fillUnits();
  write();
  form.addEventListener("input", (event) => {
    if (event.target === text) return ready(); // Keep what the reader wrote.
    if (event.target === product) fillUnits();
    write();
  });
}
