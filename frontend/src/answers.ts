/**
 * Answers to plain questions, read straight from the records. No model writes them, so nothing can be made up:
 * a question that is not understood, or that the records do not cover, is answered by saying so. asking.ts reads the question.
 */
import { agenda } from "./agenda";
import { allPosts } from "./finds";
import type { Opportunity } from "./agent";
import { nameOf, read, type Question, type Reading, type Refusal, type Scope, budgetIn } from "./asking";
import { offerName } from "./cards";
import { credibilityOf } from "./credibility";
import { boxesIn, mainProduct, offers, productById, products, shownSuppliers, supplierById, type Money, type Claim, type Offer, type Product, type Supplier } from "./data";
import { ago, daysBetween, formatDate, relativeDays, today } from "./dates";
import { formatNumber, list, own, t, term, tn } from "./i18n";
import { openReviews, verdictOf } from "./intel";
import { money, myNumbers } from "./insights";
import { countryName, kindName, languageName, stateName } from "./labels";
import { deals } from "./mine";
import { convert, formatAbout, formatMoney, priceText } from "./money";
import { newsSince } from "./news";
import { planFor } from "./budget";
import { pool } from "./plans";
import { byDoor, gaps } from "./door";
import { bestWay, gapText, sumText } from "./doors";
import { officialPrices } from "./msrp";
import { gateText } from "./views/oppcard";
import { signalName } from "./views/dimensions";
import { holdOf } from "./held";
import { byPrice, isOpen, offerKey, openLeads, toLead, type Lead } from "./offers";
import { stockOf } from "./stock";
import { research } from "./research";
import { shippingStatus, storeChecked, takesPaypal } from "./stores";
import { factsOf } from "./views/news";

export interface Fact {
  title: string;
  value: string;
  detail: string;
  /** The page of this site that holds the record. */
  hash: string | null;
  /** Where it was read, and when. Both are null for the user's own notes. */
  url: string | null;
  at: string | null;
}
/** How far an answer can be relied on: as recorded, worked out from records, worked out with a guess in it, or no answer. */
export type Kind = "fact" | "calculation" | "estimate" | "unknown";
export interface Answer {
  /** Null when the question is refused, with the reason in `say`. */
  question: Question | null;
  kind: Kind;
  /** What was understood, so a wrong reading is seen at once. */
  about: string[];
  say: string;
  facts: Fact[];
  /** What the records do not say. */
  gap: string | null;
  /** Words of the question that the answer leaves out, and that do not change it. Any other one is a reason to refuse. */
  unread: string[];
}

const storeFits = (s: Scope) => (x: Supplier): boolean =>
  (!s.country || (x.country === s.country) !== Boolean(s.elsewhere) && x.country !== null) && (s.ships === undefined || shippingStatus(x) === (s.ships ? "confirmed" : "no")) && (s.paypal === undefined || takesPaypal(x) === s.paypal)
  && (s.trust !== "official" || x.status === "verified_supplier") && (s.trust !== "scored" || (credibilityOf(x.id).score ?? 0) >= SCORED);
const inScope = (s: Scope) => (o: Offer): boolean => {
  const l = toLead(o);
  return storeFits(s)(l.supplier) && (!s.named || nameOf(l.product.name) === s.named) && (!s.stocked || o.state === "in_stock") && (!s.preorder || o.state === "preorder") && (!s.language || l.product.language === s.language) && (!s.unit || o.unit === s.unit) && (!s.product || l.product.code === s.product);
};
/** The stores a question is about. One that names a product is about stores where it can be ordered. */
const storesIn = (s: Scope): Supplier[] => {
  const selling = s.product || s.named || s.unit || s.language || s.stocked || s.preorder ? new Set(offers.filter((o) => isOpen(o) && inScope(s)(o)).map((o) => o.supplier)) : null;
  return shownSuppliers.filter((x) => storeFits(s)(x) && (!selling || selling.has(x.id)));
};
const trust = (s: Supplier): string => {
  const { score } = credibilityOf(s.id);
  return score === null ? t("ask.score.none") : t("ask.score", { n: formatNumber(score) });
};
const priced = (l: Lead): string => {
  return l.offer.price ? priceText(l.offer.price) : t("price.none");
};
/** Why the ranking holds it back, if it does. */
const warningOf = (l: Lead): string | null => { const hold = holdOf(l.offer); return hold && t(`hold.${hold}`); };
const heldBack = (l: Lead): boolean => holdOf(l.offer) !== null;
const heldGap = (held: Lead[]): string | false => held.length > 0 && tn("ask.held", held.length);
const offerFact = (l: Lead, value = priced(l)): Fact => ({
  title: `${offerName(l.product, l.offer.unit, l.offer)}, ${l.supplier.name}`, value,
  detail: [l.supplier.country && countryName(l.supplier.country), stockOf(l.offer) === "lapsed" ? t("stock.lapsed") : stateName(l.offer.state), l.offer.price_kind === "deposit" && t("price.deposit"), trust(l.supplier), t(`ship.${shippingStatus(l.supplier)}`), warningOf(l)].filter(Boolean).join(", "),
  hash: `#/suppliers?id=${l.supplier.id}`, url: l.offer.url, at: l.offer.checked_at,
});
const storeFact = (s: Supplier, value: string, claim: Claim | undefined): Fact => ({
  title: s.name, value, detail: [s.country ? countryName(s.country) : s.region, kindName(s.kind), trust(s)].filter(Boolean).join(", "),
  hash: `#/suppliers?id=${s.id}`, url: claim?.url ?? s.website, at: claim?.checked_at ?? s.verified_at,
});
const byTrust = (a: Supplier, b: Supplier): number => (credibilityOf(b.id).score ?? -1) - (credibilityOf(a.id).score ?? -1) || a.name.localeCompare(b.name);

