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
	...e.silent && { disable_notification: !0 },
	reply_markup: { inline_keyboard: e.buttons }
}] : ["sendMessage", r(e)], r = (e) => ({
	text: e.text.length > 4e3 ? i(e.text) : e.text,
	parse_mode: "HTML",
	...e.silent && { disable_notification: !0 },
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
}, c = (e) => a(e.supplier) && e.tier !== "needs_verification" && e.tier !== "expired", l = /* @__PURE__ */ new Set(["preorder", "in_stock"]), u = [
	"super_hot",
	"hot",
	"hot_forwarding",
	"interesting",
	"standard",
	"needs_verification",
	"expired"
], d = new Set(u.slice(0, 3)), f = (e, t) => Number(c(t)) - Number(c(e)) || Number(l.has(t.purchase.state)) - Number(l.has(e.purchase.state)) || u.indexOf(e.tier) - u.indexOf(t.tier) || (t.verification.score ?? 0) - (e.verification.score ?? 0), p = (e) => (e.game ?? "naruto") === "naruto", m = (e) => e.game === "one-piece" && /^blister(_case)?$/.test(e.product.unit ?? ""), h = (e) => /_case$/.test(e.product.unit ?? ""), g = {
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
}, _ = Object.keys(g), v = (e) => Object.hasOwn(g, e), y = /* @__PURE__ */ new Set(["update", "social"]);
function b(e) {
	let { category: t, tags: n = [] } = e;
	if ((e.game ?? e.card?.game) === "one-piece") return n.includes("push") && e.card && m(e.card) ? ["one_piece"] : [];
	let r = [t, ...n];
	return n.includes("push") ? t === "official" || t === "new_product" && !e.card ? [...r, "official"] : y.has(t) ? [...r, "news"] : ee.has(t) || e.card ? [...r, "trusted_offer"] : r : r;
}
var ee = /* @__PURE__ */ new Set([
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
]), x = {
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
}, te = /* @__PURE__ */ "dp-01-en.dp-01-en-display.dp-01-en-double_case.eb-02-blister-fr.eb-02-blister-fr-blister_case.eb-03-blister-en.eb-03-blister-en-blister_case.eb-03-blister-fr.eb-03-blister-fr-blister_case.eb-05-blister-fr.eb-05-blister-fr-blister_case.limited-set-en.limited-set-ja.nt-01-en.nt-01-en-blister.nt-01-en-blister_case.nt-01-en-booster_box.nt-01-en-booster_case.nt-01-ja.nt-01-ja-blister.nt-01-ja-blister_case.nt-01-ja-booster_box.nt-01-ja-booster_case.op-09-blister-en.op-09-blister-en-blister_case.op-09-blister-fr.op-09-blister-fr-blister_case.op-10-blister-fr.op-10-blister-fr-blister_case.op-11-blister-fr.op-11-blister-fr-blister_case.op-12-blister-fr.op-12-blister-fr-blister_case.op-13-blister-en.op-13-blister-en-blister_case.op-13-blister-fr.op-13-blister-fr-blister_case.op-14-blister-fr.op-14-blister-fr-blister_case.op-15-blister-en.op-15-blister-en-blister_case.op-15-blister-fr.op-15-blister-fr-blister_case.op-16-blister-en.op-16-blister-en-blister_case.op-16-blister-fr.op-16-blister-fr-blister_case.op-17-blister-en.op-17-blister-en-blister_case.op-17-blister-fr.op-17-blister-fr-blister_case.op-18-blister-en.op-18-blister-en-blister_case.op-18-blister-fr.op-18-blister-fr-blister_case.pcc-00-en.pcc-00-ja.playmat-001-en.playmat-001-ja.playmat-arriving-en.playmat-arriving-ja.prb-01-blister-fr.prb-01-blister-fr-blister_case.prb-02-blister-en.prb-02-blister-en-blister_case.prb-02-blister-fr.prb-02-blister-fr-blister_case.st-01-en.st-01-en-starter_case.st-01-en-starter_display.st-01-ja.st-01-ja-starter_case.st-01-ja-starter_display.st-02-en.st-02-en-starter_case.st-02-en-starter_display.st-02-ja.st-02-ja-starter_case.st-02-ja-starter_display.st-03-en.st-03-en-starter_case.st-03-en-starter_display.st-03-ja.st-03-ja-starter_case.st-03-ja-starter_display".split("."), ne = /* @__PURE__ */ new Set([
	"confirmed",
	"yes",
	"verified",
	"policy",
	"supported"
]), re = /* @__PURE__ */ new Set([
	"no",
	"forwarder",
	"unsupported",
	"restricted"
]), S = (e) => ne.has(e ?? "") ? !0 : !re.has(e ?? "") && null, ie = {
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
}, ae = {
	"allocation.level.high": ["High", "גבוה"],
	"allocation.level.medium": ["Medium", "בינוני"],
	"allocation.level.low": ["Low", "נמוך"],
	"allocation.level.unknown": ["Not known", "לא ידוע"]
}, oe = {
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
}, se = {
	"kind.starter_case": ["Starter deck case", "קייס חפיסות התחלה"],
	"kind.double_case": ["Double pack case", "קייס חבילות כפולות"]
}, ce = {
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
	"mail.from": ["Mail from {name}", "מייל מ-{name}"],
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
}, le = {
	...oe,
	...se,
	...ae,
	...ie,
	...ce
}, C = (e) => e.replace(/[&<>"]/g, (e) => ({
	"&": "&amp;",
	"<": "&lt;",
	">": "&gt;",
	"\"": "&quot;"
})[e]), w = class {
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
		return le[e]?.[+!!this.he].replace(/\{(\w+)\}/g, (e, n) => String(t[n] ?? ""));
	}
	category(e) {
		if (!v(e)) return {
			icon: "📰",
			name: e.replaceAll("_", " ")
		};
		let [t, n, r] = g[e];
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
		return Number.isNaN(+t) ? C(e) : new Intl.DateTimeFormat(this.locale, {
			timeZone: "Asia/Jerusalem",
			day: "numeric",
			month: "long",
			year: "numeric"
		}).format(t);
	}
	moment(e) {
		let t = new Date(e);
		return Number.isNaN(+t) ? C(e) : new Intl.DateTimeFormat(this.locale, {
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
	state = (e) => this.site(`state.${e}`) ?? e.replaceAll("_", " ");
	list = (e) => new Intl.ListFormat(this.locale, { type: "conjunction" }).format(e);
}, T = "https://almogma.github.io/NT/", E = (e, t, n) => `${T}${n === "one-piece" ? "one-piece/" : ""}#/${e}?${new URLSearchParams(t)}`, D = {
	evidence: (e, t) => E("opportunities", {
		id: e,
		open: "evidence"
	}, t),
	product: (e, t) => E("products", { id: e }, t),
	shop: (e, t) => E("suppliers", { id: e }, t),
	shipping: (e, t) => E("suppliers", {
		id: e,
		tab: "shipping"
	}, t),
	reviews: (e, t) => E("suppliers", { report: e }, t),
	prices: (e, t) => E("prices", { product: e }, t),
	report: (e) => E("reports", { date: e }),
	health: `${T}#/agents`,
	app: (e, t, n) => `${T}tg/?${new URLSearchParams({
		list: t,
		lang: e.language,
		cur: e.currency,
		...n && { offer: n }
	})}`
}, O = (e) => e && /^https:\/\/[^\s"<>]+$/.test(e) ? e : null;
function k(e) {
	let t = 0xdeadbeef, n = 0x41c6ce57;
	for (let r = 0; r < e.length; r++) {
		let i = e.charCodeAt(r);
		t = Math.imul(t ^ i, 0x9e3779b1), n = Math.imul(n ^ i, 0x5f356495);
	}
	return t = Math.imul(t ^ t >>> 16, 0x85ebca6b) ^ Math.imul(n ^ n >>> 13, 0xc2b2ae35), n = Math.imul(n ^ n >>> 16, 0x85ebca6b) ^ Math.imul(t ^ t >>> 13, 0xc2b2ae35), (4294967296 * (2097151 & n) + (t >>> 0)).toString(36);
}
function ue(e, t) {
	let n = [`${e}-${t}`, e].find((e) => te.includes(e));
	return n ? `${T}bot/${n}.jpg?v=3` : null;
}
var A = (e) => `<b>${e}</b>`, j = (e) => e.filter(Boolean).join(" · "), de = {
	super_hot: "success",
	hot_deal: "success",
	good_price: "success",
	shipmycards_deal: "success"
}, M = (e, t) => e.keep(C(t));
function et(e, { product: t }) {
	return [A(e.keep(C(e.he && t.name_he || t.name))), j([
		t.code && e.keep(C(t.code)),
		e.unit(t.unit),
		e.edition(t.language)
	])];
}
function N(e, { price: t }) {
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
	}, o = N(e, t), s = !r && i.previous_minor && i.previous_minor !== i.minor ? {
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
function P(e, t) {
	if (!t) return [];
	let n = j([e.country(t.country), t.city && e.keep(C(t.city))]);
	return [
		`🏪 ${A(M(e, t.name))}${n ? ` · ${n}` : ""}`,
		j([t.credibility === null ? e.t("credibility.none") : `🛡 ${er(t.credibility)} ${e.keep(`${t.credibility}/100`)}`, t.rating !== null && t.reviews ? e.t("reviews", {
			rating: e.number(t.rating, 1),
			n: e.number(t.reviews)
		}) : null]),
		t.ships_from?.length ? `📍 ${e.t("ships.from", { place: e.list(t.ships_from.map((t) => e.country(t) ?? e.keep(C(t)))) })}` : null
	];
}
var rt = {
	true: "✅",
	false: "❌",
	null: "❔"
}, it = (e) => rt[`${S(e)}`];
function F(e, t) {
	let n = e.about(t.cost_ils);
	return `🚚 ${[
		"israel",
		"usa",
		"shipmycards"
	].map((n) => `${e.t(`to.${n}`)} ${it(t[n])}`).join(" · ")}${n ? ` · ${e.t("shipping.cost", { price: n })}` : ""}`;
}
function at(e, { purchase: t }, n) {
	return [
		`📦 ${j([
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
function I(e, t) {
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
		if (lt.has(t)) return e.t(ct[`${S(r === null ? null : String(r))}`]);
		if (r === null || r === "") return e.t("none");
		if (typeof r == "object") return e.money(r);
		let i = String(r), [, a, o] = /^([A-Z]{3}) ([\d,]+(?:\.\d+)?)$/.exec(i) ?? [];
		return a ? e.money({
			minor: Math.round(Number(o.replaceAll(",", "")) * (a === "JPY" || a === "KRW" ? 1 : 100)),
			currency: a
		}) : t === "price" && n && /^\d+$/.test(i) ? e.money({
			minor: Number(i),
			currency: n
		}) : t === "state" ? e.state(i) : t === "tier" ? e.site(`opp.tier.${i}`) ?? C(i) : t === "deadline" ? e.day(i) : t === "credibility" ? e.keep(`${C(i)}/100`) : /^true$/i.test(i) ? e.t("ship.confirmed") : /^false$/i.test(i) ? e.t("ship.no") : e.keep(C(i.length > 120 ? `${i.slice(0, 120)}…` : i));
	};
	return t.map((t) => `${e.site(`field.${t.field}`) ?? C(t.field.replaceAll("_", " "))}: ${nt(e, r(t.field, t.before), A(r(t.field, t.after)))}`);
}
function dt(e, t, n, r = !1) {
	let i = n.detail === "full", { verification: a } = t, o = ot(e, "reason", a.why, i ? 6 : 3).map((e) => `✔️ ${e}`), s = ot(e, "limit", a.but, i ? 8 : 4).map((e) => `• ${e}`), c = a.sources.map(O).filter((e) => e !== null).slice(0, 4), l = j([`🕐 ${e.t("checked", { when: e.moment(a.verified_at) })}`, a.score !== null && e.t("score", { n: a.score })]);
	if (n.detail === "short") return [
		et(e, t),
		tt(e, t, !1, r).slice(0, 3),
		[
			P(e, t.supplier)[0] ?? null,
			P(e, t.supplier)[1] ?? null,
			F(e, t.shipping)
		],
		[l]
	];
	let u = [
		...i ? [] : tt(e, t, !0).slice(3),
		...i ? [] : at(e, t, !0).slice(3),
		s.length ? A(e.t("watch")) : null,
		...s,
		c.length ? `${e.t("sources")}: ${c.map((e, t) => `<a href="${C(e)}">${t + 1}. ${C(new URL(e).hostname.replace(/^www\./, ""))}</a>`).join(", ")}` : null
	];
	return [
		et(e, t),
		tt(e, t, i, r),
		[...P(e, t.supplier), F(e, t.shipping)],
		at(e, t, i),
		o.length ? [A(e.t("why")), ...o] : [],
		u.some(Boolean) ? [st, ...u] : [],
		[l]
	];
}
function en(e, t, n) {
	let r = t.supplier?.id, i = (t, n, r, i) => e.t(r?.has(i) ? n : t);
	return [[{
		text: i("button.save", "button.saved", n?.saved, t.id),
		callback_data: `sv:${k(t.id)}`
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
		url: D.prices(t.product.id, t.game)
	}, {
		text: e.t("button.product"),
		url: D.product(t.product.id, t.game)
	}]];
	let a = O(t.url), o = t.supplier;
	return [
		a ? [{
			text: e.t("button.buy"),
			url: a,
			style: i
		}] : [],
		[{
			text: e.t("button.evidence"),
			url: D.evidence(t.id, t.game)
		}, {
			text: e.t("button.compare"),
			url: D.prices(t.product.id, t.game)
		}],
		o?.id ? [
			{
				text: e.t("button.shop"),
				url: D.shop(o.id, t.game)
			},
			{
				text: e.t("button.reviews"),
				url: D.reviews(o.id, t.game)
			},
			{
				text: e.t("button.shipping"),
				url: D.shipping(o.id, t.game)
			}
		] : [],
		...en(e, t, n.marks)
	];
}
var L = (e, t) => [...e, ...t.under ?? []].filter((e) => e.length);
function nn(e, t, n = {}) {
	let r = new w(t, n.rates);
	return {
		text: I(r, [
			[`${{
				super_hot: "🔥",
				hot: "⚡",
				hot_forwarding: "📮",
				needs_verification: "🔎"
			}[e.tier] ?? "🃏"} ${A(r.site(`opp.tier.${e.tier}`) ?? e.tier)}`, e.game === "one-piece" ? "🏴‍☠️ One Piece" : null],
			tr(r, e),
			...dt(r, e, t)
		]),
		photo: t.images ? ue(e.product.id, e.product.unit) : null,
		buttons: L(tn(r, e, n), n)
	};
}
var rn = {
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
}, an = /* @__PURE__ */ new Set(["sold_out"]), on = {
	restock: "in_stock",
	new_preorder: "preorder"
};
function sn(e, t, n, r, i) {
	let { product: a, supplier: o, price: s, purchase: c, shipping: u } = n, d = !i && l.has(c.state), f = i || an.has(c.state), p = e.t(rn[t.category] ?? "now.update"), m = i ? e.t("ended") : on[t.category] === c.state ? p : `${p} / ${e.state(c.state)}`, h = e.he && a.name_he || a.name, g = j([
		n.game === "one-piece" && e.keep("One Piece"),
		e.unit(a.unit),
		e.keep(C(a.unit ? h.replace(/^(?:Booster Pack|Blister) /i, "") : h))
	]), _ = O(n.url), v = s.minor !== null && s.currency ? {
		minor: s.minor,
		currency: s.currency
	} : null, y = t.changes?.some((e) => e.field === "price") ? ut(e, t.changes.filter((e) => e.field === "price"), s.currency)[0] : null, b = v ? j([e.price(v, s.ils), s.kind === "deposit" && e.t("price.deposit")]) : e.t("price.none");
	return [
		j([o && `${e.flag(o.country) || "🏪"} ${A(M(e, o.name))}`, `${d ? "🟢" : f ? "🔴" : "🟡"} ${A(m)}`]),
		_ ? `<a href="${C(_)}">${g}</a>` : g,
		j([`💰 ${b}`, [a.code && `<code>${C(a.code)}</code>`, e.edition(a.language)].filter(Boolean).join(" ")]),
		r.detail !== "short" && y ? `${t.category === "price_rise" ? "📈" : "📉"} ${y}` : null,
		r.detail !== "short" && s.premium !== null && s.premium <= 0 && N(e, n) ? `🎯 ${N(e, n)}` : null,
		c.deadline && d ? `⏳ ${e.t("deadline", { date: e.day(c.deadline) })}` : null,
		`🛡 ${o?.credibility == null ? e.t("credibility.none") : `${o.credibility}/100`} · 🚚 ${["israel", "usa"].map((t) => `${e.t(`to.${t}`)} ${it(u[t])}`).join(" ")}`
	];
}
function cn(e, t, n, r) {
	if (n.example) return tn(e, t, n, r);
	let i = O(t.url);
	return [[...i ? [{
		text: e.t("button.to_shop"),
		url: i,
		style: de[r] ?? "primary"
	}] : [], {
		text: e.t("button.more"),
		callback_data: `c:${k(t.id)}`
	}]];
}
var ln = (e) => e.replace(/<[^>]*>/g, "").replace(/&\w+;/g, "&").length, un = 1024;
function dn(e, t, n = {}, r = !1) {
	let i = new w(t, n.rates), { icon: a, name: o } = i.category(b(e).includes("news") ? "news" : e.category), { card: s, supplier: c } = e, l = [e.tags?.includes("test") && `🧪 <i>${i.t("test")}</i>`, n.example && `🧪 <i>${i.t("example")}</i>`].filter((e) => !!e), u = [...l, `${a} ${A(o)}`], d = (e.also ?? []).slice(0, 5).map(({ title: e, url: t }) => {
		let n = O(t), r = C(i.pick(e));
		return `• ${n ? `<a href="${C(n)}">${r}</a>` : r}`;
	});
	d.length && d.unshift(A(i.t("also")));
	let f = e.changes?.length ? [A(i.t("changed")), ...ut(i, e.changes, s?.price.currency ?? null)] : [];
	if (s) {
		let a = t.detail === "full" ? dt(i, s, t, !0).slice(1).flat().filter((e) => !!e && e !== st) : [], o = I(i, [
			l,
			r || n.example ? [] : tr(i, s),
			sn(i, e, s, t, r),
			a.length ? [st, ...a] : [],
			d
		]), c = t.images ? ue(s.product.id, s.product.unit) : null;
		return {
			text: o,
			photo: c,
			large: c !== null && ln(o) <= un,
			buttons: L(cn(i, s, n, e.category), n)
		};
	}
	let p = c ? [...P(i, c), F(i, c)] : [], m = O(e.url), h = [];
	return n.example || (m && h.push([{
		text: i.t(m.startsWith("https://almogma.github.io/NT/") ? "button.site" : "button.source"),
		url: m,
		style: e.category === "risk" ? "danger" : "primary"
	}]), e.category === "health" && h.push([{
		text: i.t("button.health"),
		url: D.health
	}]), c && (h.push([
		{
			text: i.t("button.shop"),
			url: D.shop(c.id)
		},
		{
			text: i.t("button.reviews"),
			url: D.reviews(c.id)
		},
		{
			text: i.t("button.shipping"),
			url: D.shipping(c.id)
		}
	]), h.push([{
		text: i.t(n.marks?.muted.has(c.id) ? "button.muted" : "button.mute"),
		callback_data: `mu:${c.id}`
	}]))), {
		text: I(i, [
			u,
			[A(C(i.pick(e.title)))],
			f,
			p,
			d,
			[`🕐 ${i.moment(e.at)}`]
		]),
		photo: null,
		buttons: L(h, n)
	};
}
var er = (e) => "▰".repeat(Math.round(e / 10)) + "▱".repeat(10 - Math.round(e / 10));
function tr(e, t) {
	let n = t.supplier?.credibility ?? null;
	return c(t) ? [] : [`⚠️ ${A(e.t(n === null ? "warn.unscored" : n < 70 ? "warn.low" : "warn.open"))}`];
}
function nr(e, t, n, r) {
	let i = new w(t, n.rates), { price: a, product: o, supplier: s, purchase: c } = e, l = a.minor !== null && a.currency ? {
		minor: a.minor,
		currency: a.currency
	} : null, u = s?.credibility ?? null;
	return {
		text: I(i, [
			[r],
			tr(i, e),
			[`${A(j([
				o.code && i.keep(C(o.code)),
				i.unit(o.unit),
				i.edition(o.language)
			]) || i.keep(C(o.name)))}`],
			[l ? `💰 ${i.price(l, a.ils)}${a.kind === "deposit" ? ` · ${i.t("price.deposit")}` : ""}` : `💰 ${i.t("price.none")}`, l && N(i, e) && `🎯 ${N(i, e)}`],
			s ? [`🏪 ${A(M(i, s.name))}${s.country ? ` · ${i.country(s.country) ?? ""}` : ""}`, u === null ? null : `🛡 ${er(u)} ${i.keep(`${u}/100`)}`] : [],
			[
				F(i, e.shipping),
				`📦 ${i.state(c.state)}`,
				c.deadline ? `⏰ ${i.t("deadline", { date: i.day(c.deadline) })}` : null
			],
			[`🕐 ${i.t("checked", { when: i.moment(e.verification.verified_at) })}`]
		]),
		photo: t.images ? ue(o.id, o.unit) : null,
		buttons: L([], n)
	};
}
function rr(e, t, n = {}) {
	let r = new w(t, n.rates), i = e.toSorted((e, t) => e.priority - t.priority).slice(0, 10), a = i.map((e, t) => {
		let { icon: n } = r.category(e.category);
		return e.card ? `${t + 1}. ${n} ${ir(r, e.card)}` : `${t + 1}. ${n} ${C(r.pick(e.title))}`;
	}), o = i.flatMap((e, t) => e.card ? [{
		text: `${t + 1}`,
		callback_data: `c:${k(e.card.id)}`
	}] : O(e.url) ? [{
		text: `${t + 1} 🔗`,
		url: O(e.url)
	}] : []);
	return {
		text: I(r, [[`📬 ${A(r.t("many", { n: e.length }))}`], ...a.map((e) => [e])]),
		photo: null,
		buttons: L(R(o, 5), n)
	};
}
function ir(e, t) {
	let { price: n, product: r, supplier: i } = t, a = j([
		r.code && e.keep(C(r.code)),
		e.unit(r.unit),
		e.edition(r.language)
	]) || e.keep(C(r.name)), o = n.minor !== null && n.currency ? A(e.both({
		minor: n.minor,
		currency: n.currency
	}, n.ils)) : e.t("price.none"), s = i ? `${M(e, i.name)}${i.credibility === null ? "" : ` (${i.credibility}/100)`}` : null;
	return `${A(a)}
${e.he ? "‏" : ""}${j([o, N(e, t)])}
${e.he ? "‏" : ""}${j([s, e.state(t.purchase.state)])}`;
}
var R = (e, t) => Array.from({ length: Math.ceil(e.length / t) }, (n, r) => e.slice(r * t, (r + 1) * t)), z = {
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
}, ar = {
	do_not_pay: ["Do not pay", "לא לשלם"],
	ask_first: ["Ask first, pay nothing yet", "קודם לשאול, עוד לא לשלם"],
	reasonable: ["Looks reasonable. Order only on the shop's own site", "נראה סביר. להזמין רק באתר של החנות עצמה"]
}, or = {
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
}, sr = {
	product: ["which product exactly", "איזה מוצר בדיוק"],
	unit: ["pack, box or case", "חבילה, בוקס או קייס"],
	language: ["English or Japanese", "אנגלית או יפנית"],
	price: ["one clear price with its currency", "מחיר אחד ברור עם מטבע"],
	shop: ["a link to the site of a shop we know", "קישור לאתר של חנות שאנחנו מכירים"],
	payment: ["payment with buyer protection", "תשלום עם הגנת קונה"],
	refund: ["a written refund if the allocation is cut", "התחייבות בכתב להחזר אם ההקצאה תקוצץ"],
	shipping: ["where it ships to and the cost", "לאן שולחים וכמה זה עולה"]
}, cr = 4e3, lr = -40, ur = /* @__PURE__ */ new Map(), B = (e) => `(?<![a-z])(?:${e})(?![a-z])`;
function dr(e, t) {
	let n = ur.get(e);
	return n || ur.set(e, n = new RegExp(e, "iu")), n.exec(t);
}
var V = (e, t) => dr(e, t) !== null, ei = [
	"friends_and_family",
	"crypto",
	"gift_card"
], ti = {
	friends_and_family: B("friends? ?(?:and|&|n|\\+|/) ?family|f ?& ?f|paypal (?:ff|friends)|חברים ומשפחה|חברים ובני משפחה"),
	crypto: B("crypto|cryptocurrency|bitcoin|btc|usdt|ethereum") + "|ביטקוין|קריפטו",
	gift_card: B("gift ?cards?|steam cards?") + "|גיפט ?קארד|כרטיסי? מתנה",
	bank_transfer: B("bank transfer|wire transfer|western union|zelle|cash ?app|venmo|wise|revolut|virement|überweisung|bonifico") + "|銀行振込|匯款|העברה בנקאית",
	short_link: "(?<![a-z.])(?:bit\\.ly|tinyurl\\.com|t\\.ly|cutt\\.ly|is\\.gd|rb\\.gy)/",
	pressure: B("last (?:one|few|chance)|only \\d{1,3} left|hurry|act (?:fast|now)|today only") + "|אחרונים במלאי|רק היום|מהרו",
	private_chat: B("whats ?app|telegram|wechat|dm me|pm me|dm to order|pm to order") + "|וואטסאפ|ווטסאפ|בפרטי"
}, ni = B("goods ?(?:and|&) ?services|g ?& ?s|credit cards?|visa|mastercard") + "|כרטיס אשראי", ri = B("refund(?:s|ed|able)?|money back|erstattung|remboursement|reembolso") + "|返金|退款|החזר", ii = B("ships?|shipping|delivery|versand|livraison|envío") + "|送料|運費|משלוח";
function ai(e, t, n = /* @__PURE__ */ new Date()) {
	let r = e.slice(0, cr).normalize("NFKC").replace(/[\u2010-\u2015]/g, "-").replace(/[^\S\n]+/g, " "), i = r.toLowerCase(), a = {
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
	}, o = [...new Set([...i.matchAll(new RegExp(z.codes, "giu"))].map((e) => `${e[1]}-${e[2]}`.toUpperCase()))];
	if (!(V(z.game, i) || o.some((e) => e.startsWith(`${z.own_code}-`))) || V(z.other_games, i)) return a;
	a.about = !0;
	let s = Object.entries(z.language).filter(([, e]) => V(e, i)).map(([e]) => e);
	a.language = s.length === 1 ? s[0] : null, Object.assign(a, di(i)), a.product = ea(i, o, a.language, t.products), a.price = sa(r), a.deadline = to(i, n), Object.assign(a, ta(i, t.shops));
	let c = (e, t) => void (t && a.warnings.push(e));
	for (let [e, t] of Object.entries(ti)) c(e, V(t, i));
	for (let [e, t] of z.suspicious) c(e, V(t, i));
	c("deposit", V(z.price_kinds.deposit, i)), c("interest_only", V(z.price_kinds.interest, i));
	let l = {
		product: a.product !== null || o.length === 1,
		unit: a.unit !== null,
		language: a.language !== null,
		price: a.price !== null,
		shop: a.shop !== null,
		payment: V(ni, i),
		refund: V(ri, i),
		shipping: V(ii, i)
	};
	return a.missing = Object.keys(sr).filter((e) => !l[e]), a.verdict = si(a), a;
}
function oi(e, t) {
	if (t === null || t > lr || e.warnings.includes("price_low")) return e;
	let n = {
		...e,
		warnings: [...e.warnings, "price_low"]
	};
	return {
		...n,
		verdict: si(n)
	};
}
function si(e) {
	return ei.some((t) => e.warnings.includes(t)) || !e.shop && e.warnings.includes("bank_transfer") ? "do_not_pay" : e.missing.some((e) => ![
		"payment",
		"refund",
		"shipping"
	].includes(e)) || e.warnings.length ? "ask_first" : "reasonable";
}
var ci = "(\\d{1,3}) ?[x×]? ?(?:sealed |booster |starter )*", li = "(?:box(?:es)?|displays?|בוקסים|盒)", ui = "(?:cases?|cartons?|קייסים|箱)";
function di(e) {
	let { levels: t } = z, n = V(t.case, e), r = e.replace(RegExp(`${ci}${li}`, "giu"), " ").replace(/box(?:es)? (?=case|carton)/g, " "), i = V(t.box, n ? r : e);
	if (n && i || V(z.mixed_levels, e)) return {
		unit: null,
		quantity: null
	};
	let a = z.kinds.find(([, t]) => V(t, e))?.[0], o = a === "starter_deck" ? [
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
	let s = n ? 0 : i ? 1 : V(t.single, e) ? 2 : null;
	if (s === null) return {
		unit: null,
		quantity: null
	};
	let c = s < 2 ? dr(ci + (s ? li : ui), e) : null;
	return {
		unit: o[s],
		quantity: c ? Number(c[1]) : null
	};
}
function ea(e, t, n, r) {
	let i = r.filter((e) => e.code && t.includes(e.code.toUpperCase()));
	if (!t.length) {
		let t = (e, t) => e.replace(RegExp(`-${t}$`), ""), n = z.names.filter(([, t]) => V(t, e)).map(([e]) => e), a = n.length > 1 ? n.filter((e) => e !== z.game_name) : n;
		a.length === 1 && (i = r.filter((e) => t(e.id, e.language) === a[0]));
	}
	return new Set(i.map((e) => e.code ?? e.id)).size > 1 ? null : (n && (i = i.filter((e) => e.language === n)), i.length === 1 ? i[0].id : null);
}
function ta(e, t) {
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
var na = {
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
}, ra = /* @__PURE__ */ new Set(["JPY", "KRW"]), ia = `${Object.keys(na).toSorted((e, t) => t.length - e.length).map((e) => e.replace("$", "\\$")).join("|")}|USD|EUR|GBP|ILS|NIS|JPY|SGD|HKD|TWD|CAD|AUD|MYR|THB|KRW|PHP|IDR|CHF|PLN|RON|SEK`, aa = "\\d{1,3}(?:[,.]\\d{3}){1,2}(?:[.,]\\d{2})?(?!\\d)|\\d{1,8}(?:[.,]\\d{1,2})?(?!\\d)", oa = RegExp(`(?<![A-Za-z])(${ia}) ?(${aa})|(?<![\\d.,-])(${aa}) ?(${ia})(?![A-Za-z])`, "gi");
function sa(e) {
	let t = /* @__PURE__ */ new Map();
	for (let [, n, r, i, a] of e.matchAll(oa)) {
		let e = (n ?? a).toUpperCase(), o = na[e] ?? (e === "NIS" ? "ILS" : e), s = ca(r ?? i, o);
		s && t.set(`${s} ${o}`, {
			minor: s,
			currency: o
		});
	}
	return t.size === 1 ? [...t.values()][0] : null;
}
function ca(e, t) {
	let [, n, r] = /^(.*?)(?:[.,](\d{1,2}))?$/.exec(e), i = Number(n.replace(/[.,]/g, ""));
	return ra.has(t) ? i : i * 100 + Number((r ?? "").padEnd(2, "0"));
}
var la = [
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
], ua = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]{0,6}", da = `(20\\d\\d)[-/.年](\\d{1,2})[-/.月](\\d{1,2})|(\\d{1,2})(?:st|nd|rd|th)? (${ua})(?:,? (20\\d\\d))?|(${ua}) (\\d{1,2})(?!\\d)(?:st|nd|rd|th)?(?:,? (20\\d\\d))?`, eo = [RegExp(`(?:(?<![a-z])(?:deadline|clos(?:es?|ing)|ends?|until|before|by)(?![a-z])|締切|〆切|截止|עד)[^\\n\\d]{0,25}?(?:${da})`, "i"), RegExp(`(?:${da})[^\\n\\d]{0,8}?(?:締切|〆切|まで|截止)`, "i")];
function to(e, t) {
	let n = t.toISOString().slice(0, 10);
	for (let t of eo) {
		let r = t.exec(e);
		if (!r) continue;
		let i = r[5] ?? r[7], a = i ? la.indexOf(i.slice(0, 3)) + 1 : Number(r[2]), o = Number(r[3] ?? r[4] ?? r[8]), s = r[1] ?? r[6] ?? r[9], c = (e) => new Date(Date.UTC(e, a - 1, o)).toISOString().slice(0, 10);
		if (a < 1 || a > 12 || new Date(Date.UTC(2028, a - 1, o)).getUTCDate() !== o) continue;
		let l = c(Number(s ?? n.slice(0, 4)));
		return !s && l < n ? c(Number(n.slice(0, 4)) + 1) : l;
	}
	return null;
}
// telegram/settings.ts
var no = ["he", "en"], ro = [
	"ILS",
	"USD",
	"EUR",
	"JPY"
], io = [
	"short",
	"normal",
	"full"
], ao = [
	"instant",
	"hourly",
	"daily"
], oo = [
	"any",
	"reach",
	"direct"
], so = {
	language: "he",
	currency: "ILS",
	detail: "normal",
	images: !0,
	categories: _.filter((e) => x.deals.includes(e)),
	frequency: "instant",
	quiet: null,
	urgent: !1,
	minScore: null,
	maxPremium: null,
	destinations: "any",
	digest: null
};
function co(e) {
	let t = new Set(e.categories);
	return Object.keys(x).find((e) => x[e].length === t.size && x[e].every((e) => t.has(e))) ?? null;
}
var lo = 1, uo = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_", H = 24, es = (e) => e === null ? 0 : e + 1, ts = (e) => e === 0 ? null : e - 1;
function ns(e) {
	let t = [], n = (e, n) => {
		for (let r = n - 1; r >= 0; r--) t.push(e >> r & 1);
	};
	n(lo, 4), n(no.indexOf(e.language), 2), n(ro.indexOf(e.currency), 3), n(io.indexOf(e.detail), 2), n(Number(e.images), 1), n(ao.indexOf(e.frequency), 2), n(es(e.quiet ? e.quiet.from : null), 5), n(e.quiet?.to ?? 0, 5), n(Number(e.urgent), 1), n(es(e.minScore), 7), n(es(e.maxPremium), 9), n(oo.indexOf(e.destinations), 2), n(es(e.digest), 5);
	for (let t of _) n(Number(e.categories.includes(t)), 1);
	for (; t.length % 6;) t.push(0);
	let r = "";
	for (let e = 0; e < t.length; e += 6) r += uo[parseInt(t.slice(e, e + 6).join(""), 2)];
	return r;
}
function rs(e) {
	if (!/^[\w-]{8,40}$/.test(e)) return null;
	let t = [...e].map((e) => uo.indexOf(e).toString(2).padStart(6, "0")).join(""), n = 0, r = (e) => parseInt(t.slice(n, n += e).padEnd(e, "0") || "0", 2);
	if (r(4) !== lo) return null;
	let i = no[r(2)], a = ro[r(3)], o = io[r(2)], s = r(1) === 1, c = ao[r(2)], l = ts(r(5)), u = r(5), d = r(1) === 1, f = ts(r(7)), p = ts(r(9)), m = oo[r(2)], h = ts(r(5)), g = _.filter(() => r(1) === 1);
	return !i || !a || !o || !c || !m || (l ?? 0) >= H || u >= H || (h ?? 0) >= H || (f ?? 0) > 100 ? null : {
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
function is(e) {
	let t = {
		...so,
		...e && typeof e == "object" ? e : {}
	};
	return {
		...t,
		categories: t.categories.filter(v)
	};
}
function as(e, t, n, r, i = !1) {
	let a = (e) => ({
		send: "no",
		because: e
	}), { card: o } = e, c = o?.supplier?.id ?? e.supplier?.id;
	if (c && n.muted.has(c) && e.category !== "risk") return a("muted");
	if (!s(e) && e.category !== "risk") return a("credibility");
	if (!(o && (n.followed.has(o.product.id) || n.saved.has(o.id)))) {
		if (!b(e).some((e) => v(e) && t.categories.includes(e))) return a("category");
		if (o && ee.has(e.category)) {
			if (t.minScore !== null && (o.verification.score ?? -1) < t.minScore) return a("score");
			if (t.maxPremium !== null && (o.price.premium ?? 1e400) > t.maxPremium) return a("premium");
			let e = S(o.shipping.israel) === !0;
			if (t.destinations === "direct" && !e || t.destinations === "reach" && !e && S(o.shipping.shipmycards) !== !0) return a("destination");
		}
	}
	let l = e.critical === !0;
	return t.quiet && os(t.quiet, U(r)) && !(t.urgent && l) ? {
		send: "later",
		at: ls(r, t.quiet.to)
	} : l || i || t.frequency === "instant" ? { send: "now" } : {
		send: "later",
		at: t.frequency === "hourly" ? ls(r, (U(r) + 1) % H) : ls(r, t.digest ?? 8)
	};
}
var os = ({ from: e, to: t }, n) => e <= t ? e <= n && n < t : n >= e || n < t, ss = new Intl.DateTimeFormat("en-CA", {
	timeZone: "Asia/Jerusalem",
	year: "numeric",
	month: "2-digit",
	day: "2-digit",
	hour: "2-digit",
	hourCycle: "h23"
}), cs = (e, t) => ss.formatToParts(e).find((e) => e.type === t).value, U = (e) => Number(cs(e, "hour")), W = (e) => `${cs(e, "year")}-${cs(e, "month")}-${cs(e, "day")}`;
function ls(e, t) {
	let n = Math.floor(e / 36e5) * 36e5;
	do
		n += 36e5;
	while (U(n) !== t && n - e < 936e5);
	return n;
}
// telegram/screens.ts
var us = {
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
	mail: ["📬 Shops' mails", "📬 מיילים מחנויות"],
	"mail.none": ["Not connected yet. /mail new makes a key for the script in your Google account.", "עוד לא מחובר. הפקודה /mail new יוצרת מפתח לתוכנית שבחשבון Google שלך."],
	"mail.ready": ["A key exists. Last mail: {when}. /mail new makes another key, and the old one stops working.", "יש מפתח. מייל אחרון: {when}. הפקודה /mail new יוצרת מפתח אחר, והקודם מפסיק לעבוד."],
	"mail.never": ["none yet", "עוד לא הגיע"],
	"mail.key": ["Paste these two into the script. The key is shown only this once, and any earlier key no longer works.", "את שני אלה מדביקים בתוכנית. המפתח מוצג רק הפעם, ומפתח קודם כבר לא עובד."],
	"mail.address": ["Address", "כתובת"],
	"mail.secret": ["Key", "מפתח"],
	"mail.hide": ["After pasting, delete this message. Whoever has the key can send you pushes in the shops' name.", "אחרי ההדבקה כדאי למחוק את ההודעה הזאת. מי שמחזיק במפתח יכול לשלוח לך פושים בשם החנויות."],
	unknown: ["I don't know this command.", "אני לא מכיר את הפקודה הזאת."],
	"toast.saved": ["Saved", "נשמר"],
	"toast.unsaved": ["Removed from the list", "הוסר מהרשימה"],
	"toast.followed": ["You will hear every change of this product", "כל שינוי במוצר יגיע לכאן"],
	"toast.unfollowed": ["No longer followed", "המעקב הופסק"],
	"toast.muted": ["This shop was muted", "החנות הושתקה"],
	"toast.unmuted": ["This shop is heard again", "החנות כבר לא מושתקת"]
}, G = (e, t, n = {}) => us[t][+(e.language === "he")].replace(/\{(\w+)\}/g, (e, t) => String(n[t] ?? "")), K = (e) => new w(e.settings, e.data.rates), ds = (e, t, n) => ({
	text: G(e.settings, t),
	callback_data: n
}), q = (e) => [{
	text: K(e).t("button.menu"),
	callback_data: "m"
}], J = (e, t) => ({
	text: e,
	photo: null,
	buttons: t.filter((e) => e.length)
}), ec = [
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
	"help",
	"mail"
];
function tc(e) {
	let t = K(e);
	return J(I(t, [
		[`🍥 ${A(G(e.settings, "menu.title"))}`],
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
		].map((t) => t.map((t) => ds(e, t, `l:${t}:0`))),
		[{
			text: t.t("button.app"),
			web_app: { url: D.app(e.settings, "cases") },
			style: "primary"
		}],
		[{
			text: G(e.settings, "site"),
			url: T
		}]
	]);
}
function nc(e, t) {
	let n = new w(e), r = [A(G(e, "mail"))];
	if (!("key" in t)) return J(I(n, [r, [t.ready ? G(e, "mail.ready", { when: t.last ? n.moment(new Date(t.last).toISOString()) : G(e, "mail.never") }) : G(e, "mail.none")]]), []);
	let i = (t, n) => [`${A(G(e, t))}`, `<code>${C(n)}</code>`];
	return J(I(n, [
		r,
		[G(e, "mail.key")],
		i("mail.address", t.address),
		i("mail.secret", t.key),
		[G(e, "mail.hide")]
	]), []);
}
function rc(e) {
	return J(I(K(e), [
		[A(G(e.settings, "help"))],
		ec.map((t) => `/${t} · ${G(e.settings, t).replace(/^\S+ /, "")}`),
		[G(e.settings, "help.text")]
	]), [q(e)]);
}
var ic = (e, t) => t.map((t) => e.data.cards.find((e) => e.id === t)).filter((e) => e !== void 0), ac = (e, t) => ic(e, [...new Set(e.recent.filter((e) => t.includes(e.category) && e.card).map((e) => e.card.id))]);
function oc(e, t) {
	let n = e.data.cards.filter((t) => a(t.supplier) || e.marks.saved.has(t.id));
	if (t === "onepiece") return n.filter((e) => e.active && m(e)).toSorted(f);
	let r = n.filter((e) => e.active && p(e));
	switch (t) {
		case "hot": return r.filter((e) => d.has(e.tier)).toSorted(f);
		case "latest": return r.filter((e) => e.verification.found_at).toSorted((e, t) => Date.parse(t.verification.found_at) - Date.parse(e.verification.found_at)).slice(0, 30);
		case "english": return r.filter((e) => e.product.language === "en").toSorted(f);
		case "japanese": return r.filter((e) => e.product.language === "ja").toSorted(f);
		case "cases": return r.filter((e) => h(e) && l.has(e.purchase.state)).toSorted(f);
		case "drops": return r.filter((e) => (e.price.change ?? 0) < 0).toSorted((e, t) => Number(c(t)) - Number(c(e)) || e.price.change - t.price.change);
		case "restocks": return ac(e, ["restock"]).filter((e) => l.has(e.purchase.state));
		case "watchlist": return n.filter((t) => e.marks.saved.has(t.id)).toSorted(f);
		default: return null;
	}
}
function sc(e, t, n, r, i) {
	let a = K(e);
	return [...n > 0 ? [{
		text: a.t("button.previous"),
		callback_data: `${t}:${n - 1}`
	}] : [], ...(n + 1) * i < r ? [{
		text: a.t("button.next"),
		callback_data: `${t}:${n + 1}`
	}] : []];
}
function cc(e, t, n) {
	let r = K(e), i = oc(e, t) ?? [], o = [A(G(e.settings, t))];
	if (!i.length) {
		if (o.push(G(e.settings, t === "hot" ? "empty.hot" : t === "watchlist" ? "empty.watchlist" : "empty")), t === "hot" && (i = e.data.cards.filter((e) => e.active && e.tier === "interesting" && p(e) && a(e.supplier)).toSorted(f).slice(0, 3)), !i.length) return J(I(r, [o, ...t === "watchlist" ? uc(e) : []]), [[{
			text: r.t("button.app"),
			web_app: { url: D.app(e.settings, "cases") }
		}], q(e)]);
		o.push(A(G(e.settings, "empty.hot.near")));
	}
	let s = Math.min(n, i.length - 1), l = i[s];
	o[0] += ` · ${G(e.settings, "at", {
		i: s + 1,
		n: i.length
	})}`;
	let u = (n, r) => ({
		text: G(e.settings, r),
		callback_data: `l:${t}:${n}`
	}), d = s > 0 ? [u(s - 1, "previous")] : [], m = s + 1 < i.length ? [u(s + 1, "next")] : [], h = O(l.url), g = [
		r.he ? [...m, ...d] : [...d, ...m],
		[...h ? [{
			text: r.t("button.buy"),
			url: h,
			...c(l) && { style: "primary" }
		}] : [], {
			text: r.t("button.details"),
			callback_data: `c:${k(l.id)}:${t}:${s}`
		}],
		[{
			text: r.t("button.app"),
			web_app: { url: D.app(e.settings, lc.has(t) ? t : "all", k(l.id)) }
		}],
		q(e)
	], _ = nr(l, e.settings, {
		rates: e.data.rates,
		under: g
	}, r.lines(o)), v = t === "watchlist" ? uc(e) : [];
	return v.some((e) => e.length) ? {
		..._,
		text: `${_.text}

${I(r, v)}`
	} : _;
}
var lc = /* @__PURE__ */ new Set([
	"cases",
	"hot",
	"onepiece"
]);
function uc(e) {
	let t = K(e), n = e.data.products.filter((t) => e.marks.followed.has(t.id)).map((e) => `🔔 ${t.keep(C(j([e.code, e.name])))} · ${t.edition(e.language)}`), r = e.data.suppliers.filter((t) => e.marks.muted.has(t.id)).map((e) => `🔇 ${M(t, e.name)}`);
	return [n.length ? [A(G(e.settings, "following")), ...n] : [], r.length ? [A(G(e.settings, "muted")), ...r] : []];
}
function dc(e, t, n, r) {
	let i = e.data.cards.find((e) => k(e.id) === t), a = [...n ? [{
		text: K(e).t("button.back"),
		callback_data: `l:${n}:${r ?? 0}`
	}] : [], ...q(e)];
	return i ? nn(i, e.settings, {
		rates: e.data.rates,
		marks: e.marks,
		under: [a]
	}) : J(G(e.settings, "gone"), [a]);
}
function el(e, t) {
	let n = K(e), r = e.data.cards.filter((e) => e.active && p(e) && a(e.supplier) && l.has(e.purchase.state) && e.price.minor !== null && e.price.kind !== "deposit"), i = /* @__PURE__ */ new Map();
	for (let e of r) {
		let t = `${e.product.id}|${e.product.unit ?? ""}`;
		i.set(t, [...i.get(t) ?? [], e]);
	}
	let o = (e) => j([
		e.product.code ?? e.product.name,
		n.unit(e.product.unit),
		n.edition(e.product.language)
	]), s = (e) => e.toSorted((e, t) => (e.price.ils ?? 1e400) - (t.price.ils ?? 1e400)), c = t ? [...i].find(([e]) => k(e) === t)?.[1] : void 0;
	if (!c) {
		let t = [...i].toSorted((e, t) => t[1].length - e[1].length).slice(0, 12);
		return J(I(n, [[A(G(e.settings, "prices"))], [G(e.settings, t.length ? "prices.pick" : "empty")]]), [...t.map(([e, t]) => [{
			text: `${o(t[0])} (${t.length})`,
			callback_data: `p:${k(e)}`
		}]), q(e)]);
	}
	let u = s(c).slice(0, 8), d = u.map((e, t) => {
		let r = e.supplier;
		return [
			`${t + 1}. ${A(n.both({
				minor: e.price.minor,
				currency: e.price.currency
			}, e.price.ils))}${N(n, e) ? ` · ${N(n, e)}` : ""}`,
			j([r && M(n, r.name), r && (r.credibility === null ? n.t("credibility.none") : n.t("credibility", { n: r.credibility }))]),
			F(n, {
				...e.shipping,
				cost_ils: null
			})
		];
	});
	return J(I(n, [[A(C(o(u[0]))), G(e.settings, "prices.lead")], ...d]), [
		...R(u.map((e, t) => ({
			text: `${t + 1}`,
			callback_data: `c:${k(e.id)}:prices:0`
		})), 4),
		[{
			text: n.t("button.compare"),
			url: D.prices(u[0].product.id)
		}],
		[{
			text: n.t("button.back"),
			callback_data: "l:prices:0"
		}, ...q(e)]
	]);
}
var Y = 8;
function tl(e, t, n) {
	let r = K(e), i = e.data.suppliers.filter((e) => a(e) && (t === "suppliers" || S(e[t]) === !0)).toSorted((e, t) => (t.credibility ?? -1) - (e.credibility ?? -1) || e.name.localeCompare(t.name)), o = Math.min(n, Math.max(0, Math.ceil(i.length / Y) - 1)), s = i.slice(o * Y, (o + 1) * Y), c = s.map((e, t) => `${o * Y + t + 1}. ${A(M(r, e.name))} ${j([r.country(e.country), e.credibility === null ? r.t("credibility.none") : r.t("credibility", { n: e.credibility })])}`);
	return J(I(r, [[A(G(e.settings, t)), i.length ? G(e.settings, "count", {
		from: o * Y + 1,
		to: o * Y + s.length,
		n: i.length
	}) : G(e.settings, "empty")], c]), [
		...R(s.map((e, n) => ({
			text: `${o * Y + n + 1}`,
			callback_data: `s:${e.id}:${t}:${o}`
		})), 4),
		sc(e, `l:${t}`, o, i.length, Y),
		q(e)
	]);
}
function nl(e, t, n, r) {
	let i = K(e), a = [...n ? [{
		text: i.t("button.back"),
		callback_data: `l:${n}:${r ?? 0}`
	}] : [], ...q(e)], o = e.data.suppliers.find((e) => e.id === t);
	if (!o) return J(G(e.settings, "gone"), [a]);
	let s = e.data.cards.filter((e) => e.active && e.supplier?.id === t).toSorted(f).slice(0, 5), c = O(o.url);
	return J(I(i, [
		P(i, o),
		[F(i, o)],
		...s.map((e, t) => [`${t + 1}. ${ir(i, e)}`])
	]), [
		s.map((e, t) => ({
			text: `${t + 1}`,
			callback_data: `c:${k(e.id)}`
		})),
		c ? [{
			text: i.t("button.buy"),
			url: c,
			style: "primary"
		}] : [],
		[
			{
				text: i.t("button.shop"),
				url: D.shop(t)
			},
			{
				text: i.t("button.reviews"),
				url: D.reviews(t)
			},
			{
				text: i.t("button.shipping"),
				url: D.shipping(t)
			}
		],
		[{
			text: i.t(e.marks.muted.has(t) ? "button.muted" : "button.mute"),
			callback_data: `mu:${t}`
		}],
		a
	]);
}
function rl(e, t) {
	let n = K(e).pick(t.title);
	if (e.data.releases.filter((t) => K(e).pick(t.title) === n).length < 2) return C(n);
	let r = /naruto-cardgame\.com\/(jp|en)\//.exec(t.url ?? "")?.[1];
	return C(n) + (r ? ` ${r === "jp" ? "🇯🇵" : "🇬🇧"}` : "");
}
function il(e) {
	let t = K(e), n = W(e.now), r = e.data.releases.filter((e) => e.date >= n).toSorted((e, t) => e.date.localeCompare(t.date)).slice(0, 12);
	return J(I(t, [[A(G(e.settings, "releases"))], ...r.length ? r.map((n) => [`${A(t.day(n.date))}`, `${O(n.url) ? `<a href="${C(n.url)}">${rl(e, n)}</a>` : rl(e, n)}`]) : [[G(e.settings, "releases.none")]]]), [q(e)]);
}
function al(e) {
	let t = K(e), n = e.health, r = n?.worker.status ?? null, i = n?.counts;
	return J(I(t, [
		[`${r === "ok" ? "🟢" : r === "late" ? "🟡" : r === "stopped" ? "🔴" : "⚪"} ${A(G(e.settings, r ? `status.${r}` : "status.unknown"))}`],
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
		n?.incidents?.length ? [A(G(e.settings, "status.incidents")), ...n.incidents.slice(0, 3).map((e) => `• ${t.moment(e.at)}: ${C(t.pick(e.what))}`)] : [],
		[`<i>${G(e.settings, "status.polling")}</i>`]
	]), [[{
		text: t.t("button.health"),
		url: D.health
	}], q(e)]);
}
var ol = /* @__PURE__ */ new Set([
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
]), sl = /* @__PURE__ */ new Set([
	"booster_box",
	"booster_case",
	"starter_display",
	"display"
]);
function cl(e, t) {
	let n = K(e), r = [...new Map(e.recent.filter((n) => s(n) && Date.parse(n.at) >= t && b(n).some((e) => ol.has(e)) && !e.marks.muted.has(n.card?.supplier?.id ?? n.supplier?.id ?? "") && !n.tags?.some((e) => e === "test" || e === "roundup")).toReversed().map((e) => [e.key, e])).values()].toSorted((e, t) => e.priority - t.priority || t.at.localeCompare(e.at)), i = (e) => S(e.shipping.israel) || S(e.shipping.shipmycards) ? 2 : S(e.shipping.israel) === !1 && S(e.shipping.shipmycards) !== null ? 0 : 1, o = (t, n) => e.data.cards.filter((n) => n.active && l.has(n.purchase.state) && t(n) && a(n.supplier) && n.price.minor !== null && n.price.kind !== "deposit" && i(n) > 0 && !e.marks.muted.has(n.supplier?.id ?? "")).toSorted((e, t) => Number(c(t)) - Number(c(e)) || (e.price.premium ?? 999) - (t.price.premium ?? 999) || i(t) - i(e) || (e.price.ils ?? 1e9) - (t.price.ils ?? 1e9)).slice(0, n), u = o((e) => p(e) && sl.has(e.product.unit ?? ""), 3), d = e.settings.categories.includes("one_piece") ? o(m, 2) : [], f = [...u, ...d], h = (e) => [`${f.indexOf(e) + 1}. ${ir(n, e)}`, F(n, {
		...e.shipping,
		cost_ils: null
	})], g = e.data.cards.filter((t) => a(t.supplier) && (p(t) || m(t) && e.settings.categories.includes("one_piece"))), _ = (e) => g.filter((t) => e(t.active ? t.purchase.state : "sold_out")).length, v = e.health?.worker.last_ok_at ?? e.data.generated_at, y = r.slice(0, 5), ee = W(e.now), x = e.data.cards.filter((t) => t.active && p(t) && a(t.supplier) && t.purchase.deadline && t.purchase.deadline >= ee && t.purchase.deadline <= W(e.now + 2592e5)).toSorted((e, t) => e.purchase.deadline.localeCompare(t.purchase.deadline)).slice(0, 2);
	return {
		silent: !r.length,
		...J(I(n, [
			[`🧭 ${A(G(e.settings, "round.title"))} · ${n.moment(new Date(e.now).toISOString())}`],
			r.length ? [
				A(G(e.settings, "round.news")),
				...y.map((e) => `${n.category(e.category).icon} ${C(n.pick(e.title))}`),
				r.length > y.length ? G(e.settings, "round.more", { n: r.length - y.length }) : ""
			].filter(Boolean) : [G(e.settings, "round.quiet", { when: n.moment(v) })],
			...u.length ? [] : [[G(e.settings, "round.none")]],
			...u.length ? [[A(G(e.settings, "round.now"))], ...u.map(h)] : [],
			...d.length ? [[A(G(e.settings, "onepiece"))], ...d.map(h)] : [],
			[`👀 ${G(e.settings, "round.watched", {
				open: _((e) => l.has(e)),
				soon: _((e) => !l.has(e) && e !== "sold_out"),
				out: _((e) => e === "sold_out")
			})}`],
			x.map((t) => `⏰ ${n.day(t.purchase.deadline)}: ${G(e.settings, "digest.closes", {
				name: j([C(t.product.code ?? t.product.name), n.unit(t.product.unit)]),
				shop: M(n, t.supplier?.name ?? "")
			})}`)
		]), [
			f.map((e, t) => ({
				text: `${t + 1}`,
				callback_data: `c:${k(e.id)}`
			})),
			[{
				text: n.t("button.app"),
				web_app: { url: D.app(e.settings, "boxes") },
				style: "primary"
			}],
			q(e)
		]),
		photo: e.settings.images && u[0] ? ue(u[0].product.id, u[0].product.unit) : null
	};
}
var ll = 12096e5;
function ul(e, t = !1) {
	let n = K(e), r = e.recent.filter((e) => {
		let t = e.card?.supplier ?? e.supplier;
		return !t || a(t);
	}), i = /* @__PURE__ */ new Map();
	for (let e of new Map(r.map((e) => [`${e.category}|${e.key}`, e])).values()) v(e.category) && i.set(e.category, (i.get(e.category) ?? 0) + 1);
	let o = _.filter((e) => i.has(e)).map((e) => `${n.category(e).icon} ${n.category(e).name}: ${A(String(i.get(e)))}`), s = [...new Map(r.filter((e) => e.card?.active && e.category !== "needs_verification").map((e) => [e.card.id, e])).values()].toSorted((e, t) => e.priority - t.priority || f(e.card, t.card)).slice(0, 5), c = r.filter((e) => !e.card && [
		"official",
		"new_product",
		"risk",
		"shipping_update"
	].includes(e.category)).slice(0, 5), l = W(e.now), u = W(e.now + ll), d = [...e.data.releases.filter((e) => e.date >= l && e.date <= u).map((t) => ({
		date: t.date,
		text: rl(e, t)
	})), ...e.data.cards.filter((e) => e.active && p(e) && a(e.supplier) && e.purchase.deadline && e.purchase.deadline >= l && e.purchase.deadline <= u).map((t) => ({
		date: t.purchase.deadline,
		text: G(e.settings, "digest.closes", {
			name: j([C(t.product.code ?? t.product.name), n.unit(t.product.unit)]),
			shop: M(n, t.supplier?.name ?? "")
		})
	}))].toSorted((e, t) => e.date.localeCompare(t.date)).slice(0, 6), m = e.health?.counts?.sources_failing;
	return J(I(n, [
		[t && `🧪 <i>${n.t("example")}</i>`, `📰 ${A(G(e.settings, "digest.title"))} · ${n.day(new Date(e.now).toISOString())}`].filter((e) => !!e),
		o.length ? o : [G(e.settings, "digest.quiet")],
		s.length ? [A(G(e.settings, "digest.best")), ...s.map((e, t) => `${t + 1}. ${ir(n, e.card)}`)] : [],
		c.map((e) => `${n.category(e.category).icon} ${C(n.pick(e.title))}`),
		d.length ? [A(G(e.settings, "digest.dates")), ...d.map((e) => `📅 ${n.day(e.date)}: ${e.text}`)] : [],
		m ? [`⚠️ ${G(e.settings, "digest.failed", { n: m })}`] : []
	]), [
		t ? [] : s.map((e, t) => ({
			text: `${t + 1}`,
			callback_data: `c:${k(e.card.id)}`
		})),
		[{
			text: G(e.settings, "digest.report"),
			url: D.report(l)
		}],
		q(e)
	]);
}
var dl = (e) => `${String(e).padStart(2, "0")}:00`, eu = (e, t) => G(e, t ? "on" : "off"), tu = [
	{
		id: "language",
		text: (e) => G(e, "set.language"),
		press: (e) => ({ language: e.language === "he" ? "en" : "he" })
	},
	{
		id: "currency",
		text: (e) => G(e, "set.currency", { x: e.currency }),
		press: (e) => ({ currency: X(ro, e.currency) })
	},
	{
		id: "detail",
		text: (e) => G(e, "set.detail", { x: G(e, `detail.${e.detail}`) }),
		press: (e) => ({ detail: X(io, e.detail) })
	},
	{
		id: "images",
		text: (e) => G(e, "set.images", { x: eu(e, e.images) }),
		press: (e) => ({ images: !e.images })
	},
	{
		id: "frequency",
		text: (e) => G(e, "set.frequency", { x: G(e, `frequency.${e.frequency}`) }),
		press: (e) => ({ frequency: X(ao, e.frequency) })
	},
	{
		id: "digest",
		text: (e) => G(e, "set.digest", { x: e.digest === null ? G(e, "off") : dl(e.digest) }),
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
		text: (e) => G(e, "set.quiet", { x: e.quiet ? `⁦${dl(e.quiet.from)}–${dl(e.quiet.to)}⁩` : G(e, "off") }),
		press: (e) => ({ quiet: nu[(nu.findIndex((t) => t?.from === e.quiet?.from && t?.to === e.quiet?.to) + 1) % nu.length] })
	},
	{
		id: "urgent",
		text: (e) => G(e, "set.urgent", { x: eu(e, e.urgent) }),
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
		press: (e) => ({ destinations: X(oo, e.destinations) })
	}
], nu = [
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
function ru(e, t, n = "") {
	if (t === "mode") return Object.hasOwn(x, n) ? {
		...e,
		categories: [...x[n]]
	} : null;
	if (t === "category") return v(n) ? {
		...e,
		categories: _.filter((t) => t === n !== e.categories.includes(t))
	} : null;
	let r = tu.find((e) => e.id === t);
	return r ? {
		...e,
		...r.press(e)
	} : null;
}
var iu = (e, t) => {
	let n = co(t);
	return [
		`${G(t, "set.mode")}: ${A(G(t, n ? `mode.${n}` : "mode.own"))}`,
		...n ? [] : [t.categories.map((t) => e.category(t).name).join(", ") || G(t, "off")],
		...tu.map((e) => e.text(t))
	];
};
function au(e) {
	let t = e.settings, n = co(t);
	return J(I(K(e), [[`⚙️ ${A(G(t, "set.title"))}`, G(t, "set.lead")], [`${G(t, "set.mode")}: ${A(G(t, n ? `mode.${n}` : "mode.own"))}`]]), [
		Object.keys(x).map((e) => ({
			text: G(t, `mode.${e}`),
			callback_data: `st:mode:${e}`,
			...e === n && { style: "success" }
		})),
		[{
			text: G(t, "set.categories", { n: t.categories.length }),
			callback_data: "sc"
		}],
		...R(tu.map((e) => ({
			text: e.text(t),
			callback_data: `st:${e.id}`
		})), 1),
		[{
			text: G(t, "set.site"),
			url: `${T}#/alerts?bot=${ns(t)}`
		}],
		q(e)
	]);
}
function ou(e) {
	let t = e.settings, n = K(e), r = _.map((e) => ({
		text: `${t.categories.includes(e) ? "✅" : "▫️"} ${g[e][t.language === "he" ? 2 : 1]}`,
		callback_data: `st:category:${e}`
	}));
	return J(I(n, [[A(G(t, "set.categories", { n: t.categories.length }))], [G(t, "set.lead")]]), [...R(r, 2), [{
		text: n.t("button.back"),
		callback_data: "l:settings:0"
	}, ...q(e)]]);
}
function su(e) {
	return J(I(new w(e), [[A(G(e, "set.proposed"))], iu(new w(e), e)]), [[{
		text: G(e, "set.apply"),
		callback_data: `ap:${ns(e)}`,
		style: "success"
	}, {
		text: G(e, "set.cancel"),
		callback_data: "l:settings:0"
	}]]);
}
function cu(e, t) {
	let n = K(e), r = e.settings, i = ai(t, {
		products: e.data.products,
		shops: e.data.suppliers.map((e) => ({
			id: e.id,
			name: e.name,
			site: e.url
		}))
	}, new Date(e.now));
	if (!i.about) return J(G(r, "post.other"), [q(e)]);
	let a = (e) => e[+!!n.he], o = (t) => M(n, e.data.suppliers.find((e) => e.id === t)?.name ?? t), s = e.data.cards.find((e) => e.product.id === i.product && e.product.unit === i.unit && e.price.reference), c = s?.price.reference ?? null, l = (t) => {
		let n = t.currency === "ILS" ? 1 : e.data.rates[t.currency];
		return n ? t.minor / (t.currency === "JPY" || t.currency === "KRW" ? 1 : 100) * n : null;
	}, u = i.price && (i.quantity ?? 1) === 1 ? l(i.price) : null, d = c && l(c), f = u !== null && d ? (u / d - 1) * 100 : null, p = oi(i, f), m = e.data.products.find((e) => e.id === p.product), h = f === null || !c ? null : {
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
	return J(I(n, [
		[G(r, "post.title"), `${g} ${A(a(ar[p.verdict]))}`],
		[
			j([
				m && n.keep(C(m.code ?? m.name)),
				n.unit(p.unit),
				p.language && n.edition(p.language),
				p.quantity && `×${p.quantity}`
			]) || null,
			p.price && `💰 ${A(n.both(p.price))}${h ? ` · ${N(n, h)}` : ""}`,
			p.deadline && `⏰ ${n.t("deadline", { date: n.day(p.deadline) })}`,
			p.shop && `🏪 ${G(r, "post.shop", { name: o(p.shop) })}`,
			...p.named.slice(0, 3).map((e) => `🏪 ${G(r, "post.named", { name: o(e) })}`)
		],
		p.warnings.length ? [A(G(r, "post.risks")), ...p.warnings.map((e) => `⚠️ ${a(or[e])}`)] : [],
		p.missing.length ? [A(G(r, "post.missing")), ...p.missing.map((e) => `• ${a(sr[e])}`)] : [],
		[`<i>${G(r, "post.kept")}</i>`]
	]), [[...p.product ? [{
		text: n.t("button.compare"),
		url: D.prices(p.product)
	}] : [], ...p.shop ? [{
		text: n.t("button.shop"),
		callback_data: `s:${p.shop}`
	}] : []], q(e)]);
}
function lu(e, t, n = 0) {
	switch (t) {
		case "start":
		case "menu": return tc(e);
		case "help": return rc(e);
		case "prices": return el(e, null);
		case "israel":
		case "usa":
		case "shipmycards":
		case "suppliers": return tl(e, t, n);
		case "releases": return il(e);
		case "status": return al(e);
		case "daily": return ul(e);
		case "settings": return au(e);
		default: return oc(e, t) ? cc(e, t, n) : null;
	}
}
// telegram/deliver.ts
var uu = 36e5, du = 72 * uu, ed = 10, td = 40, nd = 8;
async function Z({ call: t, chat: i }, a, o) {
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
async function rd({ call: t, chat: n }, i, a) {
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
async function id(e, t) {
	let { store: n } = e, { settings: r, marks: i, now: a } = t, o = {
		rates: t.data.rates,
		marks: i
	}, s = await n.take(a, td), c = [], l = [], u = [];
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
		let n = as(t, r, i, a, e.status !== "new");
		a - Date.parse(t.at) > du ? l.push({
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
				await rd(e, c.message_id, dn({
					...i,
					category: s.category
				}, r, o, l)), await n.settle([{
					id: t.id,
					status: "edited"
				}], a);
				continue;
			} catch (e) {
				if (ad(e)) {
					await n.settle([od(t, e, a)], a);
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
	let d = c.length > nd ? c.filter((e) => e.event.critical) : c, f = c.filter((e) => !d.includes(e));
	for (let [t, i] of d.entries()) {
		let s = await n.earlier(i.event.key);
		try {
			let t = await Z(e, dn(i.event, r, o), s?.message_id);
			await n.settle([{
				id: i.row.id,
				status: "sent",
				message_id: t,
				alone: !0
			}], a);
		} catch (e) {
			let r = ad(e) ? [...d.slice(t), ...f] : [i];
			if (await n.settle(r.map((t) => od(t.row, e, a, t === i)), a), r.length > 1 || ad(e)) return;
		}
	}
	for (let t = 0; t < f.length; t += 10) {
		let i = f.slice(t, t + 10);
		try {
			let t = await Z(e, rr(i.map((e) => e.event), r, o));
			await n.settle(i.map((e) => ({
				id: e.row.id,
				status: "sent",
				message_id: t
			})), a);
		} catch (e) {
			await n.settle(f.slice(t).map((t) => od(t.row, e, a)), a);
			return;
		}
	}
}
var ad = (t) => !(t instanceof e) || t.code === 0 || t.code === 429 || t.code >= 500 || t.code === 401 || t.code === 403;
function od(t, n, r, i = !0) {
	let a = n instanceof Error ? n.message.slice(0, 200) : "error", o = n instanceof e && n.retryAfter ? n.retryAfter * 1e3 : Math.min(2 ** t.attempts * 6e4, 6 * uu), s = i && t.attempts + 1 >= ed;
	return {
		id: t.id,
		status: s ? "dead" : "retry",
		next_at: r + o,
		failed: i,
		note: a
	};
}
function sd({ digest: e }, t, n) {
	if (e === null || t === W(n)) return !1;
	let r = U(n);
	return r >= e && r <= e + 5;
}
async function cd(e, t) {
	await Z(e, ul(t)), await e.store.put("digest_day", W(t.now));
}
var ld = [
	8,
	11,
	14,
	17,
	20,
	23
];
function ud(e, t, n) {
	let r = U(n);
	if (!e.categories.includes("roundup") || e.quiet && os(e.quiet, r) || r < ld[0]) return null;
	let i = `${W(n)} ${ld.findLast((e) => e <= r)}`;
	return t?.startsWith(i + " ") ? null : i;
}
async function dd(e, t, n, r) {
	let i = Number(r?.split(" ")[2] ?? 0);
	await Z(e, cl(t, Math.max(i, t.now - 24 * uu))), await e.store.put("round", `${n} ${t.now}`);
}
async function ef(e, t, n, r, i) {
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
	return t.categories.includes("health") && await Z(e, dn({
		id: "watch",
		key: "health:monitor",
		at: l,
		category: "health",
		priority: 1,
		title: c
	}, t)), await (s ? e.store.put("stopped_since", a) : e.store.drop("stopped_since")), s;
}
var tf = (e) => (/* @__PURE__ */ new Date(e - du)).toISOString(), nf = (e) => {
	let t = [...e.replace(/[\p{C}\p{Z}\s]+/gu, " ").trim()];
	return t.length > 200 ? `${t.slice(0, 199).join("")}…` : t.join("");
};
function rf(e) {
	if (e.length > 2e4) return null;
	let t;
	try {
		t = JSON.parse(e);
	} catch {
		return null;
	}
	let { id: n, from: r, subject: i, at: a } = t ?? {};
	return typeof n != "string" || !/^[\w-]{1,100}$/.test(n) || typeof r != "string" || typeof i != "string" || typeof a != "string" || Number.isNaN(Date.parse(a)) ? null : {
		id: n,
		from: r,
		subject: i,
		at: a
	};
}
var af = (e) => new URL(e).hostname.replace(/^www\./, "");
function of(e, t) {
	let n = t.filter((t) => {
		let n = O(t.url);
		return n && /^\/(?:[a-z]{2}(?:[-_][a-z]{2})?\/?)?$/i.test(new URL(n).pathname) && (e === af(n) || e.endsWith(`.${af(n)}`));
	});
	return n.length === 1 ? n[0] : null;
}
function sf(e, t, n, r) {
	let i = new w(n, t.rates), a = /@([a-z0-9.-]+\.[a-z0-9-]{2,})>?\s*$/i.exec(e.from)?.[1]?.toLowerCase() ?? null, o = a ? of(a, t.suppliers) : null;
	if (o && r.has(o.id)) return null;
	let s = (e) => `<code>${C(nf(e))}</code>`, c = O(o?.url);
	return {
		text: I(i, [[
			`📬 ${o ? A(i.t("mail.from", { name: M(i, o.name) })) : i.t("mail.from", { name: s(a ?? "?") })}`,
			o ? null : `✍️ ${s(e.from.replace(/<[^<>]*>\s*$/, ""))}`,
			nf(e.subject) && s(e.subject),
			o?.credibility == null ? null : `🛡 ${o.credibility}/100`,
			`🕐 ${i.moment(e.at)}`
		]]),
		photo: null,
		buttons: o ? [[...c ? [{
			text: i.t("button.to_shop"),
			url: c,
			style: "primary"
		}] : [], {
			text: i.t("button.shop"),
			url: D.shop(o.id)
		}]] : []
	};
}
// telegram/examples.ts
var cf = {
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
function lf(e = /* @__PURE__ */ new Date()) {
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
		supplier: cf,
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
var uf = (e) => ({
	minor: e,
	currency: "USD"
}), df = {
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
			before: uf(13900),
			after: uf(10900)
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
		supplier: cf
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
		supplier: cf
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
			...cf,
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
}, ep = /* @__PURE__ */ new Set([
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
function tp(e, t = /* @__PURE__ */ new Date()) {
	let n = lf(t), r = df[e]?.(n);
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
		card: ep.has(e) ? null : {
			...n,
			...r?.card
		}
	};
}
var np = (e = /* @__PURE__ */ new Date()) => [
	"price_drop",
	"new_supplier",
	"shipping_update",
	"sealed_case"
].map((t) => tp(t, e)), rp = "('new', 'later', 'retry', 'sending')", ip = class {
	db;
	constructor(e) {
		this.db = e;
	}
	async memory() {
		let [e, t] = await this.db.batch([this.db.prepare("SELECT key, value FROM meta"), this.db.prepare("SELECT kind, id FROM marks")]), n = new Map(e.results.map((e) => [e.key, e.value])), r = (e) => new Set(t.results.filter((t) => t.kind === e).map((e) => e.id)), i = n.get("settings");
		return {
			meta: n,
			settings: is(i ? JSON.parse(i) : null),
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
		let { results: n } = await this.db.prepare(`UPDATE events SET status = 'sending', next_at = ?, note = status WHERE id IN (SELECT id FROM events WHERE status IN ${rp} AND next_at <= ? ORDER BY at LIMIT ?) RETURNING id, key, json, note AS status, attempts`).bind(e + 6e5, e, t).all();
		return n;
	}
	async due(e) {
		return await this.db.prepare(`SELECT 1 AS yes FROM events WHERE status IN ${rp} AND next_at <= ? LIMIT 1`).bind(e).first() !== null;
	}
	async settle(e, t) {
		e.length && await this.db.batch(e.map((e) => this.db.prepare("UPDATE events SET status = ?, next_at = ?, message_id = COALESCE(?, message_id), alone = ?, sent_at = CASE WHEN ? THEN ? ELSE sent_at END, attempts = attempts + ?, note = ? WHERE id = ?").bind(e.status, e.next_at ?? 0, e.message_id ?? null, Number(e.alone ?? !1), Number(e.status === "sent"), t, Number(e.failed ?? !1), e.note ?? null, e.id)));
	}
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
		let t = await this.db.prepare(`SELECT SUM(status = 'sent' AND sent_at > ?1) AS sent, SUM(status IN ${rp}) AS waiting, SUM(status = 'dead' AND at > ?2) AS failed FROM events`).bind(e - 864e5, (/* @__PURE__ */ new Date(e - 864e5)).toISOString()).first();
		return {
			sent: t?.sent ?? 0,
			waiting: t?.waiting ?? 0,
			failed: t?.failed ?? 0
		};
	}
}, ap = (e) => Array.from(new Uint8Array(e), (e) => e.toString(16).padStart(2, "0")).join(""), op = (e) => new TextEncoder().encode(e), Q = async (e) => ap(await crypto.subtle.digest("SHA-256", op(e)));
async function sp(e) {
	let t = await crypto.subtle.importKey("raw", op(e), {
		name: "HMAC",
		hash: "SHA-256"
	}, !1, ["sign"]);
	return ap(await crypto.subtle.sign("HMAC", t, op("tcg-ma webhook")));
}
var cp = {
	version: 1,
	generated_at: "",
	rates: {},
	cards: [],
	suppliers: [],
	products: [],
	releases: []
};
async function lp(e, t) {
	let n = await fetch(`${e.DATA}/${t}.json`, { cf: {
		cacheTtl: 60,
		cacheEverything: !0
	} }).catch(() => null);
	return n?.ok ? await n.json().catch(() => null) : null;
}
async function $(e, t, n, r, i) {
	let [a, o, s, c] = await Promise.all([
		lp(e, "cards"),
		i.health ? lp(e, "health") : null,
		i.news ? t.since((/* @__PURE__ */ new Date(r - 864e5)).toISOString()) : [],
		i.health ? t.delivery(r) : {
			sent: 0,
			waiting: 0,
			failed: 0
		}
	]);
	return {
		data: a ?? cp,
		found: a !== null,
		health: o,
		recent: s,
		delivery: c,
		settings: n.settings,
		marks: n.marks,
		now: r
	};
}
var up = /* @__PURE__ */ new Set(["restocks", "daily"]), dp = /* @__PURE__ */ new Set(["status", "daily"]), em = /* @__PURE__ */ new Set([
	"settings",
	"help",
	"status",
	"start",
	"menu"
]);
async function tm(e, t, n, r, i, a) {
	let o = await $(e, t, n, a, {
		news: up.has(r),
		health: dp.has(r)
	});
	return !o.found && !em.has(r) ? {
		text: G(n.settings, "nodata"),
		photo: null,
		buttons: [[{
			text: new w(n.settings).t("button.menu"),
			callback_data: "m"
		}]]
	} : lu(o, r, i);
}
async function nm(e, t, n, r) {
	let { store: i } = t;
	if (n.chat.type !== "private") return;
	let a = n.chat.id, o = await i.memory(), [, s = "", c = ""] = /^\/([a-z]+)(?:@\w+)?(?:\s+([\w-]+))?/i.exec(n.text ?? "") ?? [], l = (e) => Z({
		...t,
		chat: a
	}, e), u = (e) => ({
		text: G(o.settings, e),
		photo: null,
		buttons: []
	});
	if (String(a) !== o.meta.get("owner")) {
		let t = JSON.parse(o.meta.get("pair") ?? "null");
		s === "start" && c.startsWith("pair_") && t && r < t.until && await Q(c.slice(5)) === t.hash ? (await i.put("owner", String(a)), await i.drop("pair"), await l(u("paired")), await l(await tm(e, i, o, "menu", 0, r))) : s === "start" && await l(u("private"));
	} else {
		if (s === "start" && c.startsWith("pair_")) return void await l(u("paired"));
		if (s === "start" && c.startsWith("set_")) {
			let e = rs(c.slice(4));
			await l(e ? su(e) : u("set.bad"));
		} else if (s === "start" && c.startsWith("test_")) {
			let t = c.slice(5), n = await $(e, i, o, r, {});
			if (t === "daily") return void await l(ul({
				...n,
				recent: np(new Date(r)),
				health: null
			}, !0));
			await l(dn(tp(v(t) ? t : _[0], new Date(r)), o.settings, {
				rates: n.data.rates,
				example: !0
			}));
		} else if (s.toLowerCase() === "mail") {
			if (c.toLowerCase() !== "new") return void await l(nc(o.settings, {
				ready: o.meta.has("mail_key"),
				last: await i.lastMail()
			}));
			let t = ap(crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(32)).buffer);
			await i.put("mail_key", await Q(t)), await l(nc(o.settings, {
				address: new URL("/mail", e.ADDRESS).href,
				key: t
			}));
		} else if (s) await l(await tm(e, i, o, s.toLowerCase(), 0, r) ?? u("unknown"));
		else {
			let t = [n.text ?? n.caption ?? "", ...(n.entities ?? n.caption_entities ?? []).flatMap((e) => e.url ?? [])].join("\n").trim();
			await l(t ? cu(await $(e, i, o, r, {}), t) : u("post.empty"));
		}
	}
}
var rm = {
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
async function im(e, t, n, r) {
	let { store: i, call: a } = t, o = await i.memory(), { message: s } = n, c = (e) => a("answerCallbackQuery", {
		callback_query_id: n.id,
		...e && { text: e }
	}).catch(() => null);
	if (!s || s.chat.type !== "private" || String(s.chat.id) !== o.meta.get("owner")) return void await c(G(o.settings, "private"));
	let l = {
		...t,
		chat: s.chat.id
	}, [u = "", d = "", f, p] = (n.data ?? "").split(":"), m = (e) => Promise.all([c(), e && (s.photo ? Z(l, e, s.message_id) : rd(l, s.message_id, e))]), h = () => $(e, i, o, r, {}), g = rm[u];
	if (g) {
		let e = d;
		if (u === "sv" && (e = o.marks.saved.values().find((e) => k(e) === d) ?? (await h()).data.cards.find((e) => k(e.id) === d)?.id), !e) return void await c(G(o.settings, "gone"));
		let t = await i.toggle(g.kind, e, r), l = new w(o.settings).t(t ? g.on : g.off), f = (s.reply_markup?.inline_keyboard ?? []).map((e) => e.map((e) => e.callback_data === n.data ? {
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
		...am(o, r),
		settings: e
	});
	switch (u) {
		case "m":
			await m(tc(await h()));
			return;
		case "l":
			await m(await tm(e, i, o, d, Number(f) || 0, r));
			return;
		case "c":
			await m(dc(await h(), d, f, p));
			return;
		case "p":
			await m(el(await h(), d));
			return;
		case "s":
			await m(nl(await h(), d, f, p));
			return;
		case "sc":
			await m(ou(am(o, r)));
			return;
		case "st": {
			let e = ru(o.settings, d, f);
			await (e ? _(e).then((e) => m(d === "category" ? ou(e) : au(e))) : c());
			return;
		}
		case "ap": {
			let e = rs(d);
			if (!e) return void await c(G(o.settings, "set.bad"));
			let t = await _(e);
			await Promise.all([c(G(e, "set.applied")), rd(l, s.message_id, au(t))]);
			return;
		}
		default: await c();
	}
}
var am = (e, t) => ({
	data: cp,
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
}), om = (e) => ec.map((t) => ({
	command: t,
	description: G({ language: e }, t)
}));
async function sm(e, t, n, r, i) {
	let a = om("he"), o = await Q([
		n,
		await Q(t),
		JSON.stringify(a),
		D.app(so, "cases")
	].join());
	r.get("registered") !== o && (await e("setMyCommands", { commands: a }), await e("setMyCommands", {
		commands: om("en"),
		language_code: "en"
	}), await e("setWebhook", {
		url: n,
		secret_token: await sp(t),
		allowed_updates: ["message", "callback_query"],
		max_connections: 5
	}), await e("setChatMenuButton", { menu_button: {
		type: "web_app",
		text: "TCG MA",
		web_app: { url: D.app(so, "cases") }
	} }), await i.put("registered", o));
}
var cm = 18e5, lm = 3e5;
async function um(e, t, n, r, i, a) {
	let [o, s, c, l] = i ? [
		"monitor.yml",
		"started_at",
		cm,
		{ inputs: { planned: "true" } }
	] : [
		"quick.yml",
		"quick_at",
		lm,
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
async function dm(e, t) {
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
async function eh(e, t, n, r) {
	let i = new ip(e.DB), a = await i.memory();
	await sm(r, e.TELEGRAM_BOT_TOKEN, t, a.meta, i);
	let o = await dm(e, a.meta.get("outbox_tag"));
	if (o) {
		let { events: e } = await o.json(), t = a.meta.get("from") ?? new Date(n).toISOString();
		await i.add(e, t > tf(n) ? t : tf(n)), a.meta.has("from") || await i.put("from", t), await i.put("outbox_tag", o.headers.get("etag") ?? "");
	}
	let s = Number(a.meta.get("owner"));
	if (!s) return;
	let c = {
		call: r,
		chat: s,
		store: i
	}, l = sd(a.settings, a.meta.get("digest_day"), n), u = ud(a.settings, a.meta.get("round"), n), d = l || u || await i.due(n) ? await $(e, i, a, n, {
		news: l || u !== null,
		health: !0
	}) : {
		...am(a, n),
		health: await lp(e, "health")
	}, f = [];
	for (let t of [
		async () => um(e, c, a.settings, a.meta, await ef(c, a.settings, d.health, a.meta, n), n),
		() => id(c, d),
		async () => {
			l && await cd(c, d);
		},
		async () => {
			u && d.data.generated_at && await dd(c, d, u, a.meta.get("round"));
		}
	]) await t().catch((e) => f.push(e));
	await i.put("ticked_at", String(n));
	for (let e of f) console.error(e instanceof Error ? e.message : "error");
}
var th = 2592e5;
async function nh(t, n, r, i) {
	let { store: a } = n, o = await a.memory(), s = o.meta.get("mail_key"), c = /^Bearer (\S+)$/.exec(r.headers.get("authorization") ?? "")?.[1];
	if (!s || !c || await Q(c) !== s) return 401;
	let l = Number(o.meta.get("owner"));
	if (!l) return 503;
	let u = rf(await r.text());
	if (!u) return 400;
	if (!await a.takeMail(u.id, i) || i - Date.parse(u.at) > th) return 200;
	try {
		let e = sf(u, await lp(t, "cards") ?? cp, o.settings, o.marks.muted);
		return e && await Z({
			...n,
			chat: l
		}, e), 200;
	} catch (t) {
		return await a.returnMail(u.id), console.error(t instanceof e ? t.message : "a mail was not told of"), 503;
	}
}
var rh = {
	async fetch(e, n) {
		let { pathname: r } = new URL(e.url), i = n.TELEGRAM_BOT_TOKEN?.trim();
		if (r === "/health" && e.method === "GET") {
			let e = new ip(n.DB), { meta: t } = await e.memory(), r = Number(t.get("ticked_at") ?? 0), a = {
				connected: !!(i && t.get("owner")),
				last_run_at: r ? new Date(r).toISOString() : null,
				delivery: await e.delivery(Date.now())
			};
			return Response.json(a, { headers: {
				"access-control-allow-origin": "https://almogma.github.io",
				"cache-control": "public, max-age=60"
			} });
		}
		if (r === "/mail" && e.method === "POST" && i) return new Response(null, { status: await nh(n, {
			call: t(i),
			store: new ip(n.DB)
		}, e, Date.now()) });
		if (r !== "/telegram" || e.method !== "POST" || !i) return new Response(null, { status: 404 });
		let [a, o] = await Promise.all([Q(e.headers.get("x-telegram-bot-api-secret-token") ?? ""), sp(i).then(Q)]);
		if (a !== o) return new Response(null, { status: 403 });
		let s = await e.json(), c = {
			call: t(i),
			store: new ip(n.DB)
		};
		try {
			s.message ? await nm(n, c, s.message, Date.now()) : s.callback_query && await im(n, c, s.callback_query, Date.now());
		} catch (e) {
			console.error(e instanceof Error ? e.message : "error");
		}
		return new Response(null, { status: 200 });
	},
	async scheduled(e, n) {
		let r = n.TELEGRAM_BOT_TOKEN?.trim();
		r && await eh(n, n.ADDRESS, e.scheduledTime, t(r));
	}
};
export { rh as default };
