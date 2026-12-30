/**
 * Answers to plain questions, read straight from the records. No model writes them, so nothing can be made up:
 * a question that is not understood, or that the records do not cover, is answered by saying so.
 */
import { agenda } from "./agenda";
import { allPosts } from "./finds";
import { landedUnit } from "./assumptions";
import { offerName } from "./cards";
import { credibilityOf } from "./credibility";
import { mainProduct, offers, productById, products, shownSuppliers, type Money, type Claim, type Language, type Offer, type Supplier } from "./data";
import { daysBetween, formatDate, relativeDays, today } from "./dates";
import { formatNumber, own, t, tn } from "./i18n";
import { openReviews, verdictOf } from "./intel";
import { money, myNumbers } from "./insights";
import { countryName, countryWords, kindName, languageName, stateName } from "./labels";
import { deals } from "./mine";
import { convert, formatAbout, formatMoney, priceText } from "./money";
import { newsSince } from "./news";
import { planFor } from "./budget";
import { pool } from "./plans";
import { signalName } from "./views/dimensions";
import { byPrice, offerKey, openLeads, toLead, type Lead } from "./offers";
import { research } from "./research";
import { shippingStatus } from "./stores";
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
export interface Answer {
  question: Question;
  /** What was understood, so a wrong reading is seen at once. */
  about: string[];
  say: string;
  facts: Fact[];
  /** What the records do not say. */
  gap: string | null;
}

/** In this order: the first that fits wins, so the more specific ones come first. */
export const QUESTIONS = ["unanswered", "committed", "budget", "system", "risks", "landed", "allocation", "distributors", "closing", "paypal", "hot", "changed", "new", "israel", "release", "cheapest"] as const;
export type Question = (typeof QUESTIONS)[number];
const WORDS: Record<Question, RegExp> = {
  unanswered: /not (answered|replied|responded)|no (answer|reply)|unanswered|haven.t (answered|replied)|לא (ענו|ענה|השיבו|הגיבו|חזרו)|ממתינ.* לתשובה/,
  committed: /commit|how much (have i|do i|did i)|i owe|outstanding|deposits? (have i|paid)|התחייב|כמה (שילמתי|אני חייב|הוצאתי|כסף)|יתרה/,
  budget: /budget|what can i (buy|get)|(for|with|have) [\d,.]+ ?(ils|shekel|usd|dollar|eur|₪|\$|€)|תקציב|מה אפשר לקנות|מה לקנות ב/,
  system: /(everything|system|bot|monitoring) .*(work|run|ok|healthy)|system status|הכול עובד|המערכת (עובדת|תקינה)|הבוט עובד|מצב המערכת/,
  risks: /\brisks?\b|warning|suspicious|dangerous|need.* review|סיכונ|סיכון|אזהר|חשוד|מסוכ|דורש.* בדיקה/,
  landed: /landed|total cost|all.?in|including (tax|vat|shipping)|עלות ה?(סופית|כוללת|מלאה)|כולל (מע|משלוח|מס)/,
  allocation: /allocation|allocate|reserve|הקצא|להקצות|לשריין/,
  distributors: /distribut|wholesal|מפיצ|סיטונא/,
  closing: /clos(e|es|ing)|deadline|last (day|chance)|about to end|ending|נסגר|להיסגר|מועד אחרון|עומד.* להסתיים|נגמר/,
  paypal: /paypal|goods (and|&) services|g&s|פייפאל|פיי ?פל/,
  hot: /\bhot\b|best (deal|offer|opportunit)|worth buying|opportunit|חמ(ה|ות)|כדאי לקנות|הזדמנו/,
  changed: /chang|yesterday|updated|differen|השתנ|מאתמול|שינוי|שינויים|התעדכן/,
  new: /\bnew\b|today|discover|found|חדש|היום|התגל|נמצא/,
  israel: /ship.*israel|israel|לישראל|לארץ/,
  release: /releas|launch|come out|when (is|does|will)|מתי|יוצא|השקה|יציאה/,
  cheapest: /cheap|lowest|price|cost|how much|זול|מחיר|כמה עול|נמוך/,
};

