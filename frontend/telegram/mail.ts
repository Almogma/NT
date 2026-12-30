/** Shops' "back in stock" mails. A small script in the owner's own Google account sends the headings of one Gmail label here; see MAIL.md. */
import { assemble, bold, links, productLines, shippingLine, shopName, web, type Message } from "./render";
import type { Settings } from "./settings";
import { best, isBlister, isNaruto, reliable } from "./trust";
import type { Card, Cards, ListedShop } from "./types";
import { Voice, escape } from "./words";

export interface Mail {
  id: string;
  from: string;
  /** Where an answer would go. A service that sends for a shop often names the shop only here. */
  reply?: string;
  subject: string;
  at: string;
}

/** The sender and the subject are written by strangers: one line, no hidden signs, and not long. */
const tame = (text: string): string => {
  const letters = [...text.replace(/[\p{C}\p{Z}\s]+/gu, " ").trim()];
  return letters.length > 200 ? `${letters.slice(0, 199).join("")}…` : letters.join("");
};

/** What the script sent, or null when it is anything else. */
export function readMail(sent: string): Mail | null {
  if (sent.length > 20_000) return null;
  let mail: Partial<Record<keyof Mail, unknown>> | null;
  try {
    mail = JSON.parse(sent);
  } catch {
    return null;
  }
  const { id, from, reply, subject, at } = mail ?? {};
  if (typeof id !== "string" || !/^[\w-]{1,100}$/.test(id) || typeof from !== "string" || typeof subject !== "string" || typeof at !== "string" || Number.isNaN(Date.parse(at))) return null;
  return { id, from, reply: typeof reply === "string" ? reply : "", subject, at };
}

const host = (url: string): string => new URL(url).hostname.replace(/^www\./, "");
/** The one shop whose own site the sender's address belongs to. A page inside a marketplace is no site of its own. */
export function shopOf(domain: string, suppliers: ListedShop[]): ListedShop | null {
  const found = suppliers.filter((s) => {
    const url = web(s.url);
    return url && /^\/(?:[a-z]{2}(?:[-_][a-z]{2})?\/?)?$/i.test(new URL(url).pathname) && (domain === host(url) || domain.endsWith(`.${host(url)}`));
  });
  return found.length === 1 ? found[0]! : null;
}

const domainOf = (address: string): string | null => /@([a-z0-9.-]+\.[a-z0-9-]{2,})>?\s*$/i.exec(address)?.[1]?.toLowerCase() ?? null;
const letters = (name: string): string => name.normalize("NFKD").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
/** The shop a mail comes from: by its address, by where answers go, or by its exact name, for the services that send for shops.
 * A name can be forged, so nothing in the message leads anywhere but to the shop's address in our own data. */
export function senderOf(mail: Mail, suppliers: ListedShop[]): ListedShop | null {
  for (const address of [mail.from, mail.reply ?? ""]) {
    const domain = domainOf(address);
    const shop = domain && shopOf(domain, suppliers);
    if (shop) return shop;
  }
  const name = letters(mail.from.replace(/<[^<>]*>\s*$/, ""));
  const found = name ? suppliers.filter((s) => letters(s.name) === name) : [];
  return found.length === 1 ? found[0]! : null;
}
/** Who sent it, for the owner's page, when the mail is not told of. */
export const strangerOf = (mail: Mail): string => tame(domainOf(mail.from) ?? "?");

/** The offer of this shop that the mail is most likely about: the product named in the subject, or else the shop's best one. */
export function offerOf(mail: Mail, shop: ListedShop, cards: Card[]): Card | null {
  const own = cards.filter((c) => c.supplier?.id === shop.id && (isNaruto(c) || isBlister(c)) && web(c.url)).toSorted(best);
  const subject = letters(mail.subject);
  const named = own.filter((c) => c.product.code && subject.includes(letters(c.product.code)));
  const unit = /\bcase\b|carton/i.test(mail.subject) ? "booster_case" : "booster_box";
  return named.find((c) => c.product.unit === unit) ?? named[0] ?? (own.length === 1 ? own[0]! : null);
}

const STOCK = /in stock|re-?stock|available|now live|pre-?orders?\b|disponib|de retour|pr[ée]commande|preordin|prenota|verfügbar|auf lager|vorbestell|i lager|dostępn|op voorraad|på lager|skladem|naskladn|入荷|予約/i;

/** Null for a shop that is unknown, muted or scored below 70. Nothing in the message leads where the mail wants: `code` also keeps Telegram from making links of names of sites. */
export function mailMessage(mail: Mail, data: Cards, settings: Settings, muted: Set<string>): Message | null {
  const v = new Voice(settings, data.rates);
  const strange = (text: string): string => `<code>${escape(tame(text))}</code>`;
  // The script's own test, which only the holder of the key can send.
  if (mail.id.startsWith("test-")) return { text: assemble(v, [[`📬 ${bold(v.t("mail.test"))}`, strange(mail.subject), `🕐 ${v.moment(mail.at)}`]]), photo: null, buttons: [] };
  const shop = senderOf(mail, data.suppliers);
  if (!shop || !reliable(shop) || muted.has(shop.id)) return null;
  const card = offerOf(mail, shop, data.cards);
  const [product, page] = [web(card?.url), web(shop.url)];
  const to = product ?? page;
  return {
    text: assemble(v, [
      [`📬 ${bold(v.t(STOCK.test(mail.subject) ? "mail.stock" : "mail.news", { name: shopName(v, shop.name) }))}`, tame(mail.subject) && strange(mail.subject)],
      card ? productLines(v, card) : [],
      [`🛡 ${shop.credibility}/100`, shippingLine(v, shop), `🕐 ${v.moment(mail.at)}`],
      [v.t("mail.unread")],
    ]),
    photo: null,
    buttons: [[...(to ? [{ text: v.t(product ? "button.buy" : "button.to_shop"), url: to, style: "primary" as const }] : []), { text: v.t("button.shop"), url: links.shop(shop.id) }]],
  };
}
