/** Shops' "back in stock" mails. A small script in the owner's own Google account sends the headings of one Gmail label here; see MAIL.md. */
import { assemble, bold, links, shopName, web, type Message } from "./render";
import type { Settings } from "./settings";
import type { Cards, ListedShop } from "./types";
import { Voice, escape } from "./words";

export interface Mail {
  id: string;
  from: string;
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
  const { id, from, subject, at } = mail ?? {};
  if (typeof id !== "string" || !/^[\w-]{1,100}$/.test(id) || typeof from !== "string" || typeof subject !== "string" || typeof at !== "string" || Number.isNaN(Date.parse(at))) return null;
  return { id, from, subject, at };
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

/** Null when the owner muted the shop. Nothing in the message leads where the mail wants: `code` also keeps Telegram from making links of names of sites. */
export function mailMessage(mail: Mail, data: Cards, settings: Settings, muted: Set<string>): Message | null {
  const v = new Voice(settings, data.rates);
  const domain = /@([a-z0-9.-]+\.[a-z0-9-]{2,})>?\s*$/i.exec(mail.from)?.[1]?.toLowerCase() ?? null;
  const shop = domain ? shopOf(domain, data.suppliers) : null;
  if (shop && muted.has(shop.id)) return null;
  const strange = (text: string): string => `<code>${escape(tame(text))}</code>`;
  const url = web(shop?.url);
  return {
    text: assemble(v, [[
      // Telegram knows no bold code.
      `📬 ${shop ? bold(v.t("mail.from", { name: shopName(v, shop.name) })) : v.t("mail.from", { name: strange(domain ?? "?") })}`,
      shop ? null : `✍️ ${strange(mail.from.replace(/<[^<>]*>\s*$/, ""))}`,
      tame(mail.subject) && strange(mail.subject),
      shop?.credibility == null ? null : `🛡 ${shop.credibility}/100`,
      `🕐 ${v.moment(mail.at)}`,
    ]]),
    photo: null,
    buttons: shop ? [[...(url ? [{ text: v.t("button.to_shop"), url, style: "primary" as const }] : []), { text: v.t("button.shop"), url: links.shop(shop.id) }]] : [],
  };
}