interface Scope {
  language: Language | null;
  unit: string | null;
  product: string | null;
  country: string | null;
  /** The question itself, for the few answers that read a number in it. */
  text?: string;
}
const UNITS: [string, RegExp][] = [["blister_case", /(cases?|carton|קייס).{0,12}(blister|בליסטר)|blister (case|carton)/], ["blister", /blister|בליסטר/], ["booster_case", /\bcases?\b|carton|קרטונ|קרטון|קייס/], ["booster_box", /\bbox(es)?\b|קופס|בוקס/], ["starter_deck", /starter|deck|חפיס|סטארטר/], ["booster_pack", /\bpacks?\b|חבילת|חבילה|בוסטר בודד/]];
const JAPAN = /japan|יפנ|יפן/;

export function scopeOf(text: string, question: Question | null): Scope {
  const code = products.filter((p) => p.code && text.includes(p.code.toLowerCase()));
  // "Japanese distributors" are in Japan, while "a Japanese box" is an edition.
  const place = question === "distributors" || question === "allocation" || question === "paypal" || question === "israel";
  const language = /english|אנגלי/.test(text) ? "en" : /\bfrench\b|(^|\s)[בה]?צרפתית/.test(text) ? "fr" : !place && JAPAN.test(text) ? "ja" : null;
  const codes = [...new Set(shownSuppliers.map((s) => s.country).filter((c) => c !== null))].filter((c) => c !== "IL");
  const country = (place && JAPAN.test(text) ? "JP" : codes.find((c) => countryWords(c).toLowerCase().split(" ").some((w) => w.length > 3 && text.includes(w)) && !(c === "JP" && language === "ja"))) ?? null;
  return { language, unit: UNITS.find(([, words]) => words.test(text))?.[0] ?? null, product: (code.find((p) => !language || p.language === language) ?? null)?.code ?? null, country };
}

const inScope = (s: Scope) => (o: Offer): boolean => {
  const l = toLead(o);
  return (!s.language || l.product.language === s.language) && (!s.unit || o.unit === s.unit) && (!s.product || l.product.code === s.product) && (!s.country || l.supplier.country === s.country);
};
const trust = (s: Supplier): string => {
  const { score } = credibilityOf(s.id);
  return score === null ? t("ask.score.none") : t("ask.score", { n: formatNumber(score) });
};
const priced = (l: Lead): string => {
  return l.offer.price ? priceText(l.offer.price) : t("price.none");
};
const offerFact = (l: Lead, value = priced(l)): Fact => ({
  title: `${offerName(l.product, l.offer.unit, l.offer)}, ${l.supplier.name}`, value,
  detail: [l.supplier.country && countryName(l.supplier.country), stateName(l.offer.state), trust(l.supplier), t(`ship.${shippingStatus(l.supplier)}`)].filter(Boolean).join(", "),
  hash: `#/suppliers?id=${l.supplier.id}`, url: l.offer.url, at: l.offer.checked_at,
});
const storeFact = (s: Supplier, value: string, claim: Claim | undefined): Fact => ({
  title: s.name, value, detail: [s.country ? countryName(s.country) : s.region, kindName(s.kind), trust(s)].filter(Boolean).join(", "),
  hash: `#/suppliers?id=${s.id}`, url: claim?.url ?? s.website, at: claim?.checked_at ?? s.verified_at,
});
const byTrust = (a: Supplier, b: Supplier): number => (credibilityOf(b.id).score ?? -1) - (credibilityOf(a.id).score ?? -1) || a.name.localeCompare(b.name);

