/** What a sum of money can buy to the door, as a few plans side by side with what each one gives up. */
import { GOALS, MOST_UNITS, planFor, SAFE_SCORE, signature, type Candidate, type Goal, type Plan } from "../budget";
import { offerName } from "../cards";
import { unprotected } from "../credibility";
import { factsOf } from "../explorer";
import { mainProduct, offers, productById, products, supplierById } from "../data";
import { doorFor } from "../doors";
import { formatDate } from "../dates";
import { html, type Html } from "../html";
import { formatNumber, t, tn, type Key } from "../i18n";
import { icon } from "../icons";
import { flag, productLabel } from "../labels";
import { convert, CURRENCIES, formatMoney, priceText, rates } from "../money";
import { offerKey } from "../offers";
import { stockOf } from "../stock";
import { boxesIn } from "../units";
import { link, options, outside, section, select } from "../view";

const n = formatNumber;
/** Why an open listing is in no plan. The first that applies is told. */
const LEFT_OUT = ["high_risk", "unrated", "low_score", "unprotected", "no_price", "no_way", "unsure"] as const;
type LeftOut = (typeof LEFT_OUT)[number];
const SCORES = ["70", "80", "90"] as const;

interface Pool { in: Candidate[]; out: { key: string; why: LeftOut }[] }
const minor = (goal: Goal): Key => `budget.goal.${goal}`;

function pool(product: string, least: number, gaps: boolean, risky: boolean): Pool {
  const found: Pool = { in: [], out: [] };
  for (const o of offers) {
    const boxes = o.product === product ? boxesIn(o.unit, productById.get(product)!) : null;
    if (!boxes || stockOf(o) !== "open") continue;
    const facts = factsOf(supplierById.get(o.supplier)!);
    const { score } = facts.trust;
    const cost = (units: number) => {
      // The best way for this many. A way with a gap counts only when the reader accepts gaps.
      const way = doorFor({ ...o, units })?.ways.find((w) => gaps || !w.missing.length);
      return way ? { total: way.total, sure: !way.missing.length } : null;
    };
    const door = doorFor({ ...o, units: 1 });
    const why: LeftOut | null = facts.s.status === "high_risk" || facts.s.status === "blacklisted" ? "high_risk"
      : score === null ? "unrated" : score < least ? "low_score"
      : !risky && unprotected(facts.s) ? "unprotected"
      : !o.price || o.price_kind === "deposit" ? "no_price"
      : !door?.ways.length ? "no_way" : !cost(1) ? "unsure" : null;
    if (why) found.out.push({ key: offerKey(o), why });
    else found.in.push({ id: offerKey(o), supplier: o.supplier, boxes, score: score!, cost, most: Math.max(0, Math.min(o.max_per_customer ?? MOST_UNITS, o.quantity ?? MOST_UNITS, MOST_UNITS)) });
  }
  return found;
}

const shekels = (amount: number): string => formatMoney(Math.ceil(amount), "ILS");
const sum = (amount: number, sure: boolean): string => (sure ? shekels(amount) : t("routes.atleast", { amount: shekels(amount) }));

function planCard(plan: Plan, budget: number, best: Plan, same: Goal[]): Html {
  const each = plan.total / plan.boxes;
  const stores = new Set(plan.orders.map((o) => o.candidate.supplier)).size;
  const gives = [
    plan !== best && plan.boxes < best.boxes && tn("budget.fewer", best.boxes - plan.boxes),
    plan !== best && best.total / best.boxes < each - 1 && t("budget.dearer", { price: shekels(each - best.total / best.boxes) }),
    stores === 1 && plan.boxes > 1 && t("budget.onestore"),
    plan.orders.some((o) => o.candidate.score < SAFE_SCORE) && t("budget.lowest", { n: n(Math.min(...plan.orders.map((o) => o.candidate.score))) }),
    !plan.sure && t("budget.gaps"),
  ].filter((x) => x !== false);
  return html`<li class="card plan-card"><div class="card-body">
    <h3>${[plan.goal, ...same].map((g) => t(minor(g))).join(". ")}</h3>
    <p class="plan-total"><strong>${tn("budget.boxes", plan.boxes)}</strong><span>${sum(plan.total, plan.sure)}</span></p>
    <dl class="facts tight"><div><dt>${t("routes.perbox")}</dt><dd>${sum(each, plan.sure)}</dd></div><div><dt>${t("budget.left")}</dt><dd>${shekels(Math.max(0, budget - plan.total))}</dd></div></dl>
    <ul class="plan-orders">${plan.orders.map((o) => {
      const offer = offers.find((x) => offerKey(x) === o.candidate.id)!;
      const store = supplierById.get(offer.supplier)!;
      const way = doorFor({ ...offer, units: o.units })!.ways.find((w) => o.sure === !w.missing.length)!;
      return html`<li><b>${n(o.units)} ×</b> <span>${outside(offer.url, offerName(productById.get(offer.product)!, offer.unit, offer))}<small class="block"><a href="#/suppliers?id=${store.id}">${store.name}</a> ${flag(store.country)} ${t("deal.trust", { n: n(o.candidate.score) })}. ${priceText(offer.price!)}. ${t(`door.way.${way.way}`)}${offer.max_per_customer === null && o.units > 1 && html`. ${t("launch.limit.none")}`}</small></span><b>${sum(o.total, o.sure)}</b></li>`;
    })}</ul>
    ${gives.length > 0 && html`<h4>${t("budget.gives")}</h4><ul class="points points-limit">${gives.map((g) => html`<li>${icon("question")}<span>${g}</span></li>`)}</ul>`}
  </div></li>`;
}