/** Stores that may refuse PayPal, or shipping to Israel, without saying so are not counted as refusing. */
const silence = (s: Scope): string | null => {
  const asked = (test: (x: Supplier) => boolean): number => storesIn({ ...s, ships: undefined, paypal: undefined }).filter(test).length;
  if (s.paypal === false) return tn("ask.silent", asked((x) => takesPaypal(x) === null && (s.ships !== true || shippingStatus(x) === "confirmed")));
  return s.ships === false ? tn("ask.silent", asked((x) => !["confirmed", "no"].includes(shippingStatus(x)))) : null;
};

type Body = Pick<Answer, "say" | "facts" | "gap"> & { kind?: Kind; about?: string[] };
const SHOWN = 12;
/** The owner's rule for a store worth a push. */
const SCORED = 70;
/** After this many days a store counts as not read recently. */
const OLD = 7;
const PAYMENT_FIELDS = ["payments", "paypal", "deposit", "preorder"];
const LEAVING_FIELDS = ["cancellation", "refund"];
/** A deposit is not a price. */
const payable = (l: Lead): boolean => l.offer.price !== null && l.offer.price_kind !== "deposit";
const ANSWERS: Record<Question, (s: Scope) => Body> = {
  cheapest(s) {
    const [held, open] = [true, false].map((x) => openLeads(offers.filter(inScope(s))).filter((l) => payable(l) && heldBack(l) === x)) as [Lead[], Lead[]];
    if (!open.length && held.length) return { say: t("ask.held.only"), facts: held.slice(0, SHOWN).map((l) => offerFact(l)), gap: null };
    const sorted = open.toSorted((a, b) => (a.converted ?? Infinity) - (b.converted ?? Infinity));
    const units = [...new Set(sorted.map((l) => l.offer.unit))];
    // A case and a box have no common price, so without a unit each has a line of its own.
    if (!s.unit && units.length > 1) {
      const lowest = units.map((u) => sorted.find((l) => l.offer.unit === u)!);
      return { say: `${t("ask.cheapest.units")} ${lowest.map((l) => t("ask.cheapest.unit", { item: offerName(l.product, l.offer.unit, l.offer), price: priced(l), store: l.supplier.name, trust: trust(l.supplier) })).join(" ")}`, facts: [...lowest, ...sorted.filter((l) => !lowest.includes(l))].slice(0, SHOWN).map((l) => offerFact(l)), gap: t("ask.cheapest.gap") };
    }
    const leads = sorted.slice(0, SHOWN);
    const best = leads[0];
    if (!best) {
      const known = offers.filter(inScope(s)).map((o) => toLead(o)).filter(payable).toSorted(byPrice).slice(0, 5);
      return { say: t("ask.cheapest.none"), facts: known.map((l) => offerFact(l)), gap: known.length ? t("ask.cheapest.closed") : null };
    }
    const rated = leads.find((l) => credibilityOf(l.supplier.id).score !== null);
    const say = [t("ask.cheapest.say", { store: best.supplier.name, item: offerName(best.product, best.offer.unit, best.offer), price: priced(best) })];
    if (rated !== best) say.push(rated ? t("ask.cheapest.rated", { store: rated.supplier.name, price: priced(rated) }) : t("ask.cheapest.unrated"));
    return { say: say.join(" "), facts: leads.map((l) => offerFact(l)), gap: [t("ask.cheapest.gap"), heldGap(held)].filter(Boolean).join(" ") };
  },
  landed(s) {
    // Without a unit, boxes and cases share the price of a box. A unit that was named is compared only with itself.
    const count = s.count ?? 1;
    const all = openLeads(offers.filter(inScope(s))).filter(payable);
    const held = all.filter(heldBack);
    const found = all.filter((l) => !heldBack(l)).flatMap((l) => {
      const boxes = s.unit ? 1 : boxesIn(l.offer.unit, l.product);
      const enough = Math.min(l.offer.max_per_customer ?? Infinity, l.offer.quantity ?? Infinity) >= count;
      const way = payable(l) && boxes && enough ? bestWay({ ...l.offer, units: count }) : null;
      return way ? [{ l, way: { ...way, total: way.total / boxes! } }] : [];
    }).toSorted((a, b) => byDoor(a.way, b.way));
    const best = found[0];
    if (!best) return { say: t(held.length && held.length === all.length ? "ask.held.only" : "ask.landed.none"), facts: held.slice(0, SHOWN).map((l) => offerFact(l)), gap: null };
    const complete = found.filter((x) => gaps(x.way) === 0).length;
    return {
      kind: "estimate",
      say: t(complete ? "ask.landed.say" : "ask.landed.least", { store: best.l.supplier.name, item: offerName(best.l.product, best.l.offer.unit, best.l.offer), price: formatAbout(best.way.total, "ILS"), what: s.count && s.count > 1 ? `${formatNumber(s.count)} × ${kindName(s.unit!)}` : kindName(s.unit ?? "booster_box"), missing: gapText(best.way) }),
      facts: found.slice(0, SHOWN).map(({ l, way }) => { const f = offerFact(l, sumText(way)); return { ...f, detail: [t(`door.way.${way.way}`), gapText(way), f.detail].filter(Boolean).join(". ") }; }),
      gap: [t(count > 1 ? "ask.landed.gap.count" : "ask.landed.gap"), found.length > complete && tn("ask.landed.partial", found.length - complete), heldGap(held)].filter(Boolean).join(" "),
    };
  },
  offers(s) {
    const open = openLeads(offers.filter(inScope(s)));
    const stores = new Set(open.map((l) => l.supplier.id)).size;
    if (!open.length) {
      const known = offers.filter(inScope(s)).slice(0, 5).map((o) => toLead(o));
      return { say: t("ask.offers.none"), facts: known.map((l) => offerFact(l)), gap: known.length ? t("ask.cheapest.closed") : null };
    }
    return { say: tn("ask.offers.say", stores, { offers: formatNumber(open.length) }), facts: open.slice(0, 40).map((l) => offerFact(l)), gap: [open.length > 40 && tn("ask.more", open.length - 40), t("ask.cheapest.gap")].filter(Boolean).join(" ") };
  },
  prices(s) {
    if (!research.changes) return waiting();
    const all = newsSince(String(s.days ?? 7) as "1" | "7" | "30").flatMap((n) => {
      const c = n.published;
      if (!c || c.field !== "price" || !c.before || !c.after || (s.moves === "up" && n.topic !== "dearer") || (s.moves === "down" && n.topic !== "cheaper")) return [];
      const [f, supplier, product] = [factsOf(n), c.supplier ? supplierById.get(c.supplier) : undefined, c.product ? productById.get(c.product) : undefined];
      // Without a store or a product there is no telling whether it is the one asked about.
      if (!f || !movedInScope(s, supplier, product, c.ref)) return [];
      const [before, after] = [amountOf(c.before), amountOf(c.after)];
      const percent = c.price?.percent ?? (c.before.slice(0, 3) === c.after.slice(0, 3) && before ? (after / before - 1) * 100 : null);
      return percent === null || (s.large && Math.abs(percent) < LARGE) ? [] : [{ n, f, percent }];
    }).toSorted((a, b) => Math.abs(b.percent) - Math.abs(a.percent));
    const when = t(`news.period.${s.days ?? 7}`);
    return {
      kind: "calculation",
      say: all.length ? tn("ask.prices.say", all.length, { when, down: formatNumber(all.filter((x) => x.percent < 0).length), up: formatNumber(all.filter((x) => x.percent > 0).length) }) : t("ask.prices.none", { when }),
      facts: all.slice(0, 20).map(({ n, f, percent }) => ({ title: f.title, value: t("ask.fromto", { before: f.before ?? t("unknown"), after: f.after ?? t("unknown") }), detail: `${percent > 0 ? "+" : "−"}${formatNumber(Math.abs(Math.round(percent * 10) / 10))}%`, hash: f.hash, url: f.url, at: n.at })),
      gap: [s.large && t("ask.prices.large", { n: formatNumber(LARGE) }), all.length > 20 && tn("ask.more", all.length - 20), t("ask.prices.gap")].filter(Boolean).join(" "),
    };
  },
  terms(s) {
    if (!research.changes) return waiting();
    const leaving = /refund|cancel|החזר|ביטול/.test(s.text ?? "");
    const fields = leaving ? LEAVING_FIELDS : PAYMENT_FIELDS;
    const all = newsSince(String(s.days ?? 30) as "1" | "7" | "30").flatMap((n) => {
      const [c, store, f] = [n.published, n.supplier ? supplierById.get(n.supplier) : undefined, factsOf(n)];
      return c && f && store && fields.includes(c.field) && storeFits(s)(store) ? [{ n, f, first: c.before === null }] : [];
    });
    const [changed, first] = [all.filter((x) => !x.first), all.filter((x) => x.first).length];
    const stores = new Set(changed.map((x) => x.n.supplier)).size;
    const when = t(`news.period.${s.days ?? 30}`);
    return {
      say: changed.length ? tn(leaving ? "ask.terms.leaving" : "ask.terms.say", stores, { when }) : t("ask.terms.none", { when }),
      facts: changed.slice(0, 20).map(({ n, f }) => ({ title: f.title, value: t("ask.fromto", { before: f.before ?? t("unknown"), after: f.after ?? t("unknown") }), detail: f.text, hash: f.hash, url: f.url, at: n.at })),
      gap: [changed.length > 20 && tn("ask.more", changed.length - 20), first > 0 && tn("ask.terms.first", first)].filter(Boolean).join(" ") || null,
    };
  },
  deposit(s) {
    const all = storesIn(s).flatMap((x) => x.terms.filter((c) => c.topic === "deposit").map((c) => ({ x, c, ...depositIn(c.text, x.country) })));
    const sums = all.flatMap((d) => { const ils = d.sum && convert(d.sum, "ILS"); return ils ? [{ ...d, ils }] : []; }).toSorted((a, b) => a.ils - b.ils);
    const shares = all.filter((d) => d.percent !== null).toSorted((a, b) => a.percent! - b.percent!);
    const rest = all.filter((d) => !sums.some((y) => y.c === d.c) && !shares.includes(d));
    const say = [
      shares[0] && t("ask.deposit.share", { store: shares[0].x.name, n: formatNumber(shares[0].percent!) }),
      sums[0] && t("ask.deposit.sum", { store: sums[0].x.name, price: priceText(sums[0].sum!) }),
    ].filter(Boolean);
    return {
      kind: say.length ? "calculation" : "unknown",
      say: say.length ? say.join(" ") : t("ask.deposit.none"),
      facts: [...shares, ...sums, ...rest].map((d) => storeFact(d.x, own(d.c), d.c)),
      gap: t("ask.deposit.gap"),
    };
  },
  official(s) {
    const found = products.filter((p) => productFits(s, p)).flatMap((p) => officialPrices(p.id).filter((r) => !s.unit || r.unit === s.unit).map((r) => ({ p, r })));
    const known = found.filter(({ r }) => r.price);
    return {
      say: known.length ? tn("ask.official.say", known.length) : t("ask.official.none"),
      facts: (known.length ? known : found).map(({ p, r }) => ({ title: offerName(p, r.unit), value: r.price ? priceText(r.price) : term("msrp.state", r.state), detail: t(`msrp.region.${r.region}`), hash: `#/products?id=${p.id}`, url: r.source.url, at: r.source.checked_at })),
      gap: known.length ? t("ask.official.gap") : null,
    };
  },
  stale(s) {
    const now = Date.now();
    const found = storesIn(s).map((x) => ({ x, at: storeChecked(x) })).filter(({ at }) => !at || now - Date.parse(at) > OLD * 86_400_000).toSorted((a, b) => (a.at ?? "").localeCompare(b.at ?? ""));
    return { say: found.length ? tn("ask.stale.say", found.length, { days: formatNumber(OLD) }) : t("ask.stale.none", { days: formatNumber(OLD) }), facts: found.slice(0, 40).map(({ x, at }) => ({ ...storeFact(x, at ? ago(at, now) : t("ask.stale.never"), undefined), at })), gap: found.length > 40 ? tn("ask.more", found.length - 40) : null };
  },
  why(s) {
    const file = research.opportunities;
    if (!file) return waiting();
    const item = file.items.find((i) => i.stage === "active" && opportunityFits(s, i)) ?? file.items.find((i) => opportunityFits(s, i));
    if (!item) return { say: t("ask.why.none"), facts: [], gap: null };
    const known = { hash: `#/opportunities?id=${encodeURIComponent(item.id)}`, url: item.url, at: item.verified_at, detail: "" };
    const because = (item.grade_because ?? []).map((x) => term("why", x));
    return {
      kind: "calculation",
      say: [t("ask.why.say", { item: opportunityTitle(item), score: formatNumber(item.score), grade: t(item.grade ? `grade.${item.grade}` : `opp.tier.${item.tier}`) }), because.length > 0 && t("ask.why.because", { because: because.join(". ") })].filter(Boolean).join(" "),
      facts: [
        ...item.factors.map((f) => ({ ...known, title: t(`opp.factor.${f.id}`), value: f.earned === null ? t("ask.why.unknown", { of: formatNumber(f.weight) }) : t("ask.why.points", { n: formatNumber(Math.round(f.earned * 10) / 10), of: formatNumber(f.weight) }) })),
        ...item.gates.map((g) => ({ ...known, title: t("ask.why.gate"), value: gateText(g) })),
      ],
      gap: item.coverage < 100 ? t("ask.why.gap", { n: formatNumber(item.coverage) }) : null,
    };
  },
  paypal(s) {
    const asked = storesIn(s);
    if (s.negated) {
      const refuse = asked.filter((x) => takesPaypal(x) === false).toSorted(byTrust);
      return { say: refuse.length ? tn("ask.paypal.no", refuse.length) : t("ask.paypal.no.none"), facts: refuse.map((x) => storeFact(x, t("ask.paypal.refuses"), undefined)), gap: tn("ask.silent", asked.filter((x) => takesPaypal(x) === null).length) };
    }
    const found = asked.filter((x) => takesPaypal(x)).toSorted(byTrust);
    return { say: found.length ? tn("ask.paypal.say", found.length) : t("ask.paypal.none"), facts: found.map((x) => { const p = x.payments.find((y) => y.method === "paypal"); return storeFact(x, p ? own(p.evidence) : t("pay.paypal"), p?.evidence); }), gap: t("ask.paypal.gap") };
  },
  distributors(s) {
    const found = storesIn(s).filter((x) => (x.kind === "distributor" || x.wholesale === true)).toSorted((a, b) => Number(b.status === "verified_supplier") - Number(a.status === "verified_supplier") || byTrust(a, b));
    const official = found.filter((x) => x.status === "verified_supplier").length;
    return {
      say: found.length ? [tn("ask.distributors.say", found.length), official ? tn("ask.distributors.official", official) : t("ask.distributors.unofficial")].join(" ") : t("ask.distributors.none"),
      facts: found.map((x) => storeFact(x, x.contacts.length ? x.contacts.map((c) => c.value).join(", ") : t("ask.nocontact"), x.claims[0])), gap: t("ask.distributors.gap"),
    };
  },
  allocation(s) {
    const taking = offers.filter(inScope(s)).filter((o) => o.state === "interest_list" || o.state === "preorder").map((o) => toLead(o));
    const stores = [...new Map(taking.map((l) => [l.supplier.id, l])).values()].toSorted((a, b) => byTrust(a.supplier, b.supplier));
    return { say: stores.length ? tn("ask.allocation.say", stores.length) : t("ask.allocation.none"), facts: stores.map((l) => offerFact(l, l.supplier.contacts[0]?.value ?? t("ask.nocontact"))), gap: t("ask.allocation.gap") };
  },
  closing(s) {
    const now = today();
    const events = new Set(allPosts().filter((p) => p.kind === "event").map((p) => `post-${p.id}`));
    const due = agenda().filter((e) => e.kind === "deadline" && e.origin !== "personal" && !events.has(e.id) && e.start >= now && daysBetween(now, e.start) <= 30 && (!s.language || e.language === s.language || e.language === null));
    return { say: due.length ? t("ask.closing.say", { title: due[0]!.title, when: relativeDays(now, due[0]!.start) }) : t("ask.closing.none"), facts: due.map((e) => ({ title: e.title, value: formatDate(e.start), detail: relativeDays(now, e.start), hash: e.hash ?? "#/calendar?view=list", url: e.source?.url ?? null, at: e.source?.checked_at ?? null })), gap: t("ask.closing.gap") };
  },
  new: (s) => news(s, "today"),
  changed: (s) => news(s, String(s.days ?? 1) as "1" | "7" | "30"),
  committed() {
    const { rows, unpriced } = money(deals);
    if (!deals.length) return { say: t("ask.deals.none"), facts: [], gap: null };
    return {
      say: rows.length ? t("ask.committed.say", { total: rows.map((r) => formatMoney(r.total, r.currency)).join(" + "), paid: rows.map((r) => formatMoney(r.paid, r.currency)).join(" + "), due: rows.map((r) => formatMoney(r.due, r.currency)).join(" + ") }) : t("ask.committed.none"),
      facts: deals.filter((d) => ["ordered", "allocation_confirmed", "deposit_paid", "fully_paid", "shipped", "delivered"].includes(d.stage)).map((d) => ({ title: d.supplierName, value: d.unitPrice === null ? t("price.none") : formatMoney(d.unitPrice * (d.allocated ?? d.quantity ?? 0), d.currency), detail: t(`stage.${d.stage}`), hash: `#/crm?id=${d.id}`, url: null, at: d.updatedAt })),
      gap: unpriced ? tn("an.money.unpriced", unpriced) : null,
    };
  },
  unanswered() {
    const silent = myNumbers(deals).waiting.toSorted((a, b) => a.updatedAt.localeCompare(b.updatedAt));
    return { say: !deals.length ? t("ask.deals.none") : silent.length ? tn("ask.unanswered.say", silent.length) : t("ask.unanswered.none"), facts: silent.map((d) => ({ title: d.supplierName, value: tn("ask.waiting", daysBetween(today(new Date(d.updatedAt)), today())), detail: d.contact, hash: `#/crm?id=${d.id}`, url: null, at: d.updatedAt })), gap: silent.length ? t("an.answers.note") : null };
  },
  budget(s) {
    const sum = budgetIn(s.text ?? "");
    const code = s.product ?? productById.get(mainProduct)!.code;
    const product = products.find((p) => p.code && p.code === code && p.language === (s.language ?? "en")) ?? (s.language ? null : products.find((p) => p.code && p.code === code));
    const budget = sum && convert(sum, "ILS");
    const about = sum && product ? [formatMoney(sum.amount, sum.currency), product.code!, kindName("booster_box"), languageName(product.language)] : [];
    if (!sum || budget === null) return { about, say: t(sum ? "calc.norate" : "ask.budget.sum"), facts: [], gap: null };
    if (!product) return { say: t("budget.none.offers"), facts: [], gap: null };
    const { in: usable, out } = pool(product.id, 70, false, false);
    const plan = planFor("most", usable, budget);
    return {
      about,
      say: plan ? t("ask.budget.say", { sum: formatMoney(sum.amount, sum.currency), boxes: tn("budget.boxes", plan.boxes), total: formatMoney(Math.ceil(plan.total), "ILS") }) : `${formatMoney(sum.amount, sum.currency)}: ${t(usable.length ? "budget.none.money" : "budget.none.offers")}`,
      facts: (plan?.orders ?? []).map((o) => offerFact(toLead(offers.find((x) => offerKey(x) === o.candidate.id)!), `${formatNumber(o.units)} × ${formatMoney(Math.ceil(o.total / o.units), "ILS")}`)),
      gap: out.length ? tn("ask.budget.gap", out.length) : null,
    };
  },
  system() {
    const { intel } = research;
    if (!intel) return waiting();
    return {
      say: t(`ops.state.${verdictOf(intel)}`), gap: null,
      facts: intel.operations.steps.map((x) => ({ title: t(`ops.step.${x.id}`), value: t(`ops.state.${verdictOf(intel) === "unknown" ? "unknown" : x.state}`), detail: "", hash: "#/agents?tab=health", url: null, at: intel.operations.at })),
    };
  },
  risks(s) {
    const { intel } = research;
    if (!intel) return waiting();
    const open = openReviews(intel).filter((r) => r.kind === "risk" && (r.supplier ? storeFits(s)(supplierById.get(r.supplier)!) : !s.country && !s.trust && !s.ships && !s.paypal));
    return {
      say: open.length ? tn("ask.risks.say", open.length) : t("ask.risks.none"),
      facts: open.slice(0, SHOWN).map((r) => ({ title: shownSuppliers.find((x) => x.id === r.supplier)?.name ?? t("unknown"), value: r.because.map((b) => signalName(b)).join(". "), detail: "", hash: r.supplier ? `#/suppliers?id=${r.supplier}` : "#/agents?tab=review", url: r.url, at: r.at ?? null })),
      gap: t("ask.risks.gap"),
    };
  },
  hot(s) {
    const file = research.opportunities;
    if (!file) return waiting();
    const items = file.items.filter((i) => opportunityFits(s, i));
    const hot = items.filter((i) => ["super_hot", "hot", "hot_forwarding"].includes(i.tier));
    const shown = (hot.length ? hot : items.filter((i) => i.stage === "active" && i.tier !== "expired" && i.tier !== "needs_verification")).slice(0, 5);
    return { say: hot.length ? tn("ask.hot.say", hot.length) : t("ask.hot.none"), facts: shown.map((i) => ({ title: opportunityTitle(i), value: t(i.grade ? `grade.${i.grade}` : `opp.tier.${i.tier}`), detail: t("ask.checks", { n: i.checks.filter((c) => c.passed === true).length, all: i.checks.length }), hash: `#/opportunities?id=${encodeURIComponent(i.id)}`, url: i.url, at: i.verified_at })), gap: null };
  },
  israel(s) {
    const asked = storesIn(s);
    if (s.negated) {
      const refuse = asked.filter((x) => shippingStatus(x) === "no").toSorted(byTrust);
      return { say: refuse.length ? tn("ask.israel.no", refuse.length) : t("ask.israel.no.none"), facts: refuse.map((x) => storeFact(x, t("ship.no"), x.shipping.evidence[0])), gap: tn("ask.silent", asked.filter((x) => !["confirmed", "no"].includes(shippingStatus(x))).length) };
    }
    const found = asked.filter((x) => shippingStatus(x) === "confirmed").toSorted(byTrust);
    return { say: found.length ? tn("ask.israel.say", found.length) : t(s.paypal === undefined ? "ask.israel.none" : "ask.israel.none.all"), facts: found.map((x) => storeFact(x, x.shipping.cost ? own(x.shipping.cost) : t("ask.israel.nocost"), x.shipping.evidence[0])), gap: [silence(s), t("ask.israel.gap")].filter(Boolean).join(" ") };
  },
  release(s) {
    const found = products.filter((p) => productFits(s, p));
    const known = found.filter((p) => p.release_date);
    // Without a product the question is about what is still to come.
    const next = s.product || s.named ? [] : known.filter((p) => p.release_date! >= today());
    const dated = (next.length ? next : known).toSorted((a, b) => a.release_date!.localeCompare(b.release_date!));
    return { say: dated.length ? t("ask.release.say", { item: `${dated[0]!.code ?? dated[0]!.name}, ${languageName(dated[0]!.language)}`, when: formatDate(dated[0]!.release_date!) }) : t("ask.release.none"), facts: dated.map((p) => ({ title: `${p.code ? `${p.code} ` : ""}${p.name}`, value: formatDate(p.release_date!), detail: languageName(p.language), hash: `#/products?id=${p.id}`, url: p.sources[0]?.url ?? null, at: p.sources[0]?.checked_at ?? null })), gap: found.length > known.length ? tn("ask.release.gap", found.length - known.length) : null };
  },
};

