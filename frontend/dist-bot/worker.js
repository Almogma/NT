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
}, n = (e) => ({
	text: e.text.length > 4e3 ? r(e.text) : e.text,
	parse_mode: "HTML",
	...e.silent && { disable_notification: !0 },
	link_preview_options: e.photo ? {
		url: e.photo,
		prefer_large_media: !0,
		show_above_text: !0
	} : { is_disabled: !0 },
	reply_markup: { inline_keyboard: e.buttons }
});
function r(e) {
	let t = e.split("\n\n");
	for (; t.length > 1 && t.join("\n\n").length > 4e3;) t.pop();
	let n = t.join("\n\n");
	return n.length > 4e3 ? n.replace(/<[^>]*>/g, "").slice(0, 3900) : n;
}
var i = (e) => (e?.credibility ?? 0) >= 70, a = /* @__PURE__ */ new Set([
	"deadline",
	"new_supplier",
	"shipping_update"
]), o = (e) => {
	let t = e.card?.supplier ?? e.supplier;
	return t ? i(t) : !a.has(e.category) || (e.tags?.includes("push") ?? !1);
}, s = (e) => i(e.supplier) && e.tier !== "needs_verification" && e.tier !== "expired", c = /* @__PURE__ */ new Set(["preorder", "in_stock"]), l = [
	"super_hot",
	"hot",
	"hot_forwarding",
	"interesting",
	"standard",
	"needs_verification",
	"expired"
], u = new Set(l.slice(0, 3)), d = (e, t) => Number(s(t)) - Number(s(e)) || Number(c.has(t.purchase.state)) - Number(c.has(e.purchase.state)) || l.indexOf(e.tier) - l.indexOf(t.tier) || (t.verification.score ?? 0) - (e.verification.score ?? 0), f = (e) => (e.game ?? "naruto") === "naruto", p = (e) => e.game === "one-piece" && /^blister(_case)?$/.test(e.product.unit ?? ""), m = (e) => /_case$/.test(e.product.unit ?? ""), h = {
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
		"One Piece, blisters only",
		"וואן פיס, רק בליסטרים"
	],
	roundup: [
		"🧭",
		"Round-up every 3 hours",
		"סיכום כל 3 שעות"
	]
}, g = Object.keys(h), _ = (e) => Object.hasOwn(h, e), ee = /* @__PURE__ */ new Set(["update", "social"]);
function te(e) {
	let { category: t, tags: n = [] } = e;
	if ((e.game ?? e.card?.game) === "one-piece") return n.includes("push") && e.card && p(e.card) ? ["one_piece"] : [];
	let r = [t, ...n];
	return n.includes("push") ? t === "official" || t === "new_product" && !e.card ? [...r, "official"] : ee.has(t) ? [...r, "news"] : v.has(t) || e.card ? [...r, "trusted_offer"] : r : r;
}
var v = /* @__PURE__ */ new Set([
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
]), y = {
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
}, ne = /* @__PURE__ */ "dp-01-en.dp-01-en-display.dp-01-en-double_case.eb-02-blister-fr.eb-02-blister-fr-blister_case.eb-03-blister-en.eb-03-blister-en-blister_case.eb-03-blister-fr.eb-03-blister-fr-blister_case.eb-05-blister-fr.eb-05-blister-fr-blister_case.limited-set-en.limited-set-ja.nt-01-en.nt-01-en-blister.nt-01-en-blister_case.nt-01-en-booster_box.nt-01-en-booster_case.nt-01-ja.nt-01-ja-blister.nt-01-ja-blister_case.nt-01-ja-booster_box.nt-01-ja-booster_case.op-09-blister-en.op-09-blister-en-blister_case.op-09-blister-fr.op-09-blister-fr-blister_case.op-10-blister-fr.op-10-blister-fr-blister_case.op-11-blister-fr.op-11-blister-fr-blister_case.op-12-blister-fr.op-12-blister-fr-blister_case.op-13-blister-en.op-13-blister-en-blister_case.op-13-blister-fr.op-13-blister-fr-blister_case.op-14-blister-fr.op-14-blister-fr-blister_case.op-15-blister-en.op-15-blister-en-blister_case.op-15-blister-fr.op-15-blister-fr-blister_case.op-16-blister-en.op-16-blister-en-blister_case.op-16-blister-fr.op-16-blister-fr-blister_case.op-17-blister-en.op-17-blister-en-blister_case.op-17-blister-fr.op-17-blister-fr-blister_case.op-18-blister-en.op-18-blister-en-blister_case.op-18-blister-fr.op-18-blister-fr-blister_case.pcc-00-en.pcc-00-ja.playmat-001-en.playmat-001-ja.playmat-arriving-en.playmat-arriving-ja.prb-01-blister-fr.prb-01-blister-fr-blister_case.prb-02-blister-en.prb-02-blister-en-blister_case.prb-02-blister-fr.prb-02-blister-fr-blister_case.st-01-en.st-01-en-starter_case.st-01-en-starter_display.st-01-ja.st-01-ja-starter_case.st-01-ja-starter_display.st-02-en.st-02-en-starter_case.st-02-en-starter_display.st-02-ja.st-02-ja-starter_case.st-02-ja-starter_display.st-03-en.st-03-en-starter_case.st-03-en-starter_display.st-03-ja.st-03-ja-starter_case.st-03-ja-starter_display".split("."), re = /* @__PURE__ */ new Set([
	"confirmed",
	"yes",
	"verified",
	"policy",
	"supported"
]), ie = /* @__PURE__ */ new Set([
	"no",
	"forwarder",
	"unsupported",
	"restricted"
]), b = (e) => re.has(e ?? "") ? !0 : !ie.has(e ?? "") && null, ae = {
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
}, oe = {
	"allocation.level.high": ["High", "גבוה"],
	"allocation.level.medium": ["Medium", "בינוני"],
	"allocation.level.low": ["Low", "נמוך"],
	"allocation.level.unknown": ["Not known", "לא ידוע"]
}, se = {
	"lang.en": ["English", "אנגלית"],
	"lang.ja": ["Japanese", "יפנית"],
	"lang.fr": ["French", "צרפתית"],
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
}, ce = {
	"kind.starter_case": ["Starter deck case", "קייס חפיסות התחלה"],
	"kind.double_case": ["Double pack case", "קייס חבילות כפולות"]
}, le = {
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
}, ue = {
	...se,
	...ce,
	...oe,
	...ae,
	...le
}, x = (e) => e.replace(/[&<>"]/g, (e) => ({
	"&": "&amp;",
	"<": "&lt;",
	">": "&gt;",
	"\"": "&quot;"
})[e]), S = class {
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
		return ue[e]?.[+!!this.he].replace(/\{(\w+)\}/g, (e, n) => String(t[n] ?? ""));
	}
	category(e) {
		if (!_(e)) return {
			icon: "📰",
			name: e.replaceAll("_", " ")
		};
		let [t, n, r] = h[e];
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
		return Number.isNaN(+t) ? x(e) : new Intl.DateTimeFormat(this.locale, {
			timeZone: "Asia/Jerusalem",
			day: "numeric",
			month: "long",
			year: "numeric"
		}).format(t);
	}
	moment(e) {
		let t = new Date(e);
		return Number.isNaN(+t) ? x(e) : new Intl.DateTimeFormat(this.locale, {
			timeZone: "Asia/Jerusalem",
			day: "numeric",
			month: "numeric",
			hour: "2-digit",
			minute: "2-digit"
		}).format(t);
	}
	country(e) {
		return !e || !/^[A-Z]{2}$/.test(e) ? null : `${String.fromCodePoint(...[...e].map((e) => 127397 + e.charCodeAt(0)))} ${new Intl.DisplayNames([this.locale], { type: "region" }).of(e) ?? e}`;
	}
	unit = (e) => e ? this.site(`kind.${e}`) ?? e.replaceAll("_", " ") : null;
	edition = (e) => this.site(`lang.${e}`) ?? e;
	state = (e) => this.site(`state.${e}`) ?? e.replaceAll("_", " ");
	list = (e) => new Intl.ListFormat(this.locale, { type: "conjunction" }).format(e);
}, C = "https://almogma.github.io/NT/", w = (e, t, n) => `${C}${n === "one-piece" ? "one-piece/" : ""}#/${e}?${new URLSearchParams(t)}`, T = {
	evidence: (e, t) => w("opportunities", {
		id: e,
		open: "evidence"
	}, t),
	product: (e, t) => w("products", { id: e }, t),
	shop: (e, t) => w("suppliers", { id: e }, t),
	shipping: (e, t) => w("suppliers", {
		id: e,
		tab: "shipping"
	}, t),
	reviews: (e, t) => w("suppliers", { report: e }, t),
	prices: (e, t) => w("prices", { product: e }, t),
	report: (e) => w("reports", { date: e }),
	health: `${C}#/agents`,
	app: (e, t, n) => `${C}tg/?${new URLSearchParams({
		list: t,
		lang: e.language,
		cur: e.currency,
		...n && { offer: n }
	})}`
}, E = (e) => e && /^https:\/\/[^\s"<>]+$/.test(e) ? e : null;
function D(e) {
	let t = 0xdeadbeef, n = 0x41c6ce57;
	for (let r = 0; r < e.length; r++) {
		let i = e.charCodeAt(r);
		t = Math.imul(t ^ i, 0x9e3779b1), n = Math.imul(n ^ i, 0x5f356495);
	}
	return t = Math.imul(t ^ t >>> 16, 0x85ebca6b) ^ Math.imul(n ^ n >>> 13, 0xc2b2ae35), n = Math.imul(n ^ n >>> 16, 0x85ebca6b) ^ Math.imul(t ^ t >>> 13, 0xc2b2ae35), (4294967296 * (2097151 & n) + (t >>> 0)).toString(36);
}
function O(e, t) {
	let n = [`${e}-${t}`, e].find((e) => ne.includes(e));
	return n ? `${C}bot/${n}.jpg` : null;
}
var k = (e) => `<b>${e}</b>`, A = (e) => e.filter(Boolean).join(" · "), de = {
	super_hot: "success",
	hot_deal: "success",
	good_price: "success",
	shipmycards_deal: "success"
}, j = (e, t) => e.keep(x(t));
function et(e, { product: t }) {
	return [k(e.keep(x(e.he && t.name_he || t.name))), A([
		t.code && e.keep(x(t.code)),
		e.unit(t.unit),
		e.edition(t.language)
	])];
}
function M(e, { price: t }) {
	if (t.premium === null || !t.reference) return null;
	let n = t.reference.kind === "estimate" ? "estimate" : "official", r = Math.round(t.premium);
	return e.t(`${r > 0 ? "above" : r < 0 ? "below" : "at"}.${n}`, { n: Math.abs(r) });
}
function tt(e, t, n, r = !1) {
	let { price: i } = t;
	if (i.minor === null || !i.currency) return [`💰 ${e.t("price.none")}`];
	let a = {
		minor: i.minor,
		currency: i.currency
	}, o = M(e, t), s = !r && i.previous_minor && i.previous_minor !== i.minor ? {
		minor: i.previous_minor,
		currency: i.currency
	} : null;
	return [
		`💰 ${e.price(a, i.ils)}${i.kind === "deposit" ? ` · ${e.t("price.deposit")}` : ""}`,
		s && `${i.minor < s.minor ? "📉" : "📈"} ${nt(e, e.money(s), e.money(a))}${i.change === null ? "" : ` (${e.keep(`${i.change > 0 ? "+" : "−"}${e.number(Math.abs(i.change), 1)}%`)})`}`,
		o && `🎯 ${o}`,
		n && i.reference ? `🏷 ${e.t(`reference.${i.reference.kind}`, { price: e.both(i.reference) })}` : null,
		n && i.landed_ils !== null ? `🧾 ${e.t("landed", { price: e.about(i.landed_ils) ?? e.money({
			minor: Math.round(i.landed_ils) * 100,
			currency: "ILS"
		}) })}${i.landed_unknown.length ? `, ${e.t("landed.without", { parts: e.list(i.landed_unknown.map((t) => e.site(`part.${t}`) ?? t)) })}` : ""}` : null
	];
}
var nt = (e, t, n) => `${t} ${e.he ? "←" : "→"} ${n}`;
function N(e, t) {
	if (!t) return [];
	let n = A([e.country(t.country), t.city && e.keep(x(t.city))]);
	return [
		`🏪 ${k(j(e, t.name))}${n ? ` · ${n}` : ""}`,
		A([t.credibility === null ? e.t("credibility.none") : `🛡 ${rn(t.credibility)} ${e.keep(`${t.credibility}/100`)}`, t.rating !== null && t.reviews ? e.t("reviews", {
			rating: e.number(t.rating, 1),
			n: e.number(t.reviews)
		}) : null]),
		t.ships_from?.length ? `📍 ${e.t("ships.from", { place: e.list(t.ships_from.map((t) => e.country(t) ?? e.keep(x(t)))) })}` : null
	];
}
var rt = {
	true: "✅",
	false: "❌",
	null: "❔"
}, it = (e) => rt[`${b(e)}`];
function P(e, t) {
	let n = e.about(t.cost_ils);
	return `🚚 ${[
		"israel",
		"usa",
		"shipmycards"
	].map((n) => `${e.t(`to.${n}`)} ${it(t[n])}`).join(" · ")}${n ? ` · ${e.t("shipping.cost", { price: n })}` : ""}`;
}
function at(e, { purchase: t }, n) {
	return [
		`📦 ${A([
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
function ot(e, t, n, r) {
	let i = [];
	for (let { id: a, value: o } of n) {
		let n = typeof o == "number" ? e.number(o, +(a === "good_reviews")) : o ? e.day(String(o)) : "", s = e.site(`opp.${t}.${a}`, { n });
		if (s && i.push(s), i.length === r) break;
	}
	return i;
}
var st = "\0";
function F(e, t) {
	return t.map((e) => e.filter((e) => !!e)).filter((e) => e.length).map((t) => t[0] === st ? `<blockquote expandable>${e.lines(t.slice(1))}</blockquote>` : e.lines(t)).join("\n\n");
}
var ct = {
	true: "ship.confirmed",
	false: "ship.no",
	null: "ship.unknown"
}, lt = /* @__PURE__ */ new Set([
	"israel",
	"usa",
	"shipmycards",
	"arizona"
]);
function ut(e, t, n) {
	let r = (t, r) => {
		if (lt.has(t)) return e.t(ct[`${b(r === null ? null : String(r))}`]);
		if (r === null || r === "") return e.t("none");
		if (typeof r == "object") return e.money(r);
		let i = String(r), [, a, o] = /^([A-Z]{3}) ([\d,]+(?:\.\d+)?)$/.exec(i) ?? [];
		return a ? e.money({
			minor: Math.round(Number(o.replaceAll(",", "")) * (a === "JPY" || a === "KRW" ? 1 : 100)),
			currency: a
		}) : t === "price" && n && /^\d+$/.test(i) ? e.money({
			minor: Number(i),
			currency: n
		}) : t === "state" ? e.state(i) : t === "tier" ? e.site(`opp.tier.${i}`) ?? x(i) : t === "deadline" ? e.day(i) : t === "credibility" ? e.keep(`${x(i)}/100`) : /^true$/i.test(i) ? e.t("ship.confirmed") : /^false$/i.test(i) ? e.t("ship.no") : e.keep(x(i.length > 120 ? `${i.slice(0, 120)}…` : i));
	};
	return t.map((t) => `${e.site(`field.${t.field}`) ?? x(t.field.replaceAll("_", " "))}: ${nt(e, r(t.field, t.before), k(r(t.field, t.after)))}`);
}
function dt(e, t, n, r = !1) {
	let i = n.detail === "full", { verification: a } = t, o = ot(e, "reason", a.why, i ? 6 : 3).map((e) => `✔️ ${e}`), s = ot(e, "limit", a.but, i ? 8 : 4).map((e) => `• ${e}`), c = a.sources.map(E).filter((e) => e !== null).slice(0, 4), l = A([`🕐 ${e.t("checked", { when: e.moment(a.verified_at) })}`, a.score !== null && e.t("score", { n: a.score })]);
	if (n.detail === "short") return [
		et(e, t),
		tt(e, t, !1, r).slice(0, 3),
		[
			N(e, t.supplier)[0] ?? null,
			N(e, t.supplier)[1] ?? null,
			P(e, t.shipping)
		],
		[l]
	];
	let u = [
		...i ? [] : tt(e, t, !0).slice(3),
		...i ? [] : at(e, t, !0).slice(3),
		s.length ? k(e.t("watch")) : null,
		...s,
		c.length ? `${e.t("sources")}: ${c.map((e, t) => `<a href="${x(e)}">${t + 1}. ${x(new URL(e).hostname.replace(/^www\./, ""))}</a>`).join(", ")}` : null
	];
	return [
		et(e, t),
		tt(e, t, i, r),
		[...N(e, t.supplier), P(e, t.shipping)],
		at(e, t, i),
		o.length ? [k(e.t("why")), ...o] : [],
		u.some(Boolean) ? [st, ...u] : [],
		[l]
	];
}
function en(e, t, n) {
	let r = t.supplier?.id, i = (t, n, r, i) => e.t(r?.has(i) ? n : t);
	return [[{
		text: i("button.save", "button.saved", n?.saved, t.id),
		callback_data: `sv:${D(t.id)}`
	}, {
		text: i("button.follow", "button.followed", n?.followed, t.product.id),
		callback_data: `fo:${t.product.id}`
	}], r ? [{
		text: i("button.mute", "button.muted", n?.muted, r),
		callback_data: `mu:${r}`
	}] : []];
}
function tn(e, t, n, r = "") {
	let i = de[r] ?? "primary";
	if (n.example) return [[{
		text: e.t("button.compare"),
		url: T.prices(t.product.id, t.game)
	}, {
		text: e.t("button.product"),
		url: T.product(t.product.id, t.game)
	}]];
	let a = E(t.url), o = t.supplier;
	return [
		a ? [{
			text: e.t("button.buy"),
			url: a,
			style: i
		}] : [],
		[{
			text: e.t("button.evidence"),
			url: T.evidence(t.id, t.game)
		}, {
			text: e.t("button.compare"),
			url: T.prices(t.product.id, t.game)
		}],
		o?.id ? [
			{
				text: e.t("button.shop"),
				url: T.shop(o.id, t.game)
			},
			{
				text: e.t("button.reviews"),
				url: T.reviews(o.id, t.game)
			},
			{
				text: e.t("button.shipping"),
				url: T.shipping(o.id, t.game)
			}
		] : [],
		...en(e, t, n.marks)
	];
}
var I = (e, t) => [...e, ...t.under ?? []].filter((e) => e.length);
function nn(e, t, n = {}) {
	let r = new S(t, n.rates);
	return {
		text: F(r, [
			[`${{
				super_hot: "🔥",
				hot: "⚡",
				hot_forwarding: "📮",
				needs_verification: "🔎"
			}[e.tier] ?? "🃏"} ${k(r.site(`opp.tier.${e.tier}`) ?? e.tier)}`, e.game === "one-piece" ? "🏴‍☠️ One Piece" : null],
			an(r, e),
			...dt(r, e, t)
		]),
		photo: t.images ? O(e.product.id, e.product.unit) : null,
		buttons: I(tn(r, e, n), n)
	};
}
function L(e, t, n = {}, r = !1) {
	let i = new S(t, n.rates), { icon: a, name: o } = i.category(e.category === "sealed_case" && e.card ? "trusted_offer" : te(e).includes("news") ? "news" : e.category), { card: s, supplier: c } = e, l = [
		e.tags?.includes("test") && `🧪 <i>${i.t("test")}</i>`,
		n.example && `🧪 <i>${i.t("example")}</i>`,
		r ? `⛔ ${k(i.t("ended"))}` : null,
		`${a} ${k(o)}`,
		s?.game === "one-piece" && e.category !== "one_piece" ? "🏴‍☠️ One Piece" : null
	].filter((e) => !!e), u = (e.also ?? []).slice(0, 5).map(({ title: e, url: t }) => {
		let n = E(t), r = x(i.pick(e));
		return `• ${n ? `<a href="${x(n)}">${r}</a>` : r}`;
	});
	u.length && u.unshift(k(i.t("also")));
	let d = e.changes?.length ? [k(i.t("changed")), ...ut(i, e.changes, s?.price.currency ?? null)] : [];
	if (s) return {
		text: F(i, [
			l,
			r || n.example ? [] : an(i, s),
			d,
			...dt(i, s, t, e.changes?.some((e) => e.field === "price")),
			u
		]),
		photo: t.images ? O(s.product.id, s.product.unit) : null,
		buttons: I(tn(i, s, n, e.category), n)
	};
	let f = c ? [...N(i, c), P(i, c)] : [], p = E(e.url), m = [];
	return n.example || (p && m.push([{
		text: i.t(p.startsWith("https://almogma.github.io/NT/") ? "button.site" : "button.source"),
		url: p,
		style: e.category === "risk" ? "danger" : "primary"
	}]), e.category === "health" && m.push([{
		text: i.t("button.health"),
		url: T.health
	}]), c && (m.push([
		{
			text: i.t("button.shop"),
			url: T.shop(c.id)
		},
		{
			text: i.t("button.reviews"),
			url: T.reviews(c.id)
		},
		{
			text: i.t("button.shipping"),
			url: T.shipping(c.id)
		}
	]), m.push([{
		text: i.t(n.marks?.muted.has(c.id) ? "button.muted" : "button.mute"),
		callback_data: `mu:${c.id}`
	}]))), {
		text: F(i, [
			l,
			[k(x(i.pick(e.title)))],
			d,
			f,
			u,
			[`🕐 ${i.moment(e.at)}`]
		]),
		photo: null,
		buttons: I(m, n)
	};
}
var rn = (e) => "▰".repeat(Math.round(e / 10)) + "▱".repeat(10 - Math.round(e / 10));
function an(e, t) {
	let n = t.supplier?.credibility ?? null;
	return s(t) ? [] : [`⚠️ ${k(e.t(n === null ? "warn.unscored" : n < 70 ? "warn.low" : "warn.open"))}`];
}
function on(e, t, n, r) {
	let i = new S(t, n.rates), { price: a, product: o, supplier: s, purchase: c } = e, l = a.minor !== null && a.currency ? {
		minor: a.minor,
		currency: a.currency
	} : null, u = s?.credibility ?? null;
	return {
		text: F(i, [
			[r],
			an(i, e),
			[`${k(A([
				o.code && i.keep(x(o.code)),
				i.unit(o.unit),
				i.edition(o.language)
			]) || i.keep(x(o.name)))}`],
			[l ? `💰 ${i.price(l, a.ils)}${a.kind === "deposit" ? ` · ${i.t("price.deposit")}` : ""}` : `💰 ${i.t("price.none")}`, l && M(i, e) && `🎯 ${M(i, e)}`],
			s ? [`🏪 ${k(j(i, s.name))}${s.country ? ` · ${i.country(s.country) ?? ""}` : ""}`, u === null ? null : `🛡 ${rn(u)} ${i.keep(`${u}/100`)}`] : [],
			[
				P(i, e.shipping),
				`📦 ${i.state(c.state)}`,
				c.deadline ? `⏰ ${i.t("deadline", { date: i.day(c.deadline) })}` : null
			],
			[`🕐 ${i.t("checked", { when: i.moment(e.verification.verified_at) })}`]
		]),
		photo: t.images ? O(o.id, o.unit) : null,
		buttons: I([], n)
	};
}
function sn(e, t, n = {}) {
	let r = new S(t, n.rates), i = e.toSorted((e, t) => e.priority - t.priority).slice(0, 10), a = i.map((e, t) => {
		let { icon: n } = r.category(e.category);
		return e.card ? `${t + 1}. ${n} ${R(r, e.card)}` : `${t + 1}. ${n} ${x(r.pick(e.title))}`;
	}), o = i.flatMap((e, t) => e.card ? [{
		text: `${t + 1}`,
		callback_data: `c:${D(e.card.id)}`
	}] : E(e.url) ? [{
		text: `${t + 1} 🔗`,
		url: E(e.url)
	}] : []);
	return {
		text: F(r, [[`📬 ${k(r.t("many", { n: e.length }))}`], ...a.map((e) => [e])]),
		photo: null,
		buttons: I(z(o, 5), n)
	};
}
function R(e, t) {
	let { price: n, product: r, supplier: i } = t, a = A([
		r.code && e.keep(x(r.code)),
		e.unit(r.unit),
		e.edition(r.language)
	]) || e.keep(x(r.name)), o = n.minor !== null && n.currency ? k(e.both({
		minor: n.minor,
		currency: n.currency
	}, n.ils)) : e.t("price.none"), s = i ? `${j(e, i.name)}${i.credibility === null ? "" : ` (${i.credibility}/100)`}` : null;
	return `${k(a)}
${e.he ? "‏" : ""}${A([o, M(e, t)])}
${e.he ? "‏" : ""}${A([s, e.state(t.purchase.state)])}`;
}
var z = (e, t) => Array.from({ length: Math.ceil(e.length / t) }, (n, r) => e.slice(r * t, (r + 1) * t)), B = {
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
}, cn = {
	do_not_pay: ["Do not pay", "לא לשלם"],
	ask_first: ["Ask first, pay nothing yet", "קודם לשאול, עוד לא לשלם"],
	reasonable: ["Looks reasonable. Order only on the shop's own site", "נראה סביר. להזמין רק באתר של החנות עצמה"]
}, ln = {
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
}, un = {
	product: ["which product exactly", "איזה מוצר בדיוק"],
	unit: ["pack, box or case", "חבילה, בוקס או קייס"],
	language: ["English or Japanese", "אנגלית או יפנית"],
	price: ["one clear price with its currency", "מחיר אחד ברור עם מטבע"],
	shop: ["a link to the site of a shop we know", "קישור לאתר של חנות שאנחנו מכירים"],
	payment: ["payment with buyer protection", "תשלום עם הגנת קונה"],
	refund: ["a written refund if the allocation is cut", "התחייבות בכתב להחזר אם ההקצאה תקוצץ"],
	shipping: ["where it ships to and the cost", "לאן שולחים וכמה זה עולה"]
}, dn = 4e3, er = -40, tr = /* @__PURE__ */ new Map(), V = (e) => `(?<![a-z])(?:${e})(?![a-z])`;
function nr(e, t) {
	let n = tr.get(e);
	return n || tr.set(e, n = new RegExp(e, "iu")), n.exec(t);
}
var H = (e, t) => nr(e, t) !== null, rr = [
	"friends_and_family",
	"crypto",
	"gift_card"
], ir = {
	friends_and_family: V("friends? ?(?:and|&|n|\\+|/) ?family|f ?& ?f|paypal (?:ff|friends)|חברים ומשפחה|חברים ובני משפחה"),
	crypto: V("crypto|cryptocurrency|bitcoin|btc|usdt|ethereum") + "|ביטקוין|קריפטו",
	gift_card: V("gift ?cards?|steam cards?") + "|גיפט ?קארד|כרטיסי? מתנה",
	bank_transfer: V("bank transfer|wire transfer|western union|zelle|cash ?app|venmo|wise|revolut|virement|überweisung|bonifico") + "|銀行振込|匯款|העברה בנקאית",
	short_link: "(?<![a-z.])(?:bit\\.ly|tinyurl\\.com|t\\.ly|cutt\\.ly|is\\.gd|rb\\.gy)/",
	pressure: V("last (?:one|few|chance)|only \\d{1,3} left|hurry|act (?:fast|now)|today only") + "|אחרונים במלאי|רק היום|מהרו",
	private_chat: V("whats ?app|telegram|wechat|dm me|pm me|dm to order|pm to order") + "|וואטסאפ|ווטסאפ|בפרטי"
}, ar = V("goods ?(?:and|&) ?services|g ?& ?s|credit cards?|visa|mastercard") + "|כרטיס אשראי", or = V("refund(?:s|ed|able)?|money back|erstattung|remboursement|reembolso") + "|返金|退款|החזר", sr = V("ships?|shipping|delivery|versand|livraison|envío") + "|送料|運費|משלוח";
function cr(e, t, n = /* @__PURE__ */ new Date()) {
	let r = e.slice(0, dn).normalize("NFKC").replace(/[\u2010-\u2015]/g, "-").replace(/[^\S\n]+/g, " "), i = r.toLowerCase(), a = {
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
	}, o = [...new Set([...i.matchAll(new RegExp(B.codes, "giu"))].map((e) => `${e[1]}-${e[2]}`.toUpperCase()))];
	if (!(H(B.game, i) || o.some((e) => e.startsWith(`${B.own_code}-`))) || H(B.other_games, i)) return a;
	a.about = !0;
	let s = Object.entries(B.language).filter(([, e]) => H(e, i)).map(([e]) => e);
	a.language = s.length === 1 ? s[0] : null, Object.assign(a, ni(i)), a.product = ri(i, o, a.language, t.products), a.price = ui(r), a.deadline = ia(i, n), Object.assign(a, ii(i, t.shops));
	let c = (e, t) => void (t && a.warnings.push(e));
	for (let [e, t] of Object.entries(ir)) c(e, H(t, i));
	for (let [e, t] of B.suspicious) c(e, H(t, i));
	c("deposit", H(B.price_kinds.deposit, i)), c("interest_only", H(B.price_kinds.interest, i));
	let l = {
		product: a.product !== null || o.length === 1,
		unit: a.unit !== null,
		language: a.language !== null,
		price: a.price !== null,
		shop: a.shop !== null,
		payment: H(ar, i),
		refund: H(or, i),
		shipping: H(sr, i)
	};
	return a.missing = Object.keys(un).filter((e) => !l[e]), a.verdict = ur(a), a;
}
function lr(e, t) {
	if (t === null || t > er || e.warnings.includes("price_low")) return e;
	let n = {
		...e,
		warnings: [...e.warnings, "price_low"]
	};
	return {
		...n,
		verdict: ur(n)
	};
}
function ur(e) {
	return rr.some((t) => e.warnings.includes(t)) || !e.shop && e.warnings.includes("bank_transfer") ? "do_not_pay" : e.missing.some((e) => ![
		"payment",
		"refund",
		"shipping"
	].includes(e)) || e.warnings.length ? "ask_first" : "reasonable";
}
var dr = "(\\d{1,3}) ?[x×]? ?(?:sealed |booster |starter )*", ei = "(?:box(?:es)?|displays?|בוקסים|盒)", ti = "(?:cases?|cartons?|קייסים|箱)";
function ni(e) {
	let { levels: t } = B, n = H(t.case, e), r = e.replace(RegExp(`${dr}${ei}`, "giu"), " ").replace(/box(?:es)? (?=case|carton)/g, " "), i = H(t.box, n ? r : e);
	if (n && i || H(B.mixed_levels, e)) return {
		unit: null,
		quantity: null
	};
	let a = B.kinds.find(([, t]) => H(t, e))?.[0], o = a === "starter_deck" ? [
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
	let s = n ? 0 : i ? 1 : H(t.single, e) ? 2 : null;
	if (s === null) return {
		unit: null,
		quantity: null
	};
	let c = s < 2 ? nr(dr + (s ? ei : ti), e) : null;
	return {
		unit: o[s],
		quantity: c ? Number(c[1]) : null
	};
}
function ri(e, t, n, r) {
	let i = r.filter((e) => e.code && t.includes(e.code.toUpperCase()));
	if (!t.length) {
		let t = (e, t) => e.replace(RegExp(`-${t}$`), ""), n = B.names.filter(([, t]) => H(t, e)).map(([e]) => e), a = n.length > 1 ? n.filter((e) => e !== B.game_name) : n;
		a.length === 1 && (i = r.filter((e) => t(e.id, e.language) === a[0]));
	}
	return new Set(i.map((e) => e.code ?? e.id)).size > 1 ? null : (n && (i = i.filter((e) => e.language === n)), i.length === 1 ? i[0].id : null);
}
function ii(e, t) {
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
var ai = {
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
}, oi = /* @__PURE__ */ new Set(["JPY", "KRW"]), si = `${Object.keys(ai).toSorted((e, t) => t.length - e.length).map((e) => e.replace("$", "\\$")).join("|")}|USD|EUR|GBP|ILS|NIS|JPY|SGD|HKD|TWD|CAD|AUD|MYR|THB|KRW|PHP|IDR|CHF|PLN|RON|SEK`, ci = "\\d{1,3}(?:[,.]\\d{3}){1,2}(?:[.,]\\d{2})?(?!\\d)|\\d{1,8}(?:[.,]\\d{1,2})?(?!\\d)", li = RegExp(`(?<![A-Za-z])(${si}) ?(${ci})|(?<![\\d.,-])(${ci}) ?(${si})(?![A-Za-z])`, "gi");
function ui(e) {
	let t = /* @__PURE__ */ new Map();
	for (let [, n, r, i, a] of e.matchAll(li)) {
		let e = (n ?? a).toUpperCase(), o = ai[e] ?? (e === "NIS" ? "ILS" : e), s = di(r ?? i, o);
		s && t.set(`${s} ${o}`, {
			minor: s,
			currency: o
		});
	}
	return t.size === 1 ? [...t.values()][0] : null;
}
function di(e, t) {
	let [, n, r] = /^(.*?)(?:[.,](\d{1,2}))?$/.exec(e), i = Number(n.replace(/[.,]/g, ""));
	return oi.has(t) ? i : i * 100 + Number((r ?? "").padEnd(2, "0"));
}
var ea = [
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
], ta = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]{0,6}", na = `(20\\d\\d)[-/.年](\\d{1,2})[-/.月](\\d{1,2})|(\\d{1,2})(?:st|nd|rd|th)? (${ta})(?:,? (20\\d\\d))?|(${ta}) (\\d{1,2})(?!\\d)(?:st|nd|rd|th)?(?:,? (20\\d\\d))?`, ra = [RegExp(`(?:(?<![a-z])(?:deadline|clos(?:es?|ing)|ends?|until|before|by)(?![a-z])|締切|〆切|截止|עד)[^\\n\\d]{0,25}?(?:${na})`, "i"), RegExp(`(?:${na})[^\\n\\d]{0,8}?(?:締切|〆切|まで|截止)`, "i")];
function ia(e, t) {
	let n = t.toISOString().slice(0, 10);
	for (let t of ra) {
		let r = t.exec(e);
		if (!r) continue;
		let i = r[5] ?? r[7], a = i ? ea.indexOf(i.slice(0, 3)) + 1 : Number(r[2]), o = Number(r[3] ?? r[4] ?? r[8]), s = r[1] ?? r[6] ?? r[9], c = (e) => new Date(Date.UTC(e, a - 1, o)).toISOString().slice(0, 10);
		if (a < 1 || a > 12 || new Date(Date.UTC(2028, a - 1, o)).getUTCDate() !== o) continue;
		let l = c(Number(s ?? n.slice(0, 4)));
		return !s && l < n ? c(Number(n.slice(0, 4)) + 1) : l;
	}
	return null;
}
// telegram/settings.ts
var aa = ["he", "en"], oa = [
	"ILS",
	"USD",
	"EUR",
	"JPY"
], sa = [
	"short",
	"normal",
	"full"
], ca = [
	"instant",
	"hourly",
	"daily"
], la = [
	"any",
	"reach",
	"direct"
], ua = {
	language: "he",
	currency: "ILS",
	detail: "normal",
	images: !0,
	categories: g.filter((e) => y.deals.includes(e)),
	frequency: "instant",
	quiet: null,
	urgent: !1,
	minScore: null,
	maxPremium: null,
	destinations: "any",
	digest: null
};
function da(e) {
	let t = new Set(e.categories);
	return Object.keys(y).find((e) => y[e].length === t.size && y[e].every((e) => t.has(e))) ?? null;
}
var eo = 1, to = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_", no = 24, ro = (e) => e === null ? 0 : e + 1, io = (e) => e === 0 ? null : e - 1;
function ao(e) {
	let t = [], n = (e, n) => {
		for (let r = n - 1; r >= 0; r--) t.push(e >> r & 1);
	};
	n(eo, 4), n(aa.indexOf(e.language), 2), n(oa.indexOf(e.currency), 3), n(sa.indexOf(e.detail), 2), n(Number(e.images), 1), n(ca.indexOf(e.frequency), 2), n(ro(e.quiet ? e.quiet.from : null), 5), n(e.quiet?.to ?? 0, 5), n(Number(e.urgent), 1), n(ro(e.minScore), 7), n(ro(e.maxPremium), 9), n(la.indexOf(e.destinations), 2), n(ro(e.digest), 5);
	for (let t of g) n(Number(e.categories.includes(t)), 1);
	for (; t.length % 6;) t.push(0);
	let r = "";
	for (let e = 0; e < t.length; e += 6) r += to[parseInt(t.slice(e, e + 6).join(""), 2)];
	return r;
}
function oo(e) {
	if (!/^[\w-]{8,40}$/.test(e)) return null;
	let t = [...e].map((e) => to.indexOf(e).toString(2).padStart(6, "0")).join(""), n = 0, r = (e) => parseInt(t.slice(n, n += e).padEnd(e, "0") || "0", 2);
	if (r(4) !== eo) return null;
	let i = aa[r(2)], a = oa[r(3)], o = sa[r(2)], s = r(1) === 1, c = ca[r(2)], l = io(r(5)), u = r(5), d = r(1) === 1, f = io(r(7)), p = io(r(9)), m = la[r(2)], h = io(r(5)), _ = g.filter(() => r(1) === 1);
	return !i || !a || !o || !c || !m || (l ?? 0) >= no || u >= no || (h ?? 0) >= no || (f ?? 0) > 100 ? null : {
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
		categories: _
	};
}
function so(e) {
	let t = {
		...ua,
		...e && typeof e == "object" ? e : {}
	};
	return {
		...t,
		categories: t.categories.filter(_)
	};
}
function co(e, t, n, r, i = !1) {
	let a = (e) => ({
		send: "no",
		because: e
	}), { card: s } = e, c = s?.supplier?.id ?? e.supplier?.id;
	if (c && n.muted.has(c) && e.category !== "risk") return a("muted");
	if (!o(e) && e.category !== "risk") return a("credibility");
	if (!(s && (n.followed.has(s.product.id) || n.saved.has(s.id)))) {
		if (!te(e).some((e) => _(e) && t.categories.includes(e))) return a("category");
		if (s && v.has(e.category)) {
			if (t.minScore !== null && (s.verification.score ?? -1) < t.minScore) return a("score");
			if (t.maxPremium !== null && (s.price.premium ?? 1e400) > t.maxPremium) return a("premium");
			let e = b(s.shipping.israel) === !0;
			if (t.destinations === "direct" && !e || t.destinations === "reach" && !e && b(s.shipping.shipmycards) !== !0) return a("destination");
		}
	}
	let l = e.critical === !0;
	return t.quiet && lo(t.quiet, U(r)) && !(t.urgent && l) ? {
		send: "later",
		at: ts(r, t.quiet.to)
	} : l || i || t.frequency === "instant" ? { send: "now" } : {
		send: "later",
		at: t.frequency === "hourly" ? ts(r, (U(r) + 1) % no) : ts(r, t.digest ?? 8)
	};
}
var lo = ({ from: e, to: t }, n) => e <= t ? e <= n && n < t : n >= e || n < t, uo = new Intl.DateTimeFormat("en-CA", {
	timeZone: "Asia/Jerusalem",
	year: "numeric",
	month: "2-digit",
	day: "2-digit",
	hour: "2-digit",
	hourCycle: "h23"
}), es = (e, t) => uo.formatToParts(e).find((e) => e.type === t).value, U = (e) => Number(es(e, "hour")), W = (e) => `${es(e, "year")}-${es(e, "month")}-${es(e, "day")}`;
function ts(e, t) {
	let n = Math.floor(e / 36e5) * 36e5;
	do
		n += 36e5;
	while (U(n) !== t && n - e < 936e5);
	return n;
}
// telegram/screens.ts
var ns = {
	"menu.title": ["TCG MA · Naruto", "TCG MA · נארוטו"],
	"menu.lead": ["Offers, shops and news from the app, checked around the clock.", "הצעות, חנויות וחדשות מהאפליקציה, בבדיקה לאורך כל היממה."],
	"menu.updated": ["Data from {when}", "הנתונים מ-{when}"],
	hot: ["🔥 Hot", "🔥 חמות"],
	latest: ["🆕 Latest", "🆕 אחרונות"],
	english: ["🇬🇧 English", "🇬🇧 אנגלית"],
	japanese: ["🇯🇵 Japanese", "🇯🇵 יפנית"],
	cases: ["📦 Cases", "📦 קייסים"],
	onepiece: ["🏴‍☠️ One Piece blisters", "🏴‍☠️ וואן פיס, בליסטרים"],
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
	"key.refused": ["🔑 GitHub refuses the key that starts the checks every five minutes. It may have ended. The regular checks go on. To bring the quick ones back, make a new key in GitHub and save it in Cloudflare as the secret GITHUB_TOKEN.", "🔑 GitHub דוחה את המפתח שמפעיל את הבדיקות כל 5 דקות. ייתכן שפג תוקפו. הבדיקות הרגילות ממשיכות. כדי להחזיר את המהירות, צרו מפתח חדש ב-GitHub ושמרו אותו ב-Cloudflare כסוד בשם GITHUB_TOKEN."],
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
	paired: ["Connected. Only this chat can use the bot.", "מחובר. רק הצ'אט הזה יכול להשתמש בבוט."],
	private: ["This is a private bot.", "זה בוט פרטי."],
	"post.title": ["The post you sent", "הפוסט ששלחת"],
	"post.other": ["I found nothing about the Naruto game in this text. Forward a sale post, or open the menu.", "לא מצאתי בטקסט משהו על המשחק של נארוטו. אפשר להעביר לכאן פוסט מכירה, או לפתוח את התפריט."],
	"post.empty": ["I read text only. Copy the words of the post and send them here.", "אני קורא רק טקסט. אפשר להעתיק את מילות הפוסט ולשלוח לכאן."],
	"post.risks": ["Warning signs", "סימני אזהרה"],
	"post.missing": ["Missing from the post", "חסר בפוסט"],
	"post.shop": ["Links to the site of {name}", "מקשר לאתר של {name}"],
	"post.named": ["Mentions {name}, which proves nothing", "מזכיר את {name}, וזה לא מוכיח כלום"],
	"post.kept": ["Fixed rules read the text. It was not saved.", "הטקסט נקרא לפי כללים קבועים ולא נשמר."],
	unknown: ["I don't know this command.", "אני לא מכיר את הפקודה הזאת."],
	"toast.saved": ["Saved", "נשמר"],
	"toast.unsaved": ["Removed from the list", "הוסר מהרשימה"],
	"toast.followed": ["You will hear every change of this product", "כל שינוי במוצר יגיע לכאן"],
	"toast.unfollowed": ["No longer followed", "המעקב הופסק"],
	"toast.muted": ["This shop was muted", "החנות הושתקה"],
	"toast.unmuted": ["This shop is heard again", "החנות כבר לא מושתקת"]
}, G = (e, t, n = {}) => ns[t][+(e.language === "he")].replace(/\{(\w+)\}/g, (e, t) => String(n[t] ?? "")), K = (e) => new S(e.settings, e.data.rates), rs = (e, t, n) => ({
	text: G(e.settings, t),
	callback_data: n
}), q = (e) => [{
	text: K(e).t("button.menu"),
	callback_data: "m"
}], J = (e, t) => ({
	text: e,
	photo: null,
	buttons: t.filter((e) => e.length)
}), is = [
	"hot",
	"latest",
	"english",
	"japanese",
	"israel",
	"usa",
	"shipmycards",
	"cases",
	"onepiece",
	"prices",
	"drops",
	"restocks",
	"suppliers",
	"releases",
	"watchlist",
	"status",
	"daily",
	"settings",
	"help"
];
function as(e) {
	let t = K(e);
	return J(F(t, [
		[`🍥 ${k(G(e.settings, "menu.title"))}`],
		[G(e.settings, "menu.lead")],
		e.data.generated_at ? [`🕐 ${G(e.settings, "menu.updated", { when: t.moment(e.data.generated_at) })}`] : []
	]), [
		...[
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
		].map((t) => t.map((t) => rs(e, t, `l:${t}:0`))),
		[{
			text: t.t("button.app"),
			web_app: { url: T.app(e.settings, "cases") },
			style: "primary"
		}],
		[{
			text: G(e.settings, "site"),
			url: C
		}]
	]);
}
function os(e) {
	return J(F(K(e), [
		[k(G(e.settings, "help"))],
		is.map((t) => `/${t} · ${G(e.settings, t).replace(/^\S+ /, "")}`),
		[G(e.settings, "help.text")]
	]), [q(e)]);
}
var ss = (e, t) => t.map((t) => e.data.cards.find((e) => e.id === t)).filter((e) => e !== void 0), cs = (e, t) => ss(e, [...new Set(e.recent.filter((e) => t.includes(e.category) && e.card).map((e) => e.card.id))]);
function ls(e, t) {
	let n = e.data.cards.filter((t) => i(t.supplier) || e.marks.saved.has(t.id));
	if (t === "onepiece") return n.filter((e) => e.active && p(e)).toSorted(d);
	let r = n.filter((e) => e.active && f(e));
	switch (t) {
		case "hot": return r.filter((e) => u.has(e.tier)).toSorted(d);
		case "latest": return r.filter((e) => e.verification.found_at).toSorted((e, t) => Date.parse(t.verification.found_at) - Date.parse(e.verification.found_at)).slice(0, 30);
		case "english": return r.filter((e) => e.product.language === "en").toSorted(d);
		case "japanese": return r.filter((e) => e.product.language === "ja").toSorted(d);
		case "cases": return r.filter((e) => m(e) && c.has(e.purchase.state)).toSorted(d);
		case "drops": return r.filter((e) => (e.price.change ?? 0) < 0).toSorted((e, t) => Number(s(t)) - Number(s(e)) || e.price.change - t.price.change);
		case "restocks": return cs(e, ["restock"]).filter((e) => c.has(e.purchase.state));
		case "watchlist": return n.filter((t) => e.marks.saved.has(t.id)).toSorted(d);
		default: return null;
	}
}
function us(e, t, n, r, i) {
	let a = K(e);
	return [...n > 0 ? [{
		text: a.t("button.previous"),
		callback_data: `${t}:${n - 1}`
	}] : [], ...(n + 1) * i < r ? [{
		text: a.t("button.next"),
		callback_data: `${t}:${n + 1}`
	}] : []];
}
function ds(e, t, n) {
	let r = K(e), a = ls(e, t) ?? [], o = [k(G(e.settings, t))];
	if (!a.length) {
		if (o.push(G(e.settings, t === "hot" ? "empty.hot" : t === "watchlist" ? "empty.watchlist" : "empty")), t === "hot" && (a = e.data.cards.filter((e) => e.active && e.tier === "interesting" && f(e) && i(e.supplier)).toSorted(d).slice(0, 3)), !a.length) return J(F(r, [o, ...t === "watchlist" ? tc(e) : []]), [[{
			text: r.t("button.app"),
			web_app: { url: T.app(e.settings, "cases") }
		}], q(e)]);
		o.push(k(G(e.settings, "empty.hot.near")));
	}
	let c = Math.min(n, a.length - 1), l = a[c];
	o[0] += ` · ${G(e.settings, "at", {
		i: c + 1,
		n: a.length
	})}`;
	let u = (n, r) => ({
		text: G(e.settings, r),
		callback_data: `l:${t}:${n}`
	}), p = c > 0 ? [u(c - 1, "previous")] : [], m = c + 1 < a.length ? [u(c + 1, "next")] : [], h = E(l.url), g = [
		r.he ? [...m, ...p] : [...p, ...m],
		[...h ? [{
			text: r.t("button.buy"),
			url: h,
			...s(l) && { style: "primary" }
		}] : [], {
			text: r.t("button.details"),
			callback_data: `c:${D(l.id)}:${t}:${c}`
		}],
		[{
			text: r.t("button.app"),
			web_app: { url: T.app(e.settings, ec.has(t) ? t : "all", D(l.id)) }
		}],
		q(e)
	], _ = on(l, e.settings, {
		rates: e.data.rates,
		under: g
	}, r.lines(o)), ee = t === "watchlist" ? tc(e) : [];
	return ee.some((e) => e.length) ? {
		..._,
		text: `${_.text}

${F(r, ee)}`
	} : _;
}
var ec = /* @__PURE__ */ new Set([
	"cases",
	"hot",
	"onepiece"
]);
function tc(e) {
	let t = K(e), n = e.data.products.filter((t) => e.marks.followed.has(t.id)).map((e) => `🔔 ${t.keep(x(A([e.code, e.name])))} · ${t.edition(e.language)}`), r = e.data.suppliers.filter((t) => e.marks.muted.has(t.id)).map((e) => `🔇 ${j(t, e.name)}`);
	return [n.length ? [k(G(e.settings, "following")), ...n] : [], r.length ? [k(G(e.settings, "muted")), ...r] : []];
}
function nc(e, t, n, r) {
	let i = e.data.cards.find((e) => D(e.id) === t), a = [...n ? [{
		text: K(e).t("button.back"),
		callback_data: `l:${n}:${r ?? 0}`
	}] : [], ...q(e)];
	return i ? nn(i, e.settings, {
		rates: e.data.rates,
		marks: e.marks,
		under: [a]
	}) : J(G(e.settings, "gone"), [a]);
}
function rc(e, t) {
	let n = K(e), r = e.data.cards.filter((e) => e.active && f(e) && i(e.supplier) && c.has(e.purchase.state) && e.price.minor !== null && e.price.kind !== "deposit"), a = /* @__PURE__ */ new Map();
	for (let e of r) {
		let t = `${e.product.id}|${e.product.unit ?? ""}`;
		a.set(t, [...a.get(t) ?? [], e]);
	}
	let o = (e) => A([
		e.product.code ?? e.product.name,
		n.unit(e.product.unit),
		n.edition(e.product.language)
	]), s = (e) => e.toSorted((e, t) => (e.price.ils ?? 1e400) - (t.price.ils ?? 1e400)), l = t ? [...a].find(([e]) => D(e) === t)?.[1] : void 0;
	if (!l) {
		let t = [...a].toSorted((e, t) => t[1].length - e[1].length).slice(0, 12);
		return J(F(n, [[k(G(e.settings, "prices"))], [G(e.settings, t.length ? "prices.pick" : "empty")]]), [...t.map(([e, t]) => [{
			text: `${o(t[0])} (${t.length})`,
			callback_data: `p:${D(e)}`
		}]), q(e)]);
	}
	let u = s(l).slice(0, 8), d = u.map((e, t) => {
		let r = e.supplier;
		return [
			`${t + 1}. ${k(n.both({
				minor: e.price.minor,
				currency: e.price.currency
			}, e.price.ils))}${M(n, e) ? ` · ${M(n, e)}` : ""}`,
			A([r && j(n, r.name), r && (r.credibility === null ? n.t("credibility.none") : n.t("credibility", { n: r.credibility }))]),
			P(n, {
				...e.shipping,
				cost_ils: null
			})
		];
	});
	return J(F(n, [[k(x(o(u[0]))), G(e.settings, "prices.lead")], ...d]), [
		...z(u.map((e, t) => ({
			text: `${t + 1}`,
			callback_data: `c:${D(e.id)}:prices:0`
		})), 4),
		[{
			text: n.t("button.compare"),
			url: T.prices(u[0].product.id)
		}],
		[{
			text: n.t("button.back"),
			callback_data: "l:prices:0"
		}, ...q(e)]
	]);
}
var Y = 8;
function ic(e, t, n) {
	let r = K(e), a = e.data.suppliers.filter((e) => i(e) && (t === "suppliers" || b(e[t]) === !0)).toSorted((e, t) => (t.credibility ?? -1) - (e.credibility ?? -1) || e.name.localeCompare(t.name)), o = Math.min(n, Math.max(0, Math.ceil(a.length / Y) - 1)), s = a.slice(o * Y, (o + 1) * Y), c = s.map((e, t) => `${o * Y + t + 1}. ${k(j(r, e.name))} ${A([r.country(e.country), e.credibility === null ? r.t("credibility.none") : r.t("credibility", { n: e.credibility })])}`);
	return J(F(r, [[k(G(e.settings, t)), a.length ? G(e.settings, "count", {
		from: o * Y + 1,
		to: o * Y + s.length,
		n: a.length
	}) : G(e.settings, "empty")], c]), [
		...z(s.map((e, n) => ({
			text: `${o * Y + n + 1}`,
			callback_data: `s:${e.id}:${t}:${o}`
		})), 4),
		us(e, `l:${t}`, o, a.length, Y),
		q(e)
	]);
}
function ac(e, t, n, r) {
	let i = K(e), a = [...n ? [{
		text: i.t("button.back"),
		callback_data: `l:${n}:${r ?? 0}`
	}] : [], ...q(e)], o = e.data.suppliers.find((e) => e.id === t);
	if (!o) return J(G(e.settings, "gone"), [a]);
	let s = e.data.cards.filter((e) => e.active && e.supplier?.id === t).toSorted(d).slice(0, 5), c = E(o.url);
	return J(F(i, [
		N(i, o),
		[P(i, o)],
		...s.map((e, t) => [`${t + 1}. ${R(i, e)}`])
	]), [
		s.map((e, t) => ({
			text: `${t + 1}`,
			callback_data: `c:${D(e.id)}`
		})),
		c ? [{
			text: i.t("button.buy"),
			url: c,
			style: "primary"
		}] : [],
		[
			{
				text: i.t("button.shop"),
				url: T.shop(t)
			},
			{
				text: i.t("button.reviews"),
				url: T.reviews(t)
			},
			{
				text: i.t("button.shipping"),
				url: T.shipping(t)
			}
		],
		[{
			text: i.t(e.marks.muted.has(t) ? "button.muted" : "button.mute"),
			callback_data: `mu:${t}`
		}],
		a
	]);
}
function oc(e, t) {
	let n = K(e).pick(t.title);
	if (e.data.releases.filter((t) => K(e).pick(t.title) === n).length < 2) return x(n);
	let r = /naruto-cardgame\.com\/(jp|en)\//.exec(t.url ?? "")?.[1];
	return x(n) + (r ? ` ${r === "jp" ? "🇯🇵" : "🇬🇧"}` : "");
}
function sc(e) {
	let t = K(e), n = W(e.now), r = e.data.releases.filter((e) => e.date >= n).toSorted((e, t) => e.date.localeCompare(t.date)).slice(0, 12);
	return J(F(t, [[k(G(e.settings, "releases"))], ...r.length ? r.map((n) => [`${k(t.day(n.date))}`, `${E(n.url) ? `<a href="${x(n.url)}">${oc(e, n)}</a>` : oc(e, n)}`]) : [[G(e.settings, "releases.none")]]]), [q(e)]);
}
function cc(e) {
	let t = K(e), n = e.health, r = n?.worker.status ?? null, i = n?.counts;
	return J(F(t, [
		[`${r === "ok" ? "🟢" : r === "late" ? "🟡" : r === "stopped" ? "🔴" : "⚪"} ${k(G(e.settings, r ? `status.${r}` : "status.unknown"))}`],
		[
			n?.worker.last_ok_at ? G(e.settings, "status.last", { when: t.moment(n.worker.last_ok_at) }) : null,
			n?.worker.next_at ? G(e.settings, "status.next", { when: t.moment(n.worker.next_at) }) : null,
			i ? G(e.settings, "status.watched", {
				stores: i.stores,
				products: i.products
			}) : null,
			i ? G(e.settings, "status.sources", {
				ok: i.sources_ok,
				failed: i.sources_failing
			}) : null,
			i ? G(e.settings, "status.verify", { n: i.pending_verification }) : null,
			n?.latency_minutes?.median ? G(e.settings, "status.latency", { n: Math.round(n.latency_minutes.median) }) : null
		],
		[G(e.settings, "status.delivery", { ...e.delivery })],
		n?.incidents?.length ? [k(G(e.settings, "status.incidents")), ...n.incidents.slice(0, 3).map((e) => `• ${t.moment(e.at)}: ${x(t.pick(e.what))}`)] : [],
		[`<i>${G(e.settings, "status.polling")}</i>`]
	]), [[{
		text: t.t("button.health"),
		url: T.health
	}], q(e)]);
}
var lc = /* @__PURE__ */ new Set([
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
]), uc = /* @__PURE__ */ new Set([
	"booster_box",
	"booster_case",
	"starter_display",
	"display"
]);
function dc(e, t) {
	let n = K(e), r = [...new Map(e.recent.filter((n) => o(n) && Date.parse(n.at) >= t && te(n).some((e) => lc.has(e)) && !e.marks.muted.has(n.card?.supplier?.id ?? n.supplier?.id ?? "") && !n.tags?.some((e) => e === "test" || e === "roundup")).toReversed().map((e) => [e.key, e])).values()].toSorted((e, t) => e.priority - t.priority || t.at.localeCompare(e.at)), a = (e) => b(e.shipping.israel) || b(e.shipping.shipmycards) ? 2 : b(e.shipping.israel) === !1 && b(e.shipping.shipmycards) !== null ? 0 : 1, l = (t, n) => e.data.cards.filter((n) => n.active && c.has(n.purchase.state) && t(n) && i(n.supplier) && n.price.minor !== null && n.price.kind !== "deposit" && a(n) > 0 && !e.marks.muted.has(n.supplier?.id ?? "")).toSorted((e, t) => Number(s(t)) - Number(s(e)) || (e.price.premium ?? 999) - (t.price.premium ?? 999) || a(t) - a(e) || (e.price.ils ?? 1e9) - (t.price.ils ?? 1e9)).slice(0, n), u = l((e) => f(e) && uc.has(e.product.unit ?? ""), 3), d = e.settings.categories.includes("one_piece") ? l(p, 2) : [], m = [...u, ...d], h = (e) => [`${m.indexOf(e) + 1}. ${R(n, e)}`, P(n, {
		...e.shipping,
		cost_ils: null
	})], g = e.data.cards.filter((t) => i(t.supplier) && (f(t) || p(t) && e.settings.categories.includes("one_piece"))), _ = (e) => g.filter((t) => e(t.active ? t.purchase.state : "sold_out")).length, ee = e.health?.worker.last_ok_at ?? e.data.generated_at, v = r.slice(0, 5), y = W(e.now), ne = e.data.cards.filter((t) => t.active && f(t) && i(t.supplier) && t.purchase.deadline && t.purchase.deadline >= y && t.purchase.deadline <= W(e.now + 2592e5)).toSorted((e, t) => e.purchase.deadline.localeCompare(t.purchase.deadline)).slice(0, 2);
	return {
		silent: !r.length,
		...J(F(n, [
			[`🧭 ${k(G(e.settings, "round.title"))} · ${n.moment(new Date(e.now).toISOString())}`],
			r.length ? [
				k(G(e.settings, "round.news")),
				...v.map((e) => `${n.category(e.category).icon} ${x(n.pick(e.title))}`),
				r.length > v.length ? G(e.settings, "round.more", { n: r.length - v.length }) : ""
			].filter(Boolean) : [G(e.settings, "round.quiet", { when: n.moment(ee) })],
			...u.length ? [] : [[G(e.settings, "round.none")]],
			...u.length ? [[k(G(e.settings, "round.now"))], ...u.map(h)] : [],
			...d.length ? [[k(G(e.settings, "onepiece"))], ...d.map(h)] : [],
			[`👀 ${G(e.settings, "round.watched", {
				open: _((e) => c.has(e)),
				soon: _((e) => !c.has(e) && e !== "sold_out"),
				out: _((e) => e === "sold_out")
			})}`],
			ne.map((t) => `⏰ ${n.day(t.purchase.deadline)}: ${G(e.settings, "digest.closes", {
				name: A([x(t.product.code ?? t.product.name), n.unit(t.product.unit)]),
				shop: j(n, t.supplier?.name ?? "")
			})}`)
		]), [
			m.map((e, t) => ({
				text: `${t + 1}`,
				callback_data: `c:${D(e.id)}`
			})),
			[{
				text: n.t("button.app"),
				web_app: { url: T.app(e.settings, "boxes") },
				style: "primary"
			}],
			q(e)
		]),
		photo: e.settings.images && u[0] ? O(u[0].product.id, u[0].product.unit) : null
	};
}
var el = 12096e5;
function tl(e, t = !1) {
	let n = K(e), r = e.recent.filter((e) => {
		let t = e.card?.supplier ?? e.supplier;
		return !t || i(t);
	}), a = /* @__PURE__ */ new Map();
	for (let e of new Map(r.map((e) => [`${e.category}|${e.key}`, e])).values()) _(e.category) && a.set(e.category, (a.get(e.category) ?? 0) + 1);
	let o = g.filter((e) => a.has(e)).map((e) => `${n.category(e).icon} ${n.category(e).name}: ${k(String(a.get(e)))}`), s = [...new Map(r.filter((e) => e.card?.active && e.category !== "needs_verification").map((e) => [e.card.id, e])).values()].toSorted((e, t) => e.priority - t.priority || d(e.card, t.card)).slice(0, 5), c = r.filter((e) => !e.card && [
		"official",
		"new_product",
		"risk",
		"shipping_update"
	].includes(e.category)).slice(0, 5), l = W(e.now), u = W(e.now + el), p = [...e.data.releases.filter((e) => e.date >= l && e.date <= u).map((t) => ({
		date: t.date,
		text: oc(e, t)
	})), ...e.data.cards.filter((e) => e.active && f(e) && i(e.supplier) && e.purchase.deadline && e.purchase.deadline >= l && e.purchase.deadline <= u).map((t) => ({
		date: t.purchase.deadline,
		text: G(e.settings, "digest.closes", {
			name: A([x(t.product.code ?? t.product.name), n.unit(t.product.unit)]),
			shop: j(n, t.supplier?.name ?? "")
		})
	}))].toSorted((e, t) => e.date.localeCompare(t.date)).slice(0, 6), m = e.health?.counts?.sources_failing;
	return J(F(n, [
		[t && `🧪 <i>${n.t("example")}</i>`, `📰 ${k(G(e.settings, "digest.title"))} · ${n.day(new Date(e.now).toISOString())}`].filter((e) => !!e),
		o.length ? o : [G(e.settings, "digest.quiet")],
		s.length ? [k(G(e.settings, "digest.best")), ...s.map((e, t) => `${t + 1}. ${R(n, e.card)}`)] : [],
		c.map((e) => `${n.category(e.category).icon} ${x(n.pick(e.title))}`),
		p.length ? [k(G(e.settings, "digest.dates")), ...p.map((e) => `📅 ${n.day(e.date)}: ${e.text}`)] : [],
		m ? [`⚠️ ${G(e.settings, "digest.failed", { n: m })}`] : []
	]), [
		t ? [] : s.map((e, t) => ({
			text: `${t + 1}`,
			callback_data: `c:${D(e.card.id)}`
		})),
		[{
			text: G(e.settings, "digest.report"),
			url: T.report(l)
		}],
		q(e)
	]);
}
var nl = (e) => `${String(e).padStart(2, "0")}:00`, rl = (e, t) => G(e, t ? "on" : "off"), il = [
	{
		id: "language",
		text: (e) => G(e, "set.language"),
		press: (e) => ({ language: e.language === "he" ? "en" : "he" })
	},
	{
		id: "currency",
		text: (e) => G(e, "set.currency", { x: e.currency }),
		press: (e) => ({ currency: X(oa, e.currency) })
	},
	{
		id: "detail",
		text: (e) => G(e, "set.detail", { x: G(e, `detail.${e.detail}`) }),
		press: (e) => ({ detail: X(sa, e.detail) })
	},
	{
		id: "images",
		text: (e) => G(e, "set.images", { x: rl(e, e.images) }),
		press: (e) => ({ images: !e.images })
	},
	{
		id: "frequency",
		text: (e) => G(e, "set.frequency", { x: G(e, `frequency.${e.frequency}`) }),
		press: (e) => ({ frequency: X(ca, e.frequency) })
	},
	{
		id: "digest",
		text: (e) => G(e, "set.digest", { x: e.digest === null ? G(e, "off") : nl(e.digest) }),
		press: (e) => ({ digest: X([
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
		text: (e) => G(e, "set.quiet", { x: e.quiet ? `⁦${nl(e.quiet.from)}–${nl(e.quiet.to)}⁩` : G(e, "off") }),
		press: (e) => ({ quiet: al[(al.findIndex((t) => t?.from === e.quiet?.from && t?.to === e.quiet?.to) + 1) % al.length] })
	},
	{
		id: "urgent",
		text: (e) => G(e, "set.urgent", { x: rl(e, e.urgent) }),
		press: (e) => ({ urgent: !e.urgent })
	},
	{
		id: "score",
		text: (e) => G(e, "set.score", { x: e.minScore ?? G(e, "any") }),
		press: (e) => ({ minScore: X([
			null,
			60,
			70,
			80,
			90
		], e.minScore) })
	},
	{
		id: "premium",
		text: (e) => G(e, "set.premium", { x: e.maxPremium === null ? G(e, "any") : G(e, "premium.max", { n: e.maxPremium }) }),
		press: (e) => ({ maxPremium: X([
			null,
			0,
			10,
			25,
			50
		], e.maxPremium) })
	},
	{
		id: "destinations",
		text: (e) => G(e, "set.destinations", { x: G(e, `destinations.${e.destinations}`) }),
		press: (e) => ({ destinations: X(la, e.destinations) })
	}
], al = [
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
function X(e, t) {
	return e[(e.indexOf(t) + 1) % e.length];
}
function ol(e, t, n = "") {
	if (t === "mode") return Object.hasOwn(y, n) ? {
		...e,
		categories: [...y[n]]
	} : null;
	if (t === "category") return _(n) ? {
		...e,
		categories: g.filter((t) => t === n !== e.categories.includes(t))
	} : null;
	let r = il.find((e) => e.id === t);
	return r ? {
		...e,
		...r.press(e)
	} : null;
}
var sl = (e, t) => {
	let n = da(t);
	return [
		`${G(t, "set.mode")}: ${k(G(t, n ? `mode.${n}` : "mode.own"))}`,
		...n ? [] : [t.categories.map((t) => e.category(t).name).join(", ") || G(t, "off")],
		...il.map((e) => e.text(t))
	];
};
function cl(e) {
	let t = e.settings, n = da(t);
	return J(F(K(e), [[`⚙️ ${k(G(t, "set.title"))}`, G(t, "set.lead")], [`${G(t, "set.mode")}: ${k(G(t, n ? `mode.${n}` : "mode.own"))}`]]), [
		Object.keys(y).map((e) => ({
			text: G(t, `mode.${e}`),
			callback_data: `st:mode:${e}`,
			...e === n && { style: "success" }
		})),
		[{
			text: G(t, "set.categories", { n: t.categories.length }),
			callback_data: "sc"
		}],
		...z(il.map((e) => ({
			text: e.text(t),
			callback_data: `st:${e.id}`
		})), 1),
		[{
			text: G(t, "set.site"),
			url: `${C}#/alerts?bot=${ao(t)}`
		}],
		q(e)
	]);
}
function ll(e) {
	let t = e.settings, n = K(e), r = g.map((e) => ({
		text: `${t.categories.includes(e) ? "✅" : "▫️"} ${h[e][t.language === "he" ? 2 : 1]}`,
		callback_data: `st:category:${e}`
	}));
	return J(F(n, [[k(G(t, "set.categories", { n: t.categories.length }))], [G(t, "set.lead")]]), [...z(r, 2), [{
		text: n.t("button.back"),
		callback_data: "l:settings:0"
	}, ...q(e)]]);
}
function ul(e) {
	return J(F(new S(e), [[k(G(e, "set.proposed"))], sl(new S(e), e)]), [[{
		text: G(e, "set.apply"),
		callback_data: `ap:${ao(e)}`,
		style: "success"
	}, {
		text: G(e, "set.cancel"),
		callback_data: "l:settings:0"
	}]]);
}
function dl(e, t) {
	let n = K(e), r = e.settings, i = cr(t, {
		products: e.data.products,
		shops: e.data.suppliers.map((e) => ({
			id: e.id,
			name: e.name,
			site: e.url
		}))
	}, new Date(e.now));
	if (!i.about) return J(G(r, "post.other"), [q(e)]);
	let a = (e) => e[+!!n.he], o = (t) => j(n, e.data.suppliers.find((e) => e.id === t)?.name ?? t), s = e.data.cards.find((e) => e.product.id === i.product && e.product.unit === i.unit && e.price.reference), c = s?.price.reference ?? null, l = (t) => {
		let n = t.currency === "ILS" ? 1 : e.data.rates[t.currency];
		return n ? t.minor / (t.currency === "JPY" || t.currency === "KRW" ? 1 : 100) * n : null;
	}, u = i.price && (i.quantity ?? 1) === 1 ? l(i.price) : null, d = c && l(c), f = u !== null && d ? (u / d - 1) * 100 : null, p = lr(i, f), m = e.data.products.find((e) => e.id === p.product), h = f === null || !c ? null : {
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
	return J(F(n, [
		[G(r, "post.title"), `${g} ${k(a(cn[p.verdict]))}`],
		[
			A([
				m && n.keep(x(m.code ?? m.name)),
				n.unit(p.unit),
				p.language && n.edition(p.language),
				p.quantity && `×${p.quantity}`
			]) || null,
			p.price && `💰 ${k(n.both(p.price))}${h ? ` · ${M(n, h)}` : ""}`,
			p.deadline && `⏰ ${n.t("deadline", { date: n.day(p.deadline) })}`,
			p.shop && `🏪 ${G(r, "post.shop", { name: o(p.shop) })}`,
			...p.named.slice(0, 3).map((e) => `🏪 ${G(r, "post.named", { name: o(e) })}`)
		],
		p.warnings.length ? [k(G(r, "post.risks")), ...p.warnings.map((e) => `⚠️ ${a(ln[e])}`)] : [],
		p.missing.length ? [k(G(r, "post.missing")), ...p.missing.map((e) => `• ${a(un[e])}`)] : [],
		[`<i>${G(r, "post.kept")}</i>`]
	]), [[...p.product ? [{
		text: n.t("button.compare"),
		url: T.prices(p.product)
	}] : [], ...p.shop ? [{
		text: n.t("button.shop"),
		callback_data: `s:${p.shop}`
	}] : []], q(e)]);
}
function eu(e, t, n = 0) {
	switch (t) {
		case "start":
		case "menu": return as(e);
		case "help": return os(e);
		case "prices": return rc(e, null);
		case "israel":
		case "usa":
		case "shipmycards":
		case "suppliers": return ic(e, t, n);
		case "releases": return sc(e);
		case "status": return cc(e);
		case "daily": return tl(e);
		case "settings": return cl(e);
		default: return ls(e, t) ? ds(e, t, n) : null;
	}
}
// telegram/deliver.ts
var tu = 36e5, nu = 72 * tu, ru = 10, iu = 40, au = 4;
async function Z({ call: e, chat: t }, r, i) {
	let a = i ? { reply_parameters: {
		message_id: i,
		allow_sending_without_reply: !0
	} } : {};
	return (await e("sendMessage", {
		chat_id: t,
		...n(r),
		...a
	})).message_id;
}
async function ou({ call: t, chat: r }, i, a) {
	try {
		await t("editMessageText", {
			chat_id: r,
			message_id: i,
			...n(a)
		});
	} catch (t) {
		if (!(t instanceof e && /not modified/.test(t.message))) throw t;
	}
}
async function su(e, t) {
	let { store: n } = e, { settings: r, marks: i, now: a } = t, o = {
		rates: t.data.rates,
		marks: i
	}, s = await n.take(a, iu), c = [], l = [], u = [];
	for (let e of s) {
		let t = JSON.parse(e.json);
		if (t.key === "health:monitoring" || t.category === "digest" || t.tags?.includes("roundup")) {
			l.push({
				id: e.id,
				status: "skipped",
				note: "said by the bot itself"
			});
			continue;
		}
		let n = co(t, r, i, a, e.status !== "new");
		a - Date.parse(t.at) > nu ? l.push({
			id: e.id,
			status: "dead",
			note: "too old"
		}) : n.send === "later" ? l.push({
			id: e.id,
			status: "later",
			next_at: n.at
		}) : n.send === "no" ? u.push({
			row: e,
			event: t,
			because: n.because
		}) : c.push({
			row: e,
			event: t
		});
	}
	await n.settle(l, a);
	for (let { row: t, event: i, because: s } of u) {
		let c = i.card && s !== "muted" ? await n.earlier(i.key) : null;
		if (c?.alone && i.card) {
			let s = JSON.parse(c.json), l = !i.card.active || i.card.purchase.state === "sold_out";
			try {
				await ou(e, c.message_id, L({
					...i,
					category: s.category
				}, r, o, l)), await n.settle([{
					id: t.id,
					status: "edited"
				}], a);
				continue;
			} catch (e) {
				if (cu(e)) {
					await n.settle([lu(t, e, a)], a);
					continue;
				}
			}
		}
		await n.settle([{
			id: t.id,
			status: "skipped",
			note: s
		}], a);
	}
	c.sort((e, t) => e.event.priority - t.event.priority || e.event.at.localeCompare(t.event.at));
	let d = c.length > au ? c.filter((e) => e.event.critical) : c, f = c.filter((e) => !d.includes(e));
	for (let [t, i] of d.entries()) {
		let s = await n.earlier(i.event.key);
		try {
			let t = await Z(e, L(i.event, r, o), s?.message_id);
			await n.settle([{
				id: i.row.id,
				status: "sent",
				message_id: t,
				alone: !0
			}], a);
		} catch (e) {
			let r = cu(e) ? [...d.slice(t), ...f] : [i];
			if (await n.settle(r.map((t) => lu(t.row, e, a, t === i)), a), r.length > 1 || cu(e)) return;
		}
	}
	for (let t = 0; t < f.length; t += 10) {
		let i = f.slice(t, t + 10);
		try {
			let t = await Z(e, sn(i.map((e) => e.event), r, o));
			await n.settle(i.map((e) => ({
				id: e.row.id,
				status: "sent",
				message_id: t
			})), a);
		} catch (e) {
			await n.settle(f.slice(t).map((t) => lu(t.row, e, a)), a);
			return;
		}
	}
}
var cu = (t) => !(t instanceof e) || t.code === 0 || t.code === 429 || t.code >= 500 || t.code === 401 || t.code === 403;
function lu(t, n, r, i = !0) {
	let a = n instanceof Error ? n.message.slice(0, 200) : "error", o = n instanceof e && n.retryAfter ? n.retryAfter * 1e3 : Math.min(2 ** t.attempts * 6e4, 6 * tu), s = i && t.attempts + 1 >= ru;
	return {
		id: t.id,
		status: s ? "dead" : "retry",
		next_at: r + o,
		failed: i,
		note: a
	};
}
function uu({ digest: e }, t, n) {
	if (e === null || t === W(n)) return !1;
	let r = U(n);
	return r >= e && r <= e + 5;
}
async function du(e, t) {
	await Z(e, tl(t)), await e.store.put("digest_day", W(t.now));
}
var ed = [
	8,
	11,
	14,
	17,
	20,
	23
];
function td(e, t, n) {
	let r = U(n);
	if (!e.categories.includes("roundup") || e.quiet && lo(e.quiet, r) || r < ed[0]) return null;
	let i = `${W(n)} ${ed.findLast((e) => e <= r)}`;
	return t?.startsWith(i + " ") ? null : i;
}
async function nd(e, t, n, r) {
	let i = Number(r?.split(" ")[2] ?? 0);
	await Z(e, dc(t, Math.max(i, t.now - 24 * tu))), await e.store.put("round", `${n} ${t.now}`);
}
async function rd(e, t, n, r, i) {
	let a = n?.worker.last_ok_at;
	if (!a) return !1;
	let o = (n.stopped_after_minutes ?? 90) * 6e4, s = i - Date.parse(a) > o;
	if (s === !!r.get("stopped_since")) return s;
	let c = s ? {
		en: "The monitoring stopped. New offers will not arrive until it is back.",
		he: "הניטור נעצר. הצעות חדשות לא יגיעו עד שיחזור."
	} : {
		en: "The monitoring is back. What was missed is being checked now.",
		he: "הניטור חזר לפעול. מה שהתפספס נבדק עכשיו."
	}, l = s ? a : new Date(i).toISOString();
	return t.categories.includes("health") && await Z(e, L({
		id: "watch",
		key: "health:monitor",
		at: l,
		category: "health",
		priority: 1,
		title: c
	}, t)), await (s ? e.store.put("stopped_since", a) : e.store.drop("stopped_since")), s;
}
var id = (e) => (/* @__PURE__ */ new Date(e - nu)).toISOString(), ad = {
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
function od(e = /* @__PURE__ */ new Date()) {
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
		supplier: ad,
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
var sd = (e) => ({
	minor: e,
	currency: "USD"
}), cd = {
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
			before: sd(13900),
			after: sd(10900)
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
		supplier: ad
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
		supplier: ad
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
			...ad,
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
}, ld = /* @__PURE__ */ new Set([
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
function ud(e, t = /* @__PURE__ */ new Date()) {
	let n = od(t), r = cd[e]?.(n);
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
		card: ld.has(e) ? null : {
			...n,
			...r?.card
		}
	};
}
var dd = (e = /* @__PURE__ */ new Date()) => [
	"price_drop",
	"new_supplier",
	"shipping_update",
	"sealed_case"
].map((t) => ud(t, e)), ef = "('new', 'later', 'retry', 'sending')", tf = class {
	db;
	constructor(e) {
		this.db = e;
	}
	async memory() {
		let [e, t] = await this.db.batch([this.db.prepare("SELECT key, value FROM meta"), this.db.prepare("SELECT kind, id FROM marks")]), n = new Map(e.results.map((e) => [e.key, e.value])), r = (e) => new Set(t.results.filter((t) => t.kind === e).map((e) => e.id)), i = n.get("settings");
		return {
			meta: n,
			settings: so(i ? JSON.parse(i) : null),
			marks: {
				followed: r("followed"),
				saved: r("saved"),
				muted: r("muted")
			}
		};
	}
	put = (e, t) => this.db.prepare("INSERT INTO meta VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").bind(e, t).run();
	drop = (e) => this.db.prepare("DELETE FROM meta WHERE key = ?").bind(e).run();
	async toggle(e, t, n) {
		return !(await this.db.prepare("DELETE FROM marks WHERE kind = ? AND id = ?").bind(e, t).run()).meta.changes && (await this.db.prepare("INSERT OR IGNORE INTO marks VALUES (?, ?, ?)").bind(e, t, n).run(), !0);
	}
	async add(e, t) {
		if (!e.length) return;
		let n = e.map((e) => ({
			id: e.id,
			key: e.key,
			at: e.at,
			category: e.category,
			json: JSON.stringify(e)
		}));
		for (let e = 0; e < n.length; e += 100) await this.db.prepare("INSERT OR IGNORE INTO events (id, key, at, category, json, status)\n          SELECT value->>'id', value->>'key', value->>'at', value->>'category', value->>'json', CASE WHEN value->>'at' < ? THEN 'old' ELSE 'new' END FROM json_each(?)").bind(t, JSON.stringify(n.slice(e, e + 100))).run();
	}
	async take(e, t) {
		let { results: n } = await this.db.prepare(`UPDATE events SET status = 'sending', next_at = ?, note = status WHERE id IN (SELECT id FROM events WHERE status IN ${ef} AND next_at <= ? ORDER BY at LIMIT ?) RETURNING id, key, json, note AS status, attempts`).bind(e + 6e5, e, t).all();
		return n;
	}
	async due(e) {
		return await this.db.prepare(`SELECT 1 AS yes FROM events WHERE status IN ${ef} AND next_at <= ? LIMIT 1`).bind(e).first() !== null;
	}
	async settle(e, t) {
		e.length && await this.db.batch(e.map((e) => this.db.prepare("UPDATE events SET status = ?, next_at = ?, message_id = COALESCE(?, message_id), alone = ?, sent_at = CASE WHEN ? THEN ? ELSE sent_at END, attempts = attempts + ?, note = ? WHERE id = ?").bind(e.status, e.next_at ?? 0, e.message_id ?? null, Number(e.alone ?? !1), Number(e.status === "sent"), t, Number(e.failed ?? !1), e.note ?? null, e.id)));
	}
	earlier = (e) => this.db.prepare("SELECT id, message_id, alone, json FROM events WHERE key = ? AND message_id IS NOT NULL ORDER BY sent_at DESC LIMIT 1").bind(e).first();
	async since(e) {
		let { results: t } = await this.db.prepare("SELECT json FROM events WHERE at >= ? ORDER BY at DESC LIMIT 200").bind(e).all();
		return t.map((e) => JSON.parse(e.json));
	}
	async delivery(e) {
		let t = await this.db.prepare(`SELECT SUM(status = 'sent' AND sent_at > ?1) AS sent, SUM(status IN ${ef}) AS waiting, SUM(status = 'dead' AND at > ?2) AS failed FROM events`).bind(e - 864e5, (/* @__PURE__ */ new Date(e - 864e5)).toISOString()).first();
		return {
			sent: t?.sent ?? 0,
			waiting: t?.waiting ?? 0,
			failed: t?.failed ?? 0
		};
	}
}, nf = (e) => Array.from(new Uint8Array(e), (e) => e.toString(16).padStart(2, "0")).join(""), rf = (e) => new TextEncoder().encode(e), Q = async (e) => nf(await crypto.subtle.digest("SHA-256", rf(e)));
async function af(e) {
	let t = await crypto.subtle.importKey("raw", rf(e), {
		name: "HMAC",
		hash: "SHA-256"
	}, !1, ["sign"]);
	return nf(await crypto.subtle.sign("HMAC", t, rf("tcg-ma webhook")));
}
var of = {
	version: 1,
	generated_at: "",
	rates: {},
	cards: [],
	suppliers: [],
	products: [],
	releases: []
};
async function sf(e, t) {
	let n = await fetch(`${e.DATA}/${t}.json`, { cf: {
		cacheTtl: 60,
		cacheEverything: !0
	} }).catch(() => null);
	return n?.ok ? await n.json().catch(() => null) : null;
}
async function $(e, t, n, r, i) {
	let [a, o, s, c] = await Promise.all([
		sf(e, "cards"),
		i.health ? sf(e, "health") : null,
		i.news ? t.since((/* @__PURE__ */ new Date(r - 864e5)).toISOString()) : [],
		i.health ? t.delivery(r) : {
			sent: 0,
			waiting: 0,
			failed: 0
		}
	]);
	return {
		data: a ?? of,
		found: a !== null,
		health: o,
		recent: s,
		delivery: c,
		settings: n.settings,
		marks: n.marks,
		now: r
	};
}
var cf = /* @__PURE__ */ new Set(["restocks", "daily"]), lf = /* @__PURE__ */ new Set(["status", "daily"]), uf = /* @__PURE__ */ new Set([
	"settings",
	"help",
	"status",
	"start",
	"menu"
]);
async function df(e, t, n, r, i, a) {
	let o = await $(e, t, n, a, {
		news: cf.has(r),
		health: lf.has(r)
	});
	return !o.found && !uf.has(r) ? {
		text: G(n.settings, "nodata"),
		photo: null,
		buttons: [[{
			text: new S(n.settings).t("button.menu"),
			callback_data: "m"
		}]]
	} : eu(o, r, i);
}
async function ep(e, t, r, i) {
	let { store: a, call: o } = t;
	if (r.chat.type !== "private") return;
	let s = r.chat.id, c = await a.memory(), [, l = "", u = ""] = /^\/([a-z]+)(?:@\w+)?(?:\s+([\w-]+))?/i.exec(r.text ?? "") ?? [], d = (e) => o("sendMessage", {
		chat_id: s,
		...n(e)
	}), f = (e) => ({
		text: G(c.settings, e),
		photo: null,
		buttons: []
	});
	if (String(s) !== c.meta.get("owner")) {
		let t = JSON.parse(c.meta.get("pair") ?? "null");
		l === "start" && u.startsWith("pair_") && t && i < t.until && await Q(u.slice(5)) === t.hash ? (await a.put("owner", String(s)), await a.drop("pair"), await d(f("paired")), await d(await df(e, a, c, "menu", 0, i))) : l === "start" && await d(f("private"));
	} else {
		if (l === "start" && u.startsWith("pair_")) return void await d(f("paired"));
		if (l === "start" && u.startsWith("set_")) {
			let e = oo(u.slice(4));
			await d(e ? ul(e) : f("set.bad"));
		} else if (l === "start" && u.startsWith("test_")) {
			let t = u.slice(5), n = await $(e, a, c, i, {});
			if (t === "daily") return void await d(tl({
				...n,
				recent: dd(new Date(i)),
				health: null
			}, !0));
			await d(L(ud(_(t) ? t : g[0], new Date(i)), c.settings, {
				rates: n.data.rates,
				example: !0
			}));
		} else if (l) await d(await df(e, a, c, l.toLowerCase(), 0, i) ?? f("unknown"));
		else {
			let t = [r.text ?? r.caption ?? "", ...(r.entities ?? r.caption_entities ?? []).flatMap((e) => e.url ?? [])].join("\n").trim();
			await d(t ? dl(await $(e, a, c, i, {}), t) : f("post.empty"));
		}
	}
}
var tp = {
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
async function np(e, t, n, r) {
	let { store: i, call: a } = t, o = await i.memory(), { message: s } = n, c = (e) => a("answerCallbackQuery", {
		callback_query_id: n.id,
		...e && { text: e }
	}).catch(() => null);
	if (!s || s.chat.type !== "private" || String(s.chat.id) !== o.meta.get("owner")) return void await c(G(o.settings, "private"));
	let l = {
		...t,
		chat: s.chat.id
	}, [u = "", d = "", f, p] = (n.data ?? "").split(":"), m = (e) => Promise.all([c(), e && ou(l, s.message_id, e)]), h = () => $(e, i, o, r, {}), g = tp[u];
	if (g) {
		let e = d;
		if (u === "sv" && (e = o.marks.saved.values().find((e) => D(e) === d) ?? (await h()).data.cards.find((e) => D(e.id) === d)?.id), !e) return void await c(G(o.settings, "gone"));
		let t = await i.toggle(g.kind, e, r), l = new S(o.settings).t(t ? g.on : g.off), f = (s.reply_markup?.inline_keyboard ?? []).map((e) => e.map((e) => e.callback_data === n.data ? {
			...e,
			text: l
		} : e));
		await Promise.all([c(G(o.settings, g.said[+!t])), a("editMessageReplyMarkup", {
			chat_id: s.chat.id,
			message_id: s.message_id,
			reply_markup: { inline_keyboard: f }
		})]);
		return;
	}
	let _ = async (e) => (await i.put("settings", JSON.stringify(e)), {
		...rp(o, r),
		settings: e
	});
	switch (u) {
		case "m":
			await m(as(await h()));
			return;
		case "l":
			await m(await df(e, i, o, d, Number(f) || 0, r));
			return;
		case "c":
			await m(nc(await h(), d, f, p));
			return;
		case "p":
			await m(rc(await h(), d));
			return;
		case "s":
			await m(ac(await h(), d, f, p));
			return;
		case "sc":
			await m(ll(rp(o, r)));
			return;
		case "st": {
			let e = ol(o.settings, d, f);
			await (e ? _(e).then((e) => m(d === "category" ? ll(e) : cl(e))) : c());
			return;
		}
		case "ap": {
			let e = oo(d);
			if (!e) return void await c(G(o.settings, "set.bad"));
			let t = await _(e);
			await Promise.all([c(G(e, "set.applied")), ou(l, s.message_id, cl(t))]);
			return;
		}
		default: await c();
	}
}
var rp = (e, t) => ({
	data: of,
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
}), ip = (e) => is.map((t) => ({
	command: t,
	description: G({ language: e }, t)
}));
async function ap(e, t, n, r, i) {
	let a = ip("he"), o = await Q([
		n,
		await Q(t),
		JSON.stringify(a),
		T.app(ua, "cases")
	].join());
	r.get("registered") !== o && (await e("setMyCommands", { commands: a }), await e("setMyCommands", {
		commands: ip("en"),
		language_code: "en"
	}), await e("setWebhook", {
		url: n,
		secret_token: await af(t),
		allowed_updates: ["message", "callback_query"],
		max_connections: 5
	}), await e("setChatMenuButton", { menu_button: {
		type: "web_app",
		text: "TCG MA",
		web_app: { url: T.app(ua, "cases") }
	} }), await i.put("registered", o));
}
var op = 18e5, sp = 3e5;
async function cp(e, t, n, r, i, a) {
	let [o, s, c, l] = i ? [
		"monitor.yml",
		"started_at",
		op,
		{ inputs: { planned: "true" } }
	] : [
		"quick.yml",
		"quick_at",
		sp,
		{}
	], u = e.GITHUB_TOKEN?.trim();
	if (!u || a - Number(r.get(s) ?? 0) < c) return;
	await t.store.put(s, String(a));
	let d = await fetch(`https://api.github.com/repos/Almogma/NT/actions/workflows/${o}/dispatches`, {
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
		})
	});
	if (d.ok) return void (r.has("key_refused") && await t.store.drop("key_refused"));
	console.error(`GitHub did not start ${o}: ${d.status}`), [401, 403].includes(d.status) && !r.has("key_refused") && (await t.call("sendMessage", {
		chat_id: t.chat,
		text: G(n, "key.refused")
	}), await t.store.put("key_refused", String(a)));
}
async function lp(e, t) {
	let n = t ? { "if-none-match": t } : {}, r = e.GITHUB_TOKEN?.trim();
	if (r) {
		let e = await fetch("https://api.github.com/repos/Almogma/NT/contents/outbox.json?ref=live-data", {
			headers: {
				...n,
				authorization: `Bearer ${r}`,
				accept: "application/vnd.github.raw+json",
				"user-agent": "tcg-ma-bot"
			},
			signal: AbortSignal.timeout(1e4)
		}).catch(() => null);
		if (e?.ok || e?.status === 304) return e.ok ? e : null;
	}
	let i = await fetch(`${e.DATA}/outbox.json`, { headers: n }).catch(() => null);
	return i?.ok ? i : null;
}
async function up(e, t, n, r) {
	let i = new tf(e.DB), a = await i.memory();
	await ap(r, e.TELEGRAM_BOT_TOKEN, t, a.meta, i);
	let o = await lp(e, a.meta.get("outbox_tag"));
	if (o) {
		let { events: e } = await o.json(), t = a.meta.get("from") ?? new Date(n).toISOString();
		await i.add(e, t > id(n) ? t : id(n)), a.meta.has("from") || await i.put("from", t), await i.put("outbox_tag", o.headers.get("etag") ?? "");
	}
	let s = Number(a.meta.get("owner"));
	if (!s) return;
	let c = {
		call: r,
		chat: s,
		store: i
	}, l = uu(a.settings, a.meta.get("digest_day"), n), u = td(a.settings, a.meta.get("round"), n), d = l || u || await i.due(n) ? await $(e, i, a, n, {
		news: l || u !== null,
		health: !0
	}) : {
		...rp(a, n),
		health: await sf(e, "health")
	}, f = [];
	for (let t of [
		async () => cp(e, c, a.settings, a.meta, await rd(c, a.settings, d.health, a.meta, n), n),
		() => su(c, d),
		async () => {
			l && await du(c, d);
		},
		async () => {
			u && d.data.generated_at && await nd(c, d, u, a.meta.get("round"));
		}
	]) await t().catch((e) => f.push(e));
	await i.put("ticked_at", String(n));
	for (let e of f) console.error(e instanceof Error ? e.message : "error");
}
var dp = {
	async fetch(e, n) {
		let { pathname: r } = new URL(e.url), i = n.TELEGRAM_BOT_TOKEN?.trim();
		if (r === "/health" && e.method === "GET") {
			let e = new tf(n.DB), { meta: t } = await e.memory(), r = Number(t.get("ticked_at") ?? 0), a = {
				connected: !!(i && t.get("owner")),
				last_run_at: r ? new Date(r).toISOString() : null,
				delivery: await e.delivery(Date.now())
			};
			return Response.json(a, { headers: {
				"access-control-allow-origin": "https://almogma.github.io",
				"cache-control": "public, max-age=60"
			} });
		}
		if (r !== "/telegram" || e.method !== "POST" || !i) return new Response(null, { status: 404 });
		let [a, o] = await Promise.all([Q(e.headers.get("x-telegram-bot-api-secret-token") ?? ""), af(i).then(Q)]);
		if (a !== o) return new Response(null, { status: 403 });
		let s = await e.json(), c = {
			call: t(i),
			store: new tf(n.DB)
		};
		try {
			s.message ? await ep(n, c, s.message, Date.now()) : s.callback_query && await np(n, c, s.callback_query, Date.now());
		} catch (e) {
			console.error(e instanceof Error ? e.message : "error");
		}
		return new Response(null, { status: 200 });
	},
	async scheduled(e, n) {
		let r = n.TELEGRAM_BOT_TOKEN?.trim();
		r && await up(n, n.ADDRESS, e.scheduledTime, t(r));
	}
};
export { dp as default };