type Body = Omit<Answer, "question" | "about">;
const SHOWN = 12;
const ANSWERS: Record<Question, (s: Scope) => Body> = {
  cheapest(s) {
    const open = openLeads(offers.filter(inScope(s))).filter((l) => l.offer.price);
    // Different units have no common price, so without one the comparison is by box.
    const leads = (s.unit ? open.toSorted((a, b) => (a.converted ?? Infinity) - (b.converted ?? Infinity)) : open).slice(0, SHOWN);
    const best = leads[0];
    if (!best) {
      const known = offers.filter(inScope(s)).filter((o) => o.price).map((o) => toLead(o)).toSorted(byPrice).slice(0, 5);
      return { say: t("ask.cheapest.none"), facts: known.map((l) => offerFact(l)), gap: known.length ? t("ask.cheapest.closed") : null };
    }
    const rated = leads.find((l) => credibilityOf(l.supplier.id).score !== null);
    const say = [t("ask.cheapest.say", { store: best.supplier.name, item: offerName(best.product, best.offer.unit, best.offer), price: priced(best) })];
    if (rated !== best) say.push(rated ? t("ask.cheapest.rated", { store: rated.supplier.name, price: priced(rated) }) : t("ask.cheapest.unrated"));
    return { say: say.join(" "), facts: leads.map((l) => offerFact(l)), gap: t("ask.cheapest.gap") };
  },
  landed(s) {
    const leads = openLeads(offers.filter(inScope(s))).flatMap((l) => {
      const cost = l.offer.price && landedUnit(l.offer.price);
      return cost ? [{ l, cost: cost.total / (l.converted! / (l.perBox ?? l.converted!)) }] : [];
    }).filter((x) => x.l.perBox !== null).toSorted((a, b) => a.cost - b.cost).slice(0, SHOWN);
    return leads.length
      ? { say: t("ask.landed.say", { store: leads[0]!.l.supplier.name, price: formatAbout(leads[0]!.cost, "ILS") }), facts: leads.map(({ l, cost }) => offerFact(l, t("ask.landed.value", { price: formatAbout(cost, "ILS") }))), gap: t("ask.landed.gap") }
      : { say: t("ask.landed.none"), facts: [], gap: null };
  },
  paypal(s) {
    const found = shownSuppliers.filter((x) => (!s.country || x.country === s.country) && (x.accepts_paypal || x.payments.some((p) => p.method === "paypal"))).toSorted(byTrust);
    return { say: found.length ? tn("ask.paypal.say", found.length) : t("ask.paypal.none"), facts: found.map((x) => { const p = x.payments.find((y) => y.method === "paypal"); return storeFact(x, p ? own(p.evidence) : t("pay.paypal"), p?.evidence); }), gap: t("ask.paypal.gap") };
  },
  distributors(s) {
    const found = shownSuppliers.filter((x) => (!s.country || x.country === s.country) && (x.kind === "distributor" || x.wholesale === true)).toSorted((a, b) => Number(b.status === "verified_supplier") - Number(a.status === "verified_supplier") || byTrust(a, b));
    const official = found.filter((x) => x.status === "verified_supplier").length;
    return {
      say: found.length ? [tn("ask.distributors.say", found.length), official ? tn("ask.distributors.official", official) : t("ask.distributors.unofficial")].join(" ") : t("ask.distributors.none"),
      facts: found.map((x) => storeFact(x, x.contacts.length ? x.contacts.map((c) => c.value).join(", ") : t("ask.nocontact"), x.claims[0])), gap: t("ask.distributors.gap"),
    };
  },
  allocation(s) {
    const taking = offers.filter(inScope({ ...s, unit: null })).filter((o) => o.state === "interest_list" || o.state === "preorder").map((o) => toLead(o));
    const stores = [...new Map(taking.map((l) => [l.supplier.id, l])).values()].toSorted((a, b) => byTrust(a.supplier, b.supplier));
    return { say: stores.length ? tn("ask.allocation.say", stores.length) : t("ask.allocation.none"), facts: stores.map((l) => offerFact(l, l.supplier.contacts[0]?.value ?? t("ask.nocontact"))), gap: t("ask.allocation.gap") };
  },
  closing(s) {
    const now = today();
    const events = new Set(allPosts().filter((p) => p.kind === "event").map((p) => `post-${p.id}`));
    const due = agenda().filter((e) => e.kind === "deadline" && e.origin !== "personal" && !events.has(e.id) && e.start >= now && daysBetween(now, e.start) <= 30 && (!s.language || e.language === s.language || e.language === null));
    return { say: due.length ? t("ask.closing.say", { title: due[0]!.title, when: relativeDays(now, due[0]!.start) }) : t("ask.closing.none"), facts: due.map((e) => ({ title: e.title, value: formatDate(e.start), detail: relativeDays(now, e.start), hash: e.hash ?? "#/calendar?view=list", url: e.source?.url ?? null, at: e.source?.checked_at ?? null })), gap: t("ask.closing.gap") };
  },
  new: () => news("today"),
  changed: () => news("1"),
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
    const waiting = myNumbers(deals).waiting.toSorted((a, b) => a.updatedAt.localeCompare(b.updatedAt));
    return { say: !deals.length ? t("ask.deals.none") : waiting.length ? tn("ask.unanswered.say", waiting.length) : t("ask.unanswered.none"), facts: waiting.map((d) => ({ title: d.supplierName, value: tn("ask.waiting", daysBetween(today(new Date(d.updatedAt)), today())), detail: d.contact, hash: `#/crm?id=${d.id}`, url: null, at: d.updatedAt })), gap: waiting.length ? t("an.answers.note") : null };
  },
  budget(s) {
    const sum = budgetIn(s.text ?? "");
    const product = products.find((p) => p.code && p.code === (s.product ?? productById.get(mainProduct)!.code) && p.language === (s.language ?? "en"))?.id ?? mainProduct;
    const budget = sum && convert(sum, "ILS");
    if (!sum || budget === null) return { say: t(sum ? "calc.norate" : "ask.budget.sum"), facts: [], gap: null };
    const { in: usable, out } = pool(product, 70, false, false);
    const plan = planFor("most", usable, budget);
    return {
      say: plan ? t("ask.budget.say", { sum: formatMoney(sum.amount, sum.currency), boxes: tn("budget.boxes", plan.boxes), total: formatMoney(Math.ceil(plan.total), "ILS") }) : t(usable.length ? "budget.none.money" : "budget.none.offers"),
      facts: (plan?.orders ?? []).map((o) => offerFact(toLead(offers.find((x) => offerKey(x) === o.candidate.id)!), `${formatNumber(o.units)} × ${formatMoney(Math.ceil(o.total / o.units), "ILS")}`)),
      gap: out.length ? tn("ask.budget.gap", out.length) : null,
    };
  },
  system() {
    const { intel } = research;
    if (!intel) return { say: t(research.loaded ? "agent.failed" : "agent.loading"), facts: [], gap: null };
    return {
      say: t(`ops.state.${verdictOf(intel)}`), gap: null,
      facts: intel.operations.steps.map((x) => ({ title: t(`ops.step.${x.id}`), value: t(`ops.state.${verdictOf(intel) === "unknown" ? "unknown" : x.state}`), detail: "", hash: "#/agents?tab=health", url: null, at: intel.operations.at })),
    };
  },
  risks() {
    const { intel } = research;
    if (!intel) return { say: t(research.loaded ? "agent.failed" : "agent.loading"), facts: [], gap: null };
    const open = openReviews(intel).filter((r) => r.kind === "risk");
    return {
      say: open.length ? tn("ask.risks.say", open.length) : t("ask.risks.none"),
      facts: open.slice(0, SHOWN).map((r) => ({ title: shownSuppliers.find((x) => x.id === r.supplier)?.name ?? t("unknown"), value: r.because.map((b) => signalName(b)).join(". "), detail: "", hash: r.supplier ? `#/suppliers?id=${r.supplier}` : "#/agents?tab=review", url: r.url, at: r.at ?? null })),
      gap: t("ask.risks.gap"),
    };
  },
  hot() {
    const file = research.opportunities;
    if (!file) return { say: t(research.loaded ? "agent.failed" : "agent.loading"), facts: [], gap: null };
    const hot = file.items.filter((i) => ["super_hot", "hot", "hot_forwarding"].includes(i.tier));
    const shown = (hot.length ? hot : file.items.filter((i) => i.stage === "active" && i.tier !== "expired" && i.tier !== "needs_verification")).slice(0, 5);
    return { say: hot.length ? tn("ask.hot.say", hot.length) : t("ask.hot.none"), facts: shown.map((i) => ({ title: `${products.find((p) => p.id === i.product)?.code ?? i.product} ${i.unit ? kindName(i.unit) : ""}, ${i.supplier_name}`, value: t(i.grade ? `grade.${i.grade}` : `opp.tier.${i.tier}`), detail: t("ask.checks", { n: i.checks.filter((c) => c.passed === true).length, all: i.checks.length }), hash: `#/opportunities?id=${encodeURIComponent(i.id)}`, url: i.url, at: i.verified_at })), gap: null };
  },
  israel(s) {
    const found = shownSuppliers.filter((x) => shippingStatus(x) === "confirmed" && (!s.country || x.country === s.country)).toSorted(byTrust);
    return { say: found.length ? tn("ask.israel.say", found.length) : t("ask.israel.none"), facts: found.map((x) => storeFact(x, x.shipping.cost ? own(x.shipping.cost) : t("ask.israel.nocost"), x.shipping.evidence[0])), gap: t("ask.israel.gap") };
  },
  release(s) {
    const found = products.filter((p) => (!s.language || p.language === s.language) && (!s.product || p.code === s.product));
    const dated = found.filter((p) => p.release_date).toSorted((a, b) => a.release_date!.localeCompare(b.release_date!));
    return { say: dated.length ? t("ask.release.say", { item: `${dated[0]!.code ?? dated[0]!.name}, ${languageName(dated[0]!.language)}`, when: formatDate(dated[0]!.release_date!) }) : t("ask.release.none"), facts: dated.map((p) => ({ title: `${p.code ? `${p.code} ` : ""}${p.name}`, value: formatDate(p.release_date!), detail: languageName(p.language), hash: `#/products?id=${p.id}`, url: p.sources[0]?.url ?? null, at: p.sources[0]?.checked_at ?? null })), gap: found.length > dated.length ? tn("ask.release.gap", found.length - dated.length) : null };
  },
};