function news(s: Scope, period: "today" | "1" | "7" | "30"): Body {
  if (!research.loaded) return waiting();
  const [fresh, when] = [period === "today", t(`news.period.${period}`)];
  const all = newsSince(period).filter((n) => !fresh || n.topic === "new").flatMap((n) => {
    const f = factsOf(n);
    return f && movedInScope(s, n.supplier ? supplierById.get(n.supplier) : undefined, n.product ? productById.get(n.product) : undefined, n.published?.ref ?? n.seen!.id.replaceAll("~", "/")) ? [{ n, f }] : [];
  });
  return {
    say: all.length ? tn(fresh ? "ask.new.say" : "ask.changed.say", all.length, { when }) : t(fresh ? "ask.new.none" : "ask.changed.none", { when }),
    facts: all.slice(0, 20).map(({ n, f }) => ({ title: f.title, value: f.after === null ? f.text : t("ask.fromto", { before: f.before ?? t("unknown"), after: f.after }), detail: f.after === null ? "" : f.text, hash: f.hash, url: f.url, at: n.at })),
    gap: research.failed ? t("agent.failed") : all.length > 20 ? tn("ask.more", all.length - 20) : null,
  };
}

const waiting = (): Body => ({ say: t(research.loaded ? "agent.failed" : "agent.loading"), facts: [], gap: null });
const amountOf = (text: string): number => Number(text.replace(/[^\d.]/g, ""));
/** From this many percent a change of price counts as a large one. */
const LARGE = 5;
const productFits = (s: Scope, p: Product): boolean => (!s.language || p.language === s.language) && (!s.product || p.code === s.product) && (!s.named || nameOf(p.name) === s.named);
const movedInScope = (s: Scope, store: Supplier | undefined, product: Product | undefined, ref: string): boolean =>
  (store ? storeFits(s)(store) : !s.country && !s.ships && !s.paypal && !s.trust) && (product ? productFits(s, product) : !s.language && !s.product && !s.named) && (!s.unit || ref.endsWith(`/${s.unit}`));