export function budgetPage(params: URLSearchParams): Html {
  const known = products.filter((p) => offers.some((o) => o.product === p.id && boxesIn(o.unit, p)));
  const product = known.some((p) => p.id === params.get("product")) ? params.get("product")! : mainProduct;
  const currency = CURRENCIES.find((c) => c === params.get("in")) ?? "ILS";
  const amount = Number(params.get("budget")) || 0;
  const least = Number(SCORES.find((s) => s === params.get("score")) ?? 70);
  const budget = convert({ amount, currency }, "ILS");
  const { in: usable, out } = pool(product, least, params.has("gaps"), params.has("open"));
  const form = html`<form class="filters budget-form" data-filters data-plain><input type="hidden" name="view" value="budget" />
    <label>${t("budget.amount")}<span class="unit"><input type="number" name="budget" inputmode="decimal" min="0" step="any" value="${amount || ""}" placeholder="3000" /><select name="in" aria-label="${t("calc.currency")}">${options(CURRENCIES.map((c): [string, string] => [c, c]), currency)}</select></span></label>
    ${select(t("filter.product"), "product", known.map((p): [string, string] => [p.id, productLabel(p)]), new URLSearchParams({ product }))}
    ${select(t("budget.score"), "score", SCORES.map((s): [string, string] => [s, t("budget.score.from", { n: s })]), new URLSearchParams({ score: String(least) }))}
    <label class="toggle"><input type="checkbox" name="gaps" value="1" ${params.has("gaps") && "checked"} /><span>${t("budget.allow.gaps")}</span></label>
    <label class="toggle"><input type="checkbox" name="open" value="1" ${params.has("open") && "checked"} /><span>${t("budget.allow.unprotected")}</span></label></form>`;
  const reasons = LEFT_OUT.map((why) => ({ why, all: out.filter((x) => x.why === why) })).filter((x) => x.all.length);
  const without = reasons.length > 0 && html`<details class="block" ${!usable.length && "open"}><summary>${tn("budget.out", out.length)}</summary>${reasons.map(({ why, all }) => html`<h3>${t(`budget.out.${why}`)}</h3><ul class="claims">${all.map(({ key }) => {
    const o = offers.find((x) => offerKey(x) === key)!;
    return html`<li><a href="#/suppliers?id=${o.supplier}">${supplierById.get(o.supplier)!.name}</a>, ${offerName(productById.get(o.product)!, o.unit, o)}${o.price && html` ${priceText(o.price)}`}</li>`;
  })}</ul>`)}</details>`;
  const plans = (): Html => {
    if (!amount) return html`<p class="quiet">${t("budget.ask")}</p>`;
    if (budget === null) return html`<p class="warn">${t("calc.norate")}</p>`;
    const made = GOALS.map((g) => planFor(g, usable, budget)).filter((p) => p !== null);
    if (!made.length) return html`<p class="quiet">${t(usable.length ? "budget.none.money" : "budget.none.offers")}</p>${out.some((x) => x.why === "unsure") && html`<p><a class="button" href="${link("calculator", params, { gaps: "1" })}">${t("budget.loosen")}</a></p>`}`;
    // Goals that end in the same orders are one plan with several names.
    const groups = [...Map.groupBy(made, signature).values()];
    const best = made.find((p) => p.goal === "most") ?? made[0]!;
    return html`<ul class="plans">${groups.map(([p, ...rest]) => planCard(signature(p!) === signature(best) ? best : p!, budget, best, rest.map((r) => r.goal)))}</ul>`;
  };
  return html`<p class="muted">${t("budget.lead")}</p>${form}
    ${section(t("budget.title"), plans(), null, "open-block")}
    ${without}
    <p class="fine">${t("budget.note")} ${rates()?.date && t("msrp.converted", { date: formatDate(rates()!.date) })}</p>`;
}
