// telegram/api.ts
var e = class extends Error {
	code;
	retryAfter;
	constructor(e, t, n = null) {
		super(e), this.code = t, this.retryAfter = n;
	}
}, t = (t, n = fetch) => async (r, i) => {
	let a;
	try {
		a = await n(`https://api.telegram.org/bot${t}/${r}`, {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify(i),
			signal: AbortSignal.timeout(15e3)
		});
	} catch (t) {
		throw new e(`${r}: no answer (${t instanceof Error ? t.name : "error"})`, 0);
	}
	let o = await a.json().catch(() => ({}));
	if (!a.ok || !o.ok) throw new e(`${r}: ${a.status} ${(o.description ?? "").replaceAll(t, "…").slice(0, 200)}`, a.status, o.parameters?.retry_after ?? null);
	return o.result;
}, n = (e) => e.large && e.photo ? ["sendPhoto", {
	photo: e.photo,
	caption: e.text,
	parse_mode: "HTML",
	reply_markup: { inline_keyboard: e.buttons }
}] : ["sendMessage", r(e)], r = (e) => ({
	text: e.text.length > 4e3 ? i(e.text) : e.text,
	parse_mode: "HTML",
	link_preview_options: e.photo ? {
		url: e.photo,
		prefer_large_media: !0,
		show_above_text: !0
	} : { is_disabled: !0 },
	reply_markup: { inline_keyboard: e.buttons }
});
function i(e) {
	let t = e.split("\n\n");
	for (; t.length > 1 && t.join("\n\n").length > 4e3;) t.pop();
	let n = t.join("\n\n");
	return n.length > 4e3 ? n.replace(/<[^>]*>/g, "").slice(0, 3900) : n;
}
var a = (e) => (e?.credibility ?? 0) >= 70, o = /* @__PURE__ */ new Set([
	"deadline",
	"new_supplier",
	"shipping_update"
]), s = (e) => {
	let t = e.card?.supplier ?? e.supplier;
	return t ? a(t) : !o.has(e.category) || (e.tags?.includes("push") ?? !1);
}, c = (e) => a(e.supplier) && e.tier !== "needs_verification" && e.tier !== "expired", l = /* @__PURE__ */ new Set(["preorder", "in_stock"]), u = (e) => e.active && l.has(e.purchase.state) && e.purchase.quantity !== 0, d = (e) => !e.card || u(e.card) || e.category === "risk" || e.category === "sold_out", f = [
	"super_hot",
	"hot",
	"hot_forwarding",
	"interesting",
	"standard",
	"needs_verification",
	"expired"
], p = new Set(f.slice(0, 3)), m = (e, t) => Number(c(t)) - Number(c(e)) || Number(l.has(t.purchase.state)) - Number(l.has(e.purchase.state)) || f.indexOf(e.tier) - f.indexOf(t.tier) || (t.verification.score ?? 0) - (e.verification.score ?? 0), h = "one-piece", g = (e) => (e.game ?? "naruto") === "naruto", _ = (e) => e.game === "one-piece" && /^(blister(_case)?|premium)$/.test(e.product.unit ?? ""), v = (e) => /_case$/.test(e.product.unit ?? ""), y = {
	super_hot: [
		"🔥",
		"Super Hot",
		"סופר חמה"
	],
	hot_deal: [
		"⚡",
		"Hot deal",
		"הזדמנות חמה"
	],
	good_price: [
		"💎",
		"Good price at a reliable shop",
		"מחיר טוב בחנות אמינה"
	],
	shipmycards_deal: [
		"📮",
		"Hot through ShipMyCards",
		"חמה דרך ShipMyCards"
	],
	new_product: [
		"🆕",
		"New product",
		"מוצר חדש"
	],
	new_preorder: [
		"📝",
		"New pre-order",
		"הזמנה מוקדמת חדשה"
	],
	restock: [
		"🔄",
		"Back in stock",
		"חזר למלאי"
	],
	price_drop: [
		"📉",
		"Price drop",
		"ירידת מחיר"
	],
	sealed_case: [
		"📦",
		"Sealed case",
		"קייס סגור"
	],
	wholesale: [
		"🏭",
		"Wholesale",
		"סיטונאות"
	],
	new_supplier: [
		"🏪",
		"New shop",
		"חנות חדשה"
	],
	shipping_update: [
		"🚚",
		"Shipping update",
		"עדכון משלוח"
	],
	official: [
		"🏛",
		"Official announcement",
		"הודעה רשמית"
	],
	deadline: [
		"⏰",
		"Deadline",
		"מועד אחרון"
	],
	risk: [
		"⚠️",
		"Risk alert",
		"אזהרת סיכון"
	],
	needs_verification: [
		"🔎",
		"Needs verification",
		"דורש אימות"
	],
	health: [
		"🩺",
		"Monitoring status",
		"מצב הניטור"
	],
	price_rise: [
		"📈",
		"Price rise",
		"עליית מחיר"
	],
	sold_out: [
		"⛔",
		"Sold out",
		"אזל"
	],
	social: [
		"💬",
		"Social media post",
		"פוסט ברשתות"
	],
	update: [
		"📰",
		"Other update",
		"עדכון אחר"
	],
	trusted_offer: [
		"🛡",
		"Box or case at a reliable shop",
		"בוקס או קייס בחנות אמינה"
	],
	news: [
		"🗞",
		"Naruto news",
		"חדשות נארוטו"
	],
	one_piece: [
		"🏴‍☠️",
		"One Piece: blisters, anniversary set",
		"וואן פיס: בליסטרים וסט יום השנה"
	],
	roundup: [
		"🧭",
		"Round-up every 3 hours",
		"סיכום כל 3 שעות"
	]
}, b = Object.keys(y), x = (e) => Object.hasOwn(y, e), ee = /* @__PURE__ */ new Set(["update", "social"]);
function te(e) {
	let { category: t, tags: n = [] } = e;
	if ((e.game ?? e.card?.game) === "one-piece") return n.includes("push") && e.card && _(e.card) ? ["one_piece"] : [];
	let r = [t, ...n];
	return n.includes("push") ? t === "official" || t === "new_product" && !e.card ? [...r, "official"] : ee.has(t) ? [...r, "news"] : ne.has(t) || e.card ? [...r, "trusted_offer"] : r : r;
}
var ne = /* @__PURE__ */ new Set([
	"super_hot",
	"hot_deal",
	"good_price",
	"shipmycards_deal",
	"new_preorder",
	"restock",
	"price_drop",
	"sealed_case",
	"wholesale",
	"needs_verification",
	"price_rise",
	"sold_out",
	"trusted_offer",
	"one_piece"
]), S = {
	deals: [
		"super_hot",
		"hot_deal",
		"good_price",
		"shipmycards_deal",
		"official",
		"deadline",
		"new_supplier",
		"shipping_update",
		"health",
		"trusted_offer",
		"news",
		"one_piece",
		"roundup"
	],
	all: [
		"super_hot",
		"hot_deal",
		"good_price",
		"shipmycards_deal",
		"new_product",
		"new_preorder",
		"restock",
		"price_drop",
		"sealed_case",
		"wholesale",
		"new_supplier",
		"shipping_update",
		"official",
		"deadline",
		"risk",
		"health",
		"trusted_offer",
		"news",
		"one_piece",
		"roundup"
	],
	official: [
		"new_product",
		"official",
		"deadline",
		"health"
	]
}, C = "radar_since", re = "radar-only", ie = 9e5, ae = /* @__PURE__ */ new Set([
	"booster_box",
	"booster_case",
	"blister",
	"blister_case"
]);
async function oe(e, t, n, r, i) {
	n === "on" && !t && await e.put(C, String(r)), n === "off" && await e.drop(C);
	let a = n === "on" || t && n !== "off";
	return {
		text: i === "he" ? `📡 ניטור מלאי • ${a ? "פעיל" : "כבוי"}
התראות מיידיות על חזרה למלאי ופתיחת הזמנות מוקדמות בחנויות אמינות. כולל בוקסים, קייסים ובליסטרים של נארוטו ווואן פיס. שעות השקט והמסננים נשמרים.

${a ? "לכיבוי" : "להפעלה"} <code>/radar ${a ? "off" : "on"}</code>` : `📡 Stock radar • ${a ? "on" : "off"}
Immediate restocks and preorder openings at trusted shops for Naruto and One Piece boxes, cases and blisters. Quiet hours and filters still apply.

<code>/radar ${a ? "off" : "on"}</code>`,
		photo: null,
		buttons: []
	};
}
function se(e, t, n) {
	let r = e.card;
	if (!r?.active || !c(r) || !ae.has(r.product.unit ?? "") || !r.url.startsWith("https://") || r.verification.conflicts || r.purchase.quantity === 0 || e.tags?.includes("test")) return null;
	let i = Date.parse(e.at), a = Date.parse(r.verification.verified_at);
	if (!(i >= t && i <= n && n - i <= ie && a <= n && Math.abs(a - i) < 1e3)) return null;
	let o = r.purchase.state, s = e.changes?.find((e) => e.field === "state" && e.after === o);
	return o === "in_stock" && s?.before === "sold_out" ? "restock" : o === "preorder" && [
		"sold_out",
		"announced",
		"interest_list"
	].includes(String(s?.before)) ? "new_preorder" : null;
}
function ce(e, t, n) {
	let r = /* @__PURE__ */ new Map(), i = (e, t) => !t || Date.parse(e.at) > Date.parse(t.at);
	for (let a of e) a.game === "one-piece" && a.card && (!a.card.active || se(a, t, n)) && i(a, r.get(a.key)) && r.set(a.key, a);
	return [...r.values()].filter((e) => e.card.active && !(e.tags?.includes("push") && _(e.card))).map((e) => ({
		...e,
		tags: [...e.tags ?? [], re]
	}));
}
// src/messages/agent.ts
var le = {
	"opp.tier.super_hot": ["Super Hot", "סופר חמה"],
	"opp.tier.hot": ["Hot", "חמה"],
	"opp.tier.hot_forwarding": ["Good through ShipMyCards", "משתלמת דרך ShipMyCards"],
	"opp.tier.interesting": ["Interesting", "מעניינת"],
	"opp.tier.standard": ["Standard", "רגילה"],
	"opp.tier.good": ["Good", "טובה"],
	"opp.tier.watch": ["Worth watching", "שווה מעקב"],
	"opp.tier.needs_verification": ["Needs verification", "דורש אימות"],
	"opp.tier.expired": ["Expired", "הסתיימה"],
	"opp.reason.below_msrp": ["{n}% below Bandai's price", "{n}% מתחת למחיר של בנדאי"],
	"opp.reason.at_msrp": ["At Bandai's price", "במחיר של בנדאי"],
	"opp.reason.near_msrp": ["Only {n}% above Bandai's price", "רק {n}% מעל המחיר של בנדאי"],
	"opp.reason.below_estimate": ["{n}% below our estimated price", "{n}% מתחת למחיר המשוער שלנו"],
	"opp.reason.at_estimate": ["At our estimated price", "במחיר המשוער שלנו"],
	"opp.reason.near_estimate": ["{n}% above our estimated price", "{n}% מעל המחיר המשוער שלנו"],
	"opp.reason.price_drop": ["The price fell by {n}%", "המחיר ירד ב-{n}%"],
	"opp.reason.lowest_credible": ["Lower than every other credible seller ({n})", "זול מכל מוכר אמין אחר ({n})"],
	"opp.reason.credible": ["Seller credibility {n} out of 100", "אמינות מוכר {n} מתוך 100"],
	"opp.reason.good_reviews": ["Buyers rate the shop {n} of 5", "קונים מדרגים את החנות {n} מתוך 5"],
	"opp.reason.ships_to_israel": ["Ships directly to Israel", "משלוח ישיר לישראל"],
	"opp.reason.ships_israel_new": ["Shipping to Israel was confirmed this week", "המשלוח לישראל אושר השבוע"],
	"opp.reason.shipmycards_confirmed": ["Shipping to ShipMyCards was confirmed this week", "המשלוח ל-ShipMyCards אושר השבוע"],
	"opp.reason.shipping_cheaper": ["Shipping to Israel became cheaper this week", "המשלוח לישראל הוזל השבוע"],
	"opp.reason.route_new": ["The store opened a new shipping route this week", "החנות פתחה השבוע מסלול משלוח חדש"],
	"opp.reason.in_stock": ["In stock", "במלאי"],
	"opp.reason.sealed_case": ["Sealed case", "קייס סגור"],
	"opp.reason.quantity": ["{n} on offer", "{n} יחידות בהצעה"],
	"opp.reason.paypal": ["Accepts PayPal", "מקבל PayPal"],
	"opp.reason.checkout_verified": ["Checked by a person as far as the cart", "נבדק ידנית עד לעגלה"],
	"opp.reason.shipping_verified": ["Checked by a person as far as the shipping step", "נבדק ידנית עד לשלב המשלוח"],
	"opp.reason.allocation_confirmed": ["The store or its distributor confirms the allocation", "החנות או המפיץ מאשרים את ההקצאה"],
	"opp.limit.allocation_unconfirmed": ["The allocation is not confirmed, confidence {n} of 100", "ההקצאה לא מאושרת, ודאות {n} מתוך 100"],
	"opp.limit.stock_before_release": ["Listed as in stock before the release, which proves nothing", "מופיע כזמין במלאי לפני ההשקה, וזה לא מוכיח דבר"],
	"opp.limit.preorders_broken": ["Buyers report trouble with earlier pre-orders", "קונים מדווחים על בעיות בהזמנות מוקדמות קודמות"],
	"opp.limit.price_is_deposit": ["The price shown is a deposit, not the full price", "המחיר שמוצג הוא מקדמה, לא המחיר המלא"],
	"opp.limit.listing_mismatch": ["The shop's title does not fit the product recorded here", "הכותרת בחנות לא מתאימה למוצר שרשום כאן"],
	"opp.limit.listing_unclear": ["Something in the shop's title is unclear", "יש בכותרת בחנות משהו לא ברור"],
	"opp.limit.checkout_unverified": ["Nobody has tried yet whether the cart accepts it", "עדיין לא נבדק אם העגלה מקבלת את המוצר"],
	"opp.limit.cart_refused": ["The shop's cart did not accept it", "העגלה בחנות לא קיבלה את המוצר"],
	"opp.limit.above_msrp": ["{n}% above Bandai's price", "{n}% מעל המחיר של בנדאי"],
	"opp.limit.above_estimate": ["{n}% above our estimated price", "{n}% מעל המחיר המשוער שלנו"],
	"opp.limit.msrp_unknown": ["Bandai has published no price to compare with", "בנדאי לא פרסמה מחיר להשוואה"],
	"opp.limit.msrp_estimated": ["Measured against our estimate from One Piece launch prices, not a Bandai price", "נמדד מול אומדן שלנו לפי מחירי ההשקה של One Piece, לא מול מחיר של בנדאי"],
	"opp.limit.price_rise": ["The price rose by {n}%", "המחיר עלה ב-{n}%"],
	"opp.limit.forwarding_only": ["Reaches Israel only through a US forwarding warehouse", "מגיעה לישראל רק דרך מחסן שילוח בארצות הברית"],
	"opp.limit.shipping_cost_unknown": ["The cost of shipping to Israel is not known", "עלות המשלוח לישראל לא ידועה"],
	"opp.limit.allocation_terms": ["The shop may cut the quantity", "החנות רשאית לצמצם את הכמות"],
	"opp.limit.allocation_unknown": ["It is not known whether the quantity is guaranteed", "לא ידוע אם הכמות מובטחת"],
	"opp.limit.origin_changed": ["The store changed where it ships from this week", "החנות שינתה השבוע את המקום שממנו היא שולחת"],
	"opp.limit.shipping_lost": ["The store stopped a shipping route this week", "החנות הפסיקה השבוע מסלול משלוח"],
	"opp.limit.deposit": ["A deposit is required", "נדרשת מקדמה"],
	"opp.limit.deposit_terms": ["Has deposit terms", "יש תנאים למקדמה"],
	"opp.limit.cancellation_terms": ["Has cancellation terms", "יש תנאים לביטול"],
	"opp.limit.refund_unknown": ["The refund policy is not known", "מדיניות ההחזרים לא ידועה"],
	"opp.limit.no_paypal": ["No PayPal", "אין PayPal"],
	"opp.limit.paypal_unknown": ["It is not known whether PayPal is accepted", "לא ידוע אם אפשר לשלם ב-PayPal"],
	"opp.limit.limit_per_customer": ["At most {n} per customer", "עד {n} ללקוח"],
	"opp.limit.deadline": ["Orders close on {n}", "ההזמנות נסגרות ב-{n}"],
	"opp.limit.sources_disagree": ["Sources disagree about it", "יש סתירה בין המקורות"],
	"opp.limit.unreachable": ["The page could not be read lately", "העמוד לא נפתח בבדיקות האחרונות"]
}, ue = {
	"allocation.level.high": ["High", "גבוה"],
	"allocation.level.medium": ["Medium", "בינוני"],
	"allocation.level.low": ["Low", "נמוך"],
	"allocation.level.unknown": ["Not known", "לא ידוע"]
}, de = {
	"lang.en": ["English", "אנגלית"],
	"lang.ja": ["Japanese", "יפנית"],
	"lang.fr": ["French", "צרפתית"],
	"lang.unstated": ["language not stated by the store", "השפה לא כתובה בחנות"],
	"kind.booster_pack": ["Booster pack", "חבילת בוסטר"],
	"kind.booster_box": ["Booster box", "בוקס בוסטרים"],
	"kind.booster_case": ["Booster case", "קייס בוסטרים"],
	"kind.starter_deck": ["Starter deck", "חפיסת התחלה"],
	"kind.starter_display": ["Starter deck display", "דיספליי חפיסות התחלה"],
	"kind.starter_set": ["Starter set", "ערכת התחלה"],
	"kind.double_pack": ["Double pack", "חבילה כפולה"],
	"kind.blister": ["Blister", "בליסטר"],
	"kind.blister_case": ["Case of blisters", "קייס בליסטרים"],
	"kind.display": ["Display", "דיספליי"],
	"kind.premium": ["Premium collection", "אוסף פרימיום"],
	"kind.accessory": ["Accessory", "אביזר"],
	"kind.promo": ["Promo card", "קלף פרומו"],
	"kind.event": ["Event product", "מוצר אירוע"],
	"kind.distributor": ["Distributor", "מפיץ"],
	"kind.wholesaler": ["Wholesaler", "סיטונאי"],
	"kind.retailer": ["Retailer", "חנות"],
	"kind.marketplace_seller": ["Marketplace seller", "מוכר במרקטפלייס"],
	"state.announced": ["Not open yet", "עוד לא נפתח"],
	"state.interest_list": ["Waiting list", "רשימת המתנה"],
	"state.preorder": ["Pre-order open", "הזמנה מוקדמת פתוחה"],
	"state.in_stock": ["In stock", "במלאי"],
	"state.sold_out": ["Sold out", "אזל"],
	"state.unknown": ["Unclear", "לא ברור"]
}, et = {
	"kind.starter_case": ["Starter deck case", "קייס חפיסות התחלה"],
	"kind.double_case": ["Double pack case", "קייס חבילות כפולות"]
}, tt = {
	"above.official": ["{n}% above the official price", "{n}% מעל המחיר הרשמי"],
	"below.official": ["{n}% below the official price", "{n}% מתחת למחיר הרשמי"],
	"at.official": ["At the official price", "במחיר הרשמי"],
	"above.estimate": ["{n}% above our estimate", "{n}% מעל האומדן שלנו"],
	"below.estimate": ["{n}% below our estimate", "{n}% מתחת לאומדן שלנו"],
	"at.estimate": ["At our estimate", "במחיר האומדן שלנו"],
	"reference.official": ["Bandai's price: {price}", "מחיר רשמי של Bandai: {price}"],
	"reference.calculated": ["Calculated from Bandai's price: {price}", "מחושב מהמחיר הרשמי של Bandai: {price}"],
	"reference.estimate": ["Our estimate: {price}. Bandai has published no price yet", "אומדן שלנו: {price}. Bandai עוד לא פרסמה מחיר"],
	"price.none": ["No price shown yet", "עוד לא מוצג מחיר"],
	"price.deposit": ["deposit only", "מקדמה בלבד"],
	landed: ["Known cost up to Israel: {price}", "עלות ידועה עד ישראל: {price}"],
	"landed.without": ["without {parts}", "לא כולל {parts}"],
	"part.shipping": ["shipping", "משלוח"],
	"part.payment_fee": ["payment fee", "עמלת תשלום"],
	"part.taxes": ["taxes", "מסים"],
	"part.duty": ["customs duty", "מכס"],
	"part.vat": ["VAT", "מע״מ"],
	credibility: ["Credibility {n}/100", "אמינות {n}/100"],
	"credibility.none": ["No credibility score yet", "אין עדיין ציון אמינות"],
	reviews: ["⭐ {rating} ({n} reviews)", "⭐ {rating} ({n} ביקורות)"],
	"ships.from": ["Ships from: {place}", "נשלח מ: {place}"],
	"to.israel": ["Israel", "ישראל"],
	"to.usa": ["USA", "ארה״ב"],
	"to.shipmycards": ["ShipMyCards", "ShipMyCards"],
	"shipping.cost": ["Shipping {price}", "משלוח {price}"],
	quantity: ["{n} on offer", "{n} יחידות בהצעה"],
	limit: ["up to {n} per customer", "עד {n} ללקוח"],
	deposit: ["Deposit {price}", "מקדמה {price}"],
	deadline: ["Orders close {date}", "ההזמנות נסגרות {date}"],
	allocation: ["Allocation confidence: {level}", "ודאות ההקצאה: {level}"],
	"paypal.yes": ["PayPal accepted", "אפשר לשלם ב-PayPal"],
	"now.restock": ["Back in stock", "חזר למלאי"],
	"now.preorder": ["Pre-order opened", "נפתחה הזמנה מוקדמת"],
	"now.again": ["Pre-order open again", "שוב פתוח להזמנה מוקדמת"],
	"now.drop": ["Price drop", "ירידת מחיר"],
	"now.rise": ["Price rise", "עליית מחיר"],
	"now.hot": ["Hot deal", "הזדמנות חמה"],
	"now.good": ["Good price", "מחיר טוב"],
	"now.new": ["New offer", "הצעה חדשה"],
	"now.update": ["Update", "עדכון"],
	why: ["Why it matters", "למה זה חשוב"],
	watch: ["Worth knowing", "כדאי לדעת"],
	checked: ["Checked {when}", "נבדק {when}"],
	score: ["Offer score {n}/100", "ציון ההצעה {n}/100"],
	sources: ["Sources", "מקורות"],
	changed: ["What changed", "מה השתנה"],
	updated: ["Updated {when}", "עודכן {when}"],
	ended: ["This offer can no longer be ordered", "אי אפשר להזמין יותר את ההצעה הזאת"],
	"field.price": ["Price", "מחיר"],
	"field.state": ["Availability", "זמינות"],
	"field.israel": ["Shipping to Israel", "משלוח לישראל"],
	"field.usa": ["Shipping to the USA", "משלוח לארה״ב"],
	"field.shipmycards": ["Shipping to ShipMyCards", "משלוח ל-ShipMyCards"],
	"field.credibility": ["Credibility", "אמינות החנות"],
	"field.arizona": ["Shipping to a US warehouse", "משלוח למחסן בארה״ב"],
	"field.israel_rate": ["Shipping price to Israel", "מחיר המשלוח לישראל"],
	"field.origin": ["Ships from", "נשלח מ"],
	"field.max_per_customer": ["Limit per customer", "מגבלה ללקוח"],
	"field.payments": ["Payment methods", "אמצעי תשלום"],
	"field.paypal": ["PayPal", "PayPal"],
	"field.refund": ["Refund policy", "מדיניות החזרים"],
	"field.cancellation": ["Cancellation terms", "תנאי ביטול"],
	"field.shipping_cost": ["Shipping cost", "עלות משלוח"],
	"field.status": ["Status", "מצב"],
	"field.risks": ["Open risks", "סיכונים פתוחים"],
	"field.quantity": ["Quantity", "כמות"],
	"field.deposit": ["Deposit", "מקדמה"],
	"field.deadline": ["Deadline", "מועד אחרון"],
	"field.tier": ["Class", "סיווג"],
	"field.premium": ["Against the reference price", "מול מחיר הייחוס"],
	"ship.confirmed": ["confirmed", "מאושר"],
	"ship.no": ["no", "אין"],
	"ship.unknown": ["not confirmed", "לא אומת"],
	none: ["none", "אין"],
	example: ["Example only. The shop and the numbers are made up.", "דוגמה בלבד. החנות והמספרים מומצאים."],
	test: ["Test message. This is how news arrives, with no press.", "הודעת בדיקה. כך מגיע חידוש, בלי שום לחיצה."],
	also: ["More from this shop", "עוד מהחנות הזאת"],
	many: ["{n} updates", "{n} עדכונים"],
	"warn.unscored": ["Not verified: this seller has no credibility score. Do not pay in advance.", "לא מאומת: למוכר הזה אין ציון אמינות. לא לשלם מראש."],
	"warn.low": ["Not verified: this shop's credibility score is low. Do not pay in advance.", "לא מאומת: ציון האמינות של החנות הזאת נמוך. לא לשלם מראש."],
	"warn.open": ["This offer still needs to be verified.", "ההצעה הזאת עוד דורשת אימות."],
	"button.details": ["📋 All the details", "📋 כל הפרטים"],
	"button.app": ["✨ Open the full view", "✨ פתיחת התצוגה המלאה"],
	"mail.stock": ["{name} wrote about stock", "{name} כתבו על מלאי"],
	"mail.news": ["{name} wrote about Naruto or blisters", "{name} כתבו על נארוטו או בליסטרים"],
	"mail.unread": ["This is what the shop's mail says. We did not check the stock ourselves yet.", "כך כתוב במייל של החנות. את המלאי עוד לא בדקנו בעצמנו."],
	"mail.test": ["A test: shops' mails reach the bot", "בדיקה: המיילים של החנויות מגיעים לבוט"],
	"button.to_shop": ["🛒 Shop", "🛒 לחנות"],
	"button.more": ["📋 Details", "📋 פרטים"],
	"button.buy": ["🛒 To the shop's page", "🛒 לעמוד בחנות"],
	"button.source": ["🔗 To the source", "🔗 למקור"],
	"button.evidence": ["📋 Details and evidence", "📋 פרטים והוכחות"],
	"button.compare": ["📊 Compare prices", "📊 השוואת מחירים"],
	"button.shop": ["🏪 The shop", "🏪 החנות"],
	"button.reviews": ["⭐ Reviews", "⭐ ביקורות"],
	"button.shipping": ["🚚 Shipping", "🚚 משלוח"],
	"button.product": ["🃏 The product", "🃏 המוצר"],
	"button.site": ["🌐 The app", "🌐 לאפליקציה"],
	"button.follow": ["🔔 Follow product", "🔔 מעקב אחרי המוצר"],
	"button.followed": ["✅ Following", "✅ במעקב"],
	"button.save": ["🤍 Save", "🤍 שמירה"],
	"button.saved": ["❤️ Saved", "❤️ נשמר"],
	"button.mute": ["🔇 Mute shop", "🔇 השתקת חנות"],
	"button.muted": ["🔊 Unmute shop", "🔊 ביטול השתקה"],
	"button.menu": ["☰ Menu", "☰ תפריט"],
	"button.back": ["‹ Back", "‹ חזרה"],
	"button.next": ["More ›", "עוד ›"],
	"button.previous": ["‹ Previous", "‹ הקודם"],
	"button.health": ["🩺 Monitoring status", "🩺 מצב הניטור"]
}, nt = {
	...de,
	...et,
	...ue,
	...le,
	...tt
}, w = (e) => e.replace(/[&<>"]/g, (e) => ({
	"&": "&amp;",
	"<": "&lt;",
	">": "&gt;",
	"\"": "&quot;"
})[e]), T = class {
	settings;
	rates;
	he;
	locale;
	constructor(e, t = {}) {
		this.settings = e, this.rates = t, this.he = e.language === "he", this.locale = this.he ? "he-IL" : "en-GB";
	}
	t(e, t = {}) {
		return this.site(e, t);
	}
	site(e, t = {}) {
		return nt[e]?.[+!!this.he].replace(/\{(\w+)\}/g, (e, n) => String(t[n] ?? ""));
	}
	category(e) {
		if (!x(e)) return {
			icon: "📰",
			name: e.replaceAll("_", " ")
		};
		let [t, n, r] = y[e];
		return {
			icon: t,
			name: this.he ? r : n
		};
	}
	pick = (e) => this.he && e.he || e.en;
	keep = (e) => this.he ? `⁨${e}⁩` : e;
	lines(e) {
		return e.filter((e) => typeof e == "string").map((e) => this.he && e ? `‏${e}` : e).join("\n");
	}
	number = (e, t = 0) => new Intl.NumberFormat(this.locale, { maximumFractionDigits: t }).format(e);
	money({ minor: e, currency: t }) {
		let n = t === "JPY" || t === "KRW";
		return this.sum(e / (n ? 1 : 100), t, n || e % 100 == 0 ? 0 : 2);
	}
	sum(e, t, n) {
		let r;
		try {
			r = new Intl.NumberFormat("en", {
				style: "currency",
				currency: t,
				currencyDisplay: "narrowSymbol",
				minimumFractionDigits: n,
				maximumFractionDigits: n
			}).format(e);
		} catch {
			return this.keep(`${e} ${t}`);
		}
		return this.keep(/\$|kr/.test(r) ? `${r} ${t}` : r);
	}
	about(e) {
		if (e == null) return null;
		let t = this.settings.currency, n = t === "ILS" ? 1 : this.rates[t];
		return n ? this.sum(Math.round(e / n), t, 0) : null;
	}
	both(e, t) {
		let n = e.currency === "JPY" || e.currency === "KRW" ? 1 : 100, r = this.rates[e.currency], i = e.currency === this.settings.currency ? null : this.about(t ?? (r ? e.minor / n * r : null));
		return i ? `${this.money(e)} (≈ ${i})` : this.money(e);
	}
	price(e, t) {
		let n = this.rates[e.currency], r = e.currency === this.settings.currency ? null : this.about(t ?? (n ? e.minor / (e.currency === "JPY" || e.currency === "KRW" ? 1 : 100) * n : null));
		return r ? `<b>${r}</b> · ${this.money(e)}` : `<b>${this.money(e)}</b>`;
	}
	day(e) {
		let t = new Date(e.length === 10 ? `${e}T12:00:00Z` : e);
		return Number.isNaN(+t) ? w(e) : new Intl.DateTimeFormat(this.locale, {
			timeZone: "Asia/Jerusalem",
			day: "numeric",
			month: "long",
			year: "numeric"
		}).format(t);
	}
	moment(e) {
		let t = new Date(e);
		return Number.isNaN(+t) ? w(e) : new Intl.DateTimeFormat(this.locale, {
			timeZone: "Asia/Jerusalem",
			day: "numeric",
			month: "numeric",
			hour: "2-digit",
			minute: "2-digit"
		}).format(t);
	}
	flag = (e) => e && /^[A-Z]{2}$/.test(e) ? String.fromCodePoint(...[...e].map((e) => 127397 + e.charCodeAt(0))) : null;
	country(e) {
		let t = this.flag(e);
		return t && `${t} ${new Intl.DisplayNames([this.locale], { type: "region" }).of(e) ?? e}`;
	}
	unit = (e) => e ? this.site(`kind.${e}`) ?? e.replaceAll("_", " ") : null;
	edition = (e) => this.site(`lang.${e}`) ?? e;
	language = ({ language: e, language_stated: t }) => this.edition(e) + (t === !1 ? ` (${this.site("lang.unstated")})` : "");
	state = (e) => this.site(`state.${e}`) ?? e.replaceAll("_", " ");
	list = (e) => new Intl.ListFormat(this.locale, { type: "conjunction" }).format(e);
}, rt = "radar_track:", it = 24, at = {
	case: "booster_case",
	box: "booster_box",
	blister: "blister",
	"blister-case": "blister_case"
};
function ot(e) {
	return e === "קייס" || e === "booster_case" ? "case" : e === "בוקס" || e === "booster_box" ? "box" : e === "בליסטר" ? "blister" : e === "blister_case" ? "blister-case" : Object.hasOwn(at, e) ? e : void 0;
}
function st(e) {
	let t = /^([a-z]{1,5})-?(\d{1,3})$/i.exec(e);
	return t ? `${t[1].toUpperCase()}-${t[2].padStart(2, "0")}` : void 0;
}
var ct = (e) => e.toLowerCase().trim().replace(/\s+/g, "-");
function lt(e) {
	let t = e.toLowerCase().trim().split(/\s+/), n;
	if (t[0] === "shop" ? (n = ct(t.slice(1).join(" ")), t.length = 0) : t.at(-1)?.startsWith("@") && (n = t.pop().slice(1)), n !== void 0 && !/^[a-z0-9][a-z0-9_-]{0,47}$/.test(n)) return null;
	let r = st(t[0] ?? "");
	r && t.shift();
	let i = ot(t[0] ?? "");
	return i && t.shift(), t.length || !(r || n) ? null : {
		code: r,
		unit: i,
		shop: n
	};
}
var ut = ({ code: e, unit: t, shop: n }) => [
	e,
	t,
	n && `@${n}`
].filter(Boolean).join(" "), dt = (e) => Array.from(e.keys()).filter((e) => e.startsWith(rt)).map((e) => e.slice(12)).sort();
function en(e, t) {
	let n = dt(t);
	if (!n.length) return !0;
	let { card: r } = e;
	if (!r) return !1;
	let i = st(r.product.code ?? "") ?? st(r.product.id.replace(/-(?:en|ja|fr)$/i, "")), a = r.supplier;
	return n.some((e) => {
		let t = lt(e);
		return !t || t.code && i !== t.code || t.unit && r.product.unit !== at[t.unit] ? !1 : !t.shop || !!a && (a.id?.toLowerCase() === t.shop || ct(a.name) === t.shop);
	});
}
async function tn(e, t, n, r) {
	let i = /^\/(track|untrack|tracking)(?:@\w+)?(?:\s+([\s\S]*))?$/i.exec(n.trim());
	if (!i) return null;
	let a = i[1].toLowerCase(), o = (i[2] ?? "").trim(), s = new Set(dt(t)), c = (e, t) => r === "he" ? e : t, l = [];
	if (a === "untrack" && o.toLowerCase() === "all") await Promise.all([...s].map((t) => e.drop(rt + t))), s.clear();
	else if (a !== "tracking") {
		let t = lt(o);
		if (!t) l.push(c("צריך קוד מוצר או מזהה חנות. דוגמאות", "Use a product code or a shop ID. Examples"));
		else {
			let n = ut(t);
			a === "untrack" ? s.delete(n) ? await e.drop(rt + n) : l.push(c("המסנן לא נמצא.", "Filter not found.")) : s.has(n) || (s.size >= it ? l.push(c("מכסת המסננים מלאה.", "Filter limit reached.")) : (await e.put(rt + n, "1"), s.add(n)));
		}
	}
	l.push(s.size ? c("📡 התראות מלאי שתואמות לפחות אחד מהמסננים", "📡 Stock alerts matching any of these filters") : c("📡 ללא סינון נוסף של התראות מלאי", "📡 All eligible stock alerts"));
	for (let e of s) l.push(`• <code>${w(e)}</code>`);
	return l.push("", "<code>/track NT-01</code>", "<code>/track OP-19 case @oupi</code>", "<code>/track shop oupi</code>", "<code>/untrack NT-01</code> · <code>/untrack all</code>", c("אריזות", "Units") + " · box, case, blister, blister-case", c("המסננים חלים רק על מוצרים שהמערכת כבר מנטרת. המנויים הרגילים נשמרים.", "Filters apply only to monitored products. Regular subscriptions stay unchanged.")), t.has("radar_since") || l.push(c("להפעלת התראות המלאי", "Enable stock alerts") + " <code>/radar on</code>"), {
		text: l.join("\n"),
		photo: null,
		buttons: []
	};
}
// telegram/pictures.ts
var nn = /* @__PURE__ */ "anniversary-4-en.anniversary-4-ja.dp-01-en.dp-01-en-display.dp-01-en-double_case.eb-02-blister-fr.eb-02-blister-fr-blister_case.eb-03-blister-en.eb-03-blister-en-blister_case.eb-03-blister-fr.eb-03-blister-fr-blister_case.eb-05-blister-fr.eb-05-blister-fr-blister_case.limited-set-en.limited-set-ja.nt-01-en.nt-01-en-blister.nt-01-en-blister_case.nt-01-en-booster_box.nt-01-en-booster_case.nt-01-ja.nt-01-ja-blister.nt-01-ja-blister_case.nt-01-ja-booster_box.nt-01-ja-booster_case.op-09-blister-en.op-09-blister-en-blister_case.op-09-blister-fr.op-09-blister-fr-blister_case.op-10-blister-fr.op-10-blister-fr-blister_case.op-11-blister-fr.op-11-blister-fr-blister_case.op-12-blister-fr.op-12-blister-fr-blister_case.op-13-blister-en.op-13-blister-en-blister_case.op-13-blister-fr.op-13-blister-fr-blister_case.op-14-blister-fr.op-14-blister-fr-blister_case.op-15-blister-en.op-15-blister-en-blister_case.op-15-blister-fr.op-15-blister-fr-blister_case.op-16-blister-en.op-16-blister-en-blister_case.op-16-blister-fr.op-16-blister-fr-blister_case.op-17-blister-en.op-17-blister-en-blister_case.op-17-blister-fr.op-17-blister-fr-blister_case.op-18-blister-en.op-18-blister-en-blister_case.op-18-blister-fr.op-18-blister-fr-blister_case.pcc-00-en.pcc-00-ja.playmat-001-en.playmat-001-ja.playmat-arriving-en.playmat-arriving-ja.prb-01-blister-fr.prb-01-blister-fr-blister_case.prb-02-blister-en.prb-02-blister-en-blister_case.prb-02-blister-fr.prb-02-blister-fr-blister_case.st-01-en.st-01-en-starter_case.st-01-en-starter_display.st-01-ja.st-01-ja-starter_case.st-01-ja-starter_display.st-02-en.st-02-en-starter_case.st-02-en-starter_display.st-02-ja.st-02-ja-starter_case.st-02-ja-starter_display.st-03-en.st-03-en-starter_case.st-03-en-starter_display.st-03-ja.st-03-ja-starter_case.st-03-ja-starter_display".split("."), rn = /* @__PURE__ */ new Set([
	"confirmed",
	"yes",
	"verified",
	"policy",
	"supported"
]), an = /* @__PURE__ */ new Set([
	"no",
	"forwarder",
	"unsupported",
	"restricted"
]), E = (e) => rn.has(e ?? "") ? !0 : !an.has(e ?? "") && null, D = "https://almogma.github.io/NT/", O = (e, t, n) => `${D}${n === "one-piece" ? "one-piece/" : ""}#/${e}?${new URLSearchParams(t)}`, k = {
	evidence: (e, t) => O("opportunities", {
		id: e,
		open: "evidence"
	}, t),
	product: (e, t) => O("products", { id: e }, t),
	shop: (e, t) => O("suppliers", { id: e }, t),
	shipping: (e, t) => O("suppliers", {
		id: e,
		tab: "shipping"
	}, t),
	reviews: (e, t) => O("suppliers", { report: e }, t),
	prices: (e, t) => O("prices", { product: e }, t),
	report: (e) => O("reports", { date: e }),
	health: `${D}#/agents`,
	app: (e, t, n) => `${D}tg/?${new URLSearchParams({
		list: t,
		lang: e.language,
		cur: e.currency,
		...n && { offer: n }
	})}`
}, A = (e) => e && /^https:\/\/[^\s"<>]+$/.test(e) ? e : null;
function j(e) {
	let t = 0xdeadbeef, n = 0x41c6ce57;
	for (let r = 0; r < e.length; r++) {
		let i = e.charCodeAt(r);
		t = Math.imul(t ^ i, 0x9e3779b1), n = Math.imul(n ^ i, 0x5f356495);
	}
	return t = Math.imul(t ^ t >>> 16, 0x85ebca6b) ^ Math.imul(n ^ n >>> 13, 0xc2b2ae35), n = Math.imul(n ^ n >>> 16, 0x85ebca6b) ^ Math.imul(t ^ t >>> 13, 0xc2b2ae35), (4294967296 * (2097151 & n) + (t >>> 0)).toString(36);
}
function on(e, t) {
	let n = [`${e}-${t}`, e].find((e) => nn.includes(e));
	return n ? `${D}bot/${n}.jpg?v=3` : null;
}
var M = (e) => `<b>${e}</b>`, N = (e) => e.filter(Boolean).join(" · "), sn = {
	super_hot: "success",
	hot_deal: "success",
	good_price: "success",
	shipmycards_deal: "success"
}, P = (e, t) => e.keep(w(t));
function cn(e, { product: t }) {
	return [M(e.keep(w(e.he && t.name_he || t.name))), N([
		t.code && e.keep(w(t.code)),
		e.unit(t.unit),
		e.language(t)
	])];
}
function F(e, { price: t }) {
	if (t.premium === null || !t.reference) return null;
	let n = t.reference.kind === "estimate" ? "estimate" : "official", r = Math.round(t.premium);
	return e.t(`${r > 0 ? "above" : r < 0 ? "below" : "at"}.${n}`, { n: Math.abs(r) });
}
function ln(e, t, n, r = !1) {
	let { price: i } = t;
	if (i.minor === null || !i.currency) return [`💰 ${e.t("price.none")}`];
	let a = {
		minor: i.minor,
		currency: i.currency
	}, o = F(e, t), s = !r && i.previous_minor && i.previous_minor !== i.minor ? {
		minor: i.previous_minor,
		currency: i.currency
	} : null;
	return [
		`💰 ${e.price(a, i.ils)}${i.kind === "deposit" ? ` · ${e.t("price.deposit")}` : ""}`,
		s && `${i.minor < s.minor ? "📉" : "📈"} ${un(e, e.money(s), e.money(a))}${i.change === null ? "" : ` (${e.keep(`${i.change > 0 ? "+" : "−"}${e.number(Math.abs(i.change), 1)}%`)})`}`,
		o && `🎯 ${o}`,
		n && i.reference ? `🏷 ${e.t(`reference.${i.reference.kind}`, { price: e.both(i.reference) })}` : null,
		n && i.landed_ils !== null ? `🧾 ${e.t("landed", { price: e.about(i.landed_ils) ?? e.money({
			minor: Math.round(i.landed_ils) * 100,
			currency: "ILS"
		}) })}${i.landed_unknown.length ? `, ${e.t("landed.without", { parts: e.list(i.landed_unknown.map((t) => e.site(`part.${t}`) ?? t)) })}` : ""}` : null
	];
}
var un = (e, t, n) => `${t} ${e.he ? "←" : "→"} ${n}`;
function dn(e, t) {
	if (!t) return [];
	let n = N([e.country(t.country), t.city && e.keep(w(t.city))]);
	return [
		`🏪 ${M(P(e, t.name))}${n ? ` · ${n}` : ""}`,
		N([t.credibility === null ? e.t("credibility.none") : `🛡 ${di(t.credibility)} ${e.keep(`${t.credibility}/100`)}`, t.rating !== null && t.reviews ? e.t("reviews", {
			rating: e.number(t.rating, 1),
			n: e.number(t.reviews)
		}) : null]),
		t.ships_from?.length ? `📍 ${e.t("ships.from", { place: e.list(t.ships_from.map((t) => e.country(t) ?? e.keep(w(t)))) })}` : null
	];
}
var er = {
	true: "✅",
	false: "❌",
	null: "❔"
}, tr = (e) => er[`${E(e)}`];
function I(e, t) {
	let n = e.about(t.cost_ils);
	return `🚚 ${[
		"israel",
		"usa",
		"shipmycards"
	].map((n) => `${e.t(`to.${n}`)} ${tr(t[n])}`).join(" · ")}${n ? ` · ${e.t("shipping.cost", { price: n })}` : ""}`;
}
function nr(e, { purchase: t }, n) {
	return [
		`📦 ${N([
			e.state(t.state),
			t.quantity && e.t("quantity", { n: e.number(t.quantity) }),
			t.max_per_customer && e.t("limit", { n: t.max_per_customer })
		])}`,
		t.deadline ? `⏰ ${e.t("deadline", { date: e.day(t.deadline) })}` : null,
		t.deposit_minor && t.deposit_currency ? `💳 ${e.t("deposit", { price: e.both({
			minor: t.deposit_minor,
			currency: t.deposit_currency
		}) })}` : null,
		n && t.allocation ? `📊 ${e.t("allocation", { level: e.site(`allocation.level.${t.allocation.level}`) ?? t.allocation.level })}` : null,
		n && t.paypal ? `🅿️ ${e.t("paypal.yes")}` : null
	];
}
function rr(e, t, n, r) {
	let i = [];
	for (let { id: a, value: o } of n) {
		let n = typeof o == "number" ? e.number(o, +(a === "good_reviews")) : o ? e.day(String(o)) : "", s = e.site(`opp.${t}.${a}`, { n });
		if (s && i.push(s), i.length === r) break;
	}
	return i;
}
var ir = "\0";
function L(e, t) {
	return t.map((e) => e.filter((e) => !!e)).filter((e) => e.length).map((t) => t[0] === ir ? `<blockquote expandable>${e.lines(t.slice(1))}</blockquote>` : e.lines(t)).join("\n\n");
}
var ar = {
	true: "ship.confirmed",
	false: "ship.no",
	null: "ship.unknown"
}, or = /* @__PURE__ */ new Set([
	"israel",
	"usa",
	"shipmycards",
	"arizona"
]);
function sr(e, t, n) {
	let r = (t, r) => {
		if (or.has(t)) return e.t(ar[`${E(r === null ? null : String(r))}`]);
		if (r === null || r === "") return e.t("none");
		if (typeof r == "object") return e.money(r);
		let i = String(r), [, a, o] = /^([A-Z]{3}) ([\d,]+(?:\.\d+)?)$/.exec(i) ?? [];
		return a ? e.money({
			minor: Math.round(Number(o.replaceAll(",", "")) * (a === "JPY" || a === "KRW" ? 1 : 100)),
			currency: a
		}) : t === "price" && n && /^\d+$/.test(i) ? e.money({
			minor: Number(i),
			currency: n
		}) : t === "state" ? e.state(i) : t === "tier" ? e.site(`opp.tier.${i}`) ?? w(i) : t === "deadline" ? e.day(i) : t === "credibility" ? e.keep(`${w(i)}/100`) : /^true$/i.test(i) ? e.t("ship.confirmed") : /^false$/i.test(i) ? e.t("ship.no") : e.keep(w(i.length > 120 ? `${i.slice(0, 120)}…` : i));
	};
	return t.map((t) => `${e.site(`field.${t.field}`) ?? w(t.field.replaceAll("_", " "))}: ${un(e, r(t.field, t.before), M(r(t.field, t.after)))}`);
}
function cr(e, t, n, r = !1) {
	let i = n.detail === "full", { verification: a } = t, o = rr(e, "reason", a.why, i ? 6 : 3).map((e) => `✔️ ${e}`), s = rr(e, "limit", a.but, i ? 8 : 4).map((e) => `• ${e}`), c = a.sources.map(A).filter((e) => e !== null).slice(0, 4), l = N([`🕐 ${e.t("checked", { when: e.moment(a.verified_at) })}`, a.score !== null && e.t("score", { n: a.score })]);
	if (n.detail === "short") return [
		cn(e, t),
		ln(e, t, !1, r).slice(0, 3),
		[
			dn(e, t.supplier)[0] ?? null,
			dn(e, t.supplier)[1] ?? null,
			I(e, t.shipping)
		],
		[l]
	];
	let u = [
		...i ? [] : ln(e, t, !0).slice(3),
		...i ? [] : nr(e, t, !0).slice(3),
		s.length ? M(e.t("watch")) : null,
		...s,
		c.length ? `${e.t("sources")}: ${c.map((e, t) => `<a href="${w(e)}">${t + 1}. ${w(new URL(e).hostname.replace(/^www\./, ""))}</a>`).join(", ")}` : null
	];
	return [
		cn(e, t),
		ln(e, t, i, r),
		[...dn(e, t.supplier), I(e, t.shipping)],
		nr(e, t, i),
		o.length ? [M(e.t("why")), ...o] : [],
		u.some(Boolean) ? [ir, ...u] : [],
		[l]
	];
}
function lr(e, t, n) {
	let r = t.supplier?.id, i = (t, n, r, i) => e.t(r?.has(i) ? n : t);
	return [[{
		text: i("button.save", "button.saved", n?.saved, t.id),
		callback_data: `sv:${j(t.id)}`
	}, {
		text: i("button.follow", "button.followed", n?.followed, t.product.id),
		callback_data: `fo:${t.product.id}`
	}], r ? [{
		text: i("button.mute", "button.muted", n?.muted, r),
		callback_data: `mu:${r}`
	}] : []];
}
function ur(e, t, n, r = "") {
	let i = sn[r] ?? "primary";
	if (n.example) return [[{
		text: e.t("button.compare"),
		url: k.prices(t.product.id, t.game)
	}, {
		text: e.t("button.product"),
		url: k.product(t.product.id, t.game)
	}]];
	let a = A(t.url), o = t.supplier;
	return [
		a ? [{
			text: e.t("button.buy"),
			url: a,
			style: i
		}] : [],
		[{
			text: e.t("button.evidence"),
			url: k.evidence(t.id, t.game)
		}, {
			text: e.t("button.compare"),
			url: k.prices(t.product.id, t.game)
		}],
		o?.id ? [
			{
				text: e.t("button.shop"),
				url: k.shop(o.id, t.game)
			},
			{
				text: e.t("button.reviews"),
				url: k.reviews(o.id, t.game)
			},
			{
				text: e.t("button.shipping"),
				url: k.shipping(o.id, t.game)
			}
		] : [],
		...lr(e, t, n.marks)
	];
}
var dr = (e, t) => [...e, ...t.under ?? []].filter((e) => e.length);
function ei(e, t, n = {}) {
	let r = new T(t, n.rates);
	return {
		text: L(r, [
			[`${{
				super_hot: "🔥",
				hot: "⚡",
				hot_forwarding: "📮",
				needs_verification: "🔎"
			}[e.tier] ?? "🃏"} ${M(r.site(`opp.tier.${e.tier}`) ?? e.tier)}`, e.game === "one-piece" ? "🏴‍☠️ One Piece" : null],
			ea(r, e),
			...cr(r, e, t)
		]),
		photo: t.images ? on(e.product.id, e.product.unit) : null,
		buttons: dr(ur(r, e, n), n)
	};
}
var ti = {
	restock: "now.restock",
	new_preorder: "now.preorder",
	price_drop: "now.drop",
	price_rise: "now.rise",
	super_hot: "now.hot",
	hot_deal: "now.hot",
	shipmycards_deal: "now.hot",
	good_price: "now.good",
	new_product: "now.new",
	sealed_case: "now.new",
	trusted_offer: "now.new",
	one_piece: "now.new",
	wholesale: "now.new"
}, ni = /* @__PURE__ */ new Set(["sold_out"]), ri = {
	restock: "in_stock",
	new_preorder: "preorder"
}, ii = /* @__PURE__ */ new Set([
	"new_preorder",
	"sealed_case",
	"wholesale"
]), ai = (e) => e.changes?.some((e) => e.field === "state" && e.before === "sold_out" && e.after === "preorder") ?? !1;
function oi(e, t, n, r, i) {
	let { product: a, supplier: o, price: s, purchase: c, shipping: u } = n, d = !i && l.has(c.state), f = i || ni.has(c.state), p = ii.has(t.category) && ai(t), m = e.t(p ? "now.again" : ti[t.category] ?? "now.update"), h = i ? e.t("ended") : (p ? "preorder" : ri[t.category]) === c.state ? m : `${m} / ${e.state(c.state)}`, g = e.he && a.name_he || a.name, _ = N([
		n.game === "one-piece" && e.keep("One Piece"),
		e.unit(a.unit),
		e.keep(w(a.unit ? g.replace(/^(?:Booster Pack|Blister) /i, "") : g))
	]), v = A(n.url), y = s.minor !== null && s.currency ? {
		minor: s.minor,
		currency: s.currency
	} : null, b = t.changes?.some((e) => e.field === "price") ? sr(e, t.changes.filter((e) => e.field === "price"), s.currency)[0] : null, x = y ? N([e.price(y, s.ils), s.kind === "deposit" && e.t("price.deposit")]) : e.t("price.none");
	return [
		N([o && `${e.flag(o.country) || "🏪"} ${M(P(e, o.name))}`, `${d ? "🟢" : f ? "🔴" : "🟡"} ${M(h)}`]),
		v ? `<a href="${w(v)}">${_}</a>` : _,
		N([`💰 ${x}`, [a.code && `<code>${w(a.code)}</code>`, e.language(a)].filter(Boolean).join(" ")]),
		r.detail !== "short" && b ? `${t.category === "price_rise" ? "📈" : "📉"} ${b}` : null,
		r.detail !== "short" && s.premium !== null && s.premium <= 0 && F(e, n) ? `🎯 ${F(e, n)}` : null,
		t.tags?.includes("radar") && d ? `📡 ${e.moment(n.verification.verified_at)}` : null,
		c.deadline && d ? `⏳ ${e.t("deadline", { date: e.day(c.deadline) })}` : null,
		`🛡 ${o?.credibility == null ? e.t("credibility.none") : `${o.credibility}/100`} · 🚚 ${["israel", "usa"].map((t) => `${e.t(`to.${t}`)} ${tr(u[t])}`).join(" ")}`
	];
}
function si(e, t, n, r) {
	let { category: i } = r;
	if (n.example) return ur(e, t, n, i);
	let a = A(t.url);
	return r.tags?.includes("radar-only") ? ur(e, t, n, i).slice(0, 2) : [[...a ? [{
		text: e.t("button.to_shop"),
		url: a,
		style: sn[i] ?? "primary"
	}] : [], {
		text: e.t("button.more"),
		callback_data: `c:${j(t.id)}`
	}]];
}
var ci = (e) => e.replace(/<[^>]*>/g, "").replace(/&\w+;/g, "&").length, li = 1024;
function ui(e, t, n = {}, r = !1) {
	let i = new T(t, n.rates), { icon: a, name: o } = i.category(te(e).includes("news") ? "news" : e.category), { card: s, supplier: c } = e, l = [e.tags?.includes("test") && `🧪 <i>${i.t("test")}</i>`, n.example && `🧪 <i>${i.t("example")}</i>`].filter((e) => !!e), u = [...l, `${a} ${M(o)}`], d = (e.also ?? []).slice(0, 5).map(({ title: e, url: t }) => {
		let n = A(t), r = w(i.pick(e));
		return `• ${n ? `<a href="${w(n)}">${r}</a>` : r}`;
	});
	d.length && d.unshift(M(i.t("also")));
	let f = e.changes?.length ? [M(i.t("changed")), ...sr(i, e.changes, s?.price.currency ?? null)] : [];
	if (s) {
		let a = t.detail === "full" ? cr(i, s, t, !0).slice(1).flat().filter((e) => !!e && e !== ir) : [], o = L(i, [
			l,
			r || n.example ? [] : ea(i, s),
			oi(i, e, s, t, r),
			a.length ? [ir, ...a] : [],
			d
		]), c = t.images ? on(s.product.id, s.product.unit) : null;
		return {
			text: o,
			photo: c,
			large: c !== null && ci(o) <= li,
			buttons: dr(si(i, s, n, e), n)
		};
	}
	let p = c ? [...dn(i, c), I(i, c)] : [], m = A(e.url), h = [];
	return n.example || (m && h.push([{
		text: i.t(m.startsWith("https://almogma.github.io/NT/") ? "button.site" : "button.source"),
		url: m,
		style: e.category === "risk" ? "danger" : "primary"
	}]), e.category === "health" && h.push([{
		text: i.t("button.health"),
		url: k.health
	}]), c && (h.push([
		{
			text: i.t("button.shop"),
			url: k.shop(c.id)
		},
		{
			text: i.t("button.reviews"),
			url: k.reviews(c.id)
		},
		{
			text: i.t("button.shipping"),
			url: k.shipping(c.id)
		}
	]), h.push([{
		text: i.t(n.marks?.muted.has(c.id) ? "button.muted" : "button.mute"),
		callback_data: `mu:${c.id}`
	}]))), {
		text: L(i, [
			u,
			[M(w(i.pick(e.title)))],
			f,
			p,
			d,
			[`🕐 ${i.moment(e.at)}`]
		]),
		photo: null,
		buttons: dr(h, n)
	};
}
var di = (e) => "▰".repeat(Math.round(e / 10)) + "▱".repeat(10 - Math.round(e / 10));
function ea(e, t) {
	let n = t.supplier?.credibility ?? null;
	return c(t) ? [] : [`⚠️ ${M(e.t(n === null ? "warn.unscored" : n < 70 ? "warn.low" : "warn.open"))}`];
}
function ta(e, t, n, r) {
	let i = new T(t, n.rates), { price: a, product: o, supplier: s, purchase: c } = e, l = a.minor !== null && a.currency ? {
		minor: a.minor,
		currency: a.currency
	} : null, u = s?.credibility ?? null;
	return {
		text: L(i, [
			[r],
			ea(i, e),
			[`${M(N([
				o.code && i.keep(w(o.code)),
				i.unit(o.unit),
				i.language(o)
			]) || i.keep(w(o.name)))}`],
			[l ? `💰 ${i.price(l, a.ils)}${a.kind === "deposit" ? ` · ${i.t("price.deposit")}` : ""}` : `💰 ${i.t("price.none")}`, l && F(i, e) && `🎯 ${F(i, e)}`],
			s ? [`🏪 ${M(P(i, s.name))}${s.country ? ` · ${i.country(s.country) ?? ""}` : ""}`, u === null ? null : `🛡 ${di(u)} ${i.keep(`${u}/100`)}`] : [],
			[
				I(i, e.shipping),
				`📦 ${i.state(c.state)}`,
				c.deadline ? `⏰ ${i.t("deadline", { date: i.day(c.deadline) })}` : null
			],
			[`🕐 ${i.t("checked", { when: i.moment(e.verification.verified_at) })}`]
		]),
		photo: t.images ? on(o.id, o.unit) : null,
		buttons: dr([], n)
	};
}
function na(e, t, n = {}) {
	let r = new T(t, n.rates), i = e.toSorted((e, t) => e.priority - t.priority).slice(0, 10), a = i.map((e, t) => {
		let { icon: n } = r.category(e.category);
		return e.card ? `${t + 1}. ${n} ${ra(r, e.card)}` : `${t + 1}. ${n} ${ia(r, e)}`;
	}), o = i.flatMap((e, t) => e.card && e.tags?.includes("radar-only") && A(e.card.url) ? [{
		text: `${t + 1}`,
		url: e.card.url
	}] : e.card ? [{
		text: `${t + 1}`,
		callback_data: `c:${j(e.card.id)}`
	}] : A(e.url) ? [{
		text: `${t + 1} 🔗`,
		url: A(e.url)
	}] : []);
	return {
		text: L(r, [[`📬 ${M(r.t("many", { n: e.length }))}`], ...a.map((e) => [e])]),
		photo: null,
		buttons: dr(aa(o, 5), n)
	};
}
function ra(e, t) {
	let { price: n, product: r, supplier: i } = t, a = N([
		r.code && e.keep(w(r.code)),
		e.unit(r.unit),
		e.language(r)
	]) || e.keep(w(r.name)), o = n.minor !== null && n.currency ? M(e.both({
		minor: n.minor,
		currency: n.currency
	}, n.ils)) : e.t("price.none"), s = i ? `${P(e, i.name)}${i.credibility === null ? "" : ` (${i.credibility}/100)`}` : null;
	return `${M(a)}
${e.he ? "‏" : ""}${N([o, F(e, t)])}
${e.he ? "‏" : ""}${N([s, e.state(t.purchase.state)])}`;
}
var ia = (e, { title: t, card: n }) => N([w(e.pick(t)), n && e.language(n.product)]), aa = (e, t) => Array.from({ length: Math.ceil(e.length / t) }, (n, r) => e.slice(r * t, (r + 1) * t)), R = {
	about: "Rules for reading what a listing sells. backend/ntintel/identity.py and frontend/src/identity.ts both read them. Patterns run on lower-case, NFKC text, and must mean the same in Python and JavaScript.",
	game: "naruto|ナルト|火影|漩渦鳴人|나루토|נארוטו",
	own_code: "NT",
	game_name: "st-01",
	other_games: "mythos|kayou|卡游|little ?dino|ninja council|doujin|boruto card game|collectible card game",
	codes: "(?<![a-z0-9])(nt|st|dp|eb|prb)[\\s_-]?(\\d{2})(?!\\d)",
	code_kinds: {
		NT: "booster_pack",
		EB: "booster_pack",
		PRB: "booster_pack",
		ST: "starter_deck",
		DP: "double_pack"
	},
	kinds: [
		["starter_set", "limited (edition )?(starter|set)|starter set|リミテッドスターターセット|限定.{0,4}(套裝|起始)|ערכת התחלה"],
		["premium", "premium card collection|chakra set|プレミアムカードコレクション|チャクラセット"],
		["accessory", "play ?mats?|プレイマット|(card )?sleeves?(?![a-z])|スリーブ|משטח משחק"],
		["double_pack", "double ?packs?|ダブルパック|חבילה כפולה"],
		["starter_deck", "starters?(?![a-z])|begg?inn?ers?(?![a-z])|スタートデッキ|起始(卡組|牌組)|mazos? de inicio|deck de d[ée]marrage|חפיס(ת|ות) התחלה"],
		["booster_pack", "boosters?(?![a-z])|ブースター|補充包|擴充|부스터|בוסטר|enter\\W{0,3}naruto|參上|参上"],
		["promo", "(?<![a-z])promo(tional)?s?(?![a-z])|プロモ|פרומו"]
	],
	names: [
		["nt-01", "enter\\W{0,3}naruto|參上|参上|漩渦鳴人登場"],
		["st-02", "sasuke|サスケ|佐助|סאסקה"],
		["st-03", "gaara|我愛羅|我爱罗|גארה"],
		["st-01", "naruto uzumaki|uzumaki naruto|うずまきナルト|漩渦鳴人|נארוטו אוזומאקי"],
		["playmat-001", "sasuke|サスケ"],
		["playmat-arriving", "arriving"]
	],
	language: {
		en: "english|(?<![a-z])eng(?![a-z])|ingl[eé]s(e)?|anglais|englisch|engelsk|英文版|英語版|英版|אנגלית|[\\[(]en[\\])]|(?<![a-z])en$|(?<![a-z])en (?=bandai)",
		ja: "japan(ese)?(?![a-z])|japon(ais|[eé]s)|giapponese|japanisch|(?<![a-z])(jap|jpn|jp)(?![a-z])|日版|日文|日本語|日本版|יפנית"
	},
	other_editions: "simplified chinese|chinese (version|edition)|简体|簡體|korean (version|edition)|한글판",
	kana: "[\\u3041-\\u309f\\u30a1-\\u30fa]",
	levels: {
		case: "(?<!card )(?<!deck )(?<!acrylic )(?<!storage )(?<!per )(?<![a-z])cases?(?![a-z])|(?<!per )cart[oó]n(s|e|i|es)?(?![a-z])|kart[oö]ng?s?(?![a-z])|カートン|原箱|一箱|קרטון|קייס",
		box: "(?<![a-z])box(es)?(?![a-z])|displays?(?![a-z])|bo[iî]tes?(?![a-z])|(?<![a-z])cajas?(?![a-z])|ボックス|原盒|一盒|擴充盒|קופס|בוקס|מארז",
		single: "(?<!double )(?<![a-z])packs?(?![a-z])|(?<![a-z])sobres?(?![a-z])|bust(a|e|ina|ine)(?![a-z])|パック|補充包|一包|חבילת|(?<![a-z])decks?(?![a-z])|(?<![a-z])mazos?(?![a-z])|デッキ|卡組|牌組|חפיסת"
	},
	mixed_levels: "(pack|box|case|carton|display)s?\\s?[/|,]\\s?(pack|box|case|carton|display)|(原|一)盒\\s?[/|,、]\\s?(原|一)箱",
	counts: {
		booster_pack: "(?<!max )(?<!maximum )(?<!massimo )(?<!m[aá]x\\. )(?<!limit )(?<!up to )(?<![\\d.,/-])([1-9]\\d{0,2})\\s?[x×]?\\s?(?:booster )?(?:packs?|sobres?|bust(?:e|ine)|boosters|パック|包)(?![a-z])",
		booster_box: "(?<!max )(?<!maximum )(?<!massimo )(?<!m[aá]x\\. )(?<!limit )(?<!up to )(?<![\\d.,/-])([1-9]\\d{0,2})\\s?[x×]?\\s?(?:booster )?(?:box(?:es)?|displays?|盒)(?![a-z])",
		starter_deck: "(?<!max )(?<!maximum )(?<!massimo )(?<!m[aá]x\\. )(?<!limit )(?<!up to )(?<![\\d.,/-])([1-9]\\d?)\\s?[x×]?\\s?(?:starter |beginners? )?(?:decks?|mazos?|デッキ)(?![a-z])",
		in_display: "display (?:of )?\\(?([1-9]\\d?)\\)?(?![\\d-])|([1-9]\\d?)[x×] naruto|\\(([1-9]\\d?) ?(?:ct)?\\)$"
	},
	price_kinds: {
		deposit: "(?<!no )(?<!without )(?<![a-z])deposit(?! refund)|anzahlung|acompte|acconto|dep[oó]sito|訂金|定金|按金|内金|內金|מקדמה|פיקדון",
		interest: "wait(ing)? ?list|interest (list|check)|(register|registration|expression) (of |your )?interest|notify me|invitation (request|only)|lista de espera|lista d.attesa|warteliste|liste d.attente|登記|רשימת המתנה|הרשמה להתעניינות"
	},
	suspicious: [
		["not_genuine", "(?<![a-z])prox(y|ies)(?![a-z])|fan ?made|orica(?![a-z])|replica|custom (card|made|art)|unofficial"],
		["not_sealed", "(?<!un)(?<!not )opened(?![a-z])|unsealed|not sealed|no (shrink|seal)|without (shrink|seal)|resealed|loose packs?"],
		["empty_box", "empty (booster )?(box|display|case)|(box|display) only|no packs"],
		["mystery", "mystery|repack(?![a-z])|random (box|pack|card)"],
		["digital", "digital (card|code)|(?<![a-z])code cards?(?![a-z])"]
	]
}, oa = {
	do_not_pay: ["Do not pay", "לא לשלם"],
	ask_first: ["Ask first, pay nothing yet", "קודם לשאול, עוד לא לשלם"],
	reasonable: ["Looks reasonable. Order only on the shop's own site", "נראה סביר. להזמין רק באתר של החנות עצמה"]
}, sa = {
	friends_and_family: ["PayPal friends and family has no buyer protection", "בתשלום PayPal לחברים ומשפחה אין הגנת קונה"],
	crypto: ["A crypto payment cannot be taken back", "תשלום בקריפטו אי אפשר לבטל"],
	gift_card: ["Payment by gift card is a common scam", "תשלום בכרטיס מתנה הוא דרך הונאה נפוצה"],
	bank_transfer: ["A transfer is hard to get back if nothing arrives", "קשה להחזיר כסף שהועבר אם הסחורה לא מגיעה"],
	short_link: ["A short link hides where it leads. Do not log in or pay there", "קישור מקוצר מסתיר לאן הוא מוביל. לא להתחבר ולא לשלם שם"],
	pressure: ["The post presses you to hurry", "המודעה מלחיצה למהר"],
	private_chat: ["The deal moves to a private chat, outside a shop's checkout", "העסקה עוברת לשיחה פרטית, מחוץ לקופה של חנות"],
	not_genuine: ["It may not be a genuine product", "ייתכן שזה לא מוצר מקורי"],
	not_sealed: ["It may not be sealed", "ייתכן שהמוצר לא סגור"],
	empty_box: ["It may be only an empty box", "ייתכן שזה רק בוקס ריק"],
	mystery: ["A random or repacked product", "מוצר אקראי או ארוז מחדש"],
	digital: ["A digital item, not cards", "מוצר דיגיטלי, לא קלפים"],
	deposit: ["The amount may be a deposit and not the full price", "ייתכן שהסכום הוא מקדמה ולא המחיר המלא"],
	interest_only: ["This may be a list of interested buyers and not an order", "ייתכן שזו רשימת מתעניינים ולא הזמנה"],
	price_low: ["The price is far below the reference: a deposit, another item or a scam", "המחיר נמוך בהרבה ממחיר הייחוס: מקדמה, מוצר אחר או הונאה"]
}, ca = {
	product: ["which product exactly", "איזה מוצר בדיוק"],
	unit: ["pack, box or case", "חבילה, בוקס או קייס"],
	language: ["English or Japanese", "אנגלית או יפנית"],
	price: ["one clear price with its currency", "מחיר אחד ברור עם מטבע"],
	shop: ["a link to the site of a shop we know", "קישור לאתר של חנות שאנחנו מכירים"],
	payment: ["payment with buyer protection", "תשלום עם הגנת קונה"],
	refund: ["a written refund if the allocation is cut", "התחייבות בכתב להחזר אם ההקצאה תקוצץ"],
	shipping: ["where it ships to and the cost", "לאן שולחים וכמה זה עולה"]
}, la = 4e3, ua = -40, da = /* @__PURE__ */ new Map(), z = (e) => `(?<![a-z])(?:${e})(?![a-z])`;
function eo(e, t) {
	let n = da.get(e);
	return n || da.set(e, n = new RegExp(e, "iu")), n.exec(t);
}
var B = (e, t) => eo(e, t) !== null, to = [
	"friends_and_family",
	"crypto",
	"gift_card"
], no = {
	friends_and_family: z("friends? ?(?:and|&|n|\\+|/) ?family|f ?& ?f|paypal (?:ff|friends)|חברים ומשפחה|חברים ובני משפחה"),
	crypto: z("crypto|cryptocurrency|bitcoin|btc|usdt|ethereum") + "|ביטקוין|קריפטו",
	gift_card: z("gift ?cards?|steam cards?") + "|גיפט ?קארד|כרטיסי? מתנה",
	bank_transfer: z("bank transfer|wire transfer|western union|zelle|cash ?app|venmo|wise|revolut|virement|überweisung|bonifico") + "|銀行振込|匯款|העברה בנקאית",
	short_link: "(?<![a-z.])(?:bit\\.ly|tinyurl\\.com|t\\.ly|cutt\\.ly|is\\.gd|rb\\.gy)/",
	pressure: z("last (?:one|few|chance)|only \\d{1,3} left|hurry|act (?:fast|now)|today only") + "|אחרונים במלאי|רק היום|מהרו",
	private_chat: z("whats ?app|telegram|wechat|dm me|pm me|dm to order|pm to order") + "|וואטסאפ|ווטסאפ|בפרטי"
}, ro = z("goods ?(?:and|&) ?services|g ?& ?s|credit cards?|visa|mastercard") + "|כרטיס אשראי", io = z("refund(?:s|ed|able)?|money back|erstattung|remboursement|reembolso") + "|返金|退款|החזר", ao = z("ships?|shipping|delivery|versand|livraison|envío") + "|送料|運費|משלוח";
function oo(e, t, n = /* @__PURE__ */ new Date()) {
	let r = e.slice(0, la).normalize("NFKC").replace(/[\u2010-\u2015]/g, "-").replace(/[^\S\n]+/g, " "), i = r.toLowerCase(), a = {
		about: !1,
		product: null,
		unit: null,
		language: null,
		quantity: null,
		price: null,
		deadline: null,
		shop: null,
		named: [],
		missing: [],
		warnings: [],
		verdict: "ask_first"
	}, o = [...new Set([...i.matchAll(new RegExp(R.codes, "giu"))].map((e) => `${e[1]}-${e[2]}`.toUpperCase()))];
	if (!(B(R.game, i) || o.some((e) => e.startsWith(`${R.own_code}-`))) || B(R.other_games, i)) return a;
	a.about = !0;
	let s = Object.entries(R.language).filter(([, e]) => B(e, i)).map(([e]) => e);
	a.language = s.length === 1 ? s[0] : null, Object.assign(a, ts(i)), a.product = ns(i, o, a.language, t.products), a.price = ls(r), a.deadline = rc(i, n), Object.assign(a, rs(i, t.shops));
	let c = (e, t) => void (t && a.warnings.push(e));
	for (let [e, t] of Object.entries(no)) c(e, B(t, i));
	for (let [e, t] of R.suspicious) c(e, B(t, i));
	c("deposit", B(R.price_kinds.deposit, i)), c("interest_only", B(R.price_kinds.interest, i));
	let l = {
		product: a.product !== null || o.length === 1,
		unit: a.unit !== null,
		language: a.language !== null,
		price: a.price !== null,
		shop: a.shop !== null,
		payment: B(ro, i),
		refund: B(io, i),
		shipping: B(ao, i)
	};
	return a.missing = Object.keys(ca).filter((e) => !l[e]), a.verdict = co(a), a;
}
function so(e, t) {
	if (t === null || t > ua || e.warnings.includes("price_low")) return e;
	let n = {
		...e,
		warnings: [...e.warnings, "price_low"]
	};
	return {
		...n,
		verdict: co(n)
	};
}
function co(e) {
	return to.some((t) => e.warnings.includes(t)) || !e.shop && e.warnings.includes("bank_transfer") ? "do_not_pay" : e.missing.some((e) => ![
		"payment",
		"refund",
		"shipping"
	].includes(e)) || e.warnings.length ? "ask_first" : "reasonable";
}
var lo = "(\\d{1,3}) ?[x×]? ?(?:sealed |booster |starter )*", uo = "(?:box(?:es)?|displays?|בוקסים|盒)", es = "(?:cases?|cartons?|קייסים|箱)";
function ts(e) {
	let { levels: t } = R, n = B(t.case, e), r = e.replace(RegExp(`${lo}${uo}`, "giu"), " ").replace(/box(?:es)? (?=case|carton)/g, " "), i = B(t.box, n ? r : e);
	if (n && i || B(R.mixed_levels, e)) return {
		unit: null,
		quantity: null
	};
	let a = R.kinds.find(([, t]) => B(t, e))?.[0], o = a === "starter_deck" ? [
		"starter_case",
		"starter_display",
		"starter_deck"
	] : a === "double_pack" ? [
		"double_case",
		"display",
		"double_pack"
	] : [
		"booster_case",
		"booster_box",
		"booster_pack"
	];
	if (a === "starter_set") return {
		unit: a,
		quantity: null
	};
	if (a && ![
		"starter_deck",
		"double_pack",
		"booster_pack"
	].includes(a)) return {
		unit: null,
		quantity: null
	};
	let s = n ? 0 : i ? 1 : B(t.single, e) ? 2 : null;
	if (s === null) return {
		unit: null,
		quantity: null
	};
	let c = s < 2 ? eo(lo + (s ? uo : es), e) : null;
	return {
		unit: o[s],
		quantity: c ? Number(c[1]) : null
	};
}
function ns(e, t, n, r) {
	let i = r.filter((e) => e.code && t.includes(e.code.toUpperCase()));
	if (!t.length) {
		let t = (e, t) => e.replace(RegExp(`-${t}$`), ""), n = R.names.filter(([, t]) => B(t, e)).map(([e]) => e), a = n.length > 1 ? n.filter((e) => e !== R.game_name) : n;
		a.length === 1 && (i = r.filter((e) => t(e.id, e.language) === a[0]));
	}
	return new Set(i.map((e) => e.code ?? e.id)).size > 1 ? null : (n && (i = i.filter((e) => e.language === n)), i.length === 1 ? i[0].id : null);
}
function rs(e, t) {
	let n = (e) => URL.canParse(e) ? new URL(e).hostname.replace(/^www\./, "") : "", r = new Set([...e.matchAll(/https?:\/\/[^\s<>()[\]"']+/g)].map(([e]) => n(e))), i = t.filter((e) => e.site && r.has(n(e.site))), a = i.length === 1 ? i[0].id : null;
	return {
		shop: a,
		named: t.filter((t) => {
			if (t.id === a || t.name.length < 5) return !1;
			let n = e.indexOf(t.name.toLowerCase());
			return n >= 0 && !/[\p{L}\p{N}]/u.test(`${e[n - 1] ?? " "}${e[n + t.name.length] ?? " "}`);
		}).map((e) => e.id)
	};
}
var is = {
	US$: "USD",
	S$: "SGD",
	SG$: "SGD",
	HK$: "HKD",
	NT$: "TWD",
	CA$: "CAD",
	C$: "CAD",
	A$: "AUD",
	AU$: "AUD",
	RM: "MYR",
	"€": "EUR",
	"£": "GBP",
	"₪": "ILS",
	"ש\"ח": "ILS",
	"¥": "JPY",
	円: "JPY",
	"฿": "THB",
	"₩": "KRW"
}, as = /* @__PURE__ */ new Set(["JPY", "KRW"]), os = `${Object.keys(is).toSorted((e, t) => t.length - e.length).map((e) => e.replace("$", "\\$")).join("|")}|USD|EUR|GBP|ILS|NIS|JPY|SGD|HKD|TWD|CAD|AUD|MYR|THB|KRW|PHP|IDR|CHF|PLN|RON|SEK`, ss = "\\d{1,3}(?:[,.]\\d{3}){1,2}(?:[.,]\\d{2})?(?!\\d)|\\d{1,8}(?:[.,]\\d{1,2})?(?!\\d)", cs = RegExp(`(?<![A-Za-z])(${os}) ?(${ss})|(?<![\\d.,-])(${ss}) ?(${os})(?![A-Za-z])`, "gi");
function ls(e) {
	let t = /* @__PURE__ */ new Map();
	for (let [, n, r, i, a] of e.matchAll(cs)) {
		let e = (n ?? a).toUpperCase(), o = is[e] ?? (e === "NIS" ? "ILS" : e), s = us(r ?? i, o);
		s && t.set(`${s} ${o}`, {
			minor: s,
			currency: o
		});
	}
	return t.size === 1 ? [...t.values()][0] : null;
}
function us(e, t) {
	let [, n, r] = /^(.*?)(?:[.,](\d{1,2}))?$/.exec(e), i = Number(n.replace(/[.,]/g, ""));
	return as.has(t) ? i : i * 100 + Number((r ?? "").padEnd(2, "0"));
}
var ds = [
	"jan",
	"feb",
	"mar",
	"apr",
	"may",
	"jun",
	"jul",
	"aug",
	"sep",
	"oct",
	"nov",
	"dec"
], ec = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]{0,6}", tc = `(20\\d\\d)[-/.年](\\d{1,2})[-/.月](\\d{1,2})|(\\d{1,2})(?:st|nd|rd|th)? (${ec})(?:,? (20\\d\\d))?|(${ec}) (\\d{1,2})(?!\\d)(?:st|nd|rd|th)?(?:,? (20\\d\\d))?`, nc = [RegExp(`(?:(?<![a-z])(?:deadline|clos(?:es?|ing)|ends?|until|before|by)(?![a-z])|締切|〆切|截止|עד)[^\\n\\d]{0,25}?(?:${tc})`, "i"), RegExp(`(?:${tc})[^\\n\\d]{0,8}?(?:締切|〆切|まで|截止)`, "i")];
function rc(e, t) {
	let n = t.toISOString().slice(0, 10);
	for (let t of nc) {
		let r = t.exec(e);
		if (!r) continue;
		let i = r[5] ?? r[7], a = i ? ds.indexOf(i.slice(0, 3)) + 1 : Number(r[2]), o = Number(r[3] ?? r[4] ?? r[8]), s = r[1] ?? r[6] ?? r[9], c = (e) => new Date(Date.UTC(e, a - 1, o)).toISOString().slice(0, 10);
		if (a < 1 || a > 12 || new Date(Date.UTC(2028, a - 1, o)).getUTCDate() !== o) continue;
		let l = c(Number(s ?? n.slice(0, 4)));
		return !s && l < n ? c(Number(n.slice(0, 4)) + 1) : l;
	}
	return null;
}
// telegram/settings.ts
var ic = ["he", "en"], ac = [
	"ILS",
	"USD",
	"EUR",
	"JPY"
], oc = [
	"short",
	"normal",
	"full"
], sc = [
	"instant",
	"hourly",
	"daily"
], cc = [
	"any",
	"reach",
	"direct"
], lc = {
	language: "he",
	currency: "ILS",
	detail: "normal",
	images: !0,
	categories: b.filter((e) => S.deals.includes(e)),
	frequency: "instant",
	quiet: null,
	urgent: !1,
	minScore: null,
	maxPremium: null,
	destinations: "any",
	digest: null
};
function uc(e) {
	let t = new Set(e.categories);
	return Object.keys(S).find((e) => S[e].length === t.size && S[e].every((e) => t.has(e))) ?? null;
}
var dc = 1, el = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_", tl = 24, nl = (e) => e === null ? 0 : e + 1, rl = (e) => e === 0 ? null : e - 1;
function il(e) {
	let t = [], n = (e, n) => {
		for (let r = n - 1; r >= 0; r--) t.push(e >> r & 1);
	};
	n(dc, 4), n(ic.indexOf(e.language), 2), n(ac.indexOf(e.currency), 3), n(oc.indexOf(e.detail), 2), n(Number(e.images), 1), n(sc.indexOf(e.frequency), 2), n(nl(e.quiet ? e.quiet.from : null), 5), n(e.quiet?.to ?? 0, 5), n(Number(e.urgent), 1), n(nl(e.minScore), 7), n(nl(e.maxPremium), 9), n(cc.indexOf(e.destinations), 2), n(nl(e.digest), 5);
	for (let t of b) n(Number(e.categories.includes(t)), 1);
	for (; t.length % 6;) t.push(0);
	let r = "";
	for (let e = 0; e < t.length; e += 6) r += el[parseInt(t.slice(e, e + 6).join(""), 2)];
	return r;
}
function al(e) {
	if (!/^[\w-]{8,40}$/.test(e)) return null;
	let t = [...e].map((e) => el.indexOf(e).toString(2).padStart(6, "0")).join(""), n = 0, r = (e) => parseInt(t.slice(n, n += e).padEnd(e, "0") || "0", 2);
	if (r(4) !== dc) return null;
	let i = ic[r(2)], a = ac[r(3)], o = oc[r(2)], s = r(1) === 1, c = sc[r(2)], l = rl(r(5)), u = r(5), d = r(1) === 1, f = rl(r(7)), p = rl(r(9)), m = cc[r(2)], h = rl(r(5)), g = b.filter(() => r(1) === 1);
	return !i || !a || !o || !c || !m || (l ?? 0) >= tl || u >= tl || (h ?? 0) >= tl || (f ?? 0) > 100 ? null : {
		language: i,
		currency: a,
		detail: o,
		images: s,
		frequency: c,
		quiet: l === null || l === u ? null : {
			from: l,
			to: u
		},
		urgent: d,
		minScore: f,
		maxPremium: p,
		destinations: m,
		digest: h,
		categories: g
	};
}
function ol(e, t, n, r, i = !1, a = !1) {
	let o = (e) => ({
		send: "no",
		because: e
	}), { card: c } = e, l = c?.supplier?.id ?? e.supplier?.id;
	if (l && n.muted.has(l) && e.category !== "risk") return o("muted");
	if (!s(e) && e.category !== "risk") return o("credibility");
	if (!d(e)) return o("stock");
	if (!(c && (n.followed.has(c.product.id) || n.saved.has(c.id)))) {
		if (!a && !te(e).some((e) => x(e) && t.categories.includes(e))) return o("category");
		if (c && ne.has(e.category)) {
			if (t.minScore !== null && (c.verification.score ?? -1) < t.minScore) return o("score");
			if (t.maxPremium !== null && (c.price.premium ?? 1e400) > t.maxPremium) return o("premium");
			let e = E(c.shipping.israel) === !0;
			if (t.destinations === "direct" && !e || t.destinations === "reach" && !e && E(c.shipping.shipmycards) !== !0) return o("destination");
		}
	}
	let u = e.critical === !0;
	return t.quiet && sl(t.quiet, ul(r)) && !(t.urgent && u) ? {
		send: "later",
		at: dl(r, t.quiet.to)
	} : u || i || t.frequency === "instant" ? { send: "now" } : {
		send: "later",
		at: t.frequency === "hourly" ? dl(r, (ul(r) + 1) % tl) : dl(r, t.digest ?? 8)
	};
}
var sl = ({ from: e, to: t }, n) => e <= t ? e <= n && n < t : n >= e || n < t, cl = new Intl.DateTimeFormat("en-CA", {
	timeZone: "Asia/Jerusalem",
	year: "numeric",
	month: "2-digit",
	day: "2-digit",
	hour: "2-digit",
	hourCycle: "h23"
}), ll = (e, t) => cl.formatToParts(e).find((e) => e.type === t).value, ul = (e) => Number(ll(e, "hour")), V = (e) => `${ll(e, "year")}-${ll(e, "month")}-${ll(e, "day")}`;
function dl(e, t) {
	let n = Math.floor(e / 36e5) * 36e5;
	do
		n += 36e5;
	while (ul(n) !== t && n - e < 936e5);
	return n;
}
// telegram/screens.ts
var eu = {
	"menu.title": ["TCG MA · Naruto", "TCG MA · נארוטו"],
	"menu.lead": ["Offers, shops and news from the app, checked around the clock. Only what can be ordered now, at shops scored 70 or more.", "הצעות, חנויות וחדשות מהאפליקציה, בבדיקה לאורך כל היממה. רק מה שאפשר להזמין עכשיו, בחנויות עם ציון 70 ומעלה."],
	"menu.updated": ["Data from {when}", "הנתונים מ-{when}"],
	hot: ["🔥 Hot", "🔥 חמות"],
	latest: ["🆕 Latest", "🆕 אחרונות"],
	english: ["🇬🇧 English", "🇬🇧 אנגלית"],
	japanese: ["🇯🇵 Japanese", "🇯🇵 יפנית"],
	cases: ["📦 Cases", "📦 קייסים"],
	onepiece: ["🏴‍☠️ One Piece: blisters, anniversary set", "🏴‍☠️ וואן פיס: בליסטרים וסט יום השנה"],
	prices: ["💰 Prices", "💰 מחירים"],
	drops: ["📉 Price drops", "📉 ירידות מחיר"],
	restocks: ["🔄 Restocks", "🔄 חזרו למלאי"],
	israel: ["🇮🇱 Ship to Israel", "🇮🇱 שולחות לישראל"],
	usa: ["🇺🇸 Ship to the USA", "🇺🇸 שולחות לארה״ב"],
	shipmycards: ["📮 ShipMyCards", "📮 ShipMyCards"],
	suppliers: ["🏪 Reliable shops", "🏪 חנויות אמינות"],
	releases: ["📅 Releases", "📅 השקות"],
	watchlist: ["❤️ My list", "❤️ הרשימה שלי"],
	daily: ["📰 Briefing", "📰 תקציר"],
	status: ["🩺 Status", "🩺 מצב"],
	settings: ["⚙️ Settings", "⚙️ הגדרות"],
	help: ["❓ Help", "❓ עזרה"],
	site: ["🌐 Open the app", "🌐 פתיחת האפליקציה"],
	count: ["{from}–{to} of {n}", "{from}–{to} מתוך {n}"],
	at: ["{i} of {n}", "{i} מתוך {n}"],
	next: ["Next ›", "‹ הבאה"],
	previous: ["‹ Previous", "הקודמת ›"],
	empty: ["Nothing here right now.", "אין כאן כלום כרגע."],
	"empty.hot": ["No offer passes every check right now. The bar is not lowered to fill the list.", "כרגע אין הצעה שעוברת את כל הבדיקות. הרף לא יורד כדי למלא את הרשימה."],
	"empty.hot.near": ["The closest ones:", "הכי קרובות לזה:"],
	"empty.watchlist": ["Press 🤍 under an offer to keep it here, or 🔔 to hear every change of a product.", "לחיצה על 🤍 מתחת להצעה שומרת אותה כאן, ו-🔔 שולח כל שינוי במוצר."],
	gone: ["This offer has left the list.", "ההצעה הזאת כבר לא ברשימה."],
	following: ["Followed products", "מוצרים במעקב"],
	muted: ["Muted shops", "חנויות מושתקות"],
	nodata: ["The data is not available at the moment. It is worth trying again in a few minutes.", "הנתונים לא זמינים כרגע. כדאי לנסות שוב בעוד כמה דקות."],
	"prices.lead": ["Cheapest open offers first", "ההצעות הפתוחות, מהזולה ליקרה"],
	"prices.pick": ["Which product?", "איזה מוצר?"],
	"releases.none": ["No date ahead is known.", "אין תאריך קרוב ידוע."],
	"status.ok": ["The monitoring is working", "הניטור פועל"],
	"status.late": ["The monitoring is late", "הניטור מאחר"],
	"status.stopped": ["The monitoring has stopped", "הניטור נעצר"],
	"key.refused": ["🔑 GitHub refuses the key that starts the checks every three minutes. It may have ended. The regular checks go on. To bring the quick ones back, make a new key in GitHub and save it in Cloudflare as the secret GITHUB_TOKEN.", "🔑 GitHub דוחה את המפתח שמפעיל את הבדיקות כל 3 דקות. ייתכן שפג תוקפו. הבדיקות הרגילות ממשיכות. כדי להחזיר את המהירות, צרו מפתח חדש ב-GitHub ושמרו אותו ב-Cloudflare כסוד בשם GITHUB_TOKEN."],
	"status.unknown": ["The state of the monitoring is not known", "מצב הניטור לא ידוע"],
	"status.last": ["Last check: {when}", "בדיקה אחרונה: {when}"],
	"status.next": ["Next check: {when}", "הבדיקה הבאה: {when}"],
	"status.sources": ["Pages: {ok} read, {failed} failing", "עמודים: {ok} נקראים, {failed} נכשלים"],
	"status.watched": ["Watched: {stores} shops, {products} products", "במעקב: {stores} חנויות, {products} מוצרים"],
	"status.verify": ["Waiting to be verified: {n}", "ממתינים לאימות: {n}"],
	"status.latency": ["From a change to a message: about {n} minutes", "משינוי ועד הודעה: בערך {n} דקות"],
	"status.delivery": ["Messages in the last day: {sent} sent, {waiting} waiting, {failed} failed", "הודעות ביממה האחרונה: {sent} נשלחו, {waiting} ממתינות, {failed} נכשלו"],
	"status.polling": ["Shops are read in rounds, not in real time. This bot answers at any hour.", "החנויות נקראות בסבבים, לא בזמן אמת. הבוט עצמו עונה בכל שעה."],
	"status.incidents": ["Recent faults", "תקלות אחרונות"],
	"round.title": ["Round-up", "סיכום"],
	"round.news": ["New since the last round-up", "חדש מאז הסיכום הקודם"],
	"round.quiet": ["Nothing new since the last round-up. The monitoring is working, last check {when}.", "אין חידושים מאז הסיכום הקודם. הניטור עובד, בדיקה אחרונה {when}."],
	"round.now": ["Can be ordered now", "אפשר להזמין עכשיו"],
	"round.watched": ["Offers at reliable shops: {open} open, {soon} not open yet, {out} sold out", "הצעות בחנויות אמינות: {open} פתוחות, {soon} עוד לא נפתחו, {out} אזלו"],
	"round.none": ["No box or case at a reliable shop can be ordered from Israel right now.", "כרגע אין בוקס או קייס בחנות אמינה שאפשר להזמין מישראל."],
	"round.more": ["and {n} more", "ועוד {n}"],
	"digest.title": ["Daily briefing", "התקציר היומי"],
	"digest.quiet": ["No news in the last day.", "אין חדשות מהיממה האחרונה."],
	"digest.best": ["Worth a look", "שווה מבט"],
	"digest.dates": ["Coming up", "מה מתקרב"],
	"digest.closes": ["{name} at {shop}: orders close", "{name} ב-{shop}: ההזמנות נסגרות"],
	"digest.failed": ["{n} pages could not be read", "{n} עמודים לא נקראו"],
	"digest.report": ["📄 The full report", "📄 הדוח המלא"],
	"set.title": ["Settings", "הגדרות"],
	"set.lead": ["Press a line to change it.", "לחיצה על שורה משנה אותה."],
	"set.mode": ["What to send", "מה לשלוח"],
	"mode.deals": ["🔥 Worth buying", "🔥 כדאי לקנות"],
	"mode.all": ["📡 Everything", "📡 הכול"],
	"mode.official": ["🏛 Official news", "🏛 הודעות רשמיות"],
	"mode.own": ["my own choice", "בחירה אישית"],
	"set.categories": ["🗂 Choose categories ({n})", "🗂 בחירת קטגוריות ({n})"],
	"set.language": ["🌍 Language: English", "🌍 שפה: עברית"],
	"set.currency": ["💱 Currency: {x}", "💱 מטבע: {x}"],
	"set.detail": ["📝 Detail: {x}", "📝 פירוט: {x}"],
	"detail.short": ["short", "קצר"],
	"detail.normal": ["normal", "רגיל"],
	"detail.full": ["full", "מלא"],
	"set.images": ["🖼 Pictures: {x}", "🖼 תמונות: {x}"],
	"set.frequency": ["⏱ Timing: {x}", "⏱ תזמון: {x}"],
	"frequency.instant": ["at once", "מיד"],
	"frequency.hourly": ["once an hour", "פעם בשעה"],
	"frequency.daily": ["once a day", "פעם ביום"],
	"set.quiet": ["🌙 Quiet hours: {x}", "🌙 שעות שקט: {x}"],
	"set.urgent": ["🚨 Urgent in quiet hours: {x}", "🚨 דחופות בשעות שקט: {x}"],
	"set.score": ["🎯 Lowest score: {x}", "🎯 ציון מזערי: {x}"],
	"set.premium": ["🏷 Over the reference price: {x}", "🏷 מעל מחיר הייחוס: {x}"],
	"premium.max": ["up to {n}%", "עד {n}%"],
	"set.destinations": ["🚚 Shipping: {x}", "🚚 משלוח: {x}"],
	"destinations.any": ["any", "הכול"],
	"destinations.reach": ["Israel or ShipMyCards", "ישראל או ShipMyCards"],
	"destinations.direct": ["direct to Israel", "ישיר לישראל"],
	"set.digest": ["📰 Daily briefing: {x}", "📰 תקציר יומי: {x}"],
	on: ["on", "פועל"],
	off: ["off", "כבוי"],
	any: ["no limit", "ללא הגבלה"],
	"set.site": ["🖥 Preview on the site", "🖥 תצוגה מקדימה באתר"],
	"set.proposed": ["Use these settings?", "להחיל את ההגדרות האלה?"],
	"set.apply": ["✅ Use them", "✅ החלה"],
	"set.cancel": ["✖️ Keep mine", "✖️ להשאיר את שלי"],
	"set.applied": ["The settings were saved", "ההגדרות נשמרו"],
	"set.bad": ["This settings link is not valid.", "קישור ההגדרות הזה לא תקין."],
	"help.text": ["Commands work at any hour. You can also forward a sale post here, to see what it leaves out and what is risky. The post is not kept. The bot never buys, pays or writes to a shop.", "הפקודות עובדות בכל שעה. אפשר גם להעביר לכאן פוסט מכירה, ולקבל מה חסר בו ומה מסוכן. הפוסט לא נשמר. הבוט אף פעם לא קונה, לא משלם ולא כותב לחנויות."],
	paired: ["Connected. Only this chat can use the bot, and friends you invite with /invite.", "מחובר. רק הצ'אט הזה יכול להשתמש בבוט, וגם חברים שתזמין עם /invite."],
	private: ["This is a private bot. To join, ask its owner for an invite link.", "זה בוט פרטי. כדי להצטרף צריך לבקש מבעל הבוט קישור הזמנה."],
	invite: ["➕ Invite a friend", "➕ הזמנת חבר"],
	"invite.text": ["Send this link to one friend. It works once, within 24 hours. Whoever opens it first gets in, so send it only to them. If your friend only presses Start, without the link, you are asked here to approve them.", "את הקישור הזה שולחים לחבר אחד. הוא עובד פעם אחת, במשך 24 שעות. מי שפותח אותו ראשון נכנס, ולכן כדאי לשלוח רק לחבר עצמו. אם החבר רק לחץ Start בלי הקישור, תגיע לכאן בקשה לאשר אותו."],
	"invite.share": ["Join my card alerts bot", "הזמנה לבוט התראות הקלפים שלי"],
	"invite.send": ["📤 Send to a friend", "📤 שליחה לחבר"],
	"invite.bad": ["This link was used already, or its time is over. Ask for a new one.", "הקישור הזה כבר נוצל, או שהזמן שלו עבר. צריך לבקש קישור חדש."],
	"invite.own": ["This link is for a friend. You are in already, so it was not used up.", "הקישור הזה מיועד לחבר. אתה כבר בפנים, ולכן הוא לא נוצל."],
	"invite.full": ["There are {n} friends already, and that is the most. /friends removes one.", "כבר יש {n} חברים, וזה המקסימום. אפשר להסיר חבר ב-/friends."],
	welcome: ["Welcome! New offers will arrive here by themselves. Your settings and saved offers are yours alone.", "ברוך הבא! הצעות חדשות יגיעו לכאן מעצמן. ההגדרות וההצעות ששומרים הם רק שלך."],
	friends: ["👥 Friends", "👥 חברים"],
	"friends.none": ["Nobody was invited yet.", "עוד לא הוזמן אף אחד."],
	"friends.lead": ["They get the same alerts, with settings of their own. Press a name to remove it.", "הם מקבלים את אותן התראות, עם הגדרות משלהם. לחיצה על שם מסירה אותו."],
	"friends.since": ["since {day}", "מאז {day}"],
	"friends.blocked": ["blocked the bot", "חסם את הבוט"],
	"knock.sent": ["I asked the bot's owner to let you in. You will get a message here when they do.", "ביקשתי מבעל הבוט לאשר אותך. כשיאשר, תגיע לכאן הודעה."],
	"knock.asks": ["{name} wants to join the bot. Approve only if this is the friend you invited.", "{name} מבקש להצטרף לבוט. כדאי לאשר רק אם זה החבר שהזמנת."],
	"knock.yes": ["✅ Approve", "✅ אישור"],
	"knock.no": ["✖️ Refuse", "✖️ דחייה"],
	"knock.refused": ["{name} was not let in.", "{name} לא נכנס לבוט."],
	"knock.over": ["This request was answered already.", "הבקשה הזאת כבר טופלה."],
	"friends.joined": ["{name} joined the bot. /friends shows everyone.", "{name} הצטרף לבוט. את כולם רואים ב-/friends."],
	"friends.ask": ["Remove {name}? Their settings and saved offers are deleted. They can come back only with a new link.", "להסיר את {name}? ההגדרות וההצעות השמורות שלו יימחקו. הוא יוכל לחזור רק עם קישור חדש."],
	"friends.remove": ["Yes, remove", "כן, להסיר"],
	"friends.removed": ["Removed", "הוסר"],
	"post.title": ["The post you sent", "הפוסט ששלחת"],
	"post.other": ["I found nothing about the Naruto game in this text. Forward a sale post, or open the menu.", "לא מצאתי בטקסט משהו על המשחק של נארוטו. אפשר להעביר לכאן פוסט מכירה, או לפתוח את התפריט."],
	"post.empty": ["I read text only. Copy the words of the post and send them here.", "אני קורא רק טקסט. אפשר להעתיק את מילות הפוסט ולשלוח לכאן."],
	"post.risks": ["Warning signs", "סימני אזהרה"],
	"post.missing": ["Missing from the post", "חסר בפוסט"],
	"post.shop": ["Links to the site of {name}", "מקשר לאתר של {name}"],
	"post.named": ["Mentions {name}, which proves nothing", "מזכיר את {name}, וזה לא מוכיח כלום"],
	"post.kept": ["Fixed rules read the text. It was not saved.", "הטקסט נקרא לפי כללים קבועים ולא נשמר."],
	stock: ["📦 Can be ordered, checked in the last hour", "📦 אפשר להזמין, נבדק בשעה האחרונה"],
	urgent: ["⚡ Recent openings", "⚡ מוצרים שנפתחו להזמנה לאחרונה"],
	monitorhealth: ["🩺 Stock check health", "🩺 מצב בדיקות המלאי"],
	radar: ["📡 Stock alerts", "📡 התראות מלאי"],
	reminders: ["⏱ Stock reminders", "⏱ תזכורות מלאי"],
	ack: ["✅ Dismiss a reminder by reply", "✅ ביטול תזכורת בתגובה להודעה"],
	track: ["🎯 Add a radar filter", "🎯 הוספת מסנן מלאי"],
	tracking: ["📋 My radar filters", "📋 מסנני המלאי שלי"],
	untrack: ["➖ Remove a radar filter", "➖ הסרת מסנן מלאי"],
	mail: ["📬 Shops' mails", "📬 מיילים מחנויות"],
	"mail.none": ["Not connected yet. The script in your Google account needs this address, and gives a /mail command to send here.", "עוד לא מחובר. התוכנית שבחשבון Google שלך צריכה את הכתובת הזאת, והיא נותנת פקודת /mail לשלוח לכאן."],
	"mail.ready": ["Connected. Last mail: {when}.", "מחובר. מייל אחרון: {when}."],
	"mail.passed": ["Last mail that was not passed on: from {name}. The shop is unknown, muted or scored below 70.", "המייל האחרון שלא הועבר: מ-{name}. החנות לא מוכרת, מושתקת או עם ציון מתחת ל-70."],
	"mail.never": ["none yet", "עוד לא הגיע"],
	"mail.address": ["Address", "כתובת"],
	unknown: ["I don't know this command.", "אני לא מכיר את הפקודה הזאת."],
	"toast.saved": ["Saved", "נשמר"],
	"toast.unsaved": ["Removed from the list", "הוסר מהרשימה"],
	"toast.followed": ["You will hear every change of this product", "כל שינוי במוצר יגיע לכאן"],
	"toast.unfollowed": ["No longer followed", "המעקב הופסק"],
	"toast.muted": ["This shop was muted", "החנות הושתקה"],
	"toast.unmuted": ["This shop is heard again", "החנות כבר לא מושתקת"]
}, H = (e, t, n = {}) => eu[t][+(e.language === "he")].replace(/\{(\w+)\}/g, (e, t) => String(n[t] ?? "")), U = (e) => new T(e.settings, e.data.rates), tu = (e, t, n) => ({
	text: H(e.settings, t),
	callback_data: n
}), W = (e) => [{
	text: U(e).t("button.menu"),
	callback_data: "m"
}], G = (e, t) => ({
	text: e,
	photo: null,
	buttons: t.filter((e) => e.length)
}), nu = /* @__PURE__ */ "hot.latest.english.japanese.israel.usa.shipmycards.cases.onepiece.prices.drops.restocks.suppliers.releases.watchlist.status.daily.settings.help.mail.invite.friends.stock.urgent.monitorhealth.radar.reminders.ack.track.tracking.untrack".split(".");
function ru(e) {
	let t = U(e), n = [
		["hot", "latest"],
		[
			"english",
			"japanese",
			"cases"
		],
		[
			"prices",
			"drops",
			"restocks"
		],
		[
			"israel",
			"usa",
			"shipmycards"
		],
		["onepiece"],
		["suppliers", "releases"],
		["watchlist", "daily"],
		["status", "settings"]
	], r = e.friend ? [] : [[{
		text: H(e.settings, "friends"),
		callback_data: "fr"
	}]];
	return G(L(t, [
		[`🍥 ${M(H(e.settings, "menu.title"))}`],
		[H(e.settings, "menu.lead")],
		e.data.generated_at ? [`🕐 ${H(e.settings, "menu.updated", { when: t.moment(e.data.generated_at) })}`] : []
	]), [
		...n.map((t) => t.map((t) => tu(e, t, `l:${t}:0`))),
		...r,
		[{
			text: t.t("button.app"),
			web_app: { url: k.app(e.settings, "cases") },
			style: "primary"
		}],
		[{
			text: H(e.settings, "site"),
			url: D
		}]
	]);
}
var iu = /* @__PURE__ */ new Set([
	"mail",
	"invite",
	"friends"
]), au = nu.filter((e) => !iu.has(e));
function ou(e, t) {
	let n = `https://t.me/share/url?url=${encodeURIComponent(t)}&text=${encodeURIComponent(H(e, "invite.share"))}`;
	return G(L(new T(e), [
		[M(H(e, "invite"))],
		[H(e, "invite.text")],
		[`<code>${w(t)}</code>`]
	]), [[{
		text: H(e, "invite.send"),
		url: n,
		style: "primary"
	}]]);
}
function su(e, t, n) {
	let r = new T(e), i = t.find((e) => e.chat === n);
	if (i) return G(H(e, "friends.ask", { name: M(r.keep(w(i.name))) }), [[{
		text: H(e, "friends.remove"),
		callback_data: `fr:del:${i.chat}`,
		style: "danger"
	}, {
		text: r.t("button.back"),
		callback_data: "fr"
	}]]);
	let a = t.map((t) => `• ${M(r.keep(w(t.name)))} · ${H(e, "friends.since", { day: r.day(t.since) })}${t.blocked ? ` · ${H(e, "friends.blocked")}` : ""}`);
	return G(L(r, [
		[M(H(e, "friends"))],
		a.length ? [H(e, "friends.lead")] : [H(e, "friends.none")],
		a
	]), [
		...t.map((e) => [{
			text: `✖️ ${e.name}`,
			callback_data: `fr:ask:${e.chat}`
		}]),
		[{
			text: H(e, "invite"),
			callback_data: "fr:new",
			style: "primary"
		}],
		[{
			text: r.t("button.menu"),
			callback_data: "m"
		}]
	]);
}
function cu(e, t) {
	let n = new T(e), r = (e) => `<code>${w(e)}</code>`;
	return G(L(n, [
		[M(H(e, "mail"))],
		t.ready ? [H(e, "mail.ready", { when: t.last ? n.moment(new Date(t.last).toISOString()) : H(e, "mail.never") })] : [H(e, "mail.none"), r(t.address)],
		t.passed ? [H(e, "mail.passed", { name: r(t.passed) })] : []
	]), []);
}
function lu(e) {
	return G(L(U(e), [
		[M(H(e.settings, "help"))],
		(e.friend ? au : nu).map((t) => `/${t} · ${H(e.settings, t).replace(/^\S+ /, "")}`),
		[H(e.settings, "help.text")]
	]), [W(e)]);
}
var uu = (e, t) => t.map((t) => e.data.cards.find((e) => e.id === t)).filter((e) => e !== void 0), du = (e, t) => uu(e, [...new Set(e.recent.filter((e) => t(e) && e.card).map((e) => e.card.id))]);
function ed(e, t) {
	let n = e.data.cards.filter((t) => a(t.supplier) || e.marks.saved.has(t.id));
	if (t === "onepiece") return n.filter((e) => u(e) && _(e)).toSorted(m);
	let r = n.filter((e) => u(e) && g(e));
	switch (t) {
		case "hot": return r.filter((e) => p.has(e.tier)).toSorted(m);
		case "latest": return r.filter((e) => e.verification.found_at).toSorted((e, t) => Date.parse(t.verification.found_at) - Date.parse(e.verification.found_at)).slice(0, 30);
		case "english": return r.filter((e) => e.product.language === "en").toSorted(m);
		case "japanese": return r.filter((e) => e.product.language === "ja").toSorted(m);
		case "cases": return r.filter(v).toSorted(m);
		case "drops": return r.filter((e) => (e.price.change ?? 0) < 0).toSorted((e, t) => Number(c(t)) - Number(c(e)) || e.price.change - t.price.change);
		case "restocks": return du(e, (e) => e.category === "restock" || ai(e)).filter(u);
		case "watchlist": return n.filter((t) => e.marks.saved.has(t.id)).toSorted(m);
		default: return null;
	}
}
function td(e, t, n, r, i) {
	let a = U(e);
	return [...n > 0 ? [{
		text: a.t("button.previous"),
		callback_data: `${t}:${n - 1}`
	}] : [], ...(n + 1) * i < r ? [{
		text: a.t("button.next"),
		callback_data: `${t}:${n + 1}`
	}] : []];
}
function nd(e, t, n) {
	let r = U(e), i = ed(e, t) ?? [], o = [M(H(e.settings, t))];
	if (!i.length) {
		if (o.push(H(e.settings, t === "hot" ? "empty.hot" : t === "watchlist" ? "empty.watchlist" : "empty")), t === "hot" && (i = e.data.cards.filter((e) => u(e) && e.tier === "interesting" && g(e) && a(e.supplier)).toSorted(m).slice(0, 3)), !i.length) return G(L(r, [o, ...t === "watchlist" ? id(e) : []]), [[{
			text: r.t("button.app"),
			web_app: { url: k.app(e.settings, "cases") }
		}], W(e)]);
		o.push(M(H(e.settings, "empty.hot.near")));
	}
	let s = Math.min(n, i.length - 1), l = i[s];
	o[0] += ` · ${H(e.settings, "at", {
		i: s + 1,
		n: i.length
	})}`;
	let d = (n, r) => ({
		text: H(e.settings, r),
		callback_data: `l:${t}:${n}`
	}), f = s > 0 ? [d(s - 1, "previous")] : [], p = s + 1 < i.length ? [d(s + 1, "next")] : [], h = A(l.url), _ = [
		r.he ? [...p, ...f] : [...f, ...p],
		[...h ? [{
			text: r.t("button.buy"),
			url: h,
			...c(l) && { style: "primary" }
		}] : [], {
			text: r.t("button.details"),
			callback_data: `c:${j(l.id)}:${t}:${s}`
		}],
		[{
			text: r.t("button.app"),
			web_app: { url: k.app(e.settings, rd.has(t) ? t : "all", j(l.id)) }
		}],
		W(e)
	], v = ta(l, e.settings, {
		rates: e.data.rates,
		under: _
	}, r.lines(o)), y = t === "watchlist" ? id(e) : [];
	return y.some((e) => e.length) ? {
		...v,
		text: `${v.text}

${L(r, y)}`
	} : v;
}
var rd = /* @__PURE__ */ new Set([
	"cases",
	"hot",
	"onepiece"
]);
function id(e) {
	let t = U(e), n = e.data.products.filter((t) => e.marks.followed.has(t.id)).map((e) => `🔔 ${t.keep(w(N([e.code, e.name])))} · ${t.edition(e.language)}`), r = e.data.suppliers.filter((t) => e.marks.muted.has(t.id)).map((e) => `🔇 ${P(t, e.name)}`);
	return [n.length ? [M(H(e.settings, "following")), ...n] : [], r.length ? [M(H(e.settings, "muted")), ...r] : []];
}
function ad(e, t, n, r) {
	let i = e.data.cards.find((e) => j(e.id) === t), a = [...n ? [{
		text: U(e).t("button.back"),
		callback_data: `l:${n}:${r ?? 0}`
	}] : [], ...W(e)];
	return i ? ei(i, e.settings, {
		rates: e.data.rates,
		marks: e.marks,
		under: [a]
	}) : G(H(e.settings, "gone"), [a]);
}
function od(e, t) {
	let n = U(e), r = e.data.cards.filter((e) => u(e) && g(e) && a(e.supplier) && e.price.minor !== null && e.price.kind !== "deposit"), i = /* @__PURE__ */ new Map();
	for (let e of r) {
		let t = `${e.product.id}|${e.product.unit ?? ""}`;
		i.set(t, [...i.get(t) ?? [], e]);
	}
	let o = (e) => N([
		e.product.code ?? e.product.name,
		n.unit(e.product.unit),
		n.edition(e.product.language)
	]), s = (e) => e.toSorted((e, t) => (e.price.ils ?? 1e400) - (t.price.ils ?? 1e400)), c = t ? [...i].find(([e]) => j(e) === t)?.[1] : void 0;
	if (!c) {
		let t = [...i].toSorted((e, t) => t[1].length - e[1].length).slice(0, 12);
		return G(L(n, [[M(H(e.settings, "prices"))], [H(e.settings, t.length ? "prices.pick" : "empty")]]), [...t.map(([e, t]) => [{
			text: `${o(t[0])} (${t.length})`,
			callback_data: `p:${j(e)}`
		}]), W(e)]);
	}
	let l = s(c).slice(0, 8), d = l.map((e, t) => {
		let r = e.supplier;
		return [
			`${t + 1}. ${M(n.both({
				minor: e.price.minor,
				currency: e.price.currency
			}, e.price.ils))}${F(n, e) ? ` · ${F(n, e)}` : ""}`,
			N([
				r && P(n, r.name),
				r && (r.credibility === null ? n.t("credibility.none") : n.t("credibility", { n: r.credibility })),
				e.product.language_stated === !1 && n.site("lang.unstated")
			]),
			I(n, {
				...e.shipping,
				cost_ils: null
			})
		];
	});
	return G(L(n, [[M(w(o(l[0]))), H(e.settings, "prices.lead")], ...d]), [
		...aa(l.map((e, t) => ({
			text: `${t + 1}`,
			callback_data: `c:${j(e.id)}:prices:0`
		})), 4),
		[{
			text: n.t("button.compare"),
			url: k.prices(l[0].product.id)
		}],
		[{
			text: n.t("button.back"),
			callback_data: "l:prices:0"
		}, ...W(e)]
	]);
}
var K = 8;
function sd(e, t, n) {
	let r = U(e), i = e.data.suppliers.filter((e) => a(e) && (t === "suppliers" || E(e[t]) === !0)).toSorted((e, t) => (t.credibility ?? -1) - (e.credibility ?? -1) || e.name.localeCompare(t.name)), o = Math.min(n, Math.max(0, Math.ceil(i.length / K) - 1)), s = i.slice(o * K, (o + 1) * K), c = s.map((e, t) => `${o * K + t + 1}. ${M(P(r, e.name))} ${N([r.country(e.country), e.credibility === null ? r.t("credibility.none") : r.t("credibility", { n: e.credibility })])}`);
	return G(L(r, [[M(H(e.settings, t)), i.length ? H(e.settings, "count", {
		from: o * K + 1,
		to: o * K + s.length,
		n: i.length
	}) : H(e.settings, "empty")], c]), [
		...aa(s.map((e, n) => ({
			text: `${o * K + n + 1}`,
			callback_data: `s:${e.id}:${t}:${o}`
		})), 4),
		td(e, `l:${t}`, o, i.length, K),
		W(e)
	]);
}
function cd(e, t, n, r) {
	let i = U(e), a = [...n ? [{
		text: i.t("button.back"),
		callback_data: `l:${n}:${r ?? 0}`
	}] : [], ...W(e)], o = e.data.suppliers.find((e) => e.id === t);
	if (!o) return G(H(e.settings, "gone"), [a]);
	let s = e.data.cards.filter((e) => u(e) && e.supplier?.id === t).toSorted(m).slice(0, 5), c = A(o.url);
	return G(L(i, [
		dn(i, o),
		[I(i, o)],
		...s.map((e, t) => [`${t + 1}. ${ra(i, e)}`])
	]), [
		s.map((e, t) => ({
			text: `${t + 1}`,
			callback_data: `c:${j(e.id)}`
		})),
		c ? [{
			text: i.t("button.buy"),
			url: c,
			style: "primary"
		}] : [],
		[
			{
				text: i.t("button.shop"),
				url: k.shop(t)
			},
			{
				text: i.t("button.reviews"),
				url: k.reviews(t)
			},
			{
				text: i.t("button.shipping"),
				url: k.shipping(t)
			}
		],
		[{
			text: i.t(e.marks.muted.has(t) ? "button.muted" : "button.mute"),
			callback_data: `mu:${t}`
		}],
		a
	]);
}
function ld(e, t) {
	let n = U(e).pick(t.title);
	if (e.data.releases.filter((t) => U(e).pick(t.title) === n).length < 2) return w(n);
	let r = /naruto-cardgame\.com\/(jp|en)\//.exec(t.url ?? "")?.[1];
	return w(n) + (r ? ` ${r === "jp" ? "🇯🇵" : "🇬🇧"}` : "");
}
function ud(e) {
	let t = U(e), n = V(e.now), r = e.data.releases.filter((e) => e.date >= n).toSorted((e, t) => e.date.localeCompare(t.date)).slice(0, 12);
	return G(L(t, [[M(H(e.settings, "releases"))], ...r.length ? r.map((n) => [`${M(t.day(n.date))}`, `${A(n.url) ? `<a href="${w(n.url)}">${ld(e, n)}</a>` : ld(e, n)}`]) : [[H(e.settings, "releases.none")]]]), [W(e)]);
}
function dd(e) {
	let t = U(e), n = e.health, r = n?.worker.status ?? null, i = n?.counts;
	return G(L(t, [
		[`${r === "ok" ? "🟢" : r === "late" ? "🟡" : r === "stopped" ? "🔴" : "⚪"} ${M(H(e.settings, r ? `status.${r}` : "status.unknown"))}`],
		[
			n?.worker.last_ok_at ? H(e.settings, "status.last", { when: t.moment(n.worker.last_ok_at) }) : null,
			n?.worker.next_at ? H(e.settings, "status.next", { when: t.moment(n.worker.next_at) }) : null,
			i ? H(e.settings, "status.watched", {
				stores: i.stores,
				products: i.products
			}) : null,
			i ? H(e.settings, "status.sources", {
				ok: i.sources_ok,
				failed: i.sources_failing
			}) : null,
			i ? H(e.settings, "status.verify", { n: i.pending_verification }) : null,
			n?.latency_minutes?.median ? H(e.settings, "status.latency", { n: Math.round(n.latency_minutes.median) }) : null
		],
		[H(e.settings, "status.delivery", { ...e.delivery })],
		n?.incidents?.length ? [M(H(e.settings, "status.incidents")), ...n.incidents.slice(0, 3).map((e) => `• ${t.moment(e.at)}: ${w(t.pick(e.what))}`)] : [],
		[`<i>${H(e.settings, "status.polling")}</i>`]
	]), [[{
		text: t.t("button.health"),
		url: k.health
	}], W(e)]);
}
var ef = /* @__PURE__ */ new Set([
	"super_hot",
	"hot_deal",
	"good_price",
	"shipmycards_deal",
	"new_product",
	"new_preorder",
	"restock",
	"price_drop",
	"sealed_case",
	"wholesale",
	"new_supplier",
	"shipping_update",
	"official",
	"deadline",
	"news",
	"risk",
	"one_piece"
]), tf = /* @__PURE__ */ new Set([
	"booster_box",
	"booster_case",
	"starter_display",
	"display"
]);
function nf(e, t) {
	let n = U(e), r = new Map(e.data.cards.map((e) => [e.id, e])), i = (e) => !e.card || u(r.get(e.card.id) ?? e.card) || e.category === "risk", o = [...new Map(e.recent.filter((n) => i(n) && s(n) && Date.parse(n.at) >= t && te(n).some((e) => ef.has(e)) && !e.marks.muted.has(n.card?.supplier?.id ?? n.supplier?.id ?? "") && !n.tags?.some((e) => e === "test" || e === "roundup")).toReversed().map((e) => [e.key, e])).values()].toSorted((e, t) => e.priority - t.priority || t.at.localeCompare(e.at)), d = (e) => E(e.shipping.israel) || E(e.shipping.shipmycards) ? 2 : E(e.shipping.israel) === !1 && E(e.shipping.shipmycards) !== null ? 0 : 1, f = (t, n) => e.data.cards.filter((n) => u(n) && t(n) && a(n.supplier) && n.price.minor !== null && n.price.kind !== "deposit" && d(n) > 0 && !e.marks.muted.has(n.supplier?.id ?? "")).toSorted((e, t) => Number(c(t)) - Number(c(e)) || (e.price.premium ?? 999) - (t.price.premium ?? 999) || d(t) - d(e) || (e.price.ils ?? 1e9) - (t.price.ils ?? 1e9)).slice(0, n), p = f((e) => g(e) && tf.has(e.product.unit ?? ""), 3), m = e.settings.categories.includes("one_piece") ? f(_, 2) : [], h = [...p, ...m], v = (e) => [`${h.indexOf(e) + 1}. ${ra(n, e)}`, I(n, {
		...e.shipping,
		cost_ils: null
	})], y = e.data.cards.filter((t) => a(t.supplier) && (g(t) || _(t) && e.settings.categories.includes("one_piece"))), b = (e) => y.filter((t) => e(t.active ? t.purchase.state : "sold_out")).length, x = e.health?.worker.last_ok_at ?? e.data.generated_at, ee = o.slice(0, 5), ne = V(e.now), S = e.data.cards.filter((t) => u(t) && g(t) && a(t.supplier) && t.purchase.deadline && t.purchase.deadline >= ne && t.purchase.deadline <= V(e.now + 2592e5)).toSorted((e, t) => e.purchase.deadline.localeCompare(t.purchase.deadline)).slice(0, 2);
	return {
		...G(L(n, [
			[`🧭 ${M(H(e.settings, "round.title"))} · ${n.moment(new Date(e.now).toISOString())}`],
			o.length ? [
				M(H(e.settings, "round.news")),
				...ee.map((e) => `${n.category(e.category).icon} ${ia(n, e)}`),
				o.length > ee.length ? H(e.settings, "round.more", { n: o.length - ee.length }) : ""
			].filter(Boolean) : [H(e.settings, "round.quiet", { when: n.moment(x) })],
			...p.length ? [] : [[H(e.settings, "round.none")]],
			...p.length ? [[M(H(e.settings, "round.now"))], ...p.map(v)] : [],
			...m.length ? [[M(H(e.settings, "onepiece"))], ...m.map(v)] : [],
			[`👀 ${H(e.settings, "round.watched", {
				open: b((e) => l.has(e)),
				soon: b((e) => !l.has(e) && e !== "sold_out"),
				out: b((e) => e === "sold_out")
			})}`],
			S.map((t) => `⏰ ${n.day(t.purchase.deadline)}: ${H(e.settings, "digest.closes", {
				name: N([
					w(t.product.code ?? t.product.name),
					n.unit(t.product.unit),
					n.language(t.product)
				]),
				shop: P(n, t.supplier?.name ?? "")
			})}`)
		]), [
			h.map((e, t) => ({
				text: `${t + 1}`,
				callback_data: `c:${j(e.id)}`
			})),
			[{
				text: n.t("button.app"),
				web_app: { url: k.app(e.settings, "boxes") },
				style: "primary"
			}],
			W(e)
		]),
		photo: e.settings.images && p[0] ? on(p[0].product.id, p[0].product.unit) : null
	};
}
var rf = 12096e5;
function af(e, t = !1) {
	let n = U(e), r = e.recent.filter((e) => {
		let t = e.card?.supplier ?? e.supplier;
		return d(e) && (!t || a(t));
	}), i = /* @__PURE__ */ new Map();
	for (let e of new Map(r.map((e) => [`${e.category}|${e.key}`, e])).values()) x(e.category) && i.set(e.category, (i.get(e.category) ?? 0) + 1);
	let o = b.filter((e) => i.has(e)).map((e) => `${n.category(e).icon} ${n.category(e).name}: ${M(String(i.get(e)))}`), s = [...new Map(r.filter((e) => e.card && u(e.card) && e.category !== "needs_verification").map((e) => [e.card.id, e])).values()].toSorted((e, t) => e.priority - t.priority || m(e.card, t.card)).slice(0, 5), c = r.filter((e) => !e.card && [
		"official",
		"new_product",
		"risk",
		"shipping_update"
	].includes(e.category)).slice(0, 5), l = V(e.now), f = V(e.now + rf), p = [...e.data.releases.filter((e) => e.date >= l && e.date <= f).map((t) => ({
		date: t.date,
		text: ld(e, t)
	})), ...e.data.cards.filter((e) => u(e) && g(e) && a(e.supplier) && e.purchase.deadline && e.purchase.deadline >= l && e.purchase.deadline <= f).map((t) => ({
		date: t.purchase.deadline,
		text: H(e.settings, "digest.closes", {
			name: N([
				w(t.product.code ?? t.product.name),
				n.unit(t.product.unit),
				n.language(t.product)
			]),
			shop: P(n, t.supplier?.name ?? "")
		})
	}))].toSorted((e, t) => e.date.localeCompare(t.date)).slice(0, 6), h = e.health?.counts?.sources_failing;
	return G(L(n, [
		[t && `🧪 <i>${n.t("example")}</i>`, `📰 ${M(H(e.settings, "digest.title"))} · ${n.day(new Date(e.now).toISOString())}`].filter((e) => !!e),
		o.length ? o : [H(e.settings, "digest.quiet")],
		s.length ? [M(H(e.settings, "digest.best")), ...s.map((e, t) => `${t + 1}. ${ra(n, e.card)}`)] : [],
		c.map((e) => `${n.category(e.category).icon} ${ia(n, e)}`),
		p.length ? [M(H(e.settings, "digest.dates")), ...p.map((e) => `📅 ${n.day(e.date)}: ${e.text}`)] : [],
		h ? [`⚠️ ${H(e.settings, "digest.failed", { n: h })}`] : []
	]), [
		t ? [] : s.map((e, t) => ({
			text: `${t + 1}`,
			callback_data: `c:${j(e.card.id)}`
		})),
		[{
			text: H(e.settings, "digest.report"),
			url: k.report(l)
		}],
		W(e)
	]);
}
var of = (e) => `${String(e).padStart(2, "0")}:00`, sf = (e, t) => H(e, t ? "on" : "off"), cf = [
	{
		id: "language",
		text: (e) => H(e, "set.language"),
		press: (e) => ({ language: e.language === "he" ? "en" : "he" })
	},
	{
		id: "currency",
		text: (e) => H(e, "set.currency", { x: e.currency }),
		press: (e) => ({ currency: q(ac, e.currency) })
	},
	{
		id: "detail",
		text: (e) => H(e, "set.detail", { x: H(e, `detail.${e.detail}`) }),
		press: (e) => ({ detail: q(oc, e.detail) })
	},
	{
		id: "images",
		text: (e) => H(e, "set.images", { x: sf(e, e.images) }),
		press: (e) => ({ images: !e.images })
	},
	{
		id: "frequency",
		text: (e) => H(e, "set.frequency", { x: H(e, `frequency.${e.frequency}`) }),
		press: (e) => ({ frequency: q(sc, e.frequency) })
	},
	{
		id: "digest",
		text: (e) => H(e, "set.digest", { x: e.digest === null ? H(e, "off") : of(e.digest) }),
		press: (e) => ({ digest: q([
			null,
			7,
			8,
			9,
			12,
			18,
			20,
			21
		], e.digest) })
	},
	{
		id: "quiet",
		text: (e) => H(e, "set.quiet", { x: e.quiet ? `⁦${of(e.quiet.from)}–${of(e.quiet.to)}⁩` : H(e, "off") }),
		press: (e) => ({ quiet: lf[(lf.findIndex((t) => t?.from === e.quiet?.from && t?.to === e.quiet?.to) + 1) % lf.length] })
	},
	{
		id: "urgent",
		text: (e) => H(e, "set.urgent", { x: sf(e, e.urgent) }),
		press: (e) => ({ urgent: !e.urgent })
	},
	{
		id: "score",
		text: (e) => H(e, "set.score", { x: e.minScore ?? H(e, "any") }),
		press: (e) => ({ minScore: q([
			null,
			60,
			70,
			80,
			90
		], e.minScore) })
	},
	{
		id: "premium",
		text: (e) => H(e, "set.premium", { x: e.maxPremium === null ? H(e, "any") : H(e, "premium.max", { n: e.maxPremium }) }),
		press: (e) => ({ maxPremium: q([
			null,
			0,
			10,
			25,
			50
		], e.maxPremium) })
	},
	{
		id: "destinations",
		text: (e) => H(e, "set.destinations", { x: H(e, `destinations.${e.destinations}`) }),
		press: (e) => ({ destinations: q(cc, e.destinations) })
	}
], lf = [
	null,
	{
		from: 23,
		to: 7
	},
	{
		from: 22,
		to: 8
	},
	{
		from: 0,
		to: 6
	}
];
function q(e, t) {
	return e[(e.indexOf(t) + 1) % e.length];
}
function uf(e, t, n = "") {
	if (t === "mode") return Object.hasOwn(S, n) ? {
		...e,
		categories: [...S[n]]
	} : null;
	if (t === "category") return x(n) ? {
		...e,
		categories: b.filter((t) => t === n !== e.categories.includes(t))
	} : null;
	let r = cf.find((e) => e.id === t);
	return r ? {
		...e,
		...r.press(e)
	} : null;
}
var df = (e, t) => {
	let n = uc(t);
	return [
		`${H(t, "set.mode")}: ${M(H(t, n ? `mode.${n}` : "mode.own"))}`,
		...n ? [] : [t.categories.map((t) => e.category(t).name).join(", ") || H(t, "off")],
		...cf.map((e) => e.text(t))
	];
};
function ep(e) {
	let t = e.settings, n = uc(t);
	return G(L(U(e), [[`⚙️ ${M(H(t, "set.title"))}`, H(t, "set.lead")], [`${H(t, "set.mode")}: ${M(H(t, n ? `mode.${n}` : "mode.own"))}`]]), [
		Object.keys(S).map((e) => ({
			text: H(t, `mode.${e}`),
			callback_data: `st:mode:${e}`,
			...e === n && { style: "success" }
		})),
		[{
			text: H(t, "set.categories", { n: t.categories.length }),
			callback_data: "sc"
		}],
		...aa(cf.map((e) => ({
			text: e.text(t),
			callback_data: `st:${e.id}`
		})), 1),
		[{
			text: H(t, "set.site"),
			url: `${D}#/alerts?bot=${il(t)}`
		}],
		W(e)
	]);
}
function tp(e) {
	let t = e.settings, n = U(e), r = b.map((e) => ({
		text: `${t.categories.includes(e) ? "✅" : "▫️"} ${y[e][t.language === "he" ? 2 : 1]}`,
		callback_data: `st:category:${e}`
	}));
	return G(L(n, [[M(H(t, "set.categories", { n: t.categories.length }))], [H(t, "set.lead")]]), [...aa(r, 2), [{
		text: n.t("button.back"),
		callback_data: "l:settings:0"
	}, ...W(e)]]);
}
function np(e) {
	return G(L(new T(e), [[M(H(e, "set.proposed"))], df(new T(e), e)]), [[{
		text: H(e, "set.apply"),
		callback_data: `ap:${il(e)}`,
		style: "success"
	}, {
		text: H(e, "set.cancel"),
		callback_data: "l:settings:0"
	}]]);
}
function rp(e, t) {
	let n = U(e), r = e.settings, i = oo(t, {
		products: e.data.products,
		shops: e.data.suppliers.map((e) => ({
			id: e.id,
			name: e.name,
			site: e.url
		}))
	}, new Date(e.now));
	if (!i.about) return G(H(r, "post.other"), [W(e)]);
	let a = (e) => e[+!!n.he], o = (t) => P(n, e.data.suppliers.find((e) => e.id === t)?.name ?? t), s = e.data.cards.find((e) => e.product.id === i.product && e.product.unit === i.unit && e.price.reference), c = s?.price.reference ?? null, l = (t) => {
		let n = t.currency === "ILS" ? 1 : e.data.rates[t.currency];
		return n ? t.minor / (t.currency === "JPY" || t.currency === "KRW" ? 1 : 100) * n : null;
	}, u = i.price && (i.quantity ?? 1) === 1 ? l(i.price) : null, d = c && l(c), f = u !== null && d ? (u / d - 1) * 100 : null, p = so(i, f), m = e.data.products.find((e) => e.id === p.product), h = f === null || !c ? null : {
		...s,
		price: {
			...s.price,
			premium: f
		}
	}, g = {
		do_not_pay: "⛔",
		ask_first: "✋",
		reasonable: "👍"
	}[p.verdict];
	return G(L(n, [
		[H(r, "post.title"), `${g} ${M(a(oa[p.verdict]))}`],
		[
			N([
				m && n.keep(w(m.code ?? m.name)),
				n.unit(p.unit),
				p.language && n.edition(p.language),
				p.quantity && `×${p.quantity}`
			]) || null,
			p.price && `💰 ${M(n.both(p.price))}${h ? ` · ${F(n, h)}` : ""}`,
			p.deadline && `⏰ ${n.t("deadline", { date: n.day(p.deadline) })}`,
			p.shop && `🏪 ${H(r, "post.shop", { name: o(p.shop) })}`,
			...p.named.slice(0, 3).map((e) => `🏪 ${H(r, "post.named", { name: o(e) })}`)
		],
		p.warnings.length ? [M(H(r, "post.risks")), ...p.warnings.map((e) => `⚠️ ${a(sa[e])}`)] : [],
		p.missing.length ? [M(H(r, "post.missing")), ...p.missing.map((e) => `• ${a(ca[e])}`)] : [],
		[`<i>${H(r, "post.kept")}</i>`]
	]), [[...p.product ? [{
		text: n.t("button.compare"),
		url: k.prices(p.product)
	}] : [], ...p.shop ? [{
		text: n.t("button.shop"),
		callback_data: `s:${p.shop}`
	}] : []], W(e)]);
}
function ip(e, t, n = 0) {
	switch (t) {
		case "start":
		case "menu": return ru(e);
		case "help": return lu(e);
		case "prices": return od(e, null);
		case "israel":
		case "usa":
		case "shipmycards":
		case "suppliers": return sd(e, t, n);
		case "releases": return ud(e);
		case "status": return dd(e);
		case "daily": return af(e);
		case "settings": return ep(e);
		default: return ed(e, t) ? nd(e, t, n) : null;
	}
}
// telegram/deliver.ts
var ap = 36e5, op = 72 * ap, sp = 10, cp = 40, lp = 8, up = /* @__PURE__ */ new Set([
	"super_hot",
	"hot_deal",
	"good_price",
	"shipmycards_deal"
]);
async function J({ call: t, chat: i }, a, o) {
	let s = o ? { reply_parameters: {
		message_id: o,
		allow_sending_without_reply: !0
	} } : {}, [c, l] = n(a);
	try {
		return (await t(c, {
			chat_id: i,
			...l,
			...s
		})).message_id;
	} catch (n) {
		if (c !== "sendPhoto" || !(n instanceof e && n.code === 400)) throw n;
		return (await t("sendMessage", {
			chat_id: i,
			...r(a),
			...s
		})).message_id;
	}
}
async function dp({ call: t, chat: n }, i, a) {
	let o = () => t("editMessageText", {
		chat_id: n,
		message_id: i,
		...r(a)
	}), s = () => t("editMessageCaption", {
		chat_id: n,
		message_id: i,
		caption: a.text,
		parse_mode: "HTML",
		reply_markup: { inline_keyboard: a.buttons }
	}), [c, l] = a.large ? [s, o] : [o, s];
	try {
		await c().catch((t) => {
			if (t instanceof e && /no (?:text|caption) in the message/.test(t.message)) return l();
			throw t;
		});
	} catch (t) {
		if (!(t instanceof e && /not modified/.test(t.message))) throw t;
	}
}
async function em(e, t, n = NaN, r = /* @__PURE__ */ new Map()) {
	let { store: i } = e, { settings: a, marks: o, now: s } = t, c = {
		rates: t.data.rates,
		marks: o
	}, l = await i.take(s, cp), u = [], d = [], f = [];
	for (let e of l) {
		let t = JSON.parse(e.json);
		if (t.key === "health:monitoring" || t.category === "digest" || t.tags?.includes("roundup")) {
			d.push({
				id: e.id,
				status: "skipped",
				note: "said by the bot itself"
			});
			continue;
		}
		let c = Number.isFinite(n) && en(t, r) && se(t, n, s), l = t.tags?.includes(re);
		if (c && await i.superseded(t)) {
			d.push({
				id: e.id,
				status: "skipped",
				note: "superseded"
			});
			continue;
		}
		if (l && !c) {
			d.push({
				id: e.id,
				status: "skipped",
				note: "radar off or stale"
			});
			continue;
		}
		let p = c ? ol({
			...t,
			category: c
		}, a, o, s, !0, !0) : ol(t, a, o, s, e.status !== "new");
		c && p.send === "now" && (up.has(t.category) || (t.category = c), t.tags = [...t.tags ?? [], "radar"]), !c && !l && p.send === "now" && t.card?.active && await i.superseded(t) ? d.push({
			id: e.id,
			status: "skipped",
			note: "superseded"
		}) : s - Date.parse(t.at) > op ? d.push({
			id: e.id,
			status: "dead",
			note: "too old"
		}) : p.send === "later" ? d.push({
			id: e.id,
			status: "later",
			next_at: p.at
		}) : l && p.send === "no" ? d.push({
			id: e.id,
			status: "skipped",
			note: p.because
		}) : p.send === "no" ? f.push({
			row: e,
			event: t,
			because: p.because
		}) : u.push({
			row: e,
			event: t
		});
	}
	await i.settle(d, s);
	for (let { row: t, event: n, because: r } of f) {
		let o = n.card && r !== "muted" ? await i.earlier(n.key) : null;
		if (o?.alone && n.card) {
			let r = JSON.parse(o.json), l = !n.card.active || n.card.purchase.state === "sold_out";
			try {
				await dp(e, o.message_id, ui({
					...n,
					category: r.category
				}, a, c, l)), await i.settle([{
					id: t.id,
					status: "edited"
				}], s);
				continue;
			} catch (e) {
				if (tm(e)) {
					await i.settle([nm(t, e, s)], s);
					continue;
				}
			}
		}
		await i.settle([{
			id: t.id,
			status: "skipped",
			note: r
		}], s);
	}
	u.sort((e, t) => e.event.priority - t.event.priority || e.event.at.localeCompare(t.event.at));
	let p = u.length > lp ? u.filter((e) => e.event.critical) : u, m = u.filter((e) => !p.includes(e));
	for (let [t, n] of p.entries()) {
		let o = await i.earlier(n.event.key);
		try {
			let t = ui(n.event, a, c), l = n.event.tags?.includes("radar") && r.has("reminders_since");
			l && t.buttons.push([{
				text: a.language === "he" ? "✅ ראיתי" : "✅ Seen",
				callback_data: "ack"
			}]);
			let u = await J(e, t, o?.message_id);
			await i.settle([{
				id: n.row.id,
				status: "sent",
				message_id: u,
				alone: !0,
				note: l ? "pending-ack" : null
			}], s);
		} catch (e) {
			let r = tm(e) ? [...p.slice(t), ...m] : [n];
			if (await i.settle(r.map((t) => nm(t.row, e, s, t === n)), s), r.length > 1 || tm(e)) return;
		}
	}
	for (let t = 0; t < m.length; t += 10) {
		let n = m.slice(t, t + 10);
		try {
			let t = await J(e, na(n.map((e) => e.event), a, c));
			await i.settle(n.map((e) => ({
				id: e.row.id,
				status: "sent",
				message_id: t
			})), s);
		} catch (e) {
			await i.settle(m.slice(t).map((t) => nm(t.row, e, s)), s);
			return;
		}
	}
}
var tm = (t) => !(t instanceof e) || t.code === 0 || t.code === 429 || t.code >= 500 || t.code === 401 || t.code === 403;
function nm(t, n, r, i = !0) {
	let a = n instanceof Error ? n.message.slice(0, 200) : "error", o = n instanceof e && n.retryAfter ? n.retryAfter * 1e3 : Math.min(2 ** t.attempts * 6e4, 6 * ap), s = i && t.attempts + 1 >= sp;
	return {
		id: t.id,
		status: s ? "dead" : "retry",
		next_at: r + o,
		failed: i,
		note: a
	};
}
function rm({ digest: e }, t, n) {
	if (e === null || t === V(n)) return !1;
	let r = ul(n);
	return r >= e && r <= e + 5;
}
async function im(e, t) {
	await J(e, af(t)), await e.store.put("digest_day", V(t.now));
}
var am = [
	8,
	11,
	14,
	17,
	20,
	23
];
function om(e, t, n) {
	let r = ul(n);
	if (!e.categories.includes("roundup") || e.quiet && sl(e.quiet, r) || r < am[0]) return null;
	let i = `${V(n)} ${am.findLast((e) => e <= r)}`;
	return t?.startsWith(i + " ") ? null : i;
}
async function sm(e, t, n, r) {
	let i = Number(r?.split(" ")[2] ?? 0);
	await J(e, nf(t, Math.max(i, t.now - 24 * ap))), await e.store.put("round", `${n} ${t.now}`);
}
var cm = (e) => (/* @__PURE__ */ new Date(e - op)).toISOString(), lm = (e) => [
	"stock",
	"urgent",
	"monitorhealth"
].includes(e), um = 6e4, dm = (e, t, n) => e <= t && t - e <= n * um, eh = /* @__PURE__ */ new Set([
	"booster_box",
	"booster_case",
	"blister",
	"blister_case",
	"premium"
]), th = (e) => Number(e.purchase.state === "in_stock"), nh = (e, t) => e?.supplier === t.supplier?.id && e?.product === t.product.id && e?.unit === t.product.unit;
function rh(e) {
	let t = e;
	return Array.isArray(t?.offers) && Array.isArray(t.sources) ? t : null;
}
function ih(e) {
	let t = e?.cards;
	return Array.isArray(t) ? t : null;
}
function ah(e, t, n, r) {
	if (!e?.active || !e.product?.unit || !e.supplier?.id || !e.price || !e.verification || !l.has(e.purchase?.state) || !c(e) || !A(e.url) || e.verification.conflicts || e.purchase.quantity === 0) return null;
	let i = t.sources.find((t) => t?.url === e.url && nh(t.offer, e));
	if (!i?.status_reliable || i.health !== "ok" || i.failures || !i.last_checked_at) return null;
	let a = t.offers.find((t) => nh(t, e));
	if (!a || a.state !== e.purchase.state || a.price_minor !== e.price.minor || a.currency !== e.price.currency) return null;
	let o = Date.parse(a.checked_at);
	return !dm(o, n, r) || Date.parse(i.last_checked_at) !== o || Math.floor(Date.parse(e.verification.verified_at) / 1e3) !== Math.floor(o / 1e3) ? null : o;
}
function oh(e, t, n, r, i) {
	let a = rh(i), o = ih(r)?.find((t) => t?.id === e.id && (t.game ?? "naruto") === (e.game ?? "naruto"));
	if (!a || !o || o.url !== e.url || o.product?.id !== e.product.id || o.product?.unit !== e.product.unit || o.supplier?.id !== e.supplier?.id || o.purchase?.state !== e.purchase.state) return null;
	let s = ah(o, a, n, 15);
	return s !== null && s > t ? o : null;
}
function sh(e, t, n, r) {
	let i = t.find((t) => nh(t, e))?.points;
	if (!Array.isArray(i) || i.at(-1)?.state !== e.purchase.state) return null;
	for (let e = i.length - 1; e > 0; e--) {
		let t = i[e], a = i[e - 1], o = Date.parse(t.at);
		if (!dm(o, r, 15) || o > n || !(Date.parse(a.at) < o)) return null;
		if (a.state !== t.state) return a.state === "sold_out" || t.state === "preorder" && ["announced", "interest_list"].includes(a.state) ? o : null;
	}
	return null;
}
function ch(e, t, n) {
	let r = e.sources.filter((e) => e?.offer && e.status_reliable);
	if (!r.length) return n ? "ממתין לסבב ניטור עם נתוני דפי מוצר" : "Waiting for a pass with product page metadata";
	let i = 0, a = 0, o = 0, s = 0;
	for (let e of r) e.health === "failing" || e.failures ? o++ : e.health !== "ok" || !e.last_checked_at ? s++ : dm(Date.parse(e.last_checked_at), t, 15) ? i++ : a++;
	return n ? `נבדקו ב־15 דקות: ${i} · ישנים: ${a} · נכשלו: ${o} · ממתינים: ${s}` : `Checked in 15 min: ${i} · Stale: ${a} · Failed: ${o} · Waiting: ${s}`;
}
async function lh(e, t, n, r, i) {
	let a = t === "one-piece" ? "one-piece/" : "", [o, s] = await Promise.all([i(a + "live"), e === "monitorhealth" ? null : i(a + "cards")]), c = rh(o), l = n.he ? "הנתונים אינם זמינים" : "Data unavailable";
	if (!c) return l;
	if (e === "monitorhealth" || !c.sources.some((e) => e?.offer && e.status_reliable)) return ch(c, r, n.he);
	let u = ih(s);
	if (!u) return l;
	let d = e === "urgent", f = u.flatMap((e) => {
		if ((e?.game ?? "naruto") !== t || t === "one-piece" && !eh.has(e.product?.unit ?? "")) return [];
		let n = ah(e, c, r, d ? 15 : 60);
		if (n === null) return [];
		let i = d ? sh(e, c.history ?? [], n, r) : n;
		return i === null ? [] : [{
			c: e,
			at: n,
			order: i
		}];
	}).sort((e, t) => (d ? 0 : th(t.c) - th(e.c)) || t.order - e.order);
	if (!f.length) return n.he ? "אין תוצאות שאומתו לאחרונה" : "No recently confirmed matches";
	let p = f.slice(0, 4).map(({ c: e, at: t }) => {
		let r = [
			e.product.code ?? e.product.id,
			n.unit(e.product.unit),
			n.language(e.product)
		].join(" "), i = e.price.minor && e.price.currency ? n.money({
			minor: e.price.minor,
			currency: e.price.currency
		}) : "", a = i && e.price.kind === "deposit" ? (n.he ? "מקדמה " : "Deposit ") + i : i, o = w(n.keep(r)), s = [
			n.state(e.purchase.state),
			a,
			n.moment(new Date(t).toISOString())
		].filter(Boolean).join(" · ");
		return `<a href="${w(e.url)}">${o}</a> · ${w(n.keep(e.supplier.name))}
${w(s)}`;
	});
	return f.length > p.length && p.push(n.he ? `ועוד ${f.length - p.length} באתר` : `${f.length - p.length} more on the site`), p.join("\n");
}
async function uh(e, t, n, r) {
	let i = new T(t), a = {
		stock: ["In stock or open for pre-order · checked within 60 minutes", "במלאי או פתוח להזמנה מוקדמת · נבדק בשעה האחרונה"],
		urgent: ["Restocks and preorder openings · 15 min", "חזר למלאי או נפתח להזמנה מוקדמת · 15 דקות"],
		monitorhealth: ["Stock page checks", "מצב בדיקות המלאי"]
	}, o = await Promise.all(["naruto", h].map((t) => lh(e, t, i, n, r).catch(() => i.he ? "הנתונים אינם זמינים" : "Data unavailable"))), s = i.he ? ["נארוטו", "וואן פיס"] : ["Naruto", "One Piece"], c = i.lines([
		`<b>${a[e][+!!i.he]}</b>`,
		...o.flatMap((e, t) => [
			"",
			`<b>${s[t]}</b>`,
			...e.split("\n")
		]),
		e !== "monitorhealth" && (i.he ? "\nזמני הבדיקה לפי שעון ישראל. יש לוודא זמינות בקופה." : "\nChecks use Israel time. Confirm availability at checkout.")
	]), l = e === "monitorhealth" ? "#/radar?show=issues" : "#/radar";
	return {
		text: c,
		photo: null,
		buttons: [[{
			text: s[0],
			url: D + l
		}, {
			text: s[1],
			url: D + "one-piece/" + l
		}]]
	};
}
// telegram/reminders.ts
var dh = "reminders_since";
async function eg(e, t, n, r) {
	let i = t.meta.has(dh);
	return n === "on" && t.meta.has("radar_since") && !i ? (await e.put(dh, String(r)), i = !0) : n === "off" && (await e.drop(dh), i = !1), {
		text: t.settings.language === "he" ? `תזכורת מלאי • ${i ? "פעילה" : "כבויה"}
תזכורת אחת אחרי שתי דקות לפחות, רק לאחר בדיקת זמינות חדשה. לחצו ״ראיתי״ או השיבו להודעה עם /ack לביטול.
${i ? "/reminders off" : "/radar on → /reminders on"}` : `Stock reminder • ${i ? "on" : "off"}
One reminder after at least two minutes and a fresh check. Tap Seen or reply with /ack to dismiss.
${i ? "/reminders off" : "/radar on → /reminders on"}`,
		photo: null,
		buttons: []
	};
}
async function tg(e, t, n, r) {
	let i = Number(t.meta.get(dh)), a = Number(t.meta.get(C));
	if (!Number.isFinite(i) || !Number.isFinite(a)) return;
	let o = /* @__PURE__ */ new Map(), s = 0;
	for (let c of await e.store.reminders(n)) {
		if (s >= 3) break;
		let l = JSON.parse(c.json), u = se(l, Math.max(i, a), n);
		if (!u || !l.card || !en(l, t.meta)) continue;
		let d = (l.game ?? l.card.game) === "one-piece" ? "one-piece/" : "";
		o.has(d) || o.set(d, Promise.all([r(d + "cards"), r(d + "live")]));
		let [f, p] = await o.get(d), m = oh(l.card, c.sent_at, n, f, p);
		if (!m || await e.store.superseded(l)) continue;
		let h = {
			...l,
			category: u,
			card: m
		}, { settings: g, marks: _, meta: v } = await e.store.memory();
		if (!en(l, v) || ol(h, g, _, n, !0, !0).send !== "now") continue;
		let y = ui(h, {
			...g,
			images: !1
		}, { marks: _ });
		y.text = (g.language === "he" ? "🔔 תזכורת מלאי\n" : "🔔 Stock reminder\n") + y.text, await e.store.claimReminder(c.id, i, e.chat) && (await J(e, y, c.message_id), s++);
	}
}
// telegram/mail.ts
var ng = (e) => {
	let t = [...e.replace(/[\p{C}\p{Z}\s]+/gu, " ").trim()];
	return t.length > 200 ? `${t.slice(0, 199).join("")}…` : t.join("");
};
function rg(e) {
	if (e.length > 2e4) return null;
	let t;
	try {
		t = JSON.parse(e);
	} catch {
		return null;
	}
	let { id: n, from: r, reply: i, subject: a, at: o } = t ?? {};
	return typeof n != "string" || !/^[\w-]{1,100}$/.test(n) || typeof r != "string" || typeof a != "string" || typeof o != "string" || Number.isNaN(Date.parse(o)) ? null : {
		id: n,
		from: r,
		reply: typeof i == "string" ? i : "",
		subject: a,
		at: o
	};
}
var ig = (e) => new URL(e).hostname.replace(/^www\./, "");
function ag(e, t) {
	let n = t.filter((t) => {
		let n = A(t.url);
		return n && /^\/(?:[a-z]{2}(?:[-_][a-z]{2})?\/?)?$/i.test(new URL(n).pathname) && (e === ig(n) || e.endsWith(`.${ig(n)}`));
	});
	return n.length === 1 ? n[0] : null;
}
var og = (e) => /@([a-z0-9.-]+\.[a-z0-9-]{2,})>?\s*$/i.exec(e)?.[1]?.toLowerCase() ?? null, sg = (e) => e.normalize("NFKD").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
function cg(e, t) {
	for (let n of [e.from, e.reply ?? ""]) {
		let e = og(n), r = e && ag(e, t);
		if (r) return r;
	}
	let n = sg(e.from.replace(/<[^<>]*>\s*$/, "")), r = n ? t.filter((e) => sg(e.name) === n) : [];
	return r.length === 1 ? r[0] : null;
}
var lg = (e) => ng(og(e.from) ?? "?");
function ug(e, t, n) {
	let r = n.filter((e) => e.supplier?.id === t.id && (g(e) || _(e)) && A(e.url)).toSorted(m), i = sg(e.subject), a = r.filter((e) => e.product.code && i.includes(sg(e.product.code))), o = /\bcase\b|carton/i.test(e.subject) ? "booster_case" : "booster_box";
	return a.find((e) => e.product.unit === o) ?? a[0] ?? (r.length === 1 ? r[0] : null);
}
var dg = /in stock|re-?stock|available|now live|pre-?orders?\b|disponib|de retour|pr[ée]commande|preordin|prenota|verfügbar|auf lager|vorbestell|i lager|dostępn|op voorraad|på lager|skladem|naskladn|入荷|予約/i;
function e_(e, t, n, r) {
	let i = new T(n, t.rates), o = (e) => `<code>${w(ng(e))}</code>`;
	if (e.id.startsWith("test-")) return {
		text: L(i, [[
			`📬 ${M(i.t("mail.test"))}`,
			o(e.subject),
			`🕐 ${i.moment(e.at)}`
		]]),
		photo: null,
		buttons: []
	};
	let s = cg(e, t.suppliers);
	if (!s || !a(s) || r.has(s.id)) return null;
	let c = ug(e, s, t.cards), [l, u] = [A(c?.url), A(s.url)], d = l ?? u;
	return {
		text: L(i, [
			[`📬 ${M(i.t(dg.test(e.subject) ? "mail.stock" : "mail.news", { name: P(i, s.name) }))}`, ng(e.subject) && o(e.subject)],
			c ? cn(i, c) : [],
			[
				`🛡 ${s.credibility}/100`,
				I(i, s),
				`🕐 ${i.moment(e.at)}`
			],
			[i.t("mail.unread")]
		]),
		photo: null,
		buttons: [[...d ? [{
			text: i.t(l ? "button.buy" : "button.to_shop"),
			url: d,
			style: "primary"
		}] : [], {
			text: i.t("button.shop"),
			url: k.shop(s.id)
		}]]
	};
}
// telegram/examples.ts
var t_ = {
	id: "example",
	name: "Example Shop",
	country: "JP",
	city: "Osaka",
	ships_from: ["JP"],
	wholesale: !1,
	credibility: 92,
	rating: 4.8,
	reviews: 1240,
	reviews_url: null,
	israel: "confirmed",
	usa: "confirmed",
	shipmycards: "confirmed",
	url: null
};
function n_(e = /* @__PURE__ */ new Date()) {
	return {
		id: "example",
		tier: "super_hot",
		active: !0,
		url: "https://almogma.github.io/NT/",
		product: {
			id: "nt-01-en",
			name: "Booster Pack ENTER: Naruto Uzumaki",
			code: "NT-01",
			language: "en",
			unit: "booster_box"
		},
		supplier: t_,
		price: {
			minor: 10900,
			currency: "USD",
			kind: "full",
			ils: null,
			reference: {
				minor: 11564,
				currency: "USD",
				kind: "estimate",
				url: null
			},
			premium: -5.7,
			previous_minor: null,
			change: null,
			landed_ils: null,
			landed_unknown: []
		},
		shipping: {
			israel: "confirmed",
			usa: "confirmed",
			shipmycards: "confirmed",
			cost_ils: null
		},
		purchase: {
			state: "preorder",
			quantity: 24,
			max_per_customer: 6,
			allocation: {
				level: "high",
				confidence: 85
			},
			deposit_minor: null,
			deposit_currency: null,
			deadline: null,
			paypal: !0
		},
		verification: {
			verified_at: e.toISOString(),
			status: "verified",
			sources: [],
			score: 93,
			why: [
				{
					id: "below_estimate",
					value: 5.7
				},
				{
					id: "credible",
					value: 92
				},
				{ id: "ships_to_israel" }
			],
			but: [
				{ id: "msrp_estimated" },
				{ id: "shipping_cost_unknown" },
				{
					id: "limit_per_customer",
					value: 6
				}
			]
		}
	};
}
var r_ = (e) => ({
	minor: e,
	currency: "USD"
}), i_ = {
	hot_deal: (e) => ({
		title: {
			en: "",
			he: ""
		},
		card: {
			tier: "hot",
			price: {
				...e.price,
				minor: 11900,
				premium: 2.9
			}
		}
	}),
	shipmycards_deal: (e) => ({
		title: {
			en: "",
			he: ""
		},
		card: {
			tier: "hot_forwarding",
			shipping: {
				...e.shipping,
				israel: "no"
			},
			verification: {
				...e.verification,
				why: [{
					id: "below_estimate",
					value: 5.7
				}, {
					id: "credible",
					value: 92
				}],
				but: [{ id: "forwarding_only" }]
			}
		}
	}),
	price_drop: (e) => ({
		title: {
			en: "",
			he: ""
		},
		changes: [{
			field: "price",
			before: r_(13900),
			after: r_(10900)
		}],
		card: { price: {
			...e.price,
			previous_minor: 13900,
			change: -21.6
		} }
	}),
	restock: (e) => ({
		title: {
			en: "",
			he: ""
		},
		changes: [{
			field: "state",
			before: "sold_out",
			after: "in_stock"
		}],
		card: { purchase: {
			...e.purchase,
			state: "in_stock"
		} }
	}),
	sealed_case: (e) => ({
		title: {
			en: "",
			he: ""
		},
		card: {
			product: {
				...e.product,
				unit: "booster_case"
			},
			price: {
				...e.price,
				minor: 129900,
				reference: {
					...e.price.reference,
					minor: 138773
				},
				premium: -6.4
			},
			purchase: {
				...e.purchase,
				quantity: 3,
				max_per_customer: 1
			}
		}
	}),
	trusted_offer: (e) => ({
		title: {
			en: "",
			he: ""
		},
		card: {
			tier: "interesting",
			product: {
				...e.product,
				unit: "booster_case"
			},
			price: {
				...e.price,
				minor: 149900,
				reference: {
					...e.price.reference,
					minor: 138773
				},
				premium: 8
			},
			purchase: {
				...e.purchase,
				quantity: 3,
				max_per_customer: 1
			},
			verification: {
				...e.verification,
				score: 74,
				why: [{
					id: "credible",
					value: 92
				}, { id: "ships_to_israel" }]
			}
		}
	}),
	one_piece: (e) => ({
		title: {
			en: "",
			he: ""
		},
		card: {
			game: "one-piece",
			tier: "standard",
			product: {
				id: "op-18-blister-en",
				name: "Booster Pack OP-18",
				code: "OP-18",
				language: "en",
				unit: "blister_case"
			},
			price: {
				...e.price,
				minor: 21900,
				reference: null,
				premium: null
			},
			verification: {
				...e.verification,
				why: [{
					id: "credible",
					value: 92
				}],
				but: []
			}
		}
	}),
	news: () => ({ title: {
		en: "A new article about the Naruto game (made up)",
		he: "כתבה חדשה על המשחק של נארוטו (מומצא)"
	} }),
	roundup: () => ({ title: {
		en: "What was new in the last three hours",
		he: "מה התחדש בשלוש השעות האחרונות"
	} }),
	new_product: () => ({ title: {
		en: "NT-02, the second booster set, was announced (made up)",
		he: "הוכרז NT-02, סט הבוסטרים השני (מומצא)"
	} }),
	official: () => ({ title: {
		en: "Bandai published the official price of a booster box (made up)",
		he: "Bandai פרסמה את המחיר הרשמי של בוקס בוסטרים (מומצא)"
	} }),
	deadline: () => ({ title: {
		en: "Pre-orders at Example Shop close tomorrow, 18:00",
		he: "ההזמנות המוקדמות ב-Example Shop נסגרות מחר, 18:00"
	} }),
	new_supplier: () => ({
		title: {
			en: "New shop: Example Shop",
			he: "חנות חדשה: Example Shop"
		},
		supplier: t_
	}),
	shipping_update: () => ({
		title: {
			en: "Example Shop now ships to Israel",
			he: "Example Shop שולחת עכשיו לישראל"
		},
		changes: [{
			field: "israel",
			before: null,
			after: "confirmed"
		}],
		supplier: t_
	}),
	risk: () => ({
		title: {
			en: "The credibility of Example Shop fell",
			he: "אמינות החנות Example Shop ירדה"
		},
		changes: [{
			field: "credibility",
			before: 92,
			after: 65
		}],
		supplier: {
			...t_,
			credibility: 65,
			rating: 3.1
		}
	}),
	health: () => ({ title: {
		en: "The monitoring stopped and came back",
		he: "הניטור נעצר וחזר לפעול"
	} }),
	social: () => ({ title: {
		en: "A post offers a booster box, not verified yet",
		he: "פוסט מציע בוקס בוסטרים, עוד לא אומת"
	} }),
	update: () => ({ title: {
		en: "Example Shop changed its refund policy",
		he: "Example Shop שינתה את מדיניות ההחזרים"
	} })
}, a_ = /* @__PURE__ */ new Set([
	"new_product",
	"official",
	"deadline",
	"new_supplier",
	"shipping_update",
	"risk",
	"health",
	"social",
	"update",
	"news",
	"roundup"
]);
function o_(e, t = /* @__PURE__ */ new Date()) {
	let n = n_(t), r = i_[e]?.(n);
	return {
		id: `example:${e}`,
		key: "example",
		at: t.toISOString(),
		category: e,
		priority: 1,
		url: null,
		title: r?.title ?? {
			en: "",
			he: ""
		},
		changes: r?.changes ?? [],
		supplier: r?.supplier ?? null,
		card: a_.has(e) ? null : {
			...n,
			...r?.card
		}
	};
}
var s_ = (e = /* @__PURE__ */ new Date()) => [
	"price_drop",
	"new_supplier",
	"shipping_update",
	"sealed_case"
].map((t) => o_(t, e)), Y = "('new', 'later', 'retry', 'sending')", c_ = (e) => !e.tags?.includes("owner-only"), l_ = "status = ?, next_at = ?, message_id = COALESCE(?, message_id), alone = ?, sent_at = CASE WHEN ? THEN ? ELSE sent_at END, attempts = attempts + ?, note = ?", u_ = (e, t) => [
	e.status,
	e.next_at ?? 0,
	e.message_id ?? null,
	Number(e.alone ?? !1),
	Number(e.status === "sent"),
	t,
	Number(e.failed ?? !1),
	e.note ?? null,
	e.id
];
function d_(e, t) {
	var n, r;
	let i = new Map(e.map((e) => [e.key, e.value])), a = (e) => new Set(t.filter((t) => t.kind === e).map((e) => e.id)), o = i.get("settings");
	return {
		meta: i,
		settings: (n = o ? JSON.parse(o) : null, r = {
			...lc,
			...n && typeof n == "object" ? n : {}
		}, {
			...r,
			categories: r.categories.filter(x)
		}),
		marks: {
			followed: a("followed"),
			saved: a("saved"),
			muted: a("muted")
		}
	};
}
var X = class {
	db;
	constructor(e) {
		this.db = e;
	}
	async memory() {
		let [e, t] = await this.db.batch([this.db.prepare("SELECT key, value FROM meta"), this.db.prepare("SELECT kind, id FROM marks")]);
		return d_(e.results, t.results);
	}
	put = (e, t) => this.db.prepare("INSERT INTO meta VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").bind(e, t).run();
	drop = (e) => this.db.prepare("DELETE FROM meta WHERE key = ?").bind(e).run();
	async toggle(e, t, n) {
		return !(await this.db.prepare("DELETE FROM marks WHERE kind = ? AND id = ?").bind(e, t).run()).meta.changes && (await this.db.prepare("INSERT OR IGNORE INTO marks VALUES (?, ?, ?)").bind(e, t, n).run(), !0);
	}
	async add(e, t) {
		if (!e.length) return;
		let { results: n } = await this.db.prepare("SELECT value AS id FROM json_each(?) WHERE NOT EXISTS (SELECT 1 FROM events WHERE id = value)").bind(JSON.stringify(e.map((e) => e.id))).all(), r = new Set(n.map((e) => e.id)), i = e.filter((e) => r.has(e.id)).map((e) => ({
			id: e.id,
			key: e.key,
			at: e.at,
			category: e.category,
			json: JSON.stringify(e)
		})), a = new Set(e.filter(c_).map((e) => e.id));
		for (let e = 0; e < i.length; e += 100) {
			let n = i.slice(e, e + 100);
			await this.db.batch([this.db.prepare("INSERT OR IGNORE INTO events (id, key, at, category, json, status)\n            SELECT value->>'id', value->>'key', value->>'at', value->>'category', value->>'json', CASE WHEN value->>'at' < ? THEN 'old' ELSE 'new' END FROM json_each(?)").bind(t, JSON.stringify(n)), this.db.prepare("INSERT OR IGNORE INTO inbox (chat, id, status)\n            SELECT f.chat, e.id, 'new' FROM json_each(?) AS n JOIN events AS e ON e.id = n.value JOIN friends AS f WHERE e.status <> 'old' AND e.at >= f.since AND f.blocked = 0").bind(JSON.stringify(n.map((e) => e.id).filter((e) => a.has(e))))]);
		}
	}
	async take(e, t) {
		let { results: n } = await this.db.prepare(`UPDATE events SET status = 'sending', next_at = ?, note = status WHERE id IN (SELECT id FROM events WHERE status IN ${Y} AND next_at <= ? ORDER BY at LIMIT ?) RETURNING id, key, json, note AS status, attempts`).bind(e + 6e5, e, t).all();
		return n;
	}
	async superseded(e) {
		return await this.db.prepare("SELECT 1 FROM events WHERE key = ? AND at > ? AND json_extract(json, '$.card.active') = 0 LIMIT 1").bind(e.key, e.at).first() !== null;
	}
	async cancelOldRadar(e) {
		let t = e.filter((e) => e.card && !e.card.active).map(({ key: e, at: t }) => ({
			key: e,
			at: t
		}));
		t.length && await this.db.prepare("UPDATE events SET status = 'skipped', note = 'superseded'\n      WHERE status IN ('new', 'later', 'retry') AND EXISTS (\n        SELECT 1 FROM json_each(events.json, '$.tags') WHERE value = 'radar-only'\n      ) AND EXISTS (\n        SELECT 1 FROM json_each(?) WHERE value->>'key' = events.key AND value->>'at' > events.at\n      )").bind(JSON.stringify(t)).run();
	}
	async reminders(e) {
		let { results: t } = await this.db.prepare("SELECT id, message_id, sent_at, json FROM events\n      WHERE status = 'sent' AND alone = 1 AND note = 'pending-ack'\n      AND sent_at BETWEEN ? AND ? ORDER BY sent_at DESC LIMIT 10").bind(e - 9e5, e - 12e4).all();
		return t;
	}
	async acknowledge(e) {
		return (await this.db.prepare("UPDATE events SET note = 'acknowledged'\n      WHERE status = 'sent' AND message_id = ? AND note = 'pending-ack'").bind(e).run()).meta.changes > 0;
	}
	async claimReminder(e, t, n) {
		return (await this.db.prepare("UPDATE events SET note = 'reminder-claimed'\n      WHERE id = ? AND status = 'sent' AND note = 'pending-ack'\n      AND (SELECT value FROM meta WHERE key = 'owner') = ?\n      AND (SELECT value FROM meta WHERE key = 'reminders_since') = ?\n      AND EXISTS (SELECT 1 FROM meta WHERE key = 'radar_since')").bind(e, String(n), String(t)).run()).meta.changes === 1;
	}
	async due(e) {
		return await this.db.prepare(`SELECT 1 AS yes FROM events WHERE status IN ${Y} AND next_at <= ? LIMIT 1`).bind(e).first() !== null;
	}
	async settle(e, t) {
		e.length && await this.db.batch(e.map((e) => this.update(e, t)));
	}
	update = (e, t) => this.db.prepare(`UPDATE events SET ${l_} WHERE id = ?`).bind(...u_(e, t));
	earlier = (e) => this.db.prepare("SELECT id, message_id, alone, json FROM events WHERE key = ? AND message_id IS NOT NULL ORDER BY sent_at DESC LIMIT 1").bind(e).first();
	async since(e) {
		let { results: t } = await this.db.prepare("SELECT json FROM events WHERE at >= ? ORDER BY at DESC LIMIT 200").bind(e).all();
		return t.map((e) => JSON.parse(e.json));
	}
	async takeMail(e, t) {
		return (await this.db.prepare("INSERT OR IGNORE INTO mails VALUES (?, ?)").bind(e, t).run()).meta.changes > 0;
	}
	returnMail = (e) => this.db.prepare("DELETE FROM mails WHERE id = ?").bind(e).run();
	lastMail = async () => (await this.db.prepare("SELECT MAX(at) AS at FROM mails").first())?.at ?? null;
	async delivery(e) {
		let t = await this.db.prepare(`SELECT SUM(status = 'sent' AND sent_at > ?1) AS sent, SUM(status IN ${Y}) AS waiting, SUM(status = 'dead' AND at > ?2) AS failed FROM events`).bind(e - 864e5, (/* @__PURE__ */ new Date(e - 864e5)).toISOString()).first();
		return {
			sent: t?.sent ?? 0,
			waiting: t?.waiting ?? 0,
			failed: t?.failed ?? 0
		};
	}
	async friends() {
		let [e, t, n] = await this.db.batch([
			this.db.prepare("SELECT chat, name, since, blocked FROM friends ORDER BY since"),
			this.db.prepare("SELECT chat, key, value FROM friend_meta"),
			this.db.prepare("SELECT chat, kind, id FROM friend_marks")
		]);
		return e.results.map(({ chat: e, name: r, since: i, blocked: a }) => {
			let o = (t) => t.filter((t) => t.chat === e);
			return {
				chat: e,
				name: r,
				since: i,
				blocked: !!a,
				store: new e1(this.db, e),
				memory: d_(o(t.results), o(n.results))
			};
		});
	}
	friend = async (e) => (await this.friends()).find((t) => t.chat === e) ?? null;
	async waiting(e) {
		return new Set((await this.db.prepare(`SELECT DISTINCT chat FROM inbox WHERE status IN ${Y} AND next_at <= ?`).bind(e).all()).results.map((e) => e.chat));
	}
	async invite(e, t, n) {
		await this.db.batch([this.db.prepare("DELETE FROM meta WHERE key LIKE 'asked:%' OR (key LIKE 'invite:%' AND CAST(value AS INTEGER) <= ?)").bind(n), this.db.prepare("INSERT INTO meta VALUES (?, ?)").bind(`invite:${e}`, String(t))]);
	}
	async takeInvite(e, t) {
		return (await this.db.prepare("DELETE FROM meta WHERE key = ? AND CAST(value AS INTEGER) > ?").bind(`invite:${e}`, t).run()).meta.changes > 0;
	}
	useInvite = (e) => this.db.prepare("DELETE FROM meta WHERE key = (SELECT key FROM meta WHERE key LIKE 'invite:%' AND CAST(value AS INTEGER) > ? ORDER BY CAST(value AS INTEGER) LIMIT 1)").bind(e).run();
	async knock(e, t, n) {
		return (await this.db.prepare("INSERT OR IGNORE INTO meta SELECT ?, ? WHERE (SELECT COUNT(*) FROM meta WHERE key LIKE 'asked:%') < ?").bind(`asked:${e}`, t, n).run()).meta.changes > 0;
	}
	async answerKnock(e) {
		let t = await this.db.prepare("SELECT value FROM meta WHERE key = ? AND value <> ''").bind(`asked:${e}`).first();
		return !t || !(await this.db.prepare("UPDATE meta SET value = '' WHERE key = ? AND value <> ''").bind(`asked:${e}`).run()).meta.changes ? null : t.value;
	}
	admit = (e, t, n) => this.db.prepare("INSERT OR IGNORE INTO friends (chat, name, since) VALUES (?, ?, ?)").bind(e, t, new Date(n).toISOString()).run();
	dismiss = (e) => this.db.batch([
		"friends",
		"friend_meta",
		"friend_marks",
		"inbox"
	].map((t) => this.db.prepare(`DELETE FROM ${t} WHERE chat = ?`).bind(e)));
	block = (e) => this.db.batch([this.db.prepare("UPDATE friends SET blocked = 1 WHERE chat = ?").bind(e), this.db.prepare(`UPDATE inbox SET status = 'skipped', note = 'blocked' WHERE chat = ? AND status IN ${Y}`).bind(e)]);
	unblock = (e) => this.db.prepare("UPDATE friends SET blocked = 0 WHERE chat = ?").bind(e).run();
}, e1 = class extends X {
	chat;
	constructor(e, t) {
		super(e), this.chat = t;
	}
	async memory() {
		let [e, t] = await this.db.batch([this.db.prepare("SELECT key, value FROM friend_meta WHERE chat = ?").bind(this.chat), this.db.prepare("SELECT kind, id FROM friend_marks WHERE chat = ?").bind(this.chat)]);
		return d_(e.results, t.results);
	}
	put = (e, t) => this.db.prepare("INSERT INTO friend_meta VALUES (?, ?, ?) ON CONFLICT (chat, key) DO UPDATE SET value = excluded.value").bind(this.chat, e, t).run();
	drop = (e) => this.db.prepare("DELETE FROM friend_meta WHERE chat = ? AND key = ?").bind(this.chat, e).run();
	async toggle(e, t, n) {
		return !(await this.db.prepare("DELETE FROM friend_marks WHERE chat = ? AND kind = ? AND id = ?").bind(this.chat, e, t).run()).meta.changes && (await this.db.prepare("INSERT OR IGNORE INTO friend_marks VALUES (?, ?, ?, ?)").bind(this.chat, e, t, n).run(), !0);
	}
	async take(e, t) {
		let { results: n } = await this.db.prepare(`UPDATE inbox SET status = 'sending', next_at = ?1, note = status WHERE chat = ?2 AND id IN (
          SELECT i.id FROM inbox AS i JOIN events AS e ON e.id = i.id WHERE i.chat = ?2 AND i.status IN ${Y} AND i.next_at <= ?3 ORDER BY e.at LIMIT ?4)
        RETURNING id, (SELECT key FROM events WHERE events.id = inbox.id) AS key, (SELECT json FROM events WHERE events.id = inbox.id) AS json, note AS status, attempts`).bind(e + 6e5, this.chat, e, t).all();
		return n;
	}
	since = async (e) => (await super.since(e)).filter(c_);
	async due(e) {
		return await this.db.prepare(`SELECT 1 AS yes FROM inbox WHERE chat = ? AND status IN ${Y} AND next_at <= ? LIMIT 1`).bind(this.chat, e).first() !== null;
	}
	update = (e, t) => this.db.prepare(`UPDATE inbox SET ${l_} WHERE id = ? AND chat = ?`).bind(...u_(e, t), this.chat);
	earlier = (e) => this.db.prepare("SELECT i.id, i.message_id, i.alone, e.json FROM events AS e JOIN inbox AS i ON i.id = e.id AND i.chat = ? WHERE e.key = ? AND i.message_id IS NOT NULL ORDER BY i.sent_at DESC LIMIT 1").bind(this.chat, e).first();
	async reminders(e) {
		let { results: t } = await this.db.prepare("SELECT i.id, i.message_id, i.sent_at, e.json FROM inbox AS i JOIN events AS e ON e.id = i.id\n      WHERE i.chat = ? AND i.status = 'sent' AND i.alone = 1 AND i.note = 'pending-ack'\n      AND i.sent_at BETWEEN ? AND ? ORDER BY i.sent_at DESC LIMIT 10").bind(this.chat, e - 9e5, e - 12e4).all();
		return t;
	}
	async acknowledge(e) {
		return (await this.db.prepare("UPDATE inbox SET note = 'acknowledged'\n      WHERE chat = ? AND status = 'sent' AND message_id = ? AND note = 'pending-ack'").bind(this.chat, e).run()).meta.changes > 0;
	}
	async claimReminder(e, t) {
		return (await this.db.prepare("UPDATE inbox SET note = 'reminder-claimed'\n      WHERE chat = ?1 AND id = ?2 AND status = 'sent' AND note = 'pending-ack'\n      AND EXISTS (SELECT 1 FROM friends WHERE chat = ?1)\n      AND (SELECT value FROM friend_meta WHERE chat = ?1 AND key = 'reminders_since') = ?3\n      AND EXISTS (SELECT 1 FROM friend_meta WHERE chat = ?1 AND key = 'radar_since')").bind(this.chat, e, String(t)).run()).meta.changes === 1;
	}
	async delivery(e) {
		let t = await this.db.prepare(`SELECT SUM(i.status = 'sent' AND i.sent_at > ?1) AS sent, SUM(i.status IN ${Y}) AS waiting, SUM(i.status = 'dead' AND e.at > ?2) AS failed FROM inbox AS i JOIN events AS e ON e.id = i.id WHERE i.chat = ?3`).bind(e - 864e5, (/* @__PURE__ */ new Date(e - 864e5)).toISOString(), this.chat).first();
		return {
			sent: t?.sent ?? 0,
			waiting: t?.waiting ?? 0,
			failed: t?.failed ?? 0
		};
	}
}, t1 = 6e4, n1 = 30 * t1, r1 = (e, t) => e === "no key" ? t ? "אין לבוט מפתח של GitHub, ולכן אי אפשר להפעיל מכאן מחדש." : "The bot has no key for GitHub, so it cannot be started again from here." : e >= 200 && e < 300 ? t ? "ביקשתי מ-GitHub להפעיל מחדש." : "I asked GitHub to start it again." : e === 401 || e === 403 ? t ? `GitHub דחה את הבקשה להפעיל מחדש (${e}). ייתכן שהמפתח פג, ואז צריך מפתח חדש ב-Cloudflare בשם GITHUB_TOKEN.` : `GitHub refused to start it again (${e}). The key may have ended, and then a new one is needed in Cloudflare as GITHUB_TOKEN.` : t ? `לא הצלחתי להפעיל מחדש (${e ? `GitHub ענה ${e}` : "GitHub לא ענה"}). אנסה שוב.` : `It could not be started again (${e ? `GitHub answered ${e}` : "GitHub did not answer"}). I will try again.`;
async function i1({ store: e }, t, n, r) {
	let i = {
		stopped: n.has("stopped_since"),
		news: []
	}, a = new Date(r).toISOString(), o = t?.worker?.last_ok_at, s = Number(n.get("unread_since") ?? 0);
	if (!o) {
		if (!s) await e.put("unread_since", String(r));
		else if (r - s > n1 && !n.has("unread_told")) {
			let e = new Date(s).toISOString();
			i.news.push({
				at: e,
				set: [["unread_told", e]],
				title: (t, n, r) => r ? `קובץ המצב של הניטור לא נקרא מאז ${n(e)}. לא ידוע אם הבדיקות ממשיכות.` : `The monitoring's status file could not be read since ${n(e)}. It is not known whether the checks go on.`
			});
		}
		return i;
	}
	if (n.has("unread_told") ? i.news.push({
		at: a,
		drop: ["unread_since", "unread_told"],
		title: (e, t, n) => n ? "קובץ המצב של הניטור נקרא שוב." : "The monitoring's status file can be read again."
	}) : s && await e.drop("unread_since"), i.stopped = r - Date.parse(o) > (t.stopped_after_minutes ?? 90) * t1, i.stopped !== n.has("stopped_since")) return i.news.push(i.stopped ? {
		at: o,
		set: [["stopped_since", o]],
		title: (e, t, n) => (n ? `הניטור נעצר. הבדיקה המלאה האחרונה הסתיימה ב-${t(o)}. הצעות חדשות לא יגיעו עד שיחזור. ` : `The monitoring stopped. The last whole check ended at ${t(o)}. New offers will not arrive until it is back. `) + r1(e, n)
	} : {
		at: a,
		set: [["back_at", String(r)]],
		drop: ["stopped_since"],
		title: (e, t, n) => n ? "הניטור חזר לפעול. מה שהתפספס נבדק עכשיו." : "The monitoring is back. What was missed is being checked now."
	}), i;
	let c = t.quick_ok_at;
	if (i.stopped || !c) return i;
	let l = n.has("quick_since");
	return l && r - Date.parse(c) <= n1 ? i.news.push({
		at: a,
		drop: ["quick_since"],
		title: (e, t, n) => n ? "הבדיקות הקצרות חזרו לפעול." : "The short checks are back."
	}) : !l && r - Math.max(Date.parse(c), Number(n.get("back_at") ?? 0)) > n1 && i.news.push({
		at: c,
		set: [["quick_since", c]],
		title: (e, t, n) => (n ? `הבדיקות הקצרות נעצרו. האחרונה הסתיימה ב-${t(c)}. הבדיקות המלאות ממשיכות, אבל התראות על מלאי יגיעו מאוחר יותר. ` : `The short checks stopped. The last one ended at ${t(c)}. The whole checks go on, but stock alerts will come later. `) + r1(e, n)
	}), i;
}
async function a1(e, t, { news: n }, r) {
	let i = new T(t);
	for (let { title: a, at: o, set: s = [], drop: c = [] } of n) {
		let n = {
			en: a(r, (e) => i.moment(e), !1),
			he: a(r, (e) => i.moment(e), !0)
		};
		t.categories.includes("health") && await J(e, ui({
			id: "watch",
			key: "health:monitor",
			at: o,
			category: "health",
			priority: 1,
			title: n
		}, t));
		for (let [t, n] of s) await e.store.put(t, n);
		for (let t of c) await e.store.drop(t);
	}
}
function o1(e, t, n) {
	let r = t.has("owner_failed_at"), i = async (t, i) => {
		try {
			let n = await e.call(t, i);
			return r && t.startsWith("send") && (r = !1, await e.store.drop("owner_failed_at")), n;
		} catch (i) {
			let a = i.code;
			throw !r && t.startsWith("send") && a !== 400 && (r = !0, await e.store.put("owner_failed_at", String(n))), i;
		}
	};
	return {
		...e,
		call: i
	};
}
// telegram/worker.ts
var s1 = (e) => Array.from(new Uint8Array(e), (e) => e.toString(16).padStart(2, "0")).join(""), c1 = (e) => new TextEncoder().encode(e), Z = async (e) => s1(await crypto.subtle.digest("SHA-256", c1(e)));
async function l1(e) {
	let t = await crypto.subtle.importKey("raw", c1(e), {
		name: "HMAC",
		hash: "SHA-256"
	}, !1, ["sign"]);
	return s1(await crypto.subtle.sign("HMAC", t, c1("tcg-ma webhook")));
}
var u1 = {
	version: 1,
	generated_at: "",
	rates: {},
	cards: [],
	suppliers: [],
	products: [],
	releases: []
};
async function Q(e, t) {
	let n = await fetch(`${e.DATA}/${t}.json`, { cf: {
		cacheTtl: 60,
		cacheEverything: !0
	} }).catch(() => null);
	return n?.ok ? await n.json().catch(() => null) : null;
}
async function $(e, t, n, r, i) {
	let [a, o, s, c] = await Promise.all([
		Q(e, "cards"),
		i.health ? Q(e, "health") : null,
		i.news ? t.since((/* @__PURE__ */ new Date(r - 864e5)).toISOString()) : [],
		i.health ? t.delivery(r) : {
			sent: 0,
			waiting: 0,
			failed: 0
		}
	]);
	return {
		data: a ?? u1,
		found: a !== null,
		health: o,
		recent: s,
		delivery: c,
		settings: n.settings,
		marks: n.marks,
		now: r,
		friend: t instanceof e1
	};
}
var d1 = /* @__PURE__ */ new Set(["restocks", "daily"]), e0 = /* @__PURE__ */ new Set(["status", "daily"]), t0 = /* @__PURE__ */ new Set([
	"settings",
	"help",
	"status",
	"start",
	"menu"
]), n0 = "https://t.me/tcg_ma_bot", r0 = 864e5;
async function i0(e, t, n) {
	if ((await e.friends()).length >= 10) return {
		text: H(t, "invite.full", { n: 10 }),
		photo: null,
		buttons: []
	};
	let r = s1(crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(16)).buffer);
	return await e.invite(await Z(r), n + r0, n), ou(t, `${n0}?start=join_${r}`);
}
var a0 = ({ from: e }) => [e?.first_name, e?.last_name].filter(Boolean).join(" ").replace(/[\p{C}\s]+/gu, " ").trim().slice(0, 40) || "Telegram", o0 = 5;
async function s0(e, t, n, r) {
	let { settings: i, meta: a } = t;
	if (!a.entries().some(([e, t]) => e.startsWith("invite:") && Number(t) > r)) return !1;
	let { id: o } = n.chat;
	if (a.has(`asked:${o}`)) return a.get(`asked:${o}`) !== "";
	let s = a0(n);
	if (!await e.store.knock(o, s, o0)) return !1;
	let c = new T(i).keep(w(s)) + (n.from?.username ? ` (@${w(n.from.username)})` : "");
	return await J({
		...e,
		chat: Number(a.get("owner"))
	}, {
		text: H(i, "knock.asks", { name: c }),
		photo: null,
		buttons: [[{
			text: H(i, "knock.yes"),
			callback_data: `fr:yes:${o}`,
			style: "primary"
		}, {
			text: H(i, "knock.no"),
			callback_data: `fr:no:${o}`
		}]]
	}), !0;
}
async function c0(e, t, { chat: n, store: r, memory: i }, a) {
	let o = {
		...t,
		chat: n,
		store: r
	};
	await J(o, {
		text: H(i.settings, "welcome"),
		photo: null,
		buttons: []
	});
	let s = await $(e, r, i, a, {
		news: !0,
		health: !0
	});
	if (await J(o, ru(s)), !s.found) return;
	await J(o, nf(s, a - 864e5));
	let c = om(i.settings, void 0, a);
	c && await r.put("round", `${c} ${a}`);
}
async function l0(e, t, n, r, i) {
	let { store: a } = e;
	if ((await a.friends()).length >= 10 || !await a.takeInvite(await Z(r), i)) return !1;
	let o = a0(n);
	await a.admit(n.chat.id, o, i);
	let { settings: s, meta: c } = t;
	return await J({
		...e,
		chat: Number(c.get("owner"))
	}, {
		text: H(s, "friends.joined", { name: new T(s).keep(w(o)) }),
		photo: null,
		buttons: []
	}).catch(() => null), !0;
}
async function u0(t, n, r, i, a, o = !1) {
	if (!i.length) return;
	let s = await r.waiting(a), c, l = !1;
	for (let { chat: u, store: d, memory: f, blocked: p } of i) {
		if (p) continue;
		let { settings: i, marks: m, meta: h } = f, g = l || !o ? null : om(i, h.get("round"), a), _ = !l && !g && o && rm(i, h.get("digest_day"), a);
		(g || _) && (l = !0);
		let v = !1, y = {
			chat: u,
			store: d,
			call: (t, r) => n(t, r).catch((t) => {
				throw v ||= t instanceof e && t.code === 403, t;
			})
		};
		try {
			if (s.has(u) || g || _) {
				c ??= $(t, r, f, a, {
					news: o,
					health: o
				});
				let e = await c, n = {
					...e,
					recent: e.recent.filter(c_),
					settings: i,
					marks: m,
					friend: !0
				};
				s.has(u) && await em(y, n, Number(h.get(C)), h), _ && await im(y, n), g && n.data.generated_at && await sm(y, n, g, h.get("round"));
			}
			o && await tg(y, f, a, (e) => Q(t, e));
		} catch (e) {
			console.error(e instanceof Error ? e.message : "error");
		}
		v && await r.block(u);
	}
}
function d0(e) {
	let t = e.map((e) => Number(e.meta.get(C))).filter(Number.isFinite);
	return t.length ? Math.min(...t) : NaN;
}
async function ev(e, t, n, r, i, a) {
	let o = await $(e, t, n, a, {
		news: d1.has(r),
		health: e0.has(r)
	});
	return !o.found && !t0.has(r) ? {
		text: H(n.settings, "nodata"),
		photo: null,
		buttons: [[{
			text: new T(n.settings).t("button.menu"),
			callback_data: "m"
		}]]
	} : ip(o, r, i);
}
async function tv(e, t, n, r) {
	let { store: i } = t;
	if (n.chat.type !== "private") return;
	let a = n.chat.id, o = await i.memory(), s = String(a) === o.meta.get("owner"), [, c = "", l = ""] = /^\/([a-z]+)(?:@\w+)?(?:\s+([\w-]+))?/i.exec(n.text ?? "") ?? [], u = (e) => J({
		...t,
		chat: a
	}, e), d = (e) => ({
		text: H(o.settings, e),
		photo: null,
		buttons: []
	});
	if (!s) {
		let s = JSON.parse(o.meta.get("pair") ?? "null");
		if (c === "start" && l.startsWith("pair_") && s && r < s.until && await Z(l.slice(5)) === s.hash) {
			await i.put("owner", String(a)), await i.drop("pair"), await u(d("paired")), await u(await ev(e, i, o, "menu", 0, r));
			return;
		}
		let f = await i.friend(a);
		if (!f && c === "start" && l.startsWith("join_")) {
			if (!await l0(t, o, n, l.slice(5), r)) return void await u(d(await s0(t, o, n, r) ? "knock.sent" : "invite.bad"));
			f = await i.friend(a);
		}
		if (!f) {
			let e = await s0(t, o, n, r);
			(e || c === "start") && await u(d(e ? "knock.sent" : "private"));
			return;
		}
		if (f.blocked && await i.unblock(a), {store: i, memory: o} = f, c === "start" && l.startsWith("join_")) return void await c0(e, t, f, r);
		if (iu.has(c.toLowerCase())) return void await u(d("unknown"));
	}
	if (c === "start" && l.startsWith("join_")) return void await u(d("invite.own"));
	if (c === "start" && l.startsWith("pair_")) return void await u(d("paired"));
	if (c === "start" && l.startsWith("set_")) {
		let e = al(l.slice(4));
		await u(e ? np(e) : d("set.bad"));
		return;
	}
	if (c === "start" && l.startsWith("test_")) {
		let t = l.slice(5), n = await $(e, i, o, r, {});
		if (t === "daily") return void await u(af({
			...n,
			recent: s_(new Date(r)),
			health: null
		}, !0));
		await u(ui(o_(x(t) ? t : b[0], new Date(r)), o.settings, {
			rates: n.data.rates,
			example: !0
		}));
		return;
	}
	let f = c.toLowerCase(), p = await tn(i, o.meta, n.text ?? "", o.settings.language);
	if (p) return void await u(p);
	if (lm(f)) return void await u(await uh(f, o.settings, r, (t) => Q(e, t)));
	if (f === "reminders") return void await u(await eg(i, o, l.toLowerCase(), r));
	if (f === "ack") {
		let e = n.reply_to_message?.message_id, t = e && await i.acknowledge(e), r = o.settings.language === "he";
		await u({
			text: t ? r ? "התזכורת בוטלה" : "Reminder dismissed" : r ? "השיבו להתראה עם תזכורת פעילה באמצעות /ack" : "Reply to a pending stock alert with /ack",
			photo: null,
			buttons: []
		});
	} else if (f === "radar" && l.toLowerCase() === "off" && await i.drop(dh), f === "radar" || c === "start" && l === "radar") await u(await oe(i, o.meta.has(C), l.toLowerCase(), r, o.settings.language));
	else {
		if (f === "invite") return void await u(await i0(i, o.settings, r));
		if (f === "friends") return void await u(su(o.settings, await i.friends()));
		if (f === "mail") /^[0-9a-f]{64}$/i.test(l) && await i.put("mail_key", l.toLowerCase()), await u(cu(o.settings, {
			ready: o.meta.has("mail_key") || l.length === 64,
			address: new URL("/mail", e.ADDRESS).href,
			last: await i.lastMail(),
			passed: o.meta.get("mail_passed")
		}));
		else if (c) await u(await ev(e, i, o, c.toLowerCase(), 0, r) ?? d("unknown"));
		else {
			let t = [n.text ?? n.caption ?? "", ...(n.entities ?? n.caption_entities ?? []).flatMap((e) => e.url ?? [])].join("\n").trim();
			await u(t ? rp(await $(e, i, o, r, {}), t) : d("post.empty"));
		}
	}
}
var nv = {
	sv: {
		kind: "saved",
		on: "button.saved",
		off: "button.save",
		said: ["toast.saved", "toast.unsaved"]
	},
	fo: {
		kind: "followed",
		on: "button.followed",
		off: "button.follow",
		said: ["toast.followed", "toast.unfollowed"]
	},
	mu: {
		kind: "muted",
		on: "button.muted",
		off: "button.mute",
		said: ["toast.muted", "toast.unmuted"]
	}
};
async function rv(e, t, n, r) {
	let { store: i } = t, { call: a } = t, o = await i.memory(), { message: s } = n, c = (e) => a("answerCallbackQuery", {
		callback_query_id: n.id,
		...e && { text: e }
	}).catch(() => null), l = s?.chat.type === "private" && String(s.chat.id) === o.meta.get("owner"), u = s?.chat.type === "private" && !l ? await i.friend(s.chat.id) : null;
	if (!s || !(l || u)) return void await c(H(o.settings, "private"));
	u && ({store: i, memory: o} = u);
	let d = {
		...t,
		chat: s.chat.id
	}, [f = "", p = "", m, h] = (n.data ?? "").split(":"), g = (e) => Promise.all([c(), e && (s.photo ? J(d, e, s.message_id) : dp(d, s.message_id, e))]), _ = () => $(e, i, o, r, {});
	if (f === "ack" && n.from.id === s.chat.id) {
		let e = await i.acknowledge(s.message_id), t = o.settings.language === "he";
		await c(e ? t ? "התזכורת בוטלה" : "Reminder dismissed" : t ? "אין תזכורת פעילה" : "No pending reminder");
		return;
	}
	if (f === "fr") {
		if (!l) return void await c();
		if (p === "new") return void await Promise.all([c(), J(d, await i0(i, o.settings, r))]);
		if (p === "yes" || p === "no") {
			let n = Number(m), { settings: a } = o, l = async (e, t = "") => Promise.all([c(), dp(d, s.message_id, {
				text: H(a, e, {
					name: new T(a).keep(w(t)),
					n: 10
				}),
				photo: null,
				buttons: []
			})]);
			if (p === "yes" && (await i.friends()).length >= 10) return void await l("invite.full");
			let u = await i.answerKnock(n);
			if (u === null) return void await l("knock.over");
			if (p === "no") return void await l("knock.refused", u);
			await i.admit(n, u, r), await i.useInvite(r), await l("friends.joined", u);
			let f = await i.friend(n);
			f && await c0(e, t, f, r);
			return;
		}
		p === "del" && await i.dismiss(Number(m));
		let n = su(o.settings, await i.friends(), p === "ask" ? Number(m) : void 0);
		await (p === "del" ? Promise.all([c(H(o.settings, "friends.removed")), dp(d, s.message_id, n)]) : g(n));
		return;
	}
	let v = nv[f];
	if (v) {
		let e = p;
		if (f === "sv" && (e = o.marks.saved.values().find((e) => j(e) === p) ?? (await _()).data.cards.find((e) => j(e.id) === p)?.id), !e) return void await c(H(o.settings, "gone"));
		let t = await i.toggle(v.kind, e, r), l = new T(o.settings).t(t ? v.on : v.off), u = (s.reply_markup?.inline_keyboard ?? []).map((e) => e.map((e) => e.callback_data === n.data ? {
			...e,
			text: l
		} : e));
		await Promise.all([c(H(o.settings, v.said[+!t])), a("editMessageReplyMarkup", {
			chat_id: s.chat.id,
			message_id: s.message_id,
			reply_markup: { inline_keyboard: u }
		})]);
		return;
	}
	let y = async (e) => (await i.put("settings", JSON.stringify(e)), {
		...iv(o, r),
		settings: e,
		friend: u !== null
	});
	switch (f) {
		case "m":
			await g(ru(await _()));
			return;
		case "l":
			await g(await ev(e, i, o, p, Number(m) || 0, r));
			return;
		case "c":
			await g(ad(await _(), p, m, h));
			return;
		case "p":
			await g(od(await _(), p));
			return;
		case "s":
			await g(cd(await _(), p, m, h));
			return;
		case "sc":
			await g(tp(iv(o, r)));
			return;
		case "st": {
			let e = uf(o.settings, p, m);
			await (e ? y(e).then((e) => g(p === "category" ? tp(e) : ep(e))) : c());
			return;
		}
		case "ap": {
			let e = al(p);
			if (!e) return void await c(H(o.settings, "set.bad"));
			let t = await y(e);
			await Promise.all([c(H(e, "set.applied")), dp(d, s.message_id, ep(t))]);
			return;
		}
		default: await c();
	}
}
var iv = (e, t) => ({
	data: u1,
	settings: e.settings,
	marks: e.marks,
	health: null,
	recent: [],
	delivery: {
		sent: 0,
		waiting: 0,
		failed: 0
	},
	now: t
}), av = (e, t) => t.map((t) => ({
	command: t,
	description: H({ language: e }, t)
}));
async function ov(e, t, n, r, i) {
	let a = av("he", nu), o = r.get("owner"), s = await Z([
		n,
		await Z(t),
		JSON.stringify(a),
		o,
		k.app(lc, "cases")
	].join());
	if (r.get("registered") !== s) {
		if (await e("setMyCommands", { commands: av("he", au) }), await e("setMyCommands", {
			commands: av("en", au),
			language_code: "en"
		}), o) {
			let t = {
				type: "chat",
				chat_id: Number(o)
			};
			await e("setMyCommands", {
				commands: a,
				scope: t
			}), await e("setMyCommands", {
				commands: av("en", nu),
				language_code: "en",
				scope: t
			});
		}
		await e("setWebhook", {
			url: n,
			secret_token: await l1(t),
			allowed_updates: ["message", "callback_query"],
			max_connections: 5
		}), await e("setChatMenuButton", { menu_button: {
			type: "web_app",
			text: "TCG MA",
			web_app: { url: k.app(lc, "cases") }
		} }), await i.put("registered", s);
	}
}
var sv = 1e6, cv = 3e5;
async function lv(e, t, n) {
	let r = {
		name: "HMAC",
		hash: "SHA-256"
	}, i = await crypto.subtle.importKey("raw", c1(e), r, !1, ["sign"]), a = await crypto.subtle.importKey("raw", await crypto.subtle.sign("HMAC", i, c1("tcg-ma event")), r, !1, ["verify"]);
	return /^[0-9a-f]{64}$/.test(n) ? crypto.subtle.verify("HMAC", a, Uint8Array.from(n.match(/../g), (e) => parseInt(e, 16)), c1(t)) : !1;
}
async function uv(e, t, n, r, i) {
	if (Number(r.headers.get("content-length") ?? 0) > sv) return 413;
	let a = await r.text();
	if (!await lv(n, a, r.headers.get("x-signature") ?? "")) return 403;
	let { sent_at: o, events: s, radar: c } = JSON.parse(a);
	if (!(Math.abs(i - Date.parse(o)) < cv)) return 403;
	let { store: l } = t, u = await l.memory(), d = Number(u.meta.get("owner")), f = u.meta.get("from");
	if (!d || !f) return 503;
	let p = f > cm(i) ? f : cm(i);
	await l.add(s, p);
	let m = await l.friends(), h = d0([u, ...m.map((e) => e.memory)]);
	return Number.isFinite(h) && c.length && (await l.cancelOldRadar(c), await l.add(ce(c, h, i), cm(i))), await l.due(i) && await em(o1({
		...t,
		chat: d
	}, u.meta, i), await $(e, l, u, i, {}), Number(u.meta.get(C)), u.meta), await u0(e, t.call, l, m, i), 200;
}
var dv = 18e5, ey = 18e4;
async function ty(e, t, n, r, i, a) {
	let [o, s, c, l] = i ? [
		"monitor.yml",
		"started_at",
		dv,
		{ inputs: { planned: "true" } }
	] : [
		"quick.yml",
		"quick_at",
		ey,
		{}
	], u = e.GITHUB_TOKEN?.trim();
	if (!u) return "no key";
	let d = `${s}_answer`, f = r.get(d);
	if (a - Number(r.get(s) ?? 0) < c) return Number(f ?? 204);
	await t.store.put(s, String(a));
	let p = await fetch(`https://api.github.com/repos/Almogma/NT/actions/workflows/${o}/dispatches`, {
		method: "POST",
		headers: {
			authorization: `Bearer ${u}`,
			accept: "application/vnd.github+json",
			"user-agent": "tcg-ma-bot",
			"content-type": "application/json"
		},
		body: JSON.stringify({
			ref: "claude/project-thread-d43y0l",
			...l
		}),
		signal: AbortSignal.timeout(1e4)
	}).catch(() => null), m = p?.status ?? 0;
	return f !== String(m) && await t.store.put(d, String(m)), p?.ok ? (r.has("key_refused") && await t.store.drop("key_refused"), m) : (console.error(`GitHub did not start ${o}: ${m}`), i || ![401, 403].includes(m) || r.has("key_refused") || (await t.call("sendMessage", {
		chat_id: t.chat,
		text: H(n, "key.refused")
	}), await t.store.put("key_refused", String(a))), m);
}
async function ny(e, t, n = "") {
	let r = t ? { "if-none-match": t } : {}, i = e.GITHUB_TOKEN?.trim();
	if (i) {
		let e = await fetch(`https://api.github.com/repos/Almogma/NT/contents/${n}outbox.json?ref=live-data`, {
			headers: {
				...r,
				authorization: `Bearer ${i}`,
				accept: "application/vnd.github.raw+json",
				"user-agent": "tcg-ma-bot"
			},
			signal: AbortSignal.timeout(1e4)
		}).catch(() => null);
		if (e?.ok || e?.status === 304) return e.ok ? e : null;
	}
	let a = await fetch(`${e.DATA}/${n}outbox.json`, { headers: r }).catch(() => null);
	return a?.ok ? a : null;
}
async function ry(e, t, n, r) {
	let i = new X(e.DB), a = await i.memory();
	await ov(r, e.TELEGRAM_BOT_TOKEN, t, a.meta, i);
	let o = await ny(e, a.meta.get("outbox_tag"));
	if (o) {
		let { events: e } = await o.json(), t = a.meta.get("from") ?? new Date(n).toISOString();
		await i.add(e, t > cm(n) ? t : cm(n)), a.meta.has("from") || await i.put("from", t), await i.put("outbox_tag", o.headers.get("etag") ?? "");
	}
	let s = Number(a.meta.get("owner"));
	if (!s) return;
	let c = o1({
		call: r,
		chat: s,
		store: i
	}, a.meta, n), l = await i.friends(), u = Number(a.meta.get(C)), d = d0([a, ...l.map((e) => e.memory)]);
	if (Number.isFinite(d)) try {
		let t = await ny(e, a.meta.get("radar_tag"), "one-piece/");
		if (t) {
			let { events: e } = await t.json();
			await i.cancelOldRadar(e), await i.add(ce(e, d, n), cm(n)), await i.put("radar_tag", t.headers.get("etag") ?? "");
		}
	} catch {
		console.error("One Piece stock radar unavailable");
	}
	let f = rm(a.settings, a.meta.get("digest_day"), n), p = om(a.settings, a.meta.get("round"), n), m = f || p || await i.due(n) ? await $(e, i, a, n, {
		news: f || p !== null,
		health: !0
	}) : {
		...iv(a, n),
		health: await Q(e, "health")
	}, h = [];
	for (let t of [
		async () => {
			let t = await i1(c, m.health, a.meta, n);
			await a1(c, a.settings, t, await ty(e, c, a.settings, a.meta, t.stopped, n));
		},
		() => em(c, m, u, a.meta),
		() => tg(c, a, n, (t) => Q(e, t)),
		async () => {
			f && await im(c, m);
		},
		async () => {
			p && m.data.generated_at && await sm(c, m, p, a.meta.get("round"));
		}
	]) await t().catch((e) => h.push(e));
	await i.put("ticked_at", String(n)), await u0(e, r, i, l, n, !0).catch((e) => h.push(e));
	for (let e of h) console.error(e instanceof Error ? e.message : "error");
}
var iy = 2592e5;
async function ay(t, n, r, i) {
	let { store: a } = n, o = await a.memory(), s = o.meta.get("mail_key"), c = /^Bearer (\S+)$/.exec(r.headers.get("authorization") ?? "")?.[1];
	if (!s || !c || await Z(c) !== s) return 401;
	let l = Number(o.meta.get("owner"));
	if (!l) return 503;
	let u = rg(await r.text());
	if (!u) return 400;
	if (!await a.takeMail(u.id, i) || i - Date.parse(u.at) > iy) return 200;
	try {
		let e = e_(u, await Q(t, "cards") ?? u1, o.settings, o.marks.muted);
		return e ? await J({
			...n,
			chat: l
		}, e) : await a.put("mail_passed", lg(u)), 200;
	} catch (t) {
		return await a.returnMail(u.id), console.error(t instanceof e ? t.message : "a mail was not told of"), 503;
	}
}
var oy = {
	async fetch(e, n) {
		let { pathname: r } = new URL(e.url), i = n.TELEGRAM_BOT_TOKEN?.trim();
		if (r === "/health" && e.method === "GET") {
			let e = new X(n.DB), { meta: t } = await e.memory(), r = Number(t.get("ticked_at") ?? 0), a = Number(t.get("owner_failed_at") ?? 0), o = {
				connected: !!(i && t.get("owner")),
				last_run_at: r ? new Date(r).toISOString() : null,
				owner_failed_at: a ? new Date(a).toISOString() : null,
				delivery: await e.delivery(Date.now())
			};
			return Response.json(o, { headers: {
				"access-control-allow-origin": "https://almogma.github.io",
				"cache-control": "public, max-age=60"
			} });
		}
		if (r === "/mail" && e.method === "POST" && i) return new Response(null, { status: await ay(n, {
			call: t(i),
			store: new X(n.DB)
		}, e, Date.now()) });
		if (r === "/event" && e.method === "POST" && i) {
			let r = await uv(n, {
				call: t(i),
				store: new X(n.DB)
			}, i, e, Date.now()).catch((e) => (console.error(e instanceof Error ? e.message : "error"), 500));
			return new Response(null, { status: r });
		}
		if (r !== "/telegram" || e.method !== "POST" || !i) return new Response(null, { status: 404 });
		let [a, o] = await Promise.all([Z(e.headers.get("x-telegram-bot-api-secret-token") ?? ""), l1(i).then(Z)]);
		if (a !== o) return new Response(null, { status: 403 });
		let s = await e.json(), c = {
			call: t(i),
			store: new X(n.DB)
		};
		try {
			s.message ? await tv(n, c, s.message, Date.now()) : s.callback_query && await rv(n, c, s.callback_query, Date.now());
		} catch (e) {
			console.error(e instanceof Error ? e.message : "error");
		}
		return new Response(null, { status: 200 });
	},
	async scheduled(e, n) {
		let r = n.TELEGRAM_BOT_TOKEN?.trim();
		r && await ry(n, n.ADDRESS, e.scheduledTime, t(r));
	}
};
export { oy as default };
