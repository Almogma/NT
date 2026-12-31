import { offerTitle } from "../cards";
import { stepLine } from "../charts";
import { offers, productById, supplierById } from "../data";
import { formatDate, formatStamp } from "../dates";
import { html, type Html } from "../html";
import { t, tn } from "../i18n";
import { flag, language, state } from "../labels";
import { live, type History } from "../live";
import { formatMoney, showPrice } from "../money";
import { homeRegion, msrpSteps, officialSince, premiumHistory, regionOf } from "../msrp";
import { known, measure, premiumBadge } from "../premiums";
import { empty, firstOf, section } from "../view";
import { percent } from "./against";

/** One chart per listing: what the store asked over time, against Bandai's price where there is one. */
export function historyOf(fits: (h: History) => boolean): Html {
  // What moved most says the most.
  const listed = live.history.filter((h) => fits(h) && h.points.some((p) => p.price !== null)).toSorted((a, b) => b.points.length - a.points.length);
  if (!listed.length) return empty(t("prices.history.none"), { text: t("nav.sources"), hash: "#/sources" }, "trend");
  return html`<p class="muted">${t("msrp.asking")}</p>${firstOf(listed, 6, (some) => html`${some.map((h) => {
    const p = productById.get(h.product);
    const s = supplierById.get(h.supplier);
    if (!p || !s) return null;
    // A shop that switches currency starts a new line, since the amounts cannot be joined.
    const currency = h.points.findLast((x) => x.price !== null)!.price!.currency;
    const points = h.points.filter((x) => x.price?.currency === currency);
    const last = points.at(-1)!.price!;
    const now = measure({ product: p.id, unit: h.unit, price: last, country: s.country });
    const region = known(now) ? now.reference.region : p.language === "ja" || !s.country ? homeRegion(p.language) : regionOf(s.country);
    const official = msrpSteps(p, h.unit, region);
    const since = officialSince(p, region);
    const minor = currency === "JPY" || currency === "KRW" ? 1 : 100;
    const over = premiumHistory(points.map((x) => ({ at: x.at, price_minor: Math.round(x.price!.amount * minor), currency })), official, { currency });
    const name = `${offerTitle(p, h.unit)}, ${s.name}`;
    const readings = over.points.flatMap((x) => (x.amount === null ? [] : [{ at: x.at, value: x.amount }]));
    const percents = over.points.flatMap((x) => (x.percent === null ? [] : [{ at: x.at, value: x.percent }]));
    const read = offers.find((o) => o.supplier === h.supplier && o.product === h.product && o.unit === h.unit)?.checked_at ?? null;
    const show = (value: number) => formatMoney(value, currency);
    return section(name, html`<p class="tags">${flag(s.country)} ${language(p.language)} ${premiumBadge(now)}</p>
      ${readings.length > 1
        ? html`${stepLine(readings, show, name, over.msrp === null ? null : { steps: over.msrp_line, label: t(official.at(-1)?.reference.basis === "calculated" ? "msrp.line.calculated" : "msrp.line", { price: show(over.msrp) }) }, read)}
            ${percents.length > 1 && html`<h3>${t("msrp.history.percent")}</h3>${stepLine(percents, (v) => `${v > 0 ? "+" : ""}${Math.round(v)}%`, t("msrp.history.percent"), { steps: [{ from: null, amount: 0 }], label: t("msrp.at") }, read)}`}
            <dl class="facts big">
              <div><dt>${t("msrp.lowest")}</dt><dd>${show(over.lowest!)}</dd></div>
              <div><dt>${t("msrp.average")}</dt><dd>${show(over.average!)}</dd></div>
              <div><dt>${t("msrp.highest")}</dt><dd>${show(over.highest!)}</dd></div>
              ${over.average_percent !== null && html`<div><dt>${t("msrp.average.premium")}</dt><dd>${percent(over.average_percent)}</dd></div>`}
            </dl>`
        : html`<p class="quiet">${t("prices.history.one", { price: show(readings[0]!.value), date: formatDate(readings[0]!.at) })}</p>`}
      ${over.msrp !== null && since && Date.parse(points[0]!.at) < Date.parse(since) && html`<p class="fine">${t("msrp.history.before", { date: formatDate(since) })}</p>`}
      ${over.msrp === null && html`<p class="fine">${t("msrp.history.none")}</p>`}
      <details><summary>${t("prices.history.table")}</summary><table><tbody>${points.toReversed().map((x) => html`<tr><td>${formatStamp(x.at)}</td><td class="num">${showPrice(x.price!)}</td><td>${state(x.state)}</td></tr>`)}</tbody></table></details>`, null, "history");
  })}`, (n) => tn("prices.rest", n))}`;
}