const opportunityFits = (s: Scope, i: Opportunity): boolean => {
  const store = i.supplier ? supplierById.get(i.supplier) : undefined;
  return movedInScope(s, store, productById.get(i.product), `/${i.unit ?? ""}`) && (!s.stocked || i.state === "in_stock");
};
const opportunityTitle = (i: Opportunity): string => [productById.get(i.product)?.code ?? productById.get(i.product)?.name ?? i.product, i.unit && kindName(i.unit)].filter(Boolean).join(" ") + `, ${i.supplier_name}`;

const DEPOSIT_CURRENCIES: [RegExp, string][] = [[/HK\$|HKD/, "HKD"], [/\bMYR|\bRM/, "MYR"], [/\bMXN|pesos/, "MXN"], [/S\$|SGD/, "SGD"], [/C\$|CAD/, "CAD"], [/A\$|AUD/, "AUD"], [/US\$|USD|\$/, "USD"], [/€|EUR/, "EUR"], [/£|GBP/, "GBP"], [/¥|JPY|yen/, "JPY"]];
/** The share or the sum that a store's own words give as its deposit. The first sum is that of a box. */
export function depositIn(text: string, country: string | null): { percent: number | null; sum: Money | null } {
  const percent = /([\d.]+)%/.exec(text);
  const sum = /(HK\$|US\$|S\$|C\$|A\$|[$€£¥]|RM|MYR|MXN|HKD|SGD|USD|EUR|GBP|CAD|AUD|JPY) ?(\d[\d,]*(?:\.\d+)?)|(\d[\d,]*) (pesos|yen)/.exec(text);
  const mark = sum && (sum[1] ?? sum[4]!);
  // Several countries have a peso, and only the store's own says which.
  const currency = mark && !(mark === "pesos" && country !== "MX") ? DEPOSIT_CURRENCIES.find(([words]) => words.test(mark))?.[1] : null;
  return { percent: percent ? Number(percent[1]) : null, sum: currency && !percent ? { amount: Number((sum![2] ?? sum![3]!).replace(/,/g, "")), currency } : null };
}

