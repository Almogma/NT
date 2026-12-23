import { productArt } from "./art";
import type { Money } from "./data";
import { productById } from "./data";
import { formatDate, today } from "./dates";
import { html, type Html } from "./html";
import { formatNumber, pick, t, term } from "./i18n";
import { icon, platformIcon } from "./icons";
import { kindInText, language, seal } from "./labels";
import { convert, formatAbout, formatPrice } from "./money";
import { displayCurrency } from "./offers";
import { postPremiums } from "./premiums";
import { findOf } from "./finds";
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
  const mine = findOf(p);
  const about = p.products.map((id) => productById.get(id)).filter((x) => x !== undefined);
  return html`<li class="post card post-${p.kind}">
    <div class="post-head">
      <span class="avatar">${channel ? platformIcon(channel.platform) : icon("note")}</span>
      <div class="post-channel">${channel && html`<b><bdi>${channel.name}</bdi></b>`}${mine && html`<b dir="auto">${mine.seller || t("find.mine")}</b>`}
        <span class="muted">${channel && `${term("platform", channel.platform)}, `}${mine?.seller && `${t("find.mine")}, `}${p.published_on ? t("post.published", { date: formatDate(p.published_on) }) : t("post.found", { date: formatDate(p.discovered_at) })}</span></div>
      ${language(p.language)}
    </div>
    <div class="post-main ${about[0] && "has-art"}">
      <div><p class="tags"><span class="tag kind-${p.kind}">${term("post.kind", p.kind)}</span>${seal(p.status)}</p>
        <p class="post-text" ${mine && "dir=auto"}>${pick(p.summary)}</p></div>
      ${about[0] && html`<a class="post-art stage-${about[0].language}" href="#/products?id=${about[0].id}" tabindex="-1" aria-hidden="true">${productArt(about[0], p.unit ?? undefined)}</a>`}
    </div>
    ${(p.price || p.deposit || p.deadline || p.quantity !== null) && html`<div class="post-offer">
      ${p.price && html`<strong>${p.unit && `${kindInText(p.unit)}: `}${priceText(p.price)}</strong>`}
      <p class="tags">${postPremiums(p, channel?.country ?? mine?.country ?? null)}
      ${p.quantity !== null && html`<span class="tag">${t("find.quantity", { n: formatNumber(p.quantity) })}</span>`}
      ${p.deposit && html`<span class="tag">${t("post.deposit", { price: formatPrice(p.deposit) })}</span>`}
      ${p.deadline && html`<span class="tag ${!isClosed(p) && "urgent"}">${icon("clock")}${t(isClosed(p) ? "post.closed" : "post.deadline", { date: formatDate(p.deadline) })}</span>`}</p>
    </div>`}
    ${p.original && html`<details class="original"><summary>${t("post.original")}</summary><blockquote lang="${p.language}" dir="auto">${p.original}</blockquote></details>`}
    <div class="post-foot">
      ${about.map((x) => html`<a class="tag" href="#/products?id=${x.id}">${x.code ?? x.name}</a>`)}
      ${p.url && sourceLink(p)}
      ${mine && html`<button type="button" class="small" data-find="${mine.id}">${t("find.edit")}</button>`}
    </div>
    ${p.also_at.length > 0 && html`<p class="muted">${t("post.also")} ${p.also_at.map((url) => sourceLink({ url, checked_at: p.checked_at }))}</p>`}
  </li>`;
}
