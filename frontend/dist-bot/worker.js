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
var i = (e) => (e.supplier?.credibility ?? 0) >= 70 && e.tier !== "needs_verification" && e.tier !== "expired", a = /* @__PURE__ */ new Set(["preorder", "in_stock"]), o = [
	"super_hot",
	"hot",
	"hot_forwarding",
	"interesting",
	"standard",
	"needs_verification",
	"expired"
], s = new Set(o.slice(0, 3)), c = (e, t) => Number(i(t)) - Number(i(e)) || Number(a.has(t.purchase.state)) - Number(a.has(e.purchase.state)) || o.indexOf(e.tier) - o.indexOf(t.tier) || (t.verification.score ?? 0) - (e.verification.score ?? 0), l = (e) => /_case$/.test(e.product.unit ?? ""), u = {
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
	]
}, d = Object.keys(u), f = (e) => Object.hasOwn(u, e), p = /* @__PURE__ */ new Set([
	"new_preorder",
	"restock",
	"price_drop",
	"sealed_case"
]);
function m(e) {
	let { card: t } = e, n = [e.category, ...e.tags ?? []];
	return t && a.has(t.purchase.state) && (t.product.unit === "booster_box" || l(t)) && n.some((e) => p.has(e)) && (i(t) || n.includes("trusted")) ? [...n, "trusted_offer"] : n;
}
var h = /* @__PURE__ */ new Set([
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
	"trusted_offer"
]), g = {
	deals: [
		"super_hot",
		"hot_deal",
		"good_price",
		"shipmycards_deal",
		"official",
		"health",
		"trusted_offer"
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
		"trusted_offer"
	],
	official: [
		"new_product",
		"official",
		"deadline",
		"health"
	]
}, _ = /* @__PURE__ */ "dp-01-en.dp-01-en-display.dp-01-en-double_case.limited-set-en.limited-set-ja.nt-01-en.nt-01-en-blister.nt-01-en-blister_case.nt-01-en-booster_box.nt-01-en-booster_case.nt-01-ja.nt-01-ja-blister.nt-01-ja-blister_case.nt-01-ja-booster_box.nt-01-ja-booster_case.pcc-00-en.pcc-00-ja.playmat-001-en.playmat-001-ja.playmat-arriving-en.playmat-arriving-ja.st-01-en.st-01-en-starter_case.st-01-en-starter_display.st-01-ja.st-01-ja-starter_case.st-01-ja-starter_display.st-02-en.st-02-en-starter_case.st-02-en-starter_display.st-02-ja.st-02-ja-starter_case.st-02-ja-starter_display.st-03-en.st-03-en-starter_case.st-03-en-starter_display.st-03-ja.st-03-ja-starter_case.st-03-ja-starter_display".split("."), v = /* @__PURE__ */ new Set([
	"confirmed",
	"yes",
	"verified",
	"policy",
	"supported"
]), ee = /* @__PURE__ */ new Set([
	"no",
	"forwarder",
	"unsupported",
	"restricted"
]), y = (e) => v.has(e ?? "") ? !0 : !ee.has(e ?? "") && null, te = {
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
}, ne = {
	"allocation.level.high": ["High", "גבוה"],
	"allocation.level.medium": ["Medium", "בינוני"],
	"allocation.level.low": ["Low", "נמוך"],
	"allocation.level.unknown": ["Not known", "לא ידוע"]
}, re = {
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
}, ie = {
	"kind.starter_case": ["Starter deck case", "קייס חפיסות התחלה"],
	"kind.double_case": ["Double pack case", "קייס חבילות כפולות"]
}, ae = {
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
	many: ["{n} updates", "{n} עדכונים"],
	"warn.unscored": ["This seller has no credibility score. Do not pay in advance.", "למוכר הזה אין ציון אמינות. לא לשלם מראש."],
	"warn.low": ["This shop's credibility score is low. Do not pay in advance.", "ציון האמינות של החנות הזאת נמוך. לא לשלם מראש."],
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
}, oe = {
	...re,
	...ie,
	...ne,
	...te,
	...ae
}, b = (e) => e.replace(/[&<>"]/g, (e) => ({
	"&": "&amp;",
	"<": "&lt;",
	">": "&gt;",
	"\"": "&quot;"
})[e]), x = class {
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
		return oe[e]?.[+!!this.he].replace(/\{(\w+)\}/g, (e, n) => String(t[n] ?? ""));
	}
	category(e) {
		if (!f(e)) return {
			icon: "📰",
			name: e.replaceAll("_", " ")
		};
		let [t, n, r] = u[e];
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
	day(e) {
		let t = new Date(e.length === 10 ? `${e}T12:00:00Z` : e);
		return Number.isNaN(+t) ? b(e) : new Intl.DateTimeFormat(this.locale, {
			timeZone: "Asia/Jerusalem",
			day: "numeric",
			month: "long",
			year: "numeric"
		}).format(t);
	}
	moment(e) {
		let t = new Date(e);
		return Number.isNaN(+t) ? b(e) : new Intl.DateTimeFormat(this.locale, {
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
}, S = "https://almogma.github.io/NT/", C = (e, t) => `${S}#/${e}?${new URLSearchParams(t)}`, w = {
	evidence: (e) => C("opportunities", {
		id: e,
		open: "evidence"
	}),
	product: (e) => C("products", { id: e }),
	shop: (e) => C("suppliers", { id: e }),
	shipping: (e) => C("suppliers", {
		id: e,
		tab: "shipping"
	}),
	reviews: (e) => C("suppliers", { report: e }),
	prices: (e) => C("prices", { product: e }),
	report: (e) => C("reports", { date: e }),
	health: `${S}#/agents`,
	app: (e, t, n) => `${S}tg/?${new URLSearchParams({
		list: t,
		lang: e.language,
		cur: e.currency,
		...n && { offer: n }
	})}`
}, T = (e) => e && /^https:\/\/[^\s"<>]+$/.test(e) ? e : null;
function E(e) {
	let t = 0xdeadbeef, n = 0x41c6ce57;
	for (let r = 0; r < e.length; r++) {
		let i = e.charCodeAt(r);
		t = Math.imul(t ^ i, 0x9e3779b1), n = Math.imul(n ^ i, 0x5f356495);
	}
	return t = Math.imul(t ^ t >>> 16, 0x85ebca6b) ^ Math.imul(n ^ n >>> 13, 0xc2b2ae35), n = Math.imul(n ^ n >>> 16, 0x85ebca6b) ^ Math.imul(t ^ t >>> 13, 0xc2b2ae35), (4294967296 * (2097151 & n) + (t >>> 0)).toString(36);
}
function se(e, t) {
	let n = [`${e}-${t}`, e].find((e) => _.includes(e));
	return n ? `${S}bot/${n}.jpg` : null;
}
var D = (e) => `<b>${e}</b>`, O = (e) => e.filter(Boolean).join(" · "), ce = {
	super_hot: "success",
	hot_deal: "success",
	good_price: "success",
	shipmycards_deal: "success"
}, k = (e, t) => e.keep(b(t));
function le(e, { product: t }) {
	return [D(e.keep(b(e.he && t.name_he || t.name))), O([
		t.code && e.keep(b(t.code)),
		e.unit(t.unit),
		e.edition(t.language)
	])];
}
function A(e, { price: t }) {
	if (t.premium === null || !t.reference) return null;
	let n = t.reference.kind === "estimate" ? "estimate" : "official", r = Math.round(t.premium);
	return e.t(`${r > 0 ? "above" : r < 0 ? "below" : "at"}.${n}`, { n: Math.abs(r) });
}
function ue(e, t, n, r = !1) {
	let { price: i } = t;
	if (i.minor === null || !i.currency) return [`💰 ${e.t("price.none")}`];
	let a = {
		minor: i.minor,
		currency: i.currency
	}, o = A(e, t), s = !r && i.previous_minor && i.previous_minor !== i.minor ? {
		minor: i.previous_minor,
		currency: i.currency
	} : null;
	return [
		`💰 ${D(e.both(a, i.ils))}${i.kind === "deposit" ? ` · ${e.t("price.deposit")}` : ""}`,
		s && `${i.minor < s.minor ? "📉" : "📈"} ${de(e, e.money(s), e.money(a))}${i.change === null ? "" : ` (${e.keep(`${i.change > 0 ? "+" : "−"}${e.number(Math.abs(i.change), 1)}%`)})`}`,
		o && `🎯 ${o}`,
		n && i.reference ? `🏷 ${e.t(`reference.${i.reference.kind}`, { price: e.both(i.reference) })}` : null,
		n && i.landed_ils !== null ? `🧾 ${e.t("landed", { price: e.about(i.landed_ils) ?? e.money({
			minor: Math.round(i.landed_ils) * 100,
			currency: "ILS"
		}) })}${i.landed_unknown.length ? `, ${e.t("landed.without", { parts: e.list(i.landed_unknown.map((t) => e.site(`part.${t}`) ?? t)) })}` : ""}` : null
	];
}
var de = (e, t, n) => `${t} ${e.he ? "←" : "→"} ${n}`;
function j(e, t) {
	if (!t) return [];
	let n = O([e.country(t.country), t.city && e.keep(b(t.city))]);
	return [
		`🏪 ${D(k(e, t.name))}${n ? ` · ${n}` : ""}`,
		O([t.credibility === null ? e.t("credibility.none") : e.t("credibility", { n: t.credibility }), t.rating !== null && t.reviews ? e.t("reviews", {
			rating: e.number(t.rating, 1),
			n: e.number(t.reviews)
		}) : null]),
		t.ships_from?.length ? `📍 ${e.t("ships.from", { place: e.list(t.ships_from.map((t) => e.country(t) ?? e.keep(b(t)))) })}` : null
	];
}
var et = {
	true: "✅",
	false: "❌",
	null: "❔"
}, tt = (e) => et[`${y(e)}`];
function M(e, t) {
	let n = e.about(t.cost_ils);
	return `🚚 ${[
		"israel",
		"usa",
		"shipmycards"
	].map((n) => `${e.t(`to.${n}`)} ${tt(t[n])}`).join(" · ")}${n ? ` · ${e.t("shipping.cost", { price: n })}` : ""}`;
}
function nt(e, { purchase: t }, n) {
	return [
		`📦 ${O([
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
function rt(e, t, n, r) {
	let i = [];
	for (let { id: a, value: o } of n) {
		let n = typeof o == "number" ? e.number(o, +(a === "good_reviews")) : o ? e.day(String(o)) : "", s = e.site(`opp.${t}.${a}`, { n });
		if (s && i.push(s), i.length === r) break;
	}
	return i;
}
var it = "\0";
function N(e, t) {
	return t.map((e) => e.filter((e) => !!e)).filter((e) => e.length).map((t) => t[0] === it ? `<blockquote expandable>${e.lines(t.slice(1))}</blockquote>` : e.lines(t)).join("\n\n");
}
var at = {
	true: "ship.confirmed",
	false: "ship.no",
	null: "ship.unknown"
}, ot = /* @__PURE__ */ new Set([
	"israel",
	"usa",
	"shipmycards",
	"arizona"
]);
function st(e, t, n) {
	let r = (t, r) => {
		if (ot.has(t)) return e.t(at[`${y(r === null ? null : String(r))}`]);
		if (r === null || r === "") return e.t("none");
		if (typeof r == "object") return e.money(r);
		let i = String(r), [, a, o] = /^([A-Z]{3}) ([\d,]+(?:\.\d+)?)$/.exec(i) ?? [];
		return a ? e.money({
			minor: Math.round(Number(o.replaceAll(",", "")) * (a === "JPY" || a === "KRW" ? 1 : 100)),
			currency: a
		}) : t === "price" && n && /^\d+$/.test(i) ? e.money({
			minor: Number(i),
			currency: n
		}) : t === "state" ? e.state(i) : t === "tier" ? e.site(`opp.tier.${i}`) ?? b(i) : t === "deadline" ? e.day(i) : t === "credibility" ? e.keep(`${b(i)}/100`) : /^true$/i.test(i) ? e.t("ship.confirmed") : /^false$/i.test(i) ? e.t("ship.no") : e.keep(b(i.length > 120 ? `${i.slice(0, 120)}…` : i));
	};
	return t.map((t) => `${e.site(`field.${t.field}`) ?? b(t.field.replaceAll("_", " "))}: ${de(e, r(t.field, t.before), D(r(t.field, t.after)))}`);
}
function ct(e, t, n, r = !1) {
	let i = n.detail === "full", { verification: a } = t, o = rt(e, "reason", a.why, i ? 6 : 3).map((e) => `✔️ ${e}`), s = rt(e, "limit", a.but, i ? 8 : 4).map((e) => `• ${e}`), c = a.sources.map(T).filter((e) => e !== null).slice(0, 4), l = O([`🕐 ${e.t("checked", { when: e.moment(a.verified_at) })}`, a.score !== null && e.t("score", { n: a.score })]);
	if (n.detail === "short") return [
		le(e, t),
		ue(e, t, !1, r).slice(0, 3),
		[
			j(e, t.supplier)[0] ?? null,
			j(e, t.supplier)[1] ?? null,
			M(e, t.shipping)
		],
		[l]
	];
	let u = [
		...i ? [] : ue(e, t, !0).slice(3),
		...i ? [] : nt(e, t, !0).slice(3),
		s.length ? D(e.t("watch")) : null,
		...s,
		c.length ? `${e.t("sources")}: ${c.map((e, t) => `<a href="${b(e)}">${t + 1}. ${b(new URL(e).hostname.replace(/^www\./, ""))}</a>`).join(", ")}` : null
	];
	return [
		le(e, t),
		ue(e, t, i, r),
		[...j(e, t.supplier), M(e, t.shipping)],
		nt(e, t, i),
		o.length ? [D(e.t("why")), ...o] : [],
		u.some(Boolean) ? [it, ...u] : [],
		[l]
	];
}
function lt(e, t, n) {
	let r = t.supplier?.id, i = (t, n, r, i) => e.t(r?.has(i) ? n : t);
	return [[{
		text: i("button.save", "button.saved", n?.saved, t.id),
		callback_data: `sv:${E(t.id)}`
	}, {
		text: i("button.follow", "button.followed", n?.followed, t.product.id),
		callback_data: `fo:${t.product.id}`
	}], r ? [{
		text: i("button.mute", "button.muted", n?.muted, r),
		callback_data: `mu:${r}`
	}] : []];
}
function ut(e, t, n, r = "") {
	let i = ce[r] ?? "primary";
	if (n.example) return [[{
		text: e.t("button.compare"),
		url: w.prices(t.product.id)
	}, {
		text: e.t("button.product"),
		url: w.product(t.product.id)
	}]];
	let a = T(t.url), o = t.supplier;
	return [
		a ? [{
			text: e.t("button.buy"),
			url: a,
			style: i
		}] : [],
		[{
			text: e.t("button.evidence"),
			url: w.evidence(t.id)
		}, {
			text: e.t("button.compare"),
			url: w.prices(t.product.id)
		}],
		o?.id ? [
			{
				text: e.t("button.shop"),
				url: w.shop(o.id)
			},
			{
				text: e.t("button.reviews"),
				url: w.reviews(o.id)
			},
			{
				text: e.t("button.shipping"),
				url: w.shipping(o.id)
			}
		] : [],
		...lt(e, t, n.marks)
	];
}
var P = (e, t) => [...e, ...t.under ?? []].filter((e) => e.length);
function dt(e, t, n = {}) {
	let r = new x(t, n.rates);
	return {
		text: N(r, [[`${{
			super_hot: "🔥",
			hot: "⚡",
			hot_forwarding: "📮",
			needs_verification: "🔎"
		}[e.tier] ?? "🃏"} ${D(r.site(`opp.tier.${e.tier}`) ?? e.tier)}`], ...ct(r, e, t)]),
		photo: t.images ? se(e.product.id, e.product.unit) : null,
		buttons: P(ut(r, e, n), n)
	};
}
function F(e, t, n = {}, r = !1) {
	let i = new x(t, n.rates), { icon: a, name: o } = i.category(e.category === "sealed_case" && m(e).includes("trusted_offer") ? "trusted_offer" : e.category), { card: s, supplier: c } = e, l = [
		e.tags?.includes("test") && `🧪 <i>${i.t("test")}</i>`,
		n.example && `🧪 <i>${i.t("example")}</i>`,
		r ? `⛔ ${D(i.t("ended"))}` : null,
		`${a} ${D(o)}`
	].filter((e) => !!e), u = e.changes?.length ? [D(i.t("changed")), ...st(i, e.changes, s?.price.currency ?? null)] : [];
	if (s) return {
		text: N(i, [
			l,
			u,
			...ct(i, s, t, e.changes?.some((e) => e.field === "price"))
		]),
		photo: t.images ? se(s.product.id, s.product.unit) : null,
		buttons: P(ut(i, s, n, e.category), n)
	};
	let d = c ? [...j(i, c), M(i, c)] : [], f = T(e.url), p = [];
	return n.example || (f && p.push([{
		text: i.t(f.startsWith("https://almogma.github.io/NT/") ? "button.site" : "button.source"),
		url: f,
		style: e.category === "risk" ? "danger" : "primary"
	}]), e.category === "health" && p.push([{
		text: i.t("button.health"),
		url: w.health
	}]), c && (p.push([
		{
			text: i.t("button.shop"),
			url: w.shop(c.id)
		},
		{
			text: i.t("button.reviews"),
			url: w.reviews(c.id)
		},
		{
			text: i.t("button.shipping"),
			url: w.shipping(c.id)
		}
	]), p.push([{
		text: i.t(n.marks?.muted.has(c.id) ? "button.muted" : "button.mute"),
		callback_data: `mu:${c.id}`
	}]))), {
		text: N(i, [
			l,
			[D(b(i.pick(e.title)))],
			u,
			d,
			[`🕐 ${i.moment(e.at)}`]
		]),
		photo: null,
		buttons: P(p, n)
	};
}
var en = (e) => "▰".repeat(Math.round(e / 10)) + "▱".repeat(10 - Math.round(e / 10));
function tn(e, t, n, r) {
	let a = new x(t, n.rates), { price: o, product: s, supplier: c, purchase: l } = e, u = o.minor !== null && o.currency ? {
		minor: o.minor,
		currency: o.currency
	} : null, d = u && u.currency !== t.currency ? a.about(o.ils) : null, f = c?.credibility ?? null, p = i(e) ? null : f === null ? "warn.unscored" : f < 70 ? "warn.low" : "warn.open";
	return {
		text: N(a, [
			[r],
			p ? [`⚠️ ${D(a.t(p))}`] : [],
			[`${D(O([
				s.code && a.keep(b(s.code)),
				a.unit(s.unit),
				a.edition(s.language)
			]) || a.keep(b(s.name)))}`],
			[u ? `💰 ${D(d ?? a.money(u))}${d ? ` · ${a.money(u)}` : ""}${o.kind === "deposit" ? ` · ${a.t("price.deposit")}` : ""}` : `💰 ${a.t("price.none")}`, u && A(a, e) && `🎯 ${A(a, e)}`],
			c ? [`🏪 ${D(k(a, c.name))}${c.country ? ` · ${a.country(c.country) ?? ""}` : ""}`, f === null ? null : `🛡 ${en(f)} ${a.keep(`${f}/100`)}`] : [],
			[
				M(a, e.shipping),
				`📦 ${a.state(l.state)}`,
				l.deadline ? `⏰ ${a.t("deadline", { date: a.day(l.deadline) })}` : null
			],
			[`🕐 ${a.t("checked", { when: a.moment(e.verification.verified_at) })}`]
		]),
		photo: t.images ? se(s.id, s.unit) : null,
		buttons: P([], n)
	};
}
function nn(e, t, n = {}) {
	let r = new x(t, n.rates), i = e.toSorted((e, t) => e.priority - t.priority).slice(0, 10), a = i.map((e, t) => {
		let { icon: n } = r.category(e.category);
		return e.card ? `${t + 1}. ${n} ${rn(r, e.card)}` : `${t + 1}. ${n} ${b(r.pick(e.title))}`;
	}), o = i.flatMap((e, t) => e.card ? [{
		text: `${t + 1}`,
		callback_data: `c:${E(e.card.id)}`
	}] : T(e.url) ? [{
		text: `${t + 1} 🔗`,
		url: T(e.url)
	}] : []);
	return {
		text: N(r, [[`📬 ${D(r.t("many", { n: e.length }))}`], ...a.map((e) => [e])]),
		photo: null,
		buttons: P(I(o, 5), n)
	};
}
function rn(e, t) {
	let { price: n, product: r, supplier: i } = t, a = O([
		r.code && e.keep(b(r.code)),
		e.unit(r.unit),
		e.edition(r.language)
	]) || e.keep(b(r.name)), o = n.minor !== null && n.currency ? D(e.both({
		minor: n.minor,
		currency: n.currency
	}, n.ils)) : e.t("price.none"), s = i ? `${k(e, i.name)}${i.credibility === null ? "" : ` (${i.credibility}/100)`}` : null;
	return `${D(a)}
${e.he ? "‏" : ""}${O([o, A(e, t)])}
${e.he ? "‏" : ""}${O([s, e.state(t.purchase.state)])}`;
}
var I = (e, t) => Array.from({ length: Math.ceil(e.length / t) }, (n, r) => e.slice(r * t, (r + 1) * t)), L = {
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
}, an = {
	do_not_pay: ["Do not pay", "לא לשלם"],
	ask_first: ["Ask first, pay nothing yet", "קודם לשאול, עוד לא לשלם"],
	reasonable: ["Looks reasonable. Order only on the shop's own site", "נראה סביר. להזמין רק באתר של החנות עצמה"]
}, on = {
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
}, sn = {
	product: ["which product exactly", "איזה מוצר בדיוק"],
	unit: ["pack, box or case", "חבילה, בוקס או קייס"],
	language: ["English or Japanese", "אנגלית או יפנית"],
	price: ["one clear price with its currency", "מחיר אחד ברור עם מטבע"],
	shop: ["a link to the site of a shop we know", "קישור לאתר של חנות שאנחנו מכירים"],
	payment: ["payment with buyer protection", "תשלום עם הגנת קונה"],
	refund: ["a written refund if the allocation is cut", "התחייבות בכתב להחזר אם ההקצאה תקוצץ"],
	shipping: ["where it ships to and the cost", "לאן שולחים וכמה זה עולה"]
}, cn = 4e3, ln = -40, un = /* @__PURE__ */ new Map(), R = (e) => `(?<![a-z])(?:${e})(?![a-z])`;
function dn(e, t) {
	let n = un.get(e);
	return n || un.set(e, n = new RegExp(e, "iu")), n.exec(t);
}
var z = (e, t) => dn(e, t) !== null, er = [
	"friends_and_family",
	"crypto",
	"gift_card"
], tr = {
	friends_and_family: R("friends? ?(?:and|&|n|\\+|/) ?family|f ?& ?f|paypal (?:ff|friends)|חברים ומשפחה|חברים ובני משפחה"),
	crypto: R("crypto|cryptocurrency|bitcoin|btc|usdt|ethereum") + "|ביטקוין|קריפטו",
	gift_card: R("gift ?cards?|steam cards?") + "|גיפט ?קארד|כרטיסי? מתנה",
	bank_transfer: R("bank transfer|wire transfer|western union|zelle|cash ?app|venmo|wise|revolut|virement|überweisung|bonifico") + "|銀行振込|匯款|העברה בנקאית",
	short_link: "(?<![a-z.])(?:bit\\.ly|tinyurl\\.com|t\\.ly|cutt\\.ly|is\\.gd|rb\\.gy)/",
	pressure: R("last (?:one|few|chance)|only \\d{1,3} left|hurry|act (?:fast|now)|today only") + "|אחרונים במלאי|רק היום|מהרו",
	private_chat: R("whats ?app|telegram|wechat|dm me|pm me|dm to order|pm to order") + "|וואטסאפ|ווטסאפ|בפרטי"
}, nr = R("goods ?(?:and|&) ?services|g ?& ?s|credit cards?|visa|mastercard") + "|כרטיס אשראי", rr = R("refund(?:s|ed|able)?|money back|erstattung|remboursement|reembolso") + "|返金|退款|החזר", ir = R("ships?|shipping|delivery|versand|livraison|envío") + "|送料|運費|משלוח";
function ar(e, t, n = /* @__PURE__ */ new Date()) {
	let r = e.slice(0, cn).normalize("NFKC").replace(/[\u2010-\u2015]/g, "-").replace(/[^\S\n]+/g, " "), i = r.toLowerCase(), a = {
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
	}, o = [...new Set([...i.matchAll(new RegExp(L.codes, "giu"))].map((e) => `${e[1]}-${e[2]}`.toUpperCase()))];
	if (!(z(L.game, i) || o.some((e) => e.startsWith(`${L.own_code}-`))) || z(L.other_games, i)) return a;
	a.about = !0;
	let s = Object.entries(L.language).filter(([, e]) => z(e, i)).map(([e]) => e);
	a.language = s.length === 1 ? s[0] : null, Object.assign(a, dr(i)), a.product = ei(i, o, a.language, t.products), a.price = si(r), a.deadline = ta(i, n), Object.assign(a, ti(i, t.shops));
	let c = (e, t) => void (t && a.warnings.push(e));
	for (let [e, t] of Object.entries(tr)) c(e, z(t, i));
	for (let [e, t] of L.suspicious) c(e, z(t, i));
	c("deposit", z(L.price_kinds.deposit, i)), c("interest_only", z(L.price_kinds.interest, i));
	let l = {
		product: a.product !== null || o.length === 1,
		unit: a.unit !== null,
		language: a.language !== null,
		price: a.price !== null,
		shop: a.shop !== null,
		payment: z(nr, i),
		refund: z(rr, i),
		shipping: z(ir, i)
	};
	return a.missing = Object.keys(sn).filter((e) => !l[e]), a.verdict = sr(a), a;
}
function or(e, t) {
	if (t === null || t > ln || e.warnings.includes("price_low")) return e;
	let n = {
		...e,
		warnings: [...e.warnings, "price_low"]
	};
	return {
		...n,
		verdict: sr(n)
	};
}
function sr(e) {
	return er.some((t) => e.warnings.includes(t)) || !e.shop && e.warnings.includes("bank_transfer") ? "do_not_pay" : e.missing.some((e) => ![
		"payment",
		"refund",
		"shipping"
	].includes(e)) || e.warnings.length ? "ask_first" : "reasonable";
}
var cr = "(\\d{1,3}) ?[x×]? ?(?:sealed |booster |starter )*", lr = "(?:box(?:es)?|displays?|בוקסים|盒)", ur = "(?:cases?|cartons?|קייסים|箱)";
function dr(e) {
	let { levels: t } = L, n = z(t.case, e), r = e.replace(RegExp(`${cr}${lr}`, "giu"), " ").replace(/box(?:es)? (?=case|carton)/g, " "), i = z(t.box, n ? r : e);
	if (n && i || z(L.mixed_levels, e)) return {
		unit: null,
		quantity: null
	};
	let a = L.kinds.find(([, t]) => z(t, e))?.[0], o = a === "starter_deck" ? [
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
	let s = n ? 0 : i ? 1 : z(t.single, e) ? 2 : null;
	if (s === null) return {
		unit: null,
		quantity: null
	};
	let c = s < 2 ? dn(cr + (s ? lr : ur), e) : null;
	return {
		unit: o[s],
		quantity: c ? Number(c[1]) : null
	};
}
function ei(e, t, n, r) {
	let i = r.filter((e) => e.code && t.includes(e.code.toUpperCase()));
	if (!t.length) {
		let t = (e, t) => e.replace(RegExp(`-${t}$`), ""), n = L.names.filter(([, t]) => z(t, e)).map(([e]) => e), a = n.length > 1 ? n.filter((e) => e !== L.game_name) : n;
		a.length === 1 && (i = r.filter((e) => t(e.id, e.language) === a[0]));
	}
	return new Set(i.map((e) => e.code ?? e.id)).size > 1 ? null : (n && (i = i.filter((e) => e.language === n)), i.length === 1 ? i[0].id : null);
}
function ti(e, t) {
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
var ni = {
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
}, ri = /* @__PURE__ */ new Set(["JPY", "KRW"]), ii = `${Object.keys(ni).toSorted((e, t) => t.length - e.length).map((e) => e.replace("$", "\\$")).join("|")}|USD|EUR|GBP|ILS|NIS|JPY|SGD|HKD|TWD|CAD|AUD|MYR|THB|KRW|PHP|IDR|CHF|PLN|RON|SEK`, ai = "\\d{1,3}(?:[,.]\\d{3}){1,2}(?:[.,]\\d{2})?(?!\\d)|\\d{1,8}(?:[.,]\\d{1,2})?(?!\\d)", oi = RegExp(`(?<![A-Za-z])(${ii}) ?(${ai})|(?<![\\d.,-])(${ai}) ?(${ii})(?![A-Za-z])`, "gi");
function si(e) {
	let t = /* @__PURE__ */ new Map();
	for (let [, n, r, i, a] of e.matchAll(oi)) {
		let e = (n ?? a).toUpperCase(), o = ni[e] ?? (e === "NIS" ? "ILS" : e), s = ci(r ?? i, o);
		s && t.set(`${s} ${o}`, {
			minor: s,
			currency: o
		});
	}
	return t.size === 1 ? [...t.values()][0] : null;
}
function ci(e, t) {
	let [, n, r] = /^(.*?)(?:[.,](\d{1,2}))?$/.exec(e), i = Number(n.replace(/[.,]/g, ""));
	return ri.has(t) ? i : i * 100 + Number((r ?? "").padEnd(2, "0"));
}
var li = [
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
], ui = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]{0,6}", di = `(20\\d\\d)[-/.年](\\d{1,2})[-/.月](\\d{1,2})|(\\d{1,2})(?:st|nd|rd|th)? (${ui})(?:,? (20\\d\\d))?|(${ui}) (\\d{1,2})(?!\\d)(?:st|nd|rd|th)?(?:,? (20\\d\\d))?`, ea = [RegExp(`(?:(?<![a-z])(?:deadline|clos(?:es?|ing)|ends?|until|before|by)(?![a-z])|締切|〆切|截止|עד)[^\\n\\d]{0,25}?(?:${di})`, "i"), RegExp(`(?:${di})[^\\n\\d]{0,8}?(?:締切|〆切|まで|截止)`, "i")];
function ta(e, t) {
	let n = t.toISOString().slice(0, 10);
	for (let t of ea) {
		let r = t.exec(e);
		if (!r) continue;
		let i = r[5] ?? r[7], a = i ? li.indexOf(i.slice(0, 3)) + 1 : Number(r[2]), o = Number(r[3] ?? r[4] ?? r[8]), s = r[1] ?? r[6] ?? r[9], c = (e) => new Date(Date.UTC(e, a - 1, o)).toISOString().slice(0, 10);
		if (a < 1 || a > 12 || new Date(Date.UTC(2028, a - 1, o)).getUTCDate() !== o) continue;
		let l = c(Number(s ?? n.slice(0, 4)));
		return !s && l < n ? c(Number(n.slice(0, 4)) + 1) : l;
	}
	return null;
}
// telegram/settings.ts
var na = ["he", "en"], ra = [
	"ILS",
	"USD",
	"EUR",
	"JPY"
], ia = [
	"short",
	"normal",
	"full"
], aa = [
	"instant",
	"hourly",
	"daily"
], oa = [
	"any",
	"reach",
	"direct"
], sa = {
	language: "he",
	currency: "ILS",
	detail: "normal",
	images: !0,
	categories: [...g.deals],
	frequency: "instant",
	quiet: null,
	urgent: !1,
	minScore: null,
	maxPremium: null,
	destinations: "any",
	digest: null
};
function ca(e) {
	let t = new Set(e.categories);
	return Object.keys(g).find((e) => g[e].length === t.size && g[e].every((e) => t.has(e))) ?? null;
}
var la = 1, ua = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_", B = 24, V = (e) => e === null ? 0 : e + 1, H = (e) => e === 0 ? null : e - 1;
function da(e) {
	let t = [], n = (e, n) => {
		for (let r = n - 1; r >= 0; r--) t.push(e >> r & 1);
	};
	n(la, 4), n(na.indexOf(e.language), 2), n(ra.indexOf(e.currency), 3), n(ia.indexOf(e.detail), 2), n(Number(e.images), 1), n(aa.indexOf(e.frequency), 2), n(V(e.quiet ? e.quiet.from : null), 5), n(e.quiet?.to ?? 0, 5), n(Number(e.urgent), 1), n(V(e.minScore), 7), n(V(e.maxPremium), 9), n(oa.indexOf(e.destinations), 2), n(V(e.digest), 5);
	for (let t of d) n(Number(e.categories.includes(t)), 1);
	for (; t.length % 6;) t.push(0);
	let r = "";
	for (let e = 0; e < t.length; e += 6) r += ua[parseInt(t.slice(e, e + 6).join(""), 2)];
	return r;
}
function eo(e) {
	if (!/^[\w-]{8,40}$/.test(e)) return null;
	let t = [...e].map((e) => ua.indexOf(e).toString(2).padStart(6, "0")).join(""), n = 0, r = (e) => parseInt(t.slice(n, n += e).padEnd(e, "0") || "0", 2);
	if (r(4) !== la) return null;
	let i = na[r(2)], a = ra[r(3)], o = ia[r(2)], s = r(1) === 1, c = aa[r(2)], l = H(r(5)), u = r(5), f = r(1) === 1, p = H(r(7)), m = H(r(9)), h = oa[r(2)], g = H(r(5)), _ = d.filter(() => r(1) === 1);
	return !i || !a || !o || !c || !h || (l ?? 0) >= B || u >= B || (g ?? 0) >= B || (p ?? 0) > 100 ? null : {
		language: i,
		currency: a,
		detail: o,
		images: s,
		frequency: c,
		quiet: l === null || l === u ? null : {
			from: l,
			to: u
		},
		urgent: f,
		minScore: p,
		maxPremium: m,
		destinations: h,
		digest: g,
		categories: _
	};
}
function to(e) {
	let t = {
		...sa,
		...e && typeof e == "object" ? e : {}
	};
	return {
		...t,
		categories: t.categories.filter(f)
	};
}
function no(e, t, n, r, i = !1) {
	let a = (e) => ({
		send: "no",
		because: e
	}), { card: o } = e, s = o?.supplier?.id ?? e.supplier?.id;
	if (s && n.muted.has(s) && e.category !== "risk") return a("muted");
	if (!(o && (n.followed.has(o.product.id) || n.saved.has(o.id)))) {
		if (!m(e).some((e) => f(e) && t.categories.includes(e))) return a("category");
		if (o && h.has(e.category)) {
			if (t.minScore !== null && (o.verification.score ?? -1) < t.minScore) return a("score");
			if (t.maxPremium !== null && (o.price.premium ?? 1e400) > t.maxPremium) return a("premium");
			let e = y(o.shipping.israel) === !0;
			if (t.destinations === "direct" && !e || t.destinations === "reach" && !e && y(o.shipping.shipmycards) !== !0) return a("destination");
		}
	}
	let c = e.critical === !0;
	return t.quiet && ro(t.quiet, W(r)) && !(t.urgent && c) ? {
		send: "later",
		at: ao(r, t.quiet.to)
	} : c || i || t.frequency === "instant" ? { send: "now" } : {
		send: "later",
		at: t.frequency === "hourly" ? ao(r, (W(r) + 1) % B) : ao(r, t.digest ?? 8)
	};
}
var ro = ({ from: e, to: t }, n) => e <= t ? e <= n && n < t : n >= e || n < t, io = new Intl.DateTimeFormat("en-CA", {
	timeZone: "Asia/Jerusalem",
	year: "numeric",
	month: "2-digit",
	day: "2-digit",
	hour: "2-digit",
	hourCycle: "h23"
}), U = (e, t) => io.formatToParts(e).find((e) => e.type === t).value, W = (e) => Number(U(e, "hour")), G = (e) => `${U(e, "year")}-${U(e, "month")}-${U(e, "day")}`;
function ao(e, t) {
	let n = Math.floor(e / 36e5) * 36e5;
	do
		n += 36e5;
	while (W(n) !== t && n - e < 936e5);
	return n;
}
// telegram/screens.ts
var oo = {
	"menu.title": ["TCG MA · Naruto", "TCG MA · נארוטו"],
	"menu.lead": ["Offers, shops and news from the app, checked around the clock.", "הצעות, חנויות וחדשות מהאפליקציה, בבדיקה לאורך כל היממה."],
	"menu.updated": ["Data from {when}", "הנתונים מ-{when}"],
	hot: ["🔥 Hot", "🔥 חמות"],
	latest: ["🆕 Latest", "🆕 אחרונות"],
	english: ["🇬🇧 English", "🇬🇧 אנגלית"],
	japanese: ["🇯🇵 Japanese", "🇯🇵 יפנית"],
	cases: ["📦 Cases", "📦 קייסים"],
	prices: ["💰 Prices", "💰 מחירים"],
	drops: ["📉 Price drops", "📉 ירידות מחיר"],
	restocks: ["🔄 Restocks", "🔄 חזרו למלאי"],
	israel: ["🇮🇱 Ship to Israel", "🇮🇱 שולחות לישראל"],
	usa: ["🇺🇸 Ship to the USA", "🇺🇸 שולחות לארה״ב"],
	shipmycards: ["📮 ShipMyCards", "📮 ShipMyCards"],
	suppliers: ["🏪 All shops", "🏪 כל החנויות"],
	releases: ["📅 Releases", "📅 השקות"],
	watchlist: ["❤️ My list", "❤️ הרשימה שלי"],
	daily: ["📰 Briefing", "📰 תקציר"],
	status: ["🩺 Status", "🩺 מצב"],
	settings: ["⚙️ Settings", "⚙️ הגדרות"],
	help: ["❓ Help", "❓ עזרה"],
	site: ["🌐 Open the app", "🌐 פתיחת האפליקציה"],
	count: ["{from}–{to} of {n}", "{from}–{to} מתוך {n}"],
	at: ["{i} of {n}", "{i} מתוך {n}"],
	"group.trusted": ["Reliable shops", "חנויות אמינות"],
	"group.other": ["Not verified enough", "בלי אימות מספיק"],
	"group.none": ["No reliable shop offers this right now. These are the others.", "כרגע אין הצעה כזאת בחנות אמינה. אלה האחרות."],
	"to.other": ["⚠️ Not verified ({n})", "⚠️ בלי אימות ({n})"],
	"to.trusted": ["🛡 Reliable shops ({n})", "🛡 חנויות אמינות ({n})"],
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
}, K = (e, t, n = {}) => oo[t][+(e.language === "he")].replace(/\{(\w+)\}/g, (e, t) => String(n[t] ?? "")), q = (e) => new x(e.settings, e.data.rates), so = (e, t, n) => ({
	text: K(e.settings, t),
	callback_data: n
}), J = (e) => [{
	text: q(e).t("button.menu"),
	callback_data: "m"
}], Y = (e, t) => ({
	text: e,
	photo: null,
	buttons: t.filter((e) => e.length)
}), co = [
	"hot",
	"latest",
	"english",
	"japanese",
	"israel",
	"usa",
	"shipmycards",
	"cases",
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
function lo(e) {
	let t = q(e);
	return Y(N(t, [
		[`🍥 ${D(K(e.settings, "menu.title"))}`],
		[K(e.settings, "menu.lead")],
		e.data.generated_at ? [`🕐 ${K(e.settings, "menu.updated", { when: t.moment(e.data.generated_at) })}`] : []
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
			["suppliers", "releases"],
			["watchlist", "daily"],
			["status", "settings"]
		].map((t) => t.map((t) => so(e, t, `l:${t}:0`))),
		[{
			text: t.t("button.app"),
			web_app: { url: w.app(e.settings, "cases") },
			style: "primary"
		}],
		[{
			text: K(e.settings, "site"),
			url: S
		}]
	]);
}
function uo(e) {
	return Y(N(q(e), [
		[D(K(e.settings, "help"))],
		co.map((t) => `/${t} · ${K(e.settings, t).replace(/^\S+ /, "")}`),
		[K(e.settings, "help.text")]
	]), [J(e)]);
}
var es = (e, t) => t.map((t) => e.data.cards.find((e) => e.id === t)).filter((e) => e !== void 0), ts = (e, t) => es(e, [...new Set(e.recent.filter((e) => t.includes(e.category) && e.card).map((e) => e.card.id))]);
function ns(e, t) {
	let { cards: n } = e.data, r = n.filter((e) => e.active);
	switch (t) {
		case "hot": return r.filter((e) => s.has(e.tier)).toSorted(c);
		case "latest": return r.filter((e) => e.verification.found_at).toSorted((e, t) => Date.parse(t.verification.found_at) - Date.parse(e.verification.found_at)).slice(0, 30);
		case "english": return r.filter((e) => e.product.language === "en").toSorted(c);
		case "japanese": return r.filter((e) => e.product.language === "ja").toSorted(c);
		case "cases": return r.filter((e) => l(e) && a.has(e.purchase.state)).toSorted(c);
		case "drops": return r.filter((e) => (e.price.change ?? 0) < 0).toSorted((e, t) => Number(i(t)) - Number(i(e)) || e.price.change - t.price.change);
		case "restocks": return ts(e, ["restock"]).filter((e) => a.has(e.purchase.state));
		case "watchlist": return n.filter((t) => e.marks.saved.has(t.id)).toSorted(c);
		default: return null;
	}
}
function rs(e, t, n, r, i) {
	let a = q(e);
	return [...n > 0 ? [{
		text: a.t("button.previous"),
		callback_data: `${t}:${n - 1}`
	}] : [], ...(n + 1) * i < r ? [{
		text: a.t("button.next"),
		callback_data: `${t}:${n + 1}`
	}] : []];
}
function is(e, t, n) {
	let r = q(e), a = ns(e, t) ?? [], o = [D(K(e.settings, t))];
	if (!a.length) {
		if (o.push(K(e.settings, t === "hot" ? "empty.hot" : t === "watchlist" ? "empty.watchlist" : "empty")), t === "hot" && (a = e.data.cards.filter((e) => e.active && e.tier === "interesting").toSorted(c).slice(0, 3)), !a.length) return Y(N(r, [o, ...t === "watchlist" ? os(e) : []]), [[{
			text: r.t("button.app"),
			web_app: { url: w.app(e.settings, "cases") }
		}], J(e)]);
		o.push(D(K(e.settings, "empty.hot.near")));
	}
	let s = t === "latest" ? a.length : a.filter(i).length, l = Math.min(n, a.length - 1), u = a[l], [d, f] = l < s ? [0, s] : [s, a.length - s];
	o[0] += ` · ${K(e.settings, "at", {
		i: l - d + 1,
		n: f
	})}`, t !== "latest" && o.push(`<i>${K(e.settings, l < s ? "group.trusted" : s ? "group.other" : "group.none")}</i>`);
	let p = (n, r) => ({
		text: K(e.settings, r),
		callback_data: `l:${t}:${n}`
	}), m = l > d ? [p(l - 1, "previous")] : [], h = l + 1 < d + f ? [p(l + 1, "next")] : [], g = T(u.url), _ = [
		r.he ? [...h, ...m] : [...m, ...h],
		[...g ? [{
			text: r.t("button.buy"),
			url: g,
			...i(u) && { style: "primary" }
		}] : [], {
			text: r.t("button.details"),
			callback_data: `c:${E(u.id)}:${t}:${l}`
		}],
		l < s && s < a.length ? [{
			text: K(e.settings, "to.other", { n: a.length - s }),
			callback_data: `l:${t}:${s}`
		}] : l >= s && s ? [{
			text: K(e.settings, "to.trusted", { n: s }),
			callback_data: `l:${t}:0`
		}] : [],
		[{
			text: r.t("button.app"),
			web_app: { url: w.app(e.settings, as.has(t) ? t : "all", E(u.id)) }
		}],
		J(e)
	], v = tn(u, e.settings, {
		rates: e.data.rates,
		under: _
	}, r.lines(o)), ee = t === "watchlist" ? os(e) : [];
	return ee.some((e) => e.length) ? {
		...v,
		text: `${v.text}

${N(r, ee)}`
	} : v;
}
var as = /* @__PURE__ */ new Set(["cases", "hot"]);
function os(e) {
	let t = q(e), n = e.data.products.filter((t) => e.marks.followed.has(t.id)).map((e) => `🔔 ${t.keep(b(O([e.code, e.name])))} · ${t.edition(e.language)}`), r = e.data.suppliers.filter((t) => e.marks.muted.has(t.id)).map((e) => `🔇 ${k(t, e.name)}`);
	return [n.length ? [D(K(e.settings, "following")), ...n] : [], r.length ? [D(K(e.settings, "muted")), ...r] : []];
}
function ss(e, t, n, r) {
	let i = e.data.cards.find((e) => E(e.id) === t), a = [...n ? [{
		text: q(e).t("button.back"),
		callback_data: `l:${n}:${r ?? 0}`
	}] : [], ...J(e)];
	return i ? dt(i, e.settings, {
		rates: e.data.rates,
		marks: e.marks,
		under: [a]
	}) : Y(K(e.settings, "gone"), [a]);
}
function cs(e, t) {
	let n = q(e), r = e.data.cards.filter((e) => e.active && a.has(e.purchase.state) && e.price.minor !== null && e.price.kind !== "deposit"), i = /* @__PURE__ */ new Map();
	for (let e of r) {
		let t = `${e.product.id}|${e.product.unit ?? ""}`;
		i.set(t, [...i.get(t) ?? [], e]);
	}
	let o = (e) => O([
		e.product.code ?? e.product.name,
		n.unit(e.product.unit),
		n.edition(e.product.language)
	]), s = (e) => e.toSorted((e, t) => (e.price.ils ?? 1e400) - (t.price.ils ?? 1e400)), c = t ? [...i].find(([e]) => E(e) === t)?.[1] : void 0;
	if (!c) {
		let t = [...i].toSorted((e, t) => t[1].length - e[1].length).slice(0, 12);
		return Y(N(n, [[D(K(e.settings, "prices"))], [K(e.settings, t.length ? "prices.pick" : "empty")]]), [...t.map(([e, t]) => [{
			text: `${o(t[0])} (${t.length})`,
			callback_data: `p:${E(e)}`
		}]), J(e)]);
	}
	let l = s(c).slice(0, 8), u = l.map((e, t) => {
		let r = e.supplier;
		return [
			`${t + 1}. ${D(n.both({
				minor: e.price.minor,
				currency: e.price.currency
			}, e.price.ils))}${A(n, e) ? ` · ${A(n, e)}` : ""}`,
			O([r && k(n, r.name), r && (r.credibility === null ? n.t("credibility.none") : n.t("credibility", { n: r.credibility }))]),
			M(n, {
				...e.shipping,
				cost_ils: null
			})
		];
	});
	return Y(N(n, [[D(b(o(l[0]))), K(e.settings, "prices.lead")], ...u]), [
		...I(l.map((e, t) => ({
			text: `${t + 1}`,
			callback_data: `c:${E(e.id)}:prices:0`
		})), 4),
		[{
			text: n.t("button.compare"),
			url: w.prices(l[0].product.id)
		}],
		[{
			text: n.t("button.back"),
			callback_data: "l:prices:0"
		}, ...J(e)]
	]);
}
var X = 8;
function ls(e, t, n) {
	let r = q(e), i = e.data.suppliers.filter((e) => t === "suppliers" || y(e[t]) === !0).toSorted((e, t) => (t.credibility ?? -1) - (e.credibility ?? -1) || e.name.localeCompare(t.name)), a = Math.min(n, Math.max(0, Math.ceil(i.length / X) - 1)), o = i.slice(a * X, (a + 1) * X), s = o.map((e, t) => `${a * X + t + 1}. ${D(k(r, e.name))} ${O([r.country(e.country), e.credibility === null ? r.t("credibility.none") : r.t("credibility", { n: e.credibility })])}`);
	return Y(N(r, [[D(K(e.settings, t)), i.length ? K(e.settings, "count", {
		from: a * X + 1,
		to: a * X + o.length,
		n: i.length
	}) : K(e.settings, "empty")], s]), [
		...I(o.map((e, n) => ({
			text: `${a * X + n + 1}`,
			callback_data: `s:${e.id}:${t}:${a}`
		})), 4),
		rs(e, `l:${t}`, a, i.length, X),
		J(e)
	]);
}
function us(e, t, n, r) {
	let i = q(e), a = [...n ? [{
		text: i.t("button.back"),
		callback_data: `l:${n}:${r ?? 0}`
	}] : [], ...J(e)], o = e.data.suppliers.find((e) => e.id === t);
	if (!o) return Y(K(e.settings, "gone"), [a]);
	let s = e.data.cards.filter((e) => e.active && e.supplier?.id === t).toSorted(c).slice(0, 5), l = T(o.url);
	return Y(N(i, [
		j(i, o),
		[M(i, o)],
		...s.map((e, t) => [`${t + 1}. ${rn(i, e)}`])
	]), [
		s.map((e, t) => ({
			text: `${t + 1}`,
			callback_data: `c:${E(e.id)}`
		})),
		l ? [{
			text: i.t("button.buy"),
			url: l,
			style: "primary"
		}] : [],
		[
			{
				text: i.t("button.shop"),
				url: w.shop(t)
			},
			{
				text: i.t("button.reviews"),
				url: w.reviews(t)
			},
			{
				text: i.t("button.shipping"),
				url: w.shipping(t)
			}
		],
		[{
			text: i.t(e.marks.muted.has(t) ? "button.muted" : "button.mute"),
			callback_data: `mu:${t}`
		}],
		a
	]);
}
function ds(e, t) {
	let n = q(e).pick(t.title);
	if (e.data.releases.filter((t) => q(e).pick(t.title) === n).length < 2) return b(n);
	let r = /naruto-cardgame\.com\/(jp|en)\//.exec(t.url ?? "")?.[1];
	return b(n) + (r ? ` ${r === "jp" ? "🇯🇵" : "🇬🇧"}` : "");
}
function ec(e) {
	let t = q(e), n = G(e.now), r = e.data.releases.filter((e) => e.date >= n).toSorted((e, t) => e.date.localeCompare(t.date)).slice(0, 12);
	return Y(N(t, [[D(K(e.settings, "releases"))], ...r.length ? r.map((n) => [`${D(t.day(n.date))}`, `${T(n.url) ? `<a href="${b(n.url)}">${ds(e, n)}</a>` : ds(e, n)}`]) : [[K(e.settings, "releases.none")]]]), [J(e)]);
}
function tc(e) {
	let t = q(e), n = e.health, r = n?.worker.status ?? null, i = n?.counts;
	return Y(N(t, [
		[`${r === "ok" ? "🟢" : r === "late" ? "🟡" : r === "stopped" ? "🔴" : "⚪"} ${D(K(e.settings, r ? `status.${r}` : "status.unknown"))}`],
		[
			n?.worker.last_ok_at ? K(e.settings, "status.last", { when: t.moment(n.worker.last_ok_at) }) : null,
			n?.worker.next_at ? K(e.settings, "status.next", { when: t.moment(n.worker.next_at) }) : null,
			i ? K(e.settings, "status.watched", {
				stores: i.stores,
				products: i.products
			}) : null,
			i ? K(e.settings, "status.sources", {
				ok: i.sources_ok,
				failed: i.sources_failing
			}) : null,
			i ? K(e.settings, "status.verify", { n: i.pending_verification }) : null,
			n?.latency_minutes?.median ? K(e.settings, "status.latency", { n: Math.round(n.latency_minutes.median) }) : null
		],
		[K(e.settings, "status.delivery", { ...e.delivery })],
		n?.incidents?.length ? [D(K(e.settings, "status.incidents")), ...n.incidents.slice(0, 3).map((e) => `• ${t.moment(e.at)}: ${b(t.pick(e.what))}`)] : [],
		[`<i>${K(e.settings, "status.polling")}</i>`]
	]), [[{
		text: t.t("button.health"),
		url: w.health
	}], J(e)]);
}
var nc = 12096e5;
function rc(e, t = !1) {
	let n = q(e), r = /* @__PURE__ */ new Map();
	for (let t of new Map(e.recent.map((e) => [`${e.category}|${e.key}`, e])).values()) f(t.category) && r.set(t.category, (r.get(t.category) ?? 0) + 1);
	let i = d.filter((e) => r.has(e)).map((e) => `${n.category(e).icon} ${n.category(e).name}: ${D(String(r.get(e)))}`), a = [...new Map(e.recent.filter((e) => e.card?.active && e.category !== "needs_verification").map((e) => [e.card.id, e])).values()].toSorted((e, t) => e.priority - t.priority || c(e.card, t.card)).slice(0, 5), o = e.recent.filter((e) => !e.card && [
		"official",
		"new_product",
		"risk",
		"shipping_update"
	].includes(e.category)).slice(0, 5), s = G(e.now), l = G(e.now + nc), u = [...e.data.releases.filter((e) => e.date >= s && e.date <= l).map((t) => ({
		date: t.date,
		text: ds(e, t)
	})), ...e.data.cards.filter((e) => e.active && e.purchase.deadline && e.purchase.deadline >= s && e.purchase.deadline <= l).map((t) => ({
		date: t.purchase.deadline,
		text: K(e.settings, "digest.closes", {
			name: O([b(t.product.code ?? t.product.name), n.unit(t.product.unit)]),
			shop: k(n, t.supplier?.name ?? "")
		})
	}))].toSorted((e, t) => e.date.localeCompare(t.date)).slice(0, 6), p = e.health?.counts?.sources_failing;
	return Y(N(n, [
		[t && `🧪 <i>${n.t("example")}</i>`, `📰 ${D(K(e.settings, "digest.title"))} · ${n.day(new Date(e.now).toISOString())}`].filter((e) => !!e),
		i.length ? i : [K(e.settings, "digest.quiet")],
		a.length ? [D(K(e.settings, "digest.best")), ...a.map((e, t) => `${t + 1}. ${rn(n, e.card)}`)] : [],
		o.map((e) => `${n.category(e.category).icon} ${b(n.pick(e.title))}`),
		u.length ? [D(K(e.settings, "digest.dates")), ...u.map((e) => `📅 ${n.day(e.date)}: ${e.text}`)] : [],
		p ? [`⚠️ ${K(e.settings, "digest.failed", { n: p })}`] : []
	]), [
		t ? [] : a.map((e, t) => ({
			text: `${t + 1}`,
			callback_data: `c:${E(e.card.id)}`
		})),
		[{
			text: K(e.settings, "digest.report"),
			url: w.report(s)
		}],
		J(e)
	]);
}
var ic = (e) => `${String(e).padStart(2, "0")}:00`, ac = (e, t) => K(e, t ? "on" : "off"), oc = [
	{
		id: "language",
		text: (e) => K(e, "set.language"),
		press: (e) => ({ language: e.language === "he" ? "en" : "he" })
	},
	{
		id: "currency",
		text: (e) => K(e, "set.currency", { x: e.currency }),
		press: (e) => ({ currency: Z(ra, e.currency) })
	},
	{
		id: "detail",
		text: (e) => K(e, "set.detail", { x: K(e, `detail.${e.detail}`) }),
		press: (e) => ({ detail: Z(ia, e.detail) })
	},
	{
		id: "images",
		text: (e) => K(e, "set.images", { x: ac(e, e.images) }),
		press: (e) => ({ images: !e.images })
	},
	{
		id: "frequency",
		text: (e) => K(e, "set.frequency", { x: K(e, `frequency.${e.frequency}`) }),
		press: (e) => ({ frequency: Z(aa, e.frequency) })
	},
	{
		id: "digest",
		text: (e) => K(e, "set.digest", { x: e.digest === null ? K(e, "off") : ic(e.digest) }),
		press: (e) => ({ digest: Z([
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
		text: (e) => K(e, "set.quiet", { x: e.quiet ? `⁦${ic(e.quiet.from)}–${ic(e.quiet.to)}⁩` : K(e, "off") }),
		press: (e) => ({ quiet: sc[(sc.findIndex((t) => t?.from === e.quiet?.from && t?.to === e.quiet?.to) + 1) % sc.length] })
	},
	{
		id: "urgent",
		text: (e) => K(e, "set.urgent", { x: ac(e, e.urgent) }),
		press: (e) => ({ urgent: !e.urgent })
	},
	{
		id: "score",
		text: (e) => K(e, "set.score", { x: e.minScore ?? K(e, "any") }),
		press: (e) => ({ minScore: Z([
			null,
			60,
			70,
			80,
			90
		], e.minScore) })
	},
	{
		id: "premium",
		text: (e) => K(e, "set.premium", { x: e.maxPremium === null ? K(e, "any") : K(e, "premium.max", { n: e.maxPremium }) }),
		press: (e) => ({ maxPremium: Z([
			null,
			0,
			10,
			25,
			50
		], e.maxPremium) })
	},
	{
		id: "destinations",
		text: (e) => K(e, "set.destinations", { x: K(e, `destinations.${e.destinations}`) }),
		press: (e) => ({ destinations: Z(oa, e.destinations) })
	}
], sc = [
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
function Z(e, t) {
	return e[(e.indexOf(t) + 1) % e.length];
}
function cc(e, t, n = "") {
	if (t === "mode") return Object.hasOwn(g, n) ? {
		...e,
		categories: [...g[n]]
	} : null;
	if (t === "category") return f(n) ? {
		...e,
		categories: d.filter((t) => t === n !== e.categories.includes(t))
	} : null;
	let r = oc.find((e) => e.id === t);
	return r ? {
		...e,
		...r.press(e)
	} : null;
}
var lc = (e, t) => {
	let n = ca(t);
	return [
		`${K(t, "set.mode")}: ${D(K(t, n ? `mode.${n}` : "mode.own"))}`,
		...n ? [] : [t.categories.map((t) => e.category(t).name).join(", ") || K(t, "off")],
		...oc.map((e) => e.text(t))
	];
};
function uc(e) {
	let t = e.settings, n = ca(t);
	return Y(N(q(e), [[`⚙️ ${D(K(t, "set.title"))}`, K(t, "set.lead")], [`${K(t, "set.mode")}: ${D(K(t, n ? `mode.${n}` : "mode.own"))}`]]), [
		Object.keys(g).map((e) => ({
			text: K(t, `mode.${e}`),
			callback_data: `st:mode:${e}`,
			...e === n && { style: "success" }
		})),
		[{
			text: K(t, "set.categories", { n: t.categories.length }),
			callback_data: "sc"
		}],
		...I(oc.map((e) => ({
			text: e.text(t),
			callback_data: `st:${e.id}`
		})), 1),
		[{
			text: K(t, "set.site"),
			url: `${S}#/alerts?bot=${da(t)}`
		}],
		J(e)
	]);
}
function dc(e) {
	let t = e.settings, n = q(e), r = d.map((e) => ({
		text: `${t.categories.includes(e) ? "✅" : "▫️"} ${u[e][t.language === "he" ? 2 : 1]}`,
		callback_data: `st:category:${e}`
	}));
	return Y(N(n, [[D(K(t, "set.categories", { n: t.categories.length }))], [K(t, "set.lead")]]), [...I(r, 2), [{
		text: n.t("button.back"),
		callback_data: "l:settings:0"
	}, ...J(e)]]);
}
function el(e) {
	return Y(N(new x(e), [[D(K(e, "set.proposed"))], lc(new x(e), e)]), [[{
		text: K(e, "set.apply"),
		callback_data: `ap:${da(e)}`,
		style: "success"
	}, {
		text: K(e, "set.cancel"),
		callback_data: "l:settings:0"
	}]]);
}
function tl(e, t) {
	let n = q(e), r = e.settings, i = ar(t, {
		products: e.data.products,
		shops: e.data.suppliers.map((e) => ({
			id: e.id,
			name: e.name,
			site: e.url
		}))
	}, new Date(e.now));
	if (!i.about) return Y(K(r, "post.other"), [J(e)]);
	let a = (e) => e[+!!n.he], o = (t) => k(n, e.data.suppliers.find((e) => e.id === t)?.name ?? t), s = e.data.cards.find((e) => e.product.id === i.product && e.product.unit === i.unit && e.price.reference), c = s?.price.reference ?? null, l = (t) => {
		let n = t.currency === "ILS" ? 1 : e.data.rates[t.currency];
		return n ? t.minor / (t.currency === "JPY" || t.currency === "KRW" ? 1 : 100) * n : null;
	}, u = i.price && (i.quantity ?? 1) === 1 ? l(i.price) : null, d = c && l(c), f = u !== null && d ? (u / d - 1) * 100 : null, p = or(i, f), m = e.data.products.find((e) => e.id === p.product), h = f === null || !c ? null : {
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
	return Y(N(n, [
		[K(r, "post.title"), `${g} ${D(a(an[p.verdict]))}`],
		[
			O([
				m && n.keep(b(m.code ?? m.name)),
				n.unit(p.unit),
				p.language && n.edition(p.language),
				p.quantity && `×${p.quantity}`
			]) || null,
			p.price && `💰 ${D(n.both(p.price))}${h ? ` · ${A(n, h)}` : ""}`,
			p.deadline && `⏰ ${n.t("deadline", { date: n.day(p.deadline) })}`,
			p.shop && `🏪 ${K(r, "post.shop", { name: o(p.shop) })}`,
			...p.named.slice(0, 3).map((e) => `🏪 ${K(r, "post.named", { name: o(e) })}`)
		],
		p.warnings.length ? [D(K(r, "post.risks")), ...p.warnings.map((e) => `⚠️ ${a(on[e])}`)] : [],
		p.missing.length ? [D(K(r, "post.missing")), ...p.missing.map((e) => `• ${a(sn[e])}`)] : [],
		[`<i>${K(r, "post.kept")}</i>`]
	]), [[...p.product ? [{
		text: n.t("button.compare"),
		url: w.prices(p.product)
	}] : [], ...p.shop ? [{
		text: n.t("button.shop"),
		callback_data: `s:${p.shop}`
	}] : []], J(e)]);
}
function nl(e, t, n = 0) {
	switch (t) {
		case "start":
		case "menu": return lo(e);
		case "help": return uo(e);
		case "prices": return cs(e, null);
		case "israel":
		case "usa":
		case "shipmycards":
		case "suppliers": return ls(e, t, n);
		case "releases": return ec(e);
		case "status": return tc(e);
		case "daily": return rc(e);
		case "settings": return uc(e);
		default: return ns(e, t) ? is(e, t, n) : null;
	}
}
// telegram/deliver.ts
var rl = 36e5, il = 72 * rl, al = 10, ol = 40, sl = 4;
async function cl({ call: e, chat: t }, r, i) {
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
async function ll({ call: t, chat: r }, i, a) {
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
async function ul(e, t) {
	let { store: n } = e, { settings: r, marks: i, now: a } = t, o = {
		rates: t.data.rates,
		marks: i
	}, s = await n.take(a, ol), c = [], l = [], u = [];
	for (let e of s) {
		let t = JSON.parse(e.json);
		if (t.key === "health:monitoring" || t.category === "digest") {
			l.push({
				id: e.id,
				status: "skipped",
				note: "said by the bot itself"
			});
			continue;
		}
		let n = no(t, r, i, a, e.status !== "new");
		a - Date.parse(t.at) > il ? l.push({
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
				await ll(e, c.message_id, F({
					...i,
					category: s.category
				}, r, o, l)), await n.settle([{
					id: t.id,
					status: "edited"
				}], a);
				continue;
			} catch (e) {
				if (dl(e)) {
					await n.settle([eu(t, e, a)], a);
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
	let d = c.length > sl ? c.filter((e) => e.event.critical) : c, f = c.filter((e) => !d.includes(e));
	for (let [t, i] of d.entries()) {
		let s = await n.earlier(i.event.key);
		try {
			let t = await cl(e, F(i.event, r, o), s?.message_id);
			await n.settle([{
				id: i.row.id,
				status: "sent",
				message_id: t,
				alone: !0
			}], a);
		} catch (e) {
			let r = dl(e) ? [...d.slice(t), ...f] : [i];
			if (await n.settle(r.map((t) => eu(t.row, e, a, t === i)), a), r.length > 1 || dl(e)) return;
		}
	}
	for (let t = 0; t < f.length; t += 10) {
		let i = f.slice(t, t + 10);
		try {
			let t = await cl(e, nn(i.map((e) => e.event), r, o));
			await n.settle(i.map((e) => ({
				id: e.row.id,
				status: "sent",
				message_id: t
			})), a);
		} catch (e) {
			await n.settle(f.slice(t).map((t) => eu(t.row, e, a)), a);
			return;
		}
	}
}
var dl = (t) => !(t instanceof e) || t.code === 0 || t.code === 429 || t.code >= 500 || t.code === 401 || t.code === 403;
function eu(t, n, r, i = !0) {
	let a = n instanceof Error ? n.message.slice(0, 200) : "error", o = n instanceof e && n.retryAfter ? n.retryAfter * 1e3 : Math.min(2 ** t.attempts * 6e4, 6 * rl), s = i && t.attempts + 1 >= al;
	return {
		id: t.id,
		status: s ? "dead" : "retry",
		next_at: r + o,
		failed: i,
		note: a
	};
}
function tu({ digest: e }, t, n) {
	if (e === null || t === G(n)) return !1;
	let r = W(n);
	return r >= e && r <= e + 5;
}
async function nu(e, t) {
	await cl(e, rc(t)), await e.store.put("digest_day", G(t.now));
}
async function ru(e, t, n, r, i) {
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
	return t.categories.includes("health") && await cl(e, F({
		id: "watch",
		key: "health:monitor",
		at: l,
		category: "health",
		priority: 1,
		title: c
	}, t)), await (s ? e.store.put("stopped_since", a) : e.store.drop("stopped_since")), s;
}
var iu = (e) => (/* @__PURE__ */ new Date(e - il)).toISOString(), au = {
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
function ou(e = /* @__PURE__ */ new Date()) {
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
		supplier: au,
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
var su = (e) => ({
	minor: e,
	currency: "USD"
}), cu = {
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
			before: su(13900),
			after: su(10900)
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
		supplier: au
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
		supplier: au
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
			...au,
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
}, lu = /* @__PURE__ */ new Set([
	"new_product",
	"official",
	"deadline",
	"new_supplier",
	"shipping_update",
	"risk",
	"health",
	"social",
	"update"
]);
function uu(e, t = /* @__PURE__ */ new Date()) {
	let n = ou(t), r = cu[e]?.(n);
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
		card: lu.has(e) ? null : {
			...n,
			...r?.card
		}
	};
}
var du = (e = /* @__PURE__ */ new Date()) => [
	"price_drop",
	"new_supplier",
	"shipping_update",
	"sealed_case"
].map((t) => uu(t, e)), ed = "('new', 'later', 'retry', 'sending')", td = class {
	db;
	constructor(e) {
		this.db = e;
	}
	async memory() {
		let [e, t] = await this.db.batch([this.db.prepare("SELECT key, value FROM meta"), this.db.prepare("SELECT kind, id FROM marks")]), n = new Map(e.results.map((e) => [e.key, e.value])), r = (e) => new Set(t.results.filter((t) => t.kind === e).map((e) => e.id)), i = n.get("settings");
		return {
			meta: n,
			settings: to(i ? JSON.parse(i) : null),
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
		let { results: n } = await this.db.prepare(`UPDATE events SET status = 'sending', next_at = ?, note = status WHERE id IN (SELECT id FROM events WHERE status IN ${ed} AND next_at <= ? ORDER BY at LIMIT ?) RETURNING id, key, json, note AS status, attempts`).bind(e + 6e5, e, t).all();
		return n;
	}
	async due(e) {
		return await this.db.prepare(`SELECT 1 AS yes FROM events WHERE status IN ${ed} AND next_at <= ? LIMIT 1`).bind(e).first() !== null;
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
		let t = await this.db.prepare(`SELECT SUM(status = 'sent' AND sent_at > ?1) AS sent, SUM(status IN ${ed}) AS waiting, SUM(status = 'dead' AND at > ?2) AS failed FROM events`).bind(e - 864e5, (/* @__PURE__ */ new Date(e - 864e5)).toISOString()).first();
		return {
			sent: t?.sent ?? 0,
			waiting: t?.waiting ?? 0,
			failed: t?.failed ?? 0
		};
	}
}, nd = (e) => Array.from(new Uint8Array(e), (e) => e.toString(16).padStart(2, "0")).join(""), rd = (e) => new TextEncoder().encode(e), Q = async (e) => nd(await crypto.subtle.digest("SHA-256", rd(e)));
async function id(e) {
	let t = await crypto.subtle.importKey("raw", rd(e), {
		name: "HMAC",
		hash: "SHA-256"
	}, !1, ["sign"]);
	return nd(await crypto.subtle.sign("HMAC", t, rd("tcg-ma webhook")));
}
var ad = {
	version: 1,
	generated_at: "",
	rates: {},
	cards: [],
	suppliers: [],
	products: [],
	releases: []
};
async function od(e, t) {
	let n = await fetch(`${e.DATA}/${t}.json`, { cf: {
		cacheTtl: 60,
		cacheEverything: !0
	} }).catch(() => null);
	return n?.ok ? await n.json().catch(() => null) : null;
}
async function $(e, t, n, r, i) {
	let [a, o, s, c] = await Promise.all([
		od(e, "cards"),
		i.health ? od(e, "health") : null,
		i.news ? t.since((/* @__PURE__ */ new Date(r - 864e5)).toISOString()) : [],
		i.health ? t.delivery(r) : {
			sent: 0,
			waiting: 0,
			failed: 0
		}
	]);
	return {
		data: a ?? ad,
		found: a !== null,
		health: o,
		recent: s,
		delivery: c,
		settings: n.settings,
		marks: n.marks,
		now: r
	};
}
var sd = /* @__PURE__ */ new Set(["restocks", "daily"]), cd = /* @__PURE__ */ new Set(["status", "daily"]), ld = /* @__PURE__ */ new Set([
	"settings",
	"help",
	"status",
	"start",
	"menu"
]);
async function ud(e, t, n, r, i, a) {
	let o = await $(e, t, n, a, {
		news: sd.has(r),
		health: cd.has(r)
	});
	return !o.found && !ld.has(r) ? {
		text: K(n.settings, "nodata"),
		photo: null,
		buttons: [[{
			text: new x(n.settings).t("button.menu"),
			callback_data: "m"
		}]]
	} : nl(o, r, i);
}
async function dd(e, t, r, i) {
	let { store: a, call: o } = t;
	if (r.chat.type !== "private") return;
	let s = r.chat.id, c = await a.memory(), [, l = "", u = ""] = /^\/([a-z]+)(?:@\w+)?(?:\s+([\w-]+))?/i.exec(r.text ?? "") ?? [], p = (e) => o("sendMessage", {
		chat_id: s,
		...n(e)
	}), m = (e) => ({
		text: K(c.settings, e),
		photo: null,
		buttons: []
	});
	if (String(s) !== c.meta.get("owner")) {
		let t = JSON.parse(c.meta.get("pair") ?? "null");
		l === "start" && u.startsWith("pair_") && t && i < t.until && await Q(u.slice(5)) === t.hash ? (await a.put("owner", String(s)), await a.drop("pair"), await p(m("paired")), await p(await ud(e, a, c, "menu", 0, i))) : l === "start" && await p(m("private"));
	} else {
		if (l === "start" && u.startsWith("pair_")) return void await p(m("paired"));
		if (l === "start" && u.startsWith("set_")) {
			let e = eo(u.slice(4));
			await p(e ? el(e) : m("set.bad"));
		} else if (l === "start" && u.startsWith("test_")) {
			let t = u.slice(5), n = await $(e, a, c, i, {});
			if (t === "daily") return void await p(rc({
				...n,
				recent: du(new Date(i)),
				health: null
			}, !0));
			await p(F(uu(f(t) ? t : d[0], new Date(i)), c.settings, {
				rates: n.data.rates,
				example: !0
			}));
		} else if (l) await p(await ud(e, a, c, l.toLowerCase(), 0, i) ?? m("unknown"));
		else {
			let t = [r.text ?? r.caption ?? "", ...(r.entities ?? r.caption_entities ?? []).flatMap((e) => e.url ?? [])].join("\n").trim();
			await p(t ? tl(await $(e, a, c, i, {}), t) : m("post.empty"));
		}
	}
}
var ef = {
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
async function tf(e, t, n, r) {
	let { store: i, call: a } = t, o = await i.memory(), { message: s } = n, c = (e) => a("answerCallbackQuery", {
		callback_query_id: n.id,
		...e && { text: e }
	}).catch(() => null);
	if (!s || s.chat.type !== "private" || String(s.chat.id) !== o.meta.get("owner")) return void await c(K(o.settings, "private"));
	let l = {
		...t,
		chat: s.chat.id
	}, [u = "", d = "", f, p] = (n.data ?? "").split(":"), m = (e) => Promise.all([c(), e && ll(l, s.message_id, e)]), h = () => $(e, i, o, r, {}), g = ef[u];
	if (g) {
		let e = d;
		if (u === "sv" && (e = o.marks.saved.values().find((e) => E(e) === d) ?? (await h()).data.cards.find((e) => E(e.id) === d)?.id), !e) return void await c(K(o.settings, "gone"));
		let t = await i.toggle(g.kind, e, r), l = new x(o.settings).t(t ? g.on : g.off), f = (s.reply_markup?.inline_keyboard ?? []).map((e) => e.map((e) => e.callback_data === n.data ? {
			...e,
			text: l
		} : e));
		await Promise.all([c(K(o.settings, g.said[+!t])), a("editMessageReplyMarkup", {
			chat_id: s.chat.id,
			message_id: s.message_id,
			reply_markup: { inline_keyboard: f }
		})]);
		return;
	}
	let _ = async (e) => (await i.put("settings", JSON.stringify(e)), {
		...nf(o, r),
		settings: e
	});
	switch (u) {
		case "m":
			await m(lo(await h()));
			return;
		case "l":
			await m(await ud(e, i, o, d, Number(f) || 0, r));
			return;
		case "c":
			await m(ss(await h(), d, f, p));
			return;
		case "p":
			await m(cs(await h(), d));
			return;
		case "s":
			await m(us(await h(), d, f, p));
			return;
		case "sc":
			await m(dc(nf(o, r)));
			return;
		case "st": {
			let e = cc(o.settings, d, f);
			await (e ? _(e).then((e) => m(d === "category" ? dc(e) : uc(e))) : c());
			return;
		}
		case "ap": {
			let e = eo(d);
			if (!e) return void await c(K(o.settings, "set.bad"));
			let t = await _(e);
			await Promise.all([c(K(e, "set.applied")), ll(l, s.message_id, uc(t))]);
			return;
		}
		default: await c();
	}
}
var nf = (e, t) => ({
	data: ad,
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
}), rf = (e) => co.map((t) => ({
	command: t,
	description: K({ language: e }, t)
}));
async function af(e, t, n, r, i) {
	let a = rf("he"), o = await Q([
		n,
		await Q(t),
		JSON.stringify(a),
		w.app(sa, "cases")
	].join());
	r.get("registered") !== o && (await e("setMyCommands", { commands: a }), await e("setMyCommands", {
		commands: rf("en"),
		language_code: "en"
	}), await e("setWebhook", {
		url: n,
		secret_token: await id(t),
		allowed_updates: ["message", "callback_query"],
		max_connections: 5
	}), await e("setChatMenuButton", { menu_button: {
		type: "web_app",
		text: "TCG MA",
		web_app: { url: w.app(sa, "cases") }
	} }), await i.put("registered", o));
}
var of = 18e5, sf = 6e5;
async function cf(e, t, n, r, i, a) {
	let o = Number(n.get("started_at") ?? 0), s = i?.due_at ? a >= Date.parse(i.due_at) : !1;
	if (!e.GITHUB_TOKEN || !(r ? a - o > of : s && a - o > sf)) return;
	await t.put("started_at", String(a));
	let c = await fetch("https://api.github.com/repos/Almogma/NT/actions/workflows/monitor.yml/dispatches", {
		method: "POST",
		headers: {
			authorization: `Bearer ${e.GITHUB_TOKEN}`,
			accept: "application/vnd.github+json",
			"user-agent": "tcg-ma-bot",
			"content-type": "application/json"
		},
		body: JSON.stringify({
			ref: "claude/project-thread-d43y0l",
			inputs: { planned: "true" }
		})
	});
	c.ok || console.error(`GitHub did not start the monitoring: ${c.status}`);
}
async function lf(e, t, n, r) {
	let i = new td(e.DB), a = await i.memory();
	await af(r, e.TELEGRAM_BOT_TOKEN, t, a.meta, i);
	let o = a.meta.get("outbox_tag"), s = await fetch(`${e.DATA}/outbox.json`, { headers: o ? { "if-none-match": o } : {} }).catch(() => null);
	if (s?.ok) {
		let { events: e } = await s.json(), t = a.meta.get("from") ?? new Date(n).toISOString();
		await i.add(e, t > iu(n) ? t : iu(n)), a.meta.has("from") || await i.put("from", t), await i.put("outbox_tag", s.headers.get("etag") ?? "");
	}
	let c = Number(a.meta.get("owner"));
	if (!c) return;
	let l = {
		call: r,
		chat: c,
		store: i
	}, u = tu(a.settings, a.meta.get("digest_day"), n), d = u || await i.due(n) ? await $(e, i, a, n, {
		news: u,
		health: !0
	}) : {
		...nf(a, n),
		health: await od(e, "health")
	}, f = [];
	for (let t of [
		async () => cf(e, i, a.meta, await ru(l, a.settings, d.health, a.meta, n), d.health, n),
		() => ul(l, d),
		async () => {
			u && await nu(l, d);
		}
	]) await t().catch((e) => f.push(e));
	await i.put("ticked_at", String(n));
	for (let e of f) console.error(e instanceof Error ? e.message : "error");
}
var uf = {
	async fetch(e, n) {
		let { pathname: r } = new URL(e.url), i = n.TELEGRAM_BOT_TOKEN?.trim();
		if (r === "/health" && e.method === "GET") {
			let e = new td(n.DB), { meta: t } = await e.memory(), r = Number(t.get("ticked_at") ?? 0), a = {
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
		let [a, o] = await Promise.all([Q(e.headers.get("x-telegram-bot-api-secret-token") ?? ""), id(i).then(Q)]);
		if (a !== o) return new Response(null, { status: 403 });
		let s = await e.json(), c = {
			call: t(i),
			store: new td(n.DB)
		};
		try {
			s.message ? await dd(n, c, s.message, Date.now()) : s.callback_query && await tf(n, c, s.callback_query, Date.now());
		} catch (e) {
			console.error(e instanceof Error ? e.message : "error");
		}
		return new Response(null, { status: 200 });
	},
	async scheduled(e, n) {
		let r = n.TELEGRAM_BOT_TOKEN?.trim();
		r && await lf(n, n.ADDRESS, e.scheduledTime, t(r));
	}
};
export { uf as default };
