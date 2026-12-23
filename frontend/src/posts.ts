import type { Money } from "./data";
import { productById } from "./data";
import { formatDate, today } from "./dates";
import { html, type Html } from "./html";
import { pick, t, term } from "./i18n";
import { platformIcon } from "./icons";
import { kindInText, language, seal } from "./labels";
import { convert, formatAbout, formatPrice } from "./money";
import { displayCurrency } from "./offers";
import { postPremiums } from "./premiums";
import { channels, type Post } from "./social";
import { sourceLink } from "./view";

export const channelById = new Map(channels.map((c) => [c.id, c]));
export const isClosed = (p: Post): boolean => p.deadline !== null && p.deadline < today();

export function priceText(price: Money): string {
  const currency = displayCurrency();
  const converted = price.currency === currency ? null : convert(price, currency);
  return `${formatPrice(price)}${converted === null ? "" : `, ${t("price.about", { price: formatAbout(converted, currency) })}`}`;
}

export function postCard(p: Post): Html {
  const channel = channelById.get(p.channel);
  return html`<li class="post post-${p.kind}">
    <div class="post-head">
      ${channel && html`<span class="post-channel">${platformIcon(channel.platform)}<b><bdi>${channel.name}</bdi></b></span>`}
      <span class="tag kind-${p.kind}">${term("post.kind", p.kind)}</span>
      ${language(p.language)} ${seal(p.status)}
    </div>
    <p class="post-text">${pick(p.summary)}</p>
    ${(p.price || p.deposit || p.deadline) && html`<p class="tags">
      ${p.price && html`<span class="tag strong">${p.unit && `${kindInText(p.unit)}: `}${priceText(p.price)}</span>`}
      ${postPremiums(p, channel?.country ?? null)}
      ${p.deposit && html`<span class="tag">${t("post.deposit", { price: formatPrice(p.deposit) })}</span>`}
      ${p.deadline && html`<span class="tag ${!isClosed(p) && "urgent"}">${t(isClosed(p) ? "post.closed" : "post.deadline", { date: formatDate(p.deadline) })}</span>`}
    </p>`}
    <details class="original"><summary>${t("post.original")}</summary><blockquote lang="${p.language}" dir="auto">${p.original}</blockquote></details>
    <p class="post-foot">
      ${p.products.map((id) => productById.get(id)).filter((x) => x !== undefined).map((x) => html`<a class="tag" href="#/products?id=${x.id}">${x.code ?? x.name}</a>`)}
      <span class="muted">${p.published_on ? t("post.published", { date: formatDate(p.published_on) }) : t("post.found", { date: formatDate(p.discovered_at) })}</span>
      ${sourceLink(p)}
    </p>
    ${p.also_at.length > 0 && html`<p class="muted">${t("post.also")} ${p.also_at.map((url) => sourceLink({ url, checked_at: p.checked_at }))}</p>`}
  </li>`;
}
