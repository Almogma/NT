/** Shops' "back in stock" mails. A small script in the owner's own Google account sends the headings of one Gmail label here; see MAIL.md. */
import { assemble, bold, links, productLines, shippingLine, shopName, web, type Message } from "./render";
import rules from "../../data/recognition.json";
import type { Settings } from "./settings";
import { ONE_PIECE, best, isBlister, isNaruto, reliable, wasOpen } from "./trust";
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

/** A mail that waits: quiet hours, or no answer from Telegram the first time. */
export interface Held {
  mail: Mail;
  tried?: boolean;
}
export const HELD = "mail_held:";
export const MOST_HELD = 20;
export function heldMail(kept: string): Held | null {
  try {
    const { mail, tried } = JSON.parse(kept) as Held;
    const read = readMail(JSON.stringify(mail));
    return read && { mail: read, tried };
  } catch {
    return null;
  }
}
/** The script's own test, which only the holder of the key can send. */
export const isTest = ({ id }: Mail): boolean => id.startsWith("test-");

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

const NARUTO = new RegExp(`${rules.game}|(?<![a-z])${rules.own_code}[\\s-]?\\d{2}(?!\\d)`, "iu");
/** Our own cards, whatever else the subject names. */
const OURS = new RegExp(`(?<![a-z])${rules.own_code}[\\s-]?\\d{2}(?!\\d)|bandai`, "iu");
const PIRATES = /one ?piece|ワンピース|(?<![a-z])(?:op|eb|prb|peb)[\s-]?\d{2}(?!\d)/iu;
const WANTED_OF_PIRATES = /bl[ií]ster|sleeved|ann?ivers|周年/iu;
/** The birthday of the shop itself, which says nothing about what it sells. */
const PARTY = /(?<!\p{L})(?:our|shop(?:'s)?|store(?:'s)?|site|website|company|notre|nos|unser\p{L}*|nuestr\p{L}*|nostr\p{L}*|noss\p{L}*)\W+(?:[\p{L}\d.º°]+\W+)?ann?ivers\p{L}*(?!\W+(?:set|box|collection|edition|premium|card|booster|pack))|ann?ivers\p{L}*\W+(?:(?:sale|promo\p{L}*|discounts?|offers?|deals?|event|week|party|celebration)(?!\p{L})|(?:du|de|del|della|da|de la) (?:magasin|boutique|site|tienda|negozio|loja)(?!\p{L}))|^\W*(?:happy )?ann?ivers\p{L}*\s*[:!]|(?:店|当店|本店|ショップ)[^\s]{0,4}周年/giu;
const OTHERS = new RegExp(`${rules.other_games}`, "iu");
const STRANGE = /pok[eé]mon|yu-?gi-?oh|(?<![a-z])(?:magic|mtg|lorcana|digimon|gundam|riftbound|weiss|union arena|flesh (?:and|&) blood|star wars|warhammer|funko|lego)(?![a-z])|dragon ?ball|ポケモン|遊戯王/iu;
/** Which game a subject speaks of. Null when it is one that the owner does not buy, or a part of One Piece that they did not ask for. The Gmail filter
 * also looks inside the mail, so a subject that names no game may still be about ours. */
export function gameOf(subject: string): "naruto" | typeof ONE_PIECE | "unsaid" | null {
  if (NARUTO.test(subject) && (OURS.test(subject) || !OTHERS.test(subject))) return "naruto";
  if (OTHERS.test(subject)) return null;
  if (PIRATES.test(subject)) return WANTED_OF_PIRATES.test(subject.replace(PARTY, "")) ? ONE_PIECE : null;
  return STRANGE.test(subject) ? null : "unsaid";
}
/** The switches in /settings that a mail listens to: any one of them is enough. */
const SWITCHES = { stock: ["trusted_offer", "new_preorder", "restock"], news: ["news"], [ONE_PIECE]: ["one_piece"] } as const;

/** The offer of this shop that the mail is most likely about: the product named in the subject, or else the shop's best one. */
export function offerOf(mail: Mail, shop: ListedShop, cards: Card[]): Card | null {
  const game = gameOf(mail.subject);
  const own = cards.filter((c) => c.supplier?.id === shop.id && ((game !== ONE_PIECE && isNaruto(c)) || (game !== "naruto" && isBlister(c))) && web(c.url)).toSorted(best);
  const subject = letters(mail.subject);
  const named = own.filter((c) => c.product.code && subject.includes(letters(c.product.code)));
  const unit = /\bcase\b|carton/i.test(mail.subject) ? "booster_case" : "booster_box";
  return named.find((c) => c.product.unit === unit) ?? named[0] ?? (own.length === 1 ? own[0]! : null);
}

const STOCK = /in stock|re-?stock|available|now live|pre-?orders?\b|disponib|de retour|pr[ée]commande|preordin|prenota|verfügbar|auf lager|vorbestell|i lager|dostępn|op voorraad|på lager|skladem|naskladn|入荷|予約/i;

/** Null for a shop that is unknown, muted or scored below 70, for another game, for what is switched off, and for an offer that was read after the mail and is closed. Nothing in the message leads where the mail wants: `code` also keeps Telegram from making links of names of sites. */
export function mailMessage(mail: Mail, data: Cards, settings: Settings, muted: Set<string>): Message | null {
  const v = new Voice(settings, data.rates);
  const strange = (text: string): string => `<code>${escape(tame(text))}</code>`;
  if (isTest(mail)) return { text: assemble(v, [[`📬 ${bold(v.t("mail.test"))}`, strange(mail.subject), `🕐 ${v.moment(mail.at)}`]]), photo: null, buttons: [] };
  const shop = senderOf(mail, data.suppliers);
  if (!shop || !reliable(shop) || muted.has(shop.id)) return null;
  const [game, stock] = [gameOf(mail.subject), STOCK.test(mail.subject)];
  if (!game || !SWITCHES[game === ONE_PIECE ? game : stock ? "stock" : "news"].some((c) => settings.categories.includes(c))) return null;
  const card = offerOf(mail, shop, data.cards);
  if (card && stock && !wasOpen(card) && Date.parse(card.verification.verified_at) > Date.parse(mail.at)) return null;
  const [product, page] = [web(card?.url), web(shop.url)];
  const to = product ?? page;
  return {
    text: assemble(v, [
      [`📬 ${bold(v.t(stock ? "mail.stock" : "mail.news", { name: shopName(v, shop.name) }))}`, tame(mail.subject) && strange(mail.subject)],
      card ? productLines(v, card) : [],
      [`🛡 ${shop.credibility}/100`, shippingLine(v, shop), `🕐 ${v.moment(mail.at)}`],
      [v.t("mail.unread"), card && `📦 ${v.t("mail.read", { state: v.state(card.purchase.state), when: v.moment(card.verification.verified_at) })}`],
    ]),
    photo: null,
    buttons: [[...(to ? [{ text: v.t(product ? "button.buy" : "button.to_shop"), url: to, style: "primary" as const }] : []), { text: v.t("button.shop"), url: links.shop(shop.id) }]],
  };
}