const CALCULATED: readonly Question[] = ["cheapest", "budget", "committed", "hot"];
/** What of the question an answer looks at. All of it when it is not here. */
const STORE_PARTS = ["country", "ships", "paypal", "trust"] as const;
const USES: Partial<Record<Question, readonly (keyof Scope)[]>> = {
  system: [], committed: [], unanswered: [], budget: ["product", "language"], closing: ["language"], risks: STORE_PARTS, terms: STORE_PARTS,
  official: ["product", "named", "unit", "language"], release: ["product", "named", "language"],
};
const refusal = (r: Refusal, { scope, missing }: Reading, names: string[] = []): Omit<Answer, "about"> => {
  const nothing = { question: null, kind: "unknown", gap: null, unread: [] as string[] } as const;
  if (r === "unread") return { ...nothing, facts: [], say: t("ask.no.unread", { names: list(names) }) };
  if (r === "missing") return { ...nothing, facts: [], say: tn("ask.no.missing", missing.length, { names: list(missing) }) };
  // The nearest records are shown for what they are, and never as the answer.
  const near = r === "past" ? ANSWERS.prices({ ...scope, days: 30 }) : r === "premise" ? ANSWERS.official({ ...scope }) : null;
  return near?.facts.length ? { ...nothing, say: t(`ask.no.${r}`), facts: near.facts, gap: t(r === "past" ? "ask.no.past.near" : "ask.no.premise.near") } : { ...nothing, facts: [], say: t(`ask.no.${r}`) };
};