function news(period: "today" | "1"): Body {
  const all = newsSince(period).filter((n) => period === "1" || n.topic === "new").flatMap((n) => { const f = factsOf(n); return f ? [{ n, f }] : []; });
  if (!research.loaded) return { say: t("agent.loading"), facts: [], gap: null };
  return {
    say: all.length ? tn(period === "today" ? "ask.new.say" : "ask.changed.say", all.length) : t(period === "today" ? "ask.new.none" : "ask.changed.none"),
    facts: all.slice(0, 20).map(({ n, f }) => ({ title: f.title, value: f.after === null ? f.text : t("ask.fromto", { before: f.before ?? t("unknown"), after: f.after }), detail: f.after === null ? "" : f.text, hash: f.hash, url: f.url, at: n.at })),
    gap: research.failed ? t("agent.failed") : all.length > 20 ? tn("ask.more", all.length - 20) : null,
  };
}

/** The first sum in a question. Shekels when it names no currency. */
export function budgetIn(text: string): Money | null {
  const amount = Number(/\d[\d,]*(?:\.\d+)?/.exec(text.replace(/\b[a-z]+-?\d+\b/g, ""))?.[0].replace(/,/g, ""));
  const currency = /\busd\b|dollar|\$|דולר/.test(text) ? "USD" : /\beur\b|euro|€|אירו|יורו/.test(text) ? "EUR" : "ILS";
  return amount > 0 ? { amount, currency } : null;
}

/** A store by its name, when the question is only about it. */
function storeIn(text: string): Supplier | undefined {
  return shownSuppliers.filter((s) => s.name.length > 3 && text.includes(s.name.toLowerCase())).toSorted((a, b) => b.name.length - a.name.length)[0];
}

export const readQuestion = (text: string): Question | null => QUESTIONS.find((q) => WORDS[q].test(text.toLowerCase())) ?? null;

/** Null when the question is not one the records can answer. */
export function answer(asked: string): Answer | { store: Supplier } | null {
  const text = asked.toLowerCase();
  const store = storeIn(text);
  if (store) return { store };
  const question = readQuestion(text);
  if (!question) return null;
  const s = { ...scopeOf(text, question), text };
  const about = [s.product, s.unit && kindName(s.unit), s.language && languageName(s.language), s.country && countryName(s.country)].filter((x): x is string => Boolean(x));
  return { question, about, ...ANSWERS[question](s) };
}