/** Null when the question is not one the records can answer. */
export function answer(asked: string): Answer | { store: Supplier; note: string | null } | null {
  const reading = read(asked);
  const { store, scope: s, question } = reading;
  if (store && reading.refused !== "missing" && reading.refused !== "one") {
    if (!shownSuppliers.includes(store)) return { question: null, kind: "unknown", about: [], say: t("ask.hidden", { name: store.name }), facts: [], gap: null, unread: [] };
    return { store, note: reading.refused && t(`ask.no.${reading.refused}`) };
  }
  // The plan of a budget is of boxes in any case.
  const uses = question === "budget" && s.unit === "booster_box" ? [...USES.budget!, "unit"] : question && USES[question];
  const country = s.country && countryName(s.country);
  const parts: [keyof Scope, string | null | undefined | false][] = [
    ["product", s.product], ["named", s.named && products.find((p) => nameOf(p.name) === s.named)?.name], ["unit", s.unit && (s.count ? `${formatNumber(s.count)} × ${kindName(s.unit)}` : kindName(s.unit))], ["language", s.language && languageName(s.language)], ["country", country && (s.elsewhere ? t("ask.about.elsewhere", { country }) : country)],
    ["ships", s.ships !== undefined && t(s.ships ? "ask.about.ships" : "ship.no")], ["paypal", s.paypal !== undefined && t(s.paypal ? "pay.paypal" : "ask.paypal.refuses")], ["stocked", s.stocked && t("state.in_stock")], ["preorder", s.preorder && t("state.preorder")], ["trust", s.trust && t(`ask.about.${s.trust}`, { n: formatNumber(SCORED) })],
    ["negated", s.negated && t(question === "israel" ? "ship.no" : "ask.paypal.refuses")],
  ];
  const named = (used: boolean) => parts.flatMap(([k, text]) => (text && (!uses || uses.includes(k)) === used ? [text] : []));
  // Whatever the answer cannot take into account may change its meaning, so there is none.
  const unread = question ? [...new Set([...named(false), ...reading.unread])] : [];
  const refused = reading.refused ?? (unread.length ? "unread" : null);
  const about = named(true);
  if (refused) return { ...refusal(refused, reading, unread), about: refused === "missing" || refused === "one" || refused === "unread" ? [] : about };
  if (!question) return null;
  const body = ANSWERS[question](s);
  return { question, about, unread: reading.aside, ...body, kind: !body.facts.length ? "unknown" : body.kind ?? (question === "budget" ? "estimate" : CALCULATED.includes(question) ? "calculation" : "fact") };
}
