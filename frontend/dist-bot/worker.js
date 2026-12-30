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
}, fe = {
	"door.way.direct": ["directly from the store", "במשלוח ישיר מהחנות"],
	"door.way.shipmycards": ["through ShipMyCards", "דרך ShipMyCards"],
	"door.way.redbox_us": ["through Redbox in the USA", "דרך Redbox בארה״ב"],
	"door.way.redbox_eu": ["through Redbox in Europe", "דרך Redbox באירופה"],
	"door.title": ["To your door, estimate for one unit", "עד הבית, הערכה ליחידה אחת"],
	"door.short": ["To your door", "עד הבית"],
	"door.best": ["≈ {price} to your door {way} (estimate)", "≈ {price} עד הבית {way} (הערכה)"],
	"door.best.atleast": ["At least {price} to your door {way} (estimate without {parts})", "לפחות {price} עד הבית {way} (הערכה, לא כולל {parts})"],
	"door.sum": ["≈ {price}", "≈ {price}"],
	"door.sum.atleast": ["at least {price}", "לפחות {price}"],
	"door.deposit": ["Only a deposit is shown, so the full cost is not known.", "מוצגת רק מקדמה, ולכן העלות המלאה לא ידועה."],
	"door.none": ["No way to your door was found", "לא נמצאה דרך עד הבית"],
	"door.unsaid": ["The price to your door is not known", "המחיר עד הבית לא ידוע"],
	"door.breakdown": ["What the price {way} is made of", "ממה מורכב המחיר {way}"],
	"door.other": ["Every way", "כל הדרכים"],
	"door.missing": ["Not included, because it is not known: {parts}", "לא כולל, כי לא ידוע: {parts}"],
	"door.missing.short": ["without {parts}", "לא כולל {parts}"],
	"door.closed": ["No way to Israel was found: not direct, not through ShipMyCards and not through Redbox", "לא נמצאה דרך לישראל: לא ישיר, לא דרך ShipMyCards ולא דרך Redbox"],
	"door.unknown": ["The price to your door is not known: it is not known whether the store ships to Israel, the USA or the Netherlands", "המחיר עד הבית לא ידוע: לא ידוע אם החנות שולחת לישראל, לארה״ב או להולנד"],
	"door.postage": ["ShipMyCards does not publish its postage. It is cheaper only if the postage is under {price}.", "ShipMyCards לא מפרסמת את דמי המשלוח. היא זולה יותר רק אם הם מתחת ל-{price}."],
	"door.insurance": ["Redbox's insurance does not cover trading cards.", "הביטוח של Redbox לא מכסה קלפי אספנות."],
	"door.salestax": ["A store in the USA may add sales tax.", "חנות בארה״ב עשויה להוסיף מס מכירה."],
	"door.note": ["For one unit in an order: with several together, shipping costs less for each. The weight is what stores state for the same kind of product. Card and conversion fees are not included.", "ליחידה אחת בהזמנה: כשמזמינים כמה יחד, המשלוח לכל אחת זול יותר. המשקל הוא לפי חנויות שמציינות אותו למוצר מאותו סוג. עמלות כרטיס והמרה לא כלולות."],
	"door.part.goods": ["price", "מחיר"],
	"door.part.domestic_shipping": ["shipping to the warehouse", "משלוח מהחנות למחסן"],
	"door.part.international_shipping": ["shipping to your door", "משלוח עד הבית"],
	"door.part.forwarding": ["handling", "דמי טיפול"],
	"door.part.warehouse": ["storage", "אחסון"],
	"door.part.consolidation": ["combining", "איחוד"],
	"door.part.insurance": ["insurance", "ביטוח"],
	"door.part.duty": ["customs duty", "מכס"],
	"door.part.vat": ["VAT", "מע״מ"],
	"door.part.clearance": ["import fees", "אגרות ושחרור"],
	"door.part.payment_fee": ["payment fee", "עמלת תשלום"],
	"door.part.conversion_fee": ["conversion fee", "עמלת המרה"]
}, pe = {
	"kind.starter_case": ["Starter deck case", "קייס חפיסות התחלה"],
	"kind.double_case": ["Double pack case", "קייס חבילות כפולות"]
}, me = {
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
}, he = {
	...de,
	...pe,
	...ue,
	...le,
	...fe,
	...me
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
		return he[e]?.[+!!this.he].replace(/\{(\w+)\}/g, (e, n) => String(t[n] ?? ""));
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
}, ge = "radar_track:", _e = 24, et = {
	case: "booster_case",
	box: "booster_box",
	blister: "blister",
	"blister-case": "blister_case"
};
function tt(e) {
	return e === "קייס" || e === "booster_case" ? "case" : e === "בוקס" || e === "booster_box" ? "box" : e === "בליסטר" ? "blister" : e === "blister_case" ? "blister-case" : Object.hasOwn(et, e) ? e : void 0;
}
function nt(e) {
	let t = /^([a-z]{1,5})-?(\d{1,3})$/i.exec(e);
	return t ? `${t[1].toUpperCase()}-${t[2].padStart(2, "0")}` : void 0;
}
var rt = (e) => e.toLowerCase().trim().replace(/\s+/g, "-");
function it(e) {
	let t = e.toLowerCase().trim().split(/\s+/), n;
	if (t[0] === "shop" ? (n = rt(t.slice(1).join(" ")), t.length = 0) : t.at(-1)?.startsWith("@") && (n = t.pop().slice(1)), n !== void 0 && !/^[a-z0-9][a-z0-9_-]{0,47}$/.test(n)) return null;
	let r = nt(t[0] ?? "");
	r && t.shift();
	let i = tt(t[0] ?? "");
	return i && t.shift(), t.length || !(r || n) ? null : {
		code: r,
		unit: i,
		shop: n
	};
}
var at = ({ code: e, unit: t, shop: n }) => [
	e,
	t,
	n && `@${n}`
].filter(Boolean).join(" "), ot = (e) => Array.from(e.keys()).filter((e) => e.startsWith(ge)).map((e) => e.slice(12)).sort();
function st(e, t) {
	let n = ot(t);
	if (!n.length) return !0;
	let { card: r } = e;
	if (!r) return !1;
	let i = nt(r.product.code ?? "") ?? nt(r.product.id.replace(/-(?:en|ja|fr)$/i, "")), a = r.supplier;
	return n.some((e) => {
		let t = it(e);
		return !t || t.code && i !== t.code || t.unit && r.product.unit !== et[t.unit] ? !1 : !t.shop || !!a && (a.id?.toLowerCase() === t.shop || rt(a.name) === t.shop);
	});
}
async function ct(e, t, n, r) {
	let i = /^\/(track|untrack|tracking)(?:@\w+)?(?:\s+([\s\S]*))?$/i.exec(n.trim());
	if (!i) return null;
	let a = i[1].toLowerCase(), o = (i[2] ?? "").trim(), s = new Set(ot(t)), c = (e, t) => r === "he" ? e : t, l = [];
	if (a === "untrack" && o.toLowerCase() === "all") await Promise.all([...s].map((t) => e.drop(ge + t))), s.clear();
	else if (a !== "tracking") {
		let t = it(o);
		if (!t) l.push(c("צריך קוד מוצר או מזהה חנות. דוגמאות", "Use a product code or a shop ID. Examples"));
		else {
			let n = at(t);
			a === "untrack" ? s.delete(n) ? await e.drop(ge + n) : l.push(c("המסנן לא נמצא.", "Filter not found.")) : s.has(n) || (s.size >= _e ? l.push(c("מכסת המסננים מלאה.", "Filter limit reached.")) : (await e.put(ge + n, "1"), s.add(n)));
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
var lt = /* @__PURE__ */ "anniversary-4-en.anniversary-4-ja.dp-01-en.dp-01-en-display.dp-01-en-double_case.eb-02-blister-fr.eb-02-blister-fr-blister_case.eb-03-blister-en.eb-03-blister-en-blister_case.eb-03-blister-fr.eb-03-blister-fr-blister_case.eb-05-blister-fr.eb-05-blister-fr-blister_case.limited-set-en.limited-set-ja.nt-01-en.nt-01-en-blister.nt-01-en-blister_case.nt-01-en-booster_box.nt-01-en-booster_case.nt-01-ja.nt-01-ja-blister.nt-01-ja-blister_case.nt-01-ja-booster_box.nt-01-ja-booster_case.op-09-blister-en.op-09-blister-en-blister_case.op-09-blister-fr.op-09-blister-fr-blister_case.op-10-blister-fr.op-10-blister-fr-blister_case.op-11-blister-fr.op-11-blister-fr-blister_case.op-12-blister-fr.op-12-blister-fr-blister_case.op-13-blister-en.op-13-blister-en-blister_case.op-13-blister-fr.op-13-blister-fr-blister_case.op-14-blister-fr.op-14-blister-fr-blister_case.op-15-blister-en.op-15-blister-en-blister_case.op-15-blister-fr.op-15-blister-fr-blister_case.op-16-blister-en.op-16-blister-en-blister_case.op-16-blister-fr.op-16-blister-fr-blister_case.op-17-blister-en.op-17-blister-en-blister_case.op-17-blister-fr.op-17-blister-fr-blister_case.op-18-blister-en.op-18-blister-en-blister_case.op-18-blister-fr.op-18-blister-fr-blister_case.pcc-00-en.pcc-00-ja.playmat-001-en.playmat-001-ja.playmat-arriving-en.playmat-arriving-ja.prb-01-blister-fr.prb-01-blister-fr-blister_case.prb-02-blister-en.prb-02-blister-en-blister_case.prb-02-blister-fr.prb-02-blister-fr-blister_case.st-01-en.st-01-en-starter_case.st-01-en-starter_display.st-01-ja.st-01-ja-starter_case.st-01-ja-starter_display.st-02-en.st-02-en-starter_case.st-02-en-starter_display.st-02-ja.st-02-ja-starter_case.st-02-ja-starter_display.st-03-en.st-03-en-starter_case.st-03-en-starter_display.st-03-ja.st-03-ja-starter_case.st-03-ja-starter_display".split("."), ut = /*#__PURE__*/ JSON.parse("[{\"id\":\"forward2me\",\"name\":\"Forward2me\",\"website\":\"https://www.forward2me.com/\",\"warehouses\":[\"GB\",\"US\",\"DE\",\"JP\",\"TR\"],\"ships_to_israel\":null,\"evidence\":[{\"url\":\"https://www.forward2me.com/\",\"checked_at\":\"2026-12-23T11:24:00Z\",\"kind\":\"retailer_page\",\"text\":\"Says it ships worldwide. Israel is not named on its home page.\",\"text_he\":\"מציינת שהיא שולחת לכל העולם. ישראל לא מוזכרת בדף הבית.\",\"quote\":\"Shop in the UK, US, Germany, Japan, or Turkey then ship worldwide.\"}],\"fees\":[],\"restrictions\":[],\"verified_at\":\"2026-12-23T11:24:00Z\",\"tariff\":[]},{\"id\":\"forwardme\",\"name\":\"ForwardMe\",\"website\":\"https://forwardme.com/\",\"warehouses\":[\"US\",\"TR\"],\"ships_to_israel\":true,\"evidence\":[{\"url\":\"https://forwardme.com/shipping/us-to-israel\",\"checked_at\":\"2026-12-23T20:38:00Z\",\"kind\":\"retailer_page\",\"text\":\"Ships directly to Israel with DHL, FedEx and UPS.\",\"text_he\":\"שולחת ישירות לישראל עם DHL, ‏FedEx ו-UPS.\",\"quote\":\"ship directly to Israel with DHL, FedEx, and UPS\"}],\"fees\":[{\"url\":\"https://forwardme.com/shipping/us-to-israel\",\"checked_at\":\"2026-12-23T20:38:00Z\",\"kind\":\"retailer_page\",\"text\":\"Express starts at $24.99 and economy at $9.99.\",\"text_he\":\"משלוח מהיר מתחיל ב-24.99 דולר, וחסכוני ב-9.99 דולר.\",\"quote\":null}],\"restrictions\":[{\"url\":\"https://www.forwardme.com/blog/ship-trading-cards-internationally\",\"checked_at\":\"2026-12-23T20:38:00Z\",\"kind\":\"retailer_page\",\"text\":\"Advises tracked shipping for sealed booster boxes, and insurance for cards worth $100 or more.\",\"text_he\":\"ממליצה על משלוח עם מעקב לבוקסים אטומים, ועל ביטוח לקלפים בשווי 100 דולר ומעלה.\",\"quote\":\"For cards worth $100 or more, shipping insurance is worth it.\"}],\"verified_at\":\"2026-12-23T20:38:00Z\",\"tariff\":[]},{\"id\":\"globalshopaholics\",\"name\":\"Global Shopaholics\",\"website\":\"https://globalshopaholics.com/\",\"warehouses\":[\"US\"],\"ships_to_israel\":true,\"evidence\":[{\"url\":\"https://globalshopaholics.com/il/\",\"checked_at\":\"2026-12-23T20:38:00Z\",\"kind\":\"retailer_page\",\"text\":\"Forwards parcels to Israel from a warehouse in Delaware, where there is no sales tax. Delivery takes 3 to 15 days.\",\"text_he\":\"מעבירה חבילות לישראל ממחסן בדלאוור, שאין בה מס מכירה. המשלוח לוקח 3 עד 15 ימים.\",\"quote\":\"במחסן שלנו במדינת דלאוור\"}],\"fees\":[{\"url\":\"https://globalshopaholics.com/il/\",\"checked_at\":\"2026-12-23T20:38:00Z\",\"kind\":\"retailer_page\",\"text\":\"Sign-up is free. Insurance costs up to 2% of the declared value, at least $10.\",\"text_he\":\"ההרשמה חינם. ביטוח עולה עד 2% מהערך המוצהר, ולפחות 10 דולר.\",\"quote\":null}],\"restrictions\":[],\"verified_at\":\"2026-12-23T20:38:00Z\",\"tariff\":[]},{\"id\":\"meest-shopping\",\"name\":\"Meest Shopping\",\"website\":\"https://meest.shopping/il/\",\"warehouses\":[],\"ships_to_israel\":true,\"evidence\":[{\"url\":\"https://meest.shopping/il/catalog/view/amazon-il\",\"checked_at\":\"2026-12-23T20:38:00Z\",\"kind\":\"retailer_page\",\"text\":\"Delivers purchases from foreign online stores to Israel. The page read does not list its warehouses.\",\"text_he\":\"מביאה לישראל קניות מחנויות מקוונות בחו\\\"ל. הדף שנקרא לא מפרט איפה המחסנים.\",\"quote\":\"Meest Shopping delivers your package to Israel.\"}],\"fees\":[],\"restrictions\":[],\"verified_at\":\"2026-12-23T20:38:00Z\",\"tariff\":[]},{\"id\":\"meest-us\",\"name\":\"Meest USA\",\"website\":\"https://us.meest.com/\",\"warehouses\":[\"US\"],\"ships_to_israel\":true,\"evidence\":[{\"url\":\"https://us.meest.com/delivery-to-israel-from-usa\",\"checked_at\":\"2026-12-23T20:38:00Z\",\"kind\":\"retailer_page\",\"text\":\"Ships parcels from the US to Israel with tracking.\",\"text_he\":\"שולחת חבילות מארה\\\"ב לישראל עם מעקב.\",\"quote\":null}],\"fees\":[{\"url\":\"https://us.meest.com/delivery-to-israel-from-usa\",\"checked_at\":\"2026-12-23T20:38:00Z\",\"kind\":\"retailer_page\",\"text\":\"Expedited delivery starts at $76.09.\",\"text_he\":\"משלוח מהיר מתחיל ב-76.09 דולר.\",\"quote\":\"from $76.09\"}],\"restrictions\":[{\"url\":\"https://us.meest.com/delivery-to-israel-from-usa\",\"checked_at\":\"2026-12-23T20:38:00Z\",\"kind\":\"retailer_page\",\"text\":\"Up to 44 lb (20 kg) and 48×24×24 inches a parcel, and up to $1,000 declared value per item.\",\"text_he\":\"עד 20 ק\\\"ג ו-48×24×24 אינץ' לחבילה, ועד 1,000 דולר ערך מוצהר לפריט.\",\"quote\":null}],\"verified_at\":\"2026-12-23T20:38:00Z\",\"tariff\":[]},{\"id\":\"myus\",\"name\":\"MyUS\",\"website\":\"https://www.myus.com/\",\"warehouses\":[\"US\"],\"ships_to_israel\":true,\"evidence\":[{\"url\":\"https://www.myus.com/where-we-ship/israel/\",\"checked_at\":\"2026-12-23T19:00:00Z\",\"kind\":\"retailer_page\",\"text\":\"MyUS says it ships to any city within Israel.\",\"text_he\":\"לפי MyUS, היא שולחת לכל עיר בישראל.\",\"quote\":\"can ship to any city within Israel\"}],\"fees\":[{\"url\":\"https://www.myus.com/where-we-ship/israel/\",\"checked_at\":\"2026-12-23T19:00:00Z\",\"kind\":\"retailer_page\",\"text\":\"Free sign-up and up to 30 days of free package storage.\",\"text_he\":\"הרשמה חינם ואחסון חבילות חינם עד 30 יום.\",\"quote\":\"Get up to 30 days of free package storage\"}],\"restrictions\":[{\"url\":\"https://www.myus.com/where-we-ship/israel/\",\"checked_at\":\"2026-12-23T19:00:00Z\",\"kind\":\"retailer_page\",\"text\":\"Some items cannot legally be exported to Israel; the page does not mention trading cards or value limits.\",\"text_he\":\"יש פריטים שאסור לייצא לישראל; העמוד לא מזכיר קלפי אספנות או מגבלות ערך.\",\"quote\":\"MyUS cannot legally export some items to Israel due to customs laws\"}],\"verified_at\":\"2026-12-23T19:00:00Z\",\"tariff\":[{\"url\":\"https://www.myus.com/faq/shipping-consolidation/myus-service-costs/\",\"checked_at\":\"2026-12-23T11:37:00Z\",\"kind\":\"retailer_page\",\"text\":\"$3.50 of protection for each $100 of declared value.\",\"text_he\":\"3.50 דולר הגנה לכל 100 דולר של ערך מוצהר.\",\"quote\":null,\"kind_of_fee\":\"insurance\",\"basis\":\"per_100_usd\",\"amount\":{\"amount\":3.5,\"currency\":\"USD\"},\"plan\":null,\"warehouse\":null,\"free_days\":null,\"up_to\":null,\"unclear\":false},{\"url\":\"https://www.myus.com/faq/shipping-consolidation/myus-service-costs/\",\"checked_at\":\"2026-12-23T11:37:00Z\",\"kind\":\"retailer_page\",\"text\":\"Premium plan: 30 days of free storage, then $1.25 a day, or $2 for oversized packages.\",\"text_he\":\"מנוי Premium: אחסון חינם ל-30 יום, ואחר כך 1.25 דולר ליום, או 2 דולר לחבילה גדולה.\",\"quote\":null,\"kind_of_fee\":\"storage\",\"basis\":\"days\",\"amount\":null,\"plan\":\"premium\",\"warehouse\":null,\"free_days\":30,\"up_to\":null,\"unclear\":false}]},{\"id\":\"planet-express\",\"name\":\"Planet Express\",\"website\":\"https://planetexpress.com/\",\"warehouses\":[\"US\",\"GB\"],\"ships_to_israel\":true,\"evidence\":[{\"url\":\"https://planetexpress.com/?p=14792\",\"checked_at\":\"2026-12-23T20:38:00Z\",\"kind\":\"retailer_page\",\"text\":\"Delivers to all parts of Israel by USPS, FedEx and DHL.\",\"text_he\":\"מגיעה לכל חלקי ישראל עם USPS, ‏FedEx ו-DHL.\",\"quote\":\"We cover almost 100 % of the cities in Israel.\"}],\"fees\":[{\"url\":\"https://planetexpress.com/?p=14792\",\"checked_at\":\"2026-12-23T20:38:00Z\",\"kind\":\"retailer_page\",\"text\":\"Slower methods cost about $10 to $30. The price examples on the page date from 2020.\",\"text_he\":\"השיטות האיטיות עולות בערך 10 עד 30 דולר. דוגמאות המחיר בדף הן משנת 2020.\",\"quote\":\"Cheaper methods costs between $10 to $30.\"}],\"restrictions\":[{\"url\":\"https://planetexpress.com/?p=14792\",\"checked_at\":\"2026-12-23T20:38:00Z\",\"kind\":\"retailer_page\",\"text\":\"The list of goods it cannot send to Israel does not include trading cards.\",\"text_he\":\"קלפי משחק לא מופיעים ברשימת הפריטים שהיא לא יכולה לשלוח לישראל.\",\"quote\":null}],\"verified_at\":\"2026-12-23T20:38:00Z\",\"tariff\":[{\"url\":\"https://planetexpress.com/pricing/\",\"checked_at\":\"2026-12-23T11:39:00Z\",\"kind\":\"retailer_page\",\"text\":\"$2 for each package sent out.\",\"text_he\":\"2 דולר לכל חבילה יוצאת.\",\"quote\":null,\"kind_of_fee\":\"outgoing\",\"basis\":\"parcel\",\"amount\":{\"amount\":2,\"currency\":\"USD\"},\"plan\":null,\"warehouse\":null,\"free_days\":null,\"up_to\":null,\"unclear\":false},{\"url\":\"https://planetexpress.com/pricing/\",\"checked_at\":\"2026-12-23T11:39:00Z\",\"kind\":\"retailer_page\",\"text\":\"Premium plan: $5 for each combined shipment.\",\"text_he\":\"מנוי Premium: ‏5 דולר לכל משלוח מאוחד.\",\"quote\":null,\"kind_of_fee\":\"consolidation\",\"basis\":\"shipment\",\"amount\":{\"amount\":5,\"currency\":\"USD\"},\"plan\":\"premium\",\"warehouse\":null,\"free_days\":null,\"up_to\":null,\"unclear\":false},{\"url\":\"https://planetexpress.com/pricing/\",\"checked_at\":\"2026-12-23T11:39:00Z\",\"kind\":\"retailer_page\",\"text\":\"Premium plan: $2 more for each package in it.\",\"text_he\":\"מנוי Premium: עוד 2 דולר לכל חבילה שבו.\",\"quote\":null,\"kind_of_fee\":\"consolidation\",\"basis\":\"parcel\",\"amount\":{\"amount\":2,\"currency\":\"USD\"},\"plan\":\"premium\",\"warehouse\":null,\"free_days\":null,\"up_to\":null,\"unclear\":false},{\"url\":\"https://planetexpress.com/pricing/\",\"checked_at\":\"2026-12-23T11:39:00Z\",\"kind\":\"retailer_page\",\"text\":\"Premium plan: $10 a month, or $50 a year.\",\"text_he\":\"מנוי Premium: ‏10 דולר לחודש, או 50 דולר לשנה.\",\"quote\":null,\"kind_of_fee\":\"membership\",\"basis\":\"month\",\"amount\":{\"amount\":10,\"currency\":\"USD\"},\"plan\":\"premium\",\"warehouse\":null,\"free_days\":null,\"up_to\":null,\"unclear\":false},{\"url\":\"https://planetexpress.com/pricing/\",\"checked_at\":\"2026-12-23T11:39:00Z\",\"kind\":\"retailer_page\",\"text\":\"Free mailbox: 10 days of free storage, then $0.01 a pound a day.\",\"text_he\":\"תיבה חינם: אחסון חינם ל-10 ימים, ואחר כך 0.01 דולר לליברה ליום.\",\"quote\":null,\"kind_of_fee\":\"storage\",\"basis\":\"days\",\"amount\":null,\"plan\":\"free\",\"warehouse\":null,\"free_days\":10,\"up_to\":null,\"unclear\":false},{\"url\":\"https://planetexpress.com/pricing/\",\"checked_at\":\"2026-12-23T11:39:00Z\",\"kind\":\"retailer_page\",\"text\":\"Premium plan: 60 days of free storage, then $0.01 a pound a day.\",\"text_he\":\"מנוי Premium: אחסון חינם ל-60 ימים, ואחר כך 0.01 דולר לליברה ליום.\",\"quote\":null,\"kind_of_fee\":\"storage\",\"basis\":\"days\",\"amount\":null,\"plan\":\"premium\",\"warehouse\":null,\"free_days\":60,\"up_to\":null,\"unclear\":false}]},{\"id\":\"remambo\",\"name\":\"Remambo\",\"website\":\"https://www.remambo.jp/\",\"warehouses\":[\"JP\"],\"ships_to_israel\":true,\"evidence\":[{\"url\":\"https://www.remambo.jp/news?set_lang=en\",\"checked_at\":\"2026-12-23T20:38:00Z\",\"kind\":\"retailer_page\",\"text\":\"Buys from Japanese shops for you and ships abroad. FedEx shipping to Israel resumed in April 2026.\",\"text_he\":\"קונה עבורך מחנויות יפניות ושולחת לחו\\\"ל. המשלוח לישראל ב-FedEx חודש באפריל 2026.\",\"quote\":\"resumed to Israel, Qatar, Kuwait, UAE\"}],\"fees\":[],\"restrictions\":[{\"url\":\"https://www.remambo.jp/news?set_lang=en\",\"checked_at\":\"2026-12-23T20:38:00Z\",\"kind\":\"retailer_page\",\"text\":\"On that notice, Japan Post, DHL and UPS were still affected. Check before ordering.\",\"text_he\":\"באותה הודעה, Japan Post, ‏DHL ו-UPS עדיין היו מושפעות. כדאי לבדוק לפני הזמנה.\",\"quote\":null}],\"verified_at\":\"2026-12-23T20:38:00Z\",\"tariff\":[]},{\"id\":\"shipito\",\"name\":\"Shipito\",\"website\":\"https://www.shipito.com/\",\"warehouses\":[\"US\"],\"ships_to_israel\":true,\"evidence\":[{\"url\":\"https://www.shipito.com/en/ship-from-us\",\"checked_at\":\"2026-12-23T20:38:00Z\",\"kind\":\"retailer_page\",\"text\":\"Israel is a destination in its shipping estimate form.\",\"text_he\":\"ישראל מופיעה כיעד בטופס הערכת עלות המשלוח.\",\"quote\":\"Israel\"}],\"fees\":[{\"url\":\"https://www.shipito.com/en/ship-from-us\",\"checked_at\":\"2026-12-23T20:38:00Z\",\"kind\":\"retailer_page\",\"text\":\"No sign-up or setup fee for the US address.\",\"text_he\":\"אין דמי הרשמה או הקמה עבור הכתובת האמריקאית.\",\"quote\":\"No signup or setup fees\"}],\"restrictions\":[],\"verified_at\":\"2026-12-24T06:42:00Z\",\"tariff\":[{\"url\":\"https://www.shipito.com/shop-pricing2\",\"checked_at\":\"2026-12-24T06:42:00Z\",\"kind\":\"retailer_page\",\"text\":\"Free account: $3.25 for each incoming package.\",\"text_he\":\"חשבון חינם: ‏3.25 דולר לכל חבילה נכנסת.\",\"quote\":null,\"kind_of_fee\":\"incoming\",\"basis\":\"parcel\",\"amount\":{\"amount\":3.25,\"currency\":\"USD\"},\"plan\":\"free\",\"warehouse\":null,\"free_days\":null,\"up_to\":null,\"unclear\":false},{\"url\":\"https://www.shipito.com/shop-pricing2\",\"checked_at\":\"2026-12-24T06:42:00Z\",\"kind\":\"retailer_page\",\"text\":\"Free account: $5.50 for each package that is combined.\",\"text_he\":\"חשבון חינם: ‏5.50 דולר לכל חבילה שמאחדים.\",\"quote\":null,\"kind_of_fee\":\"consolidation\",\"basis\":\"parcel\",\"amount\":{\"amount\":5.5,\"currency\":\"USD\"},\"plan\":\"free\",\"warehouse\":null,\"free_days\":null,\"up_to\":null,\"unclear\":false},{\"url\":\"https://www.shipito.com/shop-pricing2\",\"checked_at\":\"2026-12-24T06:42:00Z\",\"kind\":\"retailer_page\",\"text\":\"Free account: 7 days of free storage. The daily fee after that is not on the page.\",\"text_he\":\"חשבון חינם: אחסון חינם ל-7 ימים. התעריף היומי אחרי זה לא מופיע בדף.\",\"quote\":null,\"kind_of_fee\":\"storage\",\"basis\":\"days\",\"amount\":null,\"plan\":\"free\",\"warehouse\":null,\"free_days\":7,\"up_to\":null,\"unclear\":false},{\"url\":\"https://www.shipito.com/shop-pricing2\",\"checked_at\":\"2026-12-24T06:42:00Z\",\"kind\":\"retailer_page\",\"text\":\"Premium plan: $2.25 for each incoming package.\",\"text_he\":\"מנוי Premium: ‏2.25 דולר לכל חבילה נכנסת.\",\"quote\":null,\"kind_of_fee\":\"incoming\",\"basis\":\"parcel\",\"amount\":{\"amount\":2.25,\"currency\":\"USD\"},\"plan\":\"premium\",\"warehouse\":null,\"free_days\":null,\"up_to\":null,\"unclear\":false},{\"url\":\"https://www.shipito.com/shop-pricing2\",\"checked_at\":\"2026-12-24T06:42:00Z\",\"kind\":\"retailer_page\",\"text\":\"Premium plan: $3.25 for each package that is combined.\",\"text_he\":\"מנוי Premium: ‏3.25 דולר לכל חבילה שמאחדים.\",\"quote\":null,\"kind_of_fee\":\"consolidation\",\"basis\":\"parcel\",\"amount\":{\"amount\":3.25,\"currency\":\"USD\"},\"plan\":\"premium\",\"warehouse\":null,\"free_days\":null,\"up_to\":null,\"unclear\":false},{\"url\":\"https://www.shipito.com/shop-pricing2\",\"checked_at\":\"2026-12-24T06:42:00Z\",\"kind\":\"retailer_page\",\"text\":\"Premium plan: 45 days of free storage. The daily fee after that is not on the page.\",\"text_he\":\"מנוי Premium: אחסון חינם ל-45 ימים. התעריף היומי אחרי זה לא מופיע בדף.\",\"quote\":null,\"kind_of_fee\":\"storage\",\"basis\":\"days\",\"amount\":null,\"plan\":\"premium\",\"warehouse\":null,\"free_days\":45,\"up_to\":null,\"unclear\":false}]},{\"id\":\"shipmycards\",\"name\":\"ShipMyCards\",\"website\":\"https://www.shipmycards.com/\",\"warehouses\":[\"US\"],\"ships_to_israel\":null,\"evidence\":[{\"url\":\"https://www.shipmycards.com/services/shipping-addresses-instructions/\",\"checked_at\":\"2026-12-23T19:10:35Z\",\"kind\":\"retailer_page\",\"text\":\"Gives US receiving addresses in Litchfield Park, Arizona and Lafayette, Oregon; the page read does not say which countries it ships to.\",\"text_he\":\"נותנת כתובות קבלה בארה\\\"ב, ב-Litchfield Park באריזונה וב-Lafayette באורגון; העמוד שנקרא לא מציין לאילו מדינות היא שולחת.\",\"quote\":\"591 E Plaza Cir, Unit 2294, Litchfield Park, AZ 85340, United States\"},{\"url\":\"https://www.shipmycards.com/faq/\",\"checked_at\":\"2026-12-23T20:04:00Z\",\"kind\":\"retailer_page\",\"text\":\"Ships abroad by FedEx, ePost and ePacket to eligible destinations. The page names no countries, so ask about yours.\",\"text_he\":\"שולחת לחו\\\"ל ב-FedEx, ‏ePost ו-ePacket ליעדים מתאימים. הדף לא מציין מדינות, ולכן צריך לשאול על ישראל.\",\"quote\":\"eligible destinations\"},{\"url\":\"https://www.shipmycards.com/faq/\",\"checked_at\":\"2026-12-23T20:04:00Z\",\"kind\":\"retailer_page\",\"text\":\"Accepts sealed packs, boxes and cases.\",\"text_he\":\"מקבלת חבילות, בוקסים וקייסים אטומים.\",\"quote\":\"sealed packs, boxes and cases\"}],\"fees\":[{\"url\":\"https://www.shipmycards.com/faq/\",\"checked_at\":\"2026-12-23T20:04:00Z\",\"kind\":\"retailer_page\",\"text\":\"Outgoing shipments carry a $3 processing fee plus postage.\",\"text_he\":\"על כל משלוח יוצא יש דמי טיפול של 3 דולר, ומעליהם דמי המשלוח.\",\"quote\":null},{\"url\":\"https://www.shipmycards.com/faq/\",\"checked_at\":\"2026-12-23T20:04:00Z\",\"kind\":\"retailer_page\",\"text\":\"Insurance costs $1.50 per $100 of coverage. FedEx cover is limited to $5,000 on the standard plan.\",\"text_he\":\"ביטוח עולה 1.50 דולר לכל 100 דולר כיסוי. ב-FedEx הכיסוי מוגבל ל-5,000 דולר בתוכנית הרגילה.\",\"quote\":\"$1.50 per $100 of coverage\"}],\"restrictions\":[{\"url\":\"https://www.shipmycards.com/services/shipping-addresses-instructions/\",\"checked_at\":\"2026-12-23T19:10:35Z\",\"kind\":\"retailer_page\",\"text\":\"Tracking devices such as AirTags are not permitted in incoming shipments.\",\"text_he\":\"אסור לכלול במשלוחים נכנסים מכשירי מעקב כמו AirTag.\",\"quote\":\"Tracking devices such as Apple AirTags are not permitted in incoming shipments.\"},{\"url\":\"https://www.shipmycards.com/services/shipping-addresses-instructions/\",\"checked_at\":\"2026-12-23T19:10:35Z\",\"kind\":\"retailer_page\",\"text\":\"Contact ShipMyCards before sending unusual, oversized or heavy items.\",\"text_he\":\"יש לפנות ל-ShipMyCards לפני שליחת פריטים חריגים, גדולים או כבדים.\",\"quote\":null},{\"url\":\"https://www.shipmycards.com/faq/\",\"checked_at\":\"2026-12-24T06:42:00Z\",\"kind\":\"retailer_page\",\"text\":\"ePost takes up to 20 lb and ePacket up to 4 lb and $400 of customs value.\",\"text_he\":\"ב-ePost אפשר לשלוח עד 20 ליברות, וב-ePacket עד 4 ליברות ועד 400 דולר ערך מוצהר למכס.\",\"quote\":null},{\"url\":\"https://www.shipmycards.com/services/shipping-addresses-instructions/\",\"checked_at\":\"2026-12-24T06:42:00Z\",\"kind\":\"retailer_page\",\"text\":\"Suggests its Oregon address only when the saved sales tax is worth more than the higher fees, and advises against sending large or heavy items there.\",\"text_he\":\"ממליצה על הכתובת באורגון רק כשהחיסכון במס המכירה גדול מהעמלות הגבוהות יותר, ולא לשלוח לשם פריטים גדולים או כבדים.\",\"quote\":null}],\"verified_at\":\"2026-12-24T06:42:00Z\",\"tariff\":[{\"url\":\"https://www.shipmycards.com/services/service-fees/\",\"checked_at\":\"2026-12-24T06:42:00Z\",\"kind\":\"retailer_page\",\"text\":\"Arizona: $2 for each incoming package.\",\"text_he\":\"אריזונה: ‏2 דולר לכל חבילה נכנסת.\",\"quote\":null,\"kind_of_fee\":\"incoming\",\"basis\":\"parcel\",\"amount\":{\"amount\":2,\"currency\":\"USD\"},\"plan\":null,\"warehouse\":\"AZ\",\"free_days\":null,\"up_to\":null,\"unclear\":false},{\"url\":\"https://www.shipmycards.com/services/service-fees/\",\"checked_at\":\"2026-12-24T06:42:00Z\",\"kind\":\"retailer_page\",\"text\":\"Arizona: $20 for a sealed case.\",\"text_he\":\"אריזונה: ‏20 דולר לקייס אטום.\",\"quote\":null,\"kind_of_fee\":\"incoming\",\"basis\":\"booster_case\",\"amount\":{\"amount\":20,\"currency\":\"USD\"},\"plan\":null,\"warehouse\":\"AZ\",\"free_days\":null,\"up_to\":null,\"unclear\":false},{\"url\":\"https://www.shipmycards.com/services/service-fees/\",\"checked_at\":\"2026-12-24T06:42:00Z\",\"kind\":\"retailer_page\",\"text\":\"Arizona: $5 for a box of cards. The page does not say whether a sealed booster box counts as one.\",\"text_he\":\"אריזונה: ‏5 דולר לבוקס קלפים. הדף לא אומר אם בוקס בוסטרים אטום נחשב כזה.\",\"quote\":null,\"kind_of_fee\":\"incoming\",\"basis\":\"booster_box\",\"amount\":{\"amount\":5,\"currency\":\"USD\"},\"plan\":null,\"warehouse\":\"AZ\",\"free_days\":null,\"up_to\":null,\"unclear\":true},{\"url\":\"https://www.shipmycards.com/services/service-fees/\",\"checked_at\":\"2026-12-24T06:42:00Z\",\"kind\":\"retailer_page\",\"text\":\"Oregon: $5 for each incoming package.\",\"text_he\":\"אורגון: ‏5 דולר לכל חבילה נכנסת.\",\"quote\":null,\"kind_of_fee\":\"incoming\",\"basis\":\"parcel\",\"amount\":{\"amount\":5,\"currency\":\"USD\"},\"plan\":null,\"warehouse\":\"OR\",\"free_days\":null,\"up_to\":null,\"unclear\":false},{\"url\":\"https://www.shipmycards.com/services/service-fees/\",\"checked_at\":\"2026-12-24T06:42:00Z\",\"kind\":\"retailer_page\",\"text\":\"Oregon: $45 for a sealed case. It may vary with size and the cost of forwarding to Arizona.\",\"text_he\":\"אורגון: ‏45 דולר לקייס אטום. הסכום עשוי להשתנות לפי הגודל ועלות ההעברה לאריזונה.\",\"quote\":null,\"kind_of_fee\":\"incoming\",\"basis\":\"booster_case\",\"amount\":{\"amount\":45,\"currency\":\"USD\"},\"plan\":null,\"warehouse\":\"OR\",\"free_days\":null,\"up_to\":null,\"unclear\":true},{\"url\":\"https://www.shipmycards.com/services/service-fees/\",\"checked_at\":\"2026-12-24T06:42:00Z\",\"kind\":\"retailer_page\",\"text\":\"Oregon: $10 for a box of cards. The page does not say whether a sealed booster box counts as one. It may vary with size and the cost of forwarding to Arizona.\",\"text_he\":\"אורגון: ‏10 דולר לבוקס קלפים. הדף לא אומר אם בוקס בוסטרים אטום נחשב כזה. הסכום עשוי להשתנות לפי הגודל ועלות ההעברה לאריזונה.\",\"quote\":null,\"kind_of_fee\":\"incoming\",\"basis\":\"booster_box\",\"amount\":{\"amount\":10,\"currency\":\"USD\"},\"plan\":null,\"warehouse\":\"OR\",\"free_days\":null,\"up_to\":null,\"unclear\":true},{\"url\":\"https://www.shipmycards.com/faq/\",\"checked_at\":\"2026-12-24T06:42:00Z\",\"kind\":\"retailer_page\",\"text\":\"$3 processing for each outgoing shipment, plus postage.\",\"text_he\":\"3 דולר טיפול לכל משלוח יוצא, ומעליהם דמי המשלוח.\",\"quote\":\"Outgoing shipments have a standard $3 processing fee, plus postage and any optional services.\",\"kind_of_fee\":\"outgoing\",\"basis\":\"shipment\",\"amount\":{\"amount\":3,\"currency\":\"USD\"},\"plan\":null,\"warehouse\":null,\"free_days\":null,\"up_to\":null,\"unclear\":false},{\"url\":\"https://www.shipmycards.com/faq/\",\"checked_at\":\"2026-12-24T06:42:00Z\",\"kind\":\"retailer_page\",\"text\":\"$1.50 for each $100 of cover. FedEx cover stops at $5,000 on the standard plan.\",\"text_he\":\"1.50 דולר לכל 100 דולר כיסוי. ב-FedEx הכיסוי מוגבל ל-5,000 דולר בתוכנית הרגילה.\",\"quote\":\"The published rate is $1.50 per $100 of coverage.\",\"kind_of_fee\":\"insurance\",\"basis\":\"per_100_usd\",\"amount\":{\"amount\":1.5,\"currency\":\"USD\"},\"plan\":null,\"warehouse\":null,\"free_days\":null,\"up_to\":5000,\"unclear\":false},{\"url\":\"https://www.shipmycards.com/faq/\",\"checked_at\":\"2026-12-24T06:42:00Z\",\"kind\":\"retailer_page\",\"text\":\"Large items must ship within 90 days. After that, the incoming fee is charged again every 90 days.\",\"text_he\":\"פריטים גדולים צריכים לצאת תוך 90 יום. אחרי זה דמי הקליטה נגבים שוב כל 90 יום.\",\"quote\":\"Large items must be shipped within 90 days.\",\"kind_of_fee\":\"storage\",\"basis\":\"days\",\"amount\":null,\"plan\":null,\"warehouse\":null,\"free_days\":90,\"up_to\":null,\"unclear\":false}]},{\"id\":\"tenso\",\"name\":\"Tenso\",\"website\":\"https://www.tenso.com/\",\"warehouses\":[\"JP\"],\"ships_to_israel\":null,\"evidence\":[{\"url\":\"https://www.tenso.com/en/static/notice\",\"checked_at\":\"2026-12-23T10:53:00Z\",\"kind\":\"retailer_page\",\"text\":\"Suspended DHL and Japan Post shipping to Israel on 4 March 2026. No later notice about Israel was found on the first page of its notices.\",\"text_he\":\"השעתה ב-4 במרץ 2026 את המשלוחים לישראל ב-DHL וב-Japan Post. בעמוד הראשון של ההודעות לא נמצאה הודעה מאוחרת יותר על ישראל.\",\"quote\":\"DHL: United Arab Emirates (UAE), Israel, Pakistan, Qatar, Saudi Arabia\"}],\"fees\":[],\"restrictions\":[],\"verified_at\":\"2026-12-23T10:53:00Z\",\"tariff\":[]},{\"id\":\"mailboxde\",\"name\":\"Mailboxde\",\"website\":\"https://www.mailboxde.com/\",\"warehouses\":[\"DE\"],\"ships_to_israel\":true,\"evidence\":[{\"url\":\"https://www.mailboxde.com/israel.html\",\"checked_at\":\"2026-12-30T09:54:00Z\",\"kind\":\"retailer_page\",\"text\":\"Gives an address in Germany and lists postage prices to Israel.\",\"text_he\":\"נותנת כתובת בגרמניה ומפרסמת מחירי משלוח לישראל.\",\"quote\":null},{\"url\":\"https://www.trustpilot.com/review/mailboxde.com\",\"checked_at\":\"2026-12-30T09:54:00Z\",\"kind\":\"third_party_report\",\"text\":\"Rated 3.8 from 393 reviews on Trustpilot.\",\"text_he\":\"דירוג 3.8 מ-393 ביקורות ב-Trustpilot.\",\"quote\":null}],\"fees\":[{\"url\":\"https://www.mailboxde.com/israel.html\",\"checked_at\":\"2026-12-30T09:54:00Z\",\"kind\":\"retailer_page\",\"text\":\"Postage to Israel by Deutsche Post: EUR 28.05 to 31.22 for 1 kg and EUR 39.58 to 40.51 for 5 kg. By Czech Post, up to 2 kg: EUR 22.04 for 1 kg and EUR 33.87 for 2 kg.\",\"text_he\":\"משלוח לישראל ב-Deutsche Post: ‏28.05 עד 31.22 אירו ל-1 ק\\\"ג, ו-39.58 עד 40.51 אירו ל-5 ק\\\"ג. ב-Czech Post, עד 2 ק\\\"ג: ‏22.04 אירו ל-1 ק\\\"ג ו-33.87 אירו ל-2 ק\\\"ג.\",\"quote\":null},{\"url\":\"https://www.mailboxde.com/faq.html\",\"checked_at\":\"2026-12-30T09:54:00Z\",\"kind\":\"retailer_page\",\"text\":\"For parcels that leave the EU: EUR 3.24 for forwarding and EUR 2.20 for the customs declaration. The online identity check costs EUR 0.80.\",\"text_he\":\"לחבילות שיוצאות מהאיחוד האירופי: 3.24 אירו על ההעברה ו-2.20 אירו על הצהרת המכס. אימות הזהות המקוון עולה 0.80 אירו.\",\"quote\":null}],\"restrictions\":[{\"url\":\"https://www.mailboxde.com/israel.html\",\"checked_at\":\"2026-12-30T09:54:00Z\",\"kind\":\"retailer_page\",\"text\":\"A shipment to Israel may be worth up to EUR 1,000. Deutsche Post parcels are insured up to EUR 500, Czech Post ones up to EUR 100.\",\"text_he\":\"משלוח לישראל יכול להיות בשווי עד 1,000 אירו. ב-Deutsche Post יש ביטוח עד 500 אירו, וב-Czech Post עד 100 אירו.\",\"quote\":null},{\"url\":\"https://www.mailboxde.com/prohibited-goods.html\",\"checked_at\":\"2026-12-30T09:54:00Z\",\"kind\":\"retailer_page\",\"text\":\"Bars works and collections of special cultural or historic value. The page does not name trading cards, so ask first.\",\"text_he\":\"אוסרת יצירות ואוספים בעלי ערך תרבותי או היסטורי מיוחד. קלפי אספנות לא מוזכרים בעמוד, ולכן כדאי לשאול קודם.\",\"quote\":null}],\"verified_at\":\"2026-12-30T09:54:00Z\",\"tariff\":[]},{\"id\":\"colisexpat\",\"name\":\"ColisExpat\",\"website\":\"https://www.colisexpat.com/\",\"warehouses\":[\"DE\",\"FR\",\"GB\",\"US\",\"ES\",\"IT\"],\"ships_to_israel\":true,\"evidence\":[{\"url\":\"https://www.colisexpat.com/en/delivery-shipping/israel/\",\"checked_at\":\"2026-12-26T22:35:00Z\",\"kind\":\"retailer_page\",\"text\":\"Forwards parcels to Israel from addresses in Germany, France, the UK, the US, Spain and Italy.\",\"text_he\":\"מעבירה חבילות לישראל מכתובות בגרמניה, צרפת, בריטניה, ארה\\\"ב, ספרד ואיטליה.\",\"quote\":null}],\"fees\":[],\"restrictions\":[{\"url\":\"https://www.colisexpat.com/en/delivery-shipping/israel/\",\"checked_at\":\"2026-12-26T22:35:00Z\",\"kind\":\"retailer_page\",\"text\":\"Parcels up to 30 kg. The page read gives no price to Israel.\",\"text_he\":\"חבילות עד 30 ק\\\"ג. בדף שנקרא אין מחיר לישראל.\",\"quote\":null}],\"verified_at\":\"2026-12-26T22:35:00Z\",\"tariff\":[]},{\"id\":\"redbox-parcel\",\"name\":\"Redbox Parcel\",\"website\":\"https://redboxparcel.com/\",\"warehouses\":[\"US\",\"NL\"],\"ships_to_israel\":true,\"evidence\":[{\"url\":\"https://redboxparcel.com/home\",\"checked_at\":\"2026-12-30T09:54:00Z\",\"kind\":\"retailer_page\",\"text\":\"An Israeli company that forwards parcels to Israel from the US and from a warehouse in the Netherlands.\",\"text_he\":\"חברה ישראלית שמעבירה חבילות לישראל מארה\\\"ב וממחסן בהולנד.\",\"quote\":null},{\"url\":\"https://www.google.com/maps/search/redbox+parcel+%D7%99%D7%A9%D7%A8%D7%90%D7%9C\",\"checked_at\":\"2026-12-30T09:54:00Z\",\"kind\":\"third_party_report\",\"text\":\"Rated 4.3 from 121 reviews on Google.\",\"text_he\":\"דירוג 4.3 מ-121 ביקורות בגוגל.\",\"quote\":null}],\"fees\":[{\"url\":\"https://redboxparcel.com/redboxPricing\",\"checked_at\":\"2026-12-30T10:00:00Z\",\"kind\":\"retailer_page\",\"text\":\"From Western Europe to a pickup point in Israel: $19.50 up to 1 kg, $24 up to 1.5 kg, $28 up to 2 kg, $36 up to 3 kg. Home delivery costs $6 more. From 4.1 to 20 kg only to the door: $52 up to 5 kg, $77 up to 10 kg.\",\"text_he\":\"ממערב אירופה לנקודת איסוף בישראל: ‏19.50 דולר עד 1 ק\\\"ג, 24 דולר עד 1.5 ק\\\"ג, 28 דולר עד 2 ק\\\"ג, 36 דולר עד 3 ק\\\"ג. שליח עד הבית מוסיף 6 דולר. מ-4.1 עד 20 ק\\\"ג רק עד הבית: 52 דולר עד 5 ק\\\"ג, 77 דולר עד 10 ק\\\"ג.\",\"quote\":null},{\"url\":\"https://redboxparcel.com/redboxPricing\",\"checked_at\":\"2026-12-30T10:00:00Z\",\"kind\":\"retailer_page\",\"text\":\"Charges by real weight or by volume (centimetres multiplied, divided by 5,000), whichever is higher. Joining parcels costs $3 each, and storage is free for 21 days.\",\"text_he\":\"גובה לפי המשקל בפועל או לפי הנפח (מכפלת הסנטימטרים חלקי 5,000), הגבוה מביניהם. איחוד חבילות עולה 3 דולר לחבילה, והאחסון חינם ל-21 ימים.\",\"quote\":null},{\"url\":\"https://redboxparcel.com/redboxPricing\",\"checked_at\":\"2026-12-30T10:30:00Z\",\"kind\":\"retailer_page\",\"text\":\"From the US to the door: $27 up to 1 kg, $37 up to 2 kg, $47 up to 3 kg, $61 up to 5 kg, $95 up to 10 kg.\",\"text_he\":\"מארה\\\"ב ועד הבית: 27 דולר עד 1 ק\\\"ג, 37 עד 2 ק\\\"ג, 47 עד 3 ק\\\"ג, 61 עד 5 ק\\\"ג ו-95 עד 10 ק\\\"ג.\",\"quote\":null}],\"tariff\":[{\"url\":\"https://redboxparcel.com/redboxPricing\",\"checked_at\":\"2026-12-30T10:30:00Z\",\"kind\":\"retailer_page\",\"text\":\"Joining parcels costs $3 for each one.\",\"text_he\":\"איחוד חבילות עולה 3 דולר לכל חבילה.\",\"quote\":null,\"kind_of_fee\":\"consolidation\",\"basis\":\"parcel\",\"amount\":{\"amount\":3,\"currency\":\"USD\"},\"plan\":null,\"warehouse\":null,\"free_days\":null,\"up_to\":null,\"unclear\":false},{\"url\":\"https://redboxparcel.com/redboxPricing\",\"checked_at\":\"2026-12-30T10:30:00Z\",\"kind\":\"retailer_page\",\"text\":\"Storage is free for 21 days, and then costs $4 a week.\",\"text_he\":\"האחסון חינם ל-21 ימים, ואחר כך עולה 4 דולר לשבוע.\",\"quote\":null,\"kind_of_fee\":\"storage\",\"basis\":\"days\",\"amount\":null,\"plan\":null,\"warehouse\":null,\"free_days\":21,\"up_to\":null,\"unclear\":false}],\"restrictions\":[{\"url\":\"https://redboxparcel.com/TnC.pdf\",\"checked_at\":\"2026-12-30T09:54:00Z\",\"kind\":\"retailer_page\",\"text\":\"Its insurance does not cover collectible cards.\",\"text_he\":\"הביטוח שלה לא מכסה קלפי אספנות.\",\"quote\":null},{\"url\":\"https://redboxparcel.com/TnC.pdf\",\"checked_at\":\"2026-12-30T09:54:00Z\",\"kind\":\"retailer_page\",\"text\":\"No parcel over 20 kg or larger than 60 x 40 x 40 cm. More than a reasonable quantity, or a value over $1,000, counts as a commercial import.\",\"text_he\":\"לא מקבלת חבילה מעל 20 ק\\\"ג או גדולה מ-60 על 40 על 40 ס\\\"מ. כמות מעבר לסביר, או שווי מעל 1,000 דולר, נחשבים ליבוא מסחרי.\",\"quote\":null},{\"url\":\"https://redboxparcel.com/redboxPricing\",\"checked_at\":\"2026-12-30T10:00:00Z\",\"kind\":\"retailer_page\",\"text\":\"A parcel worth over $250 is delivered only to the door, for $6 more.\",\"text_he\":\"חבילה בשווי מעל 250 דולר נשלחת רק עד הבית, בתוספת 6 דולר.\",\"quote\":null}],\"verified_at\":\"2026-12-30T10:30:00Z\",\"postage\":[{\"url\":\"https://redboxparcel.com/redboxPricing\",\"checked_at\":\"2026-12-30T10:30:00Z\",\"kind\":\"retailer_page\",\"text\":\"From Western Europe to the door, by weight or volume, up to 20 kg. Taxes and state fees are extra.\",\"text_he\":\"ממערב אירופה ועד הבית, לפי משקל או נפח, עד 20 ק\\\"ג. מסים ואגרות מדינה בנפרד.\",\"quote\":null,\"warehouse\":\"NL\",\"currency\":\"USD\",\"volume_divisor\":5000,\"steps\":[{\"up_to_kg\":0.25,\"amount\":21,\"per_100g\":0},{\"up_to_kg\":0.5,\"amount\":23.5,\"per_100g\":0},{\"up_to_kg\":1,\"amount\":25.5,\"per_100g\":0},{\"up_to_kg\":1.5,\"amount\":30,\"per_100g\":0.9},{\"up_to_kg\":4,\"amount\":50,\"per_100g\":0.8},{\"up_to_kg\":5,\"amount\":52,\"per_100g\":0.8},{\"up_to_kg\":10,\"amount\":77,\"per_100g\":0.5},{\"up_to_kg\":11,\"amount\":84,\"per_100g\":0.7},{\"up_to_kg\":12,\"amount\":90,\"per_100g\":0.6},{\"up_to_kg\":13,\"amount\":95,\"per_100g\":0.5},{\"up_to_kg\":14,\"amount\":101,\"per_100g\":0.6},{\"up_to_kg\":16,\"amount\":111,\"per_100g\":0.5},{\"up_to_kg\":17,\"amount\":117,\"per_100g\":0.6},{\"up_to_kg\":18,\"amount\":122,\"per_100g\":0.5},{\"up_to_kg\":19,\"amount\":128,\"per_100g\":0.6},{\"up_to_kg\":20,\"amount\":133,\"per_100g\":0.5}]},{\"url\":\"https://redboxparcel.com/redboxPricing\",\"checked_at\":\"2026-12-30T10:30:00Z\",\"kind\":\"retailer_page\",\"text\":\"From the US to the door, by weight or volume, up to 20 kg. Taxes and state fees are extra.\",\"text_he\":\"מארה\\\"ב ועד הבית, לפי משקל או נפח, עד 20 ק\\\"ג. מסים ואגרות מדינה בנפרד.\",\"quote\":null,\"warehouse\":\"US\",\"currency\":\"USD\",\"volume_divisor\":5000,\"steps\":[{\"up_to_kg\":0.25,\"amount\":21,\"per_100g\":0},{\"up_to_kg\":0.5,\"amount\":24,\"per_100g\":0},{\"up_to_kg\":1,\"amount\":27,\"per_100g\":0},{\"up_to_kg\":4,\"amount\":57,\"per_100g\":1},{\"up_to_kg\":5,\"amount\":61,\"per_100g\":1},{\"up_to_kg\":7,\"amount\":71,\"per_100g\":0.5},{\"up_to_kg\":8,\"amount\":78.5,\"per_100g\":0.75},{\"up_to_kg\":9,\"amount\":88,\"per_100g\":1},{\"up_to_kg\":10,\"amount\":95,\"per_100g\":0.75},{\"up_to_kg\":11,\"amount\":105,\"per_100g\":1},{\"up_to_kg\":11.1,\"amount\":105.5,\"per_100g\":0},{\"up_to_kg\":12,\"amount\":114,\"per_100g\":1},{\"up_to_kg\":12.1,\"amount\":114.5,\"per_100g\":0},{\"up_to_kg\":13,\"amount\":123,\"per_100g\":1},{\"up_to_kg\":13.1,\"amount\":123.5,\"per_100g\":0},{\"up_to_kg\":14,\"amount\":132,\"per_100g\":1},{\"up_to_kg\":14.1,\"amount\":132.5,\"per_100g\":0},{\"up_to_kg\":15,\"amount\":141,\"per_100g\":1},{\"up_to_kg\":15.1,\"amount\":141.5,\"per_100g\":0},{\"up_to_kg\":16,\"amount\":150,\"per_100g\":1},{\"up_to_kg\":16.1,\"amount\":150.5,\"per_100g\":0},{\"up_to_kg\":17,\"amount\":159,\"per_100g\":1},{\"up_to_kg\":17.1,\"amount\":159.5,\"per_100g\":0},{\"up_to_kg\":18,\"amount\":168,\"per_100g\":1},{\"up_to_kg\":18.1,\"amount\":168.5,\"per_100g\":0},{\"up_to_kg\":19,\"amount\":177,\"per_100g\":1},{\"up_to_kg\":19.1,\"amount\":177.5,\"per_100g\":0},{\"up_to_kg\":20,\"amount\":186,\"per_100g\":1}]}]},{\"id\":\"dealtas\",\"name\":\"DealTas\",\"website\":\"https://www.dealtas.com/\",\"warehouses\":[\"US\",\"DE\"],\"ships_to_israel\":true,\"evidence\":[{\"url\":\"https://www.dealtas.com/\",\"checked_at\":\"2026-12-30T09:54:00Z\",\"kind\":\"retailer_page\",\"text\":\"Forwards parcels to Israel from the US and Europe.\",\"text_he\":\"מעבירה חבילות לישראל מארה\\\"ב ומאירופה.\",\"quote\":null},{\"url\":\"https://www.ynet.co.il/economy/article/rk00efjlzyg\",\"checked_at\":\"2026-12-30T09:54:00Z\",\"kind\":\"third_party_report\",\"text\":\"Israeli press reported in October 2024 that its European address is in Germany.\",\"text_he\":\"בעיתונות הישראלית דווח באוקטובר 2024 שהכתובת האירופית שלה נמצאת בגרמניה.\",\"quote\":null}],\"fees\":[{\"url\":\"https://www.dealtas.com/page/faq\",\"checked_at\":\"2026-12-30T09:54:00Z\",\"kind\":\"retailer_page\",\"text\":\"Shipping from Europe costs at least $25. The page read gives no price by weight from Europe.\",\"text_he\":\"משלוח מאירופה עולה לפחות 25 דולר. בעמוד שנקרא אין מחיר לפי משקל מאירופה.\",\"quote\":null}],\"tariff\":[],\"restrictions\":[{\"url\":\"https://www.dealtas.com/page/terms\",\"checked_at\":\"2026-12-30T09:54:00Z\",\"kind\":\"retailer_page\",\"text\":\"A commercial shipment costs $60 more to clear. Cover is up to $100 on two of its three services, and more can be bought.\",\"text_he\":\"שחרור של משלוח מסחרי עולה 60 דולר נוספים. הכיסוי הוא עד 100 דולר בשניים משלושת השירותים שלה, ואפשר לקנות יותר.\",\"quote\":null}],\"verified_at\":\"2026-12-30T09:54:00Z\"}]"), dt = [
	{
		url: "https://www.vtaxlaw.co.il/en/insights/tax-regulation-news/personal-import-vat-exemption",
		checked_at: "2026-12-23T16:54:00Z",
		kind: "third_party_report",
		text: "A personal order of up to $75 is free of import tax. Shipping listed separately does not count towards the $75.",
		text_he: "הזמנה אישית של עד 75 דולר פטורה ממסי יבוא. משלוח שרשום בנפרד לא נספר ב-75 הדולר.",
		quote: "The VAT exemption on personal imports currently stands at $75 per shipment.",
		id: "vat-exempt",
		topic: "vat_exempt",
		percent: null,
		fee: null,
		over_usd: null,
		up_to_usd: 75,
		measured_on: "goods",
		carrier: null
	},
	{
		url: "https://www.vtaxlaw.co.il/en/insights/tax-regulation-news/personal-import-vat-exemption",
		checked_at: "2026-12-23T16:54:00Z",
		kind: "third_party_report",
		text: "A personal order of $75 to $500 pays VAT but no customs duty.",
		text_he: "הזמנה אישית של 75 עד 500 דולר חייבת במע״מ אבל לא במכס.",
		quote: "Exempt from customs duty, but subject to VAT and purchase tax where applicable.",
		id: "duty-exempt",
		topic: "duty_exempt",
		percent: null,
		fee: null,
		over_usd: null,
		up_to_usd: 500,
		measured_on: "goods",
		carrier: null
	},
	{
		url: "https://www.im-ex-port.co.il/%D7%9E%D7%9B%D7%A1-%D7%95%D7%9E%D7%A2%D7%9E-%D7%A2%D7%9C-%D7%99%D7%91%D7%95%D7%90-%D7%90%D7%99%D7%A9%D7%99/",
		checked_at: "2026-12-23T14:30:00Z",
		kind: "third_party_report",
		text: "Import VAT is 18%, on the goods with shipping and insurance.",
		text_he: "מע״מ היבוא הוא 18%, על הסחורה יחד עם המשלוח והביטוח.",
		quote: "מעל 75 דולר משלמים מע״מ של 18%, ומעל 500 דולר עשויים להתווסף גם מכס ומס קנייה, לפי סוג המוצר.",
		id: "vat",
		topic: "vat",
		percent: 18,
		fee: null,
		over_usd: null,
		up_to_usd: null,
		measured_on: "goods",
		carrier: null
	},
	{
		url: "https://www.vtaxlaw.co.il/en/insights/tax-regulation-news/personal-import-vat-exemption",
		checked_at: "2026-12-23T16:54:00Z",
		kind: "third_party_report",
		text: "Goods bought for resale are not a personal import, so the exemptions do not apply.",
		text_he: "סחורה שנקנית למכירה אינה יבוא אישי, ולכן הפטורים לא חלים עליה.",
		quote: "A business ordering inventory for resale does not meet the definition of personal import,",
		id: "resale",
		topic: "resale",
		percent: null,
		fee: null,
		over_usd: null,
		up_to_usd: null,
		measured_on: "goods",
		carrier: null
	},
	{
		url: "https://www.im-ex-port.co.il/%D7%9E%D7%9B%D7%A1-%D7%95%D7%9E%D7%A2%D7%9E-%D7%A2%D7%9C-%D7%99%D7%91%D7%95%D7%90-%D7%90%D7%99%D7%A9%D7%99/",
		checked_at: "2026-12-23T14:30:00Z",
		kind: "third_party_report",
		text: "Above $1,000 a personal order is treated like a commercial import.",
		text_he: "הזמנה אישית מעל 1,000 דולר מטופלת כמו יבוא מסחרי.",
		quote: "מעל 1,000 דולר | כמו ביבוא מסחרי",
		id: "commercial-1000",
		topic: "commercial",
		percent: null,
		fee: null,
		over_usd: 1e3,
		up_to_usd: null,
		measured_on: "goods",
		carrier: null
	},
	{
		url: "https://mydhl.express.dhl/content/dam/downloads/il/en/rate-guide/service_and_rate_guide_for_personal_goods_shippers_il_en.pdf.coredownload.pdf",
		checked_at: "2026-12-24T05:24:00Z",
		kind: "supplier_document",
		text: "DHL charges about ₪31 to clear a shipment of $75 to $150.",
		text_he: "DHL גובה כ-31 ש״ח על שחרור משלוח של 75 עד 150 דולר.",
		quote: null,
		id: "dhl-service-75",
		topic: "clearance",
		percent: null,
		fee: {
			amount: 31,
			currency: "ILS"
		},
		over_usd: 75,
		up_to_usd: 150,
		measured_on: "goods",
		carrier: "dhl"
	},
	{
		url: "https://mydhl.express.dhl/content/dam/downloads/il/en/rate-guide/service_and_rate_guide_for_personal_goods_shippers_il_en.pdf.coredownload.pdf",
		checked_at: "2026-12-24T05:24:00Z",
		kind: "supplier_document",
		text: "DHL charges about ₪71.60 to clear a shipment of $150 to $1,000.",
		text_he: "DHL גובה כ-71.60 ש״ח על שחרור משלוח של 150 עד 1,000 דולר.",
		quote: null,
		id: "dhl-service-150",
		topic: "clearance",
		percent: null,
		fee: {
			amount: 71.6,
			currency: "ILS"
		},
		over_usd: 150,
		up_to_usd: 1e3,
		measured_on: "goods",
		carrier: "dhl"
	},
	{
		url: "https://mydhl.express.dhl/content/dam/downloads/il/en/rate-guide/service_and_rate_guide_for_personal_goods_shippers_il_en.pdf.coredownload.pdf",
		checked_at: "2026-12-24T05:24:00Z",
		kind: "supplier_document",
		text: "DHL charges about ₪361.08 to clear a shipment over $1,000.",
		text_he: "DHL גובה כ-361.08 ש״ח על שחרור משלוח מעל 1,000 דולר.",
		quote: null,
		id: "dhl-service-1000",
		topic: "clearance",
		percent: null,
		fee: {
			amount: 361.08,
			currency: "ILS"
		},
		over_usd: 1e3,
		up_to_usd: null,
		measured_on: "goods",
		carrier: "dhl"
	},
	{
		url: "https://mydhl.express.dhl/content/dam/downloads/il/en/rate-guide/service_and_rate_guide_for_personal_goods_shippers_il_en.pdf.coredownload.pdf",
		checked_at: "2026-12-24T05:24:00Z",
		kind: "supplier_document",
		text: "A computer fee of ₪20.50 applies above $100, shipping included.",
		text_he: "מעל 100 דולר כולל משלוח יש אגרת מחשב של 20.50 ש״ח.",
		quote: null,
		id: "dhl-computer-100",
		topic: "clearance",
		percent: null,
		fee: {
			amount: 20.5,
			currency: "ILS"
		},
		over_usd: 100,
		up_to_usd: 1e3,
		measured_on: "cif",
		carrier: "dhl"
	},
	{
		url: "https://mydhl.express.dhl/content/dam/downloads/il/en/rate-guide/service_and_rate_guide_for_personal_goods_shippers_il_en.pdf.coredownload.pdf",
		checked_at: "2026-12-24T05:24:00Z",
		kind: "supplier_document",
		text: "A computer fee of ₪41.50 applies above $1,000, shipping included.",
		text_he: "מעל 1,000 דולר כולל משלוח אגרת המחשב היא 41.50 ש״ח.",
		quote: null,
		id: "dhl-computer-1000",
		topic: "clearance",
		percent: null,
		fee: {
			amount: 41.5,
			currency: "ILS"
		},
		over_usd: 1e3,
		up_to_usd: null,
		measured_on: "cif",
		carrier: "dhl"
	},
	{
		url: "https://mydhl.express.dhl/content/dam/downloads/il/en/rate-guide/service_and_rate_guide_for_personal_goods_shippers_il_en.pdf.coredownload.pdf",
		checked_at: "2026-12-24T05:24:00Z",
		kind: "supplier_document",
		text: "A security fee of ₪48.50 applies above $500, shipping included.",
		text_he: "מעל 500 דולר כולל משלוח יש אגרת ביטחון של 48.50 ש״ח.",
		quote: null,
		id: "dhl-security",
		topic: "clearance",
		percent: null,
		fee: {
			amount: 48.5,
			currency: "ILS"
		},
		over_usd: 500,
		up_to_usd: null,
		measured_on: "cif",
		carrier: "dhl"
	},
	{
		url: "https://redboxparcel.com/redboxPricing",
		checked_at: "2026-12-30T10:30:00Z",
		kind: "retailer_page",
		text: "Redbox collects a computer fee of ₪21 above $100.",
		text_he: "רדבוקס גובה אגרת מחשב של 21 ש״ח מעל 100 דולר.",
		quote: null,
		id: "redbox-computer-100",
		topic: "clearance",
		percent: null,
		fee: {
			amount: 21,
			currency: "ILS"
		},
		over_usd: 100,
		up_to_usd: 1e3,
		measured_on: "cif",
		carrier: "redbox-parcel"
	},
	{
		url: "https://redboxparcel.com/redboxPricing",
		checked_at: "2026-12-30T10:30:00Z",
		kind: "retailer_page",
		text: "Redbox collects a computer fee of ₪42 above $1,000.",
		text_he: "רדבוקס גובה אגרת מחשב של 42 ש״ח מעל 1,000 דולר.",
		quote: null,
		id: "redbox-computer-1000",
		topic: "clearance",
		percent: null,
		fee: {
			amount: 42,
			currency: "ILS"
		},
		over_usd: 1e3,
		up_to_usd: null,
		measured_on: "cif",
		carrier: "redbox-parcel"
	},
	{
		url: "https://redboxparcel.com/redboxPricing",
		checked_at: "2026-12-30T10:30:00Z",
		kind: "retailer_page",
		text: "Redbox collects a security fee of ₪49 above $500.",
		text_he: "רדבוקס גובה אגרת ביטחון של 49 ש״ח מעל 500 דולר.",
		quote: null,
		id: "redbox-security",
		topic: "clearance",
		percent: null,
		fee: {
			amount: 49,
			currency: "ILS"
		},
		over_usd: 500,
		up_to_usd: null,
		measured_on: "cif",
		carrier: "redbox-parcel"
	},
	{
		url: "https://redboxparcel.com/redboxPricing",
		checked_at: "2026-12-30T10:30:00Z",
		kind: "retailer_page",
		text: "Redbox charges $65 to release goods worth over $1,000. Airport storage is extra.",
		text_he: "רדבוקס גובה 65 דולר על שחרור סחורה בשווי מעל 1,000 דולר. אחסנה בשדה התעופה בנפרד.",
		quote: null,
		id: "redbox-release",
		topic: "clearance",
		percent: null,
		fee: {
			amount: 65,
			currency: "USD"
		},
		over_usd: 1e3,
		up_to_usd: null,
		measured_on: "goods",
		carrier: "redbox-parcel"
	}
], ft = [
	{
		id: "booster-box-en",
		url: "https://bartostore.es/en/product/one-piece-op-19-booster-box-ingles/",
		checked_at: "2026-12-30T10:30:00Z",
		kind: "retailer_page",
		text: "The shop lists an English One Piece box of 24 packs at 0.9 kg and 20 x 18 x 9 cm.",
		text_he: "החנות רושמת לבוקס One Piece באנגלית, 24 חבילות, 0.9 ק\"ג ו-20 על 18 על 9 ס\"מ.",
		quote: null,
		unit: "booster_box",
		language: "en",
		kg: .9,
		cm: [
			20,
			18,
			9
		]
	},
	{
		id: "booster-box-ja",
		url: "https://www.jtoys.com.au/product/japanese-one-piece-card-game-op17-the-worlds-strongest-warriors-booster-box/",
		checked_at: "2026-12-30T10:30:00Z",
		kind: "retailer_page",
		text: "The shop lists a Japanese One Piece box at 0.771 kg and 14.6 x 7.5 x 7.5 cm.",
		text_he: "החנות רושמת לבוקס One Piece ביפנית 0.771 ק\"ג ו-14.6 על 7.5 על 7.5 ס\"מ.",
		quote: null,
		unit: "booster_box",
		language: "ja",
		kg: .771,
		cm: [
			14.6,
			7.5,
			7.5
		]
	},
	{
		id: "booster-case-en",
		url: "https://rollntrade.com/product/one-piece-card-game-op-13-booster-box-case-12-boxes/",
		checked_at: "2026-12-30T10:30:00Z",
		kind: "retailer_page",
		text: "The shop lists an English One Piece case of 12 boxes at 8.405 kg and 29 x 25 x 15 cm.",
		text_he: "החנות רושמת לקייס One Piece באנגלית, 12 בוקסים, 8.405 ק\"ג ו-29 על 25 על 15 ס\"מ.",
		quote: null,
		unit: "booster_case",
		language: "en",
		kg: 8.405,
		cm: [
			29,
			25,
			15
		]
	},
	{
		id: "starter-deck",
		url: "https://rollntrade.com/product/one-piece-card-game-st-32-starter-deck/",
		checked_at: "2026-12-30T10:30:00Z",
		kind: "retailer_page",
		text: "The shop lists a One Piece starter deck at 0.15 kg and 18 x 4 x 12 cm.",
		text_he: "החנות רושמת לחפיסת פתיחה של One Piece ‏0.15 ק\"ג ו-18 על 4 על 12 ס\"מ.",
		quote: null,
		unit: "starter_deck",
		language: null,
		kg: .15,
		cm: [
			18,
			4,
			12
		]
	},
	{
		id: "double-pack",
		url: "https://danphans.co.uk/product/one-piece-card-game-double-pack-set-vol-6-dp-06/",
		checked_at: "2026-12-30T10:30:00Z",
		kind: "retailer_page",
		text: "The shop lists a One Piece double pack at 0.2 kg.",
		text_he: "החנות רושמת לחבילה כפולה של One Piece ‏0.2 ק\"ג.",
		quote: null,
		unit: "double_pack",
		language: null,
		kg: .2,
		cm: null
	},
	{
		id: "blister-case-fr",
		url: "https://ilantcgbelgium.com/produit/casebox-blister-op-17/",
		checked_at: "2026-12-30T10:30:00Z",
		kind: "retailer_page",
		text: "The shop lists a case of 24 blisters at 1.1 kg and 18 x 18 x 11 cm.",
		text_he: "החנות רושמת לקייס של 24 בליסטרים 1.1 ק\"ג ו-18 על 18 על 11 ס\"מ.",
		quote: null,
		unit: "blister_case",
		language: "fr",
		kg: 1.1,
		cm: [
			18,
			18,
			11
		]
	},
	{
		id: "blister",
		url: "https://ilantcgbelgium.com/produit/casebox-blister-op-17/",
		checked_at: "2026-12-30T10:30:00Z",
		kind: "retailer_page",
		text: "One of the 24 blisters in a case that the shop lists at 1.1 kg.",
		text_he: "אחד מ-24 הבליסטרים בקייס שהחנות רושמת לו 1.1 ק\"ג.",
		quote: null,
		unit: "blister",
		language: null,
		kg: .046,
		cm: null
	}
];
// src/exchange.ts
function pt(e, t, n) {
	if (e.currency === t) return e.amount;
	let r = n?.ilsPer[e.currency], i = n?.ilsPer[t];
	return r && i ? e.amount * r / i : null;
}
// src/landedcost.ts
function mt(e, t) {
	let n = 0;
	for (let { price: r, quantity: i } of e.lines) {
		let e = pt(r, "ILS", t);
		if (e === null) return null;
		n += e * i;
	}
	let r = [], i = (e, t) => (e === null && r.push(t), e ?? 0), a = e.shipping && pt(e.shipping, "ILS", t), o = i(a, "shipping"), s = n + o, c = i(e.paymentFeePercent, "payment_fee"), l = i(e.conversionFeePercent, "conversion_fee"), u = e.paymentFeePercent === null && e.conversionFeePercent === null ? null : s * (c + l) / 100, d = e.dutyPercent === null ? null : s * e.dutyPercent / 100;
	i(d, "duty");
	let f = e.vatPercent === null ? null : (s + (d ?? 0)) * e.vatPercent / 100;
	return i(f, "vat"), {
		goods: n,
		shipping: a,
		fees: u,
		duty: d,
		vat: f,
		total: s + (u ?? 0) + (d ?? 0) + (f ?? 0),
		missing: r
	};
}
// src/units.ts
function ht(e, t) {
	return e === "booster_box" ? 1 : e === "booster_case" ? t.units.find((t) => t.kind === e)?.quantity ?? null : null;
}
// src/ways.ts
var gt = dt, _t = ft, en = (e) => gt.some((t) => t.topic === "clearance" && t.carrier === e), tn = [
	"goods",
	"domestic_shipping",
	"international_shipping",
	"forwarding",
	"warehouse",
	"consolidation",
	"insurance",
	"payment_fee",
	"conversion_fee",
	"duty",
	"vat",
	"clearance"
], E = (e) => e.reduce((e, t) => e + t, 0), nn = (e) => [...new Set(e)], rn = [
	"known",
	"assumed",
	"missing"
], D = (e, t, n = []) => ({
	key: e,
	status: "known",
	ils: t,
	reasons: [],
	sources: n
}), an = (e, t, n, r = []) => ({
	key: e,
	status: "assumed",
	ils: t,
	reasons: [n],
	sources: r
}), O = (e, t, n = []) => ({
	key: e,
	status: "missing",
	ils: null,
	reasons: [t],
	sources: n
});
function k(e, t) {
	let n = t.flatMap((e) => e.ils === null ? [] : [e.ils]), r = new Map(t.flatMap((e) => e.sources).map((e) => [e.url, e]));
	return {
		key: e,
		status: rn[Math.max(0, ...t.map((e) => rn.indexOf(e.status)))],
		ils: n.length || !t.length ? E(n) : null,
		reasons: nn(t.flatMap((e) => e.reasons)),
		sources: [...r.values()]
	};
}
function on(e, t, n, r, i) {
	let a = pt(t, "ILS", r);
	return a === null ? O(e, "no_rate", i) : D(e, a * n, i);
}
var A = ({ url: e, checked_at: t, kind: n }) => ({
	url: e,
	checked_at: t,
	kind: n
});
function sn(e, t) {
	let n = _t.find((n) => n.unit === e && n.language === t.language) ?? _t.find((t) => t.unit === e && t.language === null);
	if (n) return {
		kg: n.kg,
		cm3: n.cm ? n.cm[0] * n.cm[1] * n.cm[2] : 0,
		sources: [A(n)]
	};
	let r = t.units.find((t) => t.kind === e), i = r && r.contains !== e ? sn(r.contains, t) : null;
	return i && {
		kg: i.kg * r.quantity,
		cm3: i.cm3 * r.quantity,
		sources: i.sources
	};
}
function cn(e, t) {
	let n = e.map((e) => {
		let n = t.product(e.product ?? ""), r = n && e.unit ? sn(e.unit, n) : null;
		return r && {
			...r,
			kg: r.kg * e.quantity,
			cm3: r.cm3 * e.quantity
		};
	});
	return !n.length || !n.every((e) => e !== null) ? null : {
		kg: E(n.map((e) => e.kg)),
		cm3: E(n.map((e) => e.cm3)),
		sources: n.flatMap((e) => e.sources)
	};
}
function ln(e, t, n, r, i) {
	let a = e?.rates.filter((e) => e.to === t) ?? [];
	if (!a.length) return null;
	let o = t === "IL" ? "international_shipping" : "domestic_shipping", s = mt({
		...ir,
		lines: n.lines
	}, i)?.goods, c = a.some((e) => e.up_to_kg) ? cn(n.lines, r)?.kg : void 0;
	if (s === void 0) return null;
	let l = (e) => pt(e, "ILS", i), u = a.find((e) => {
		let [t, n] = [e.from ? l(e.from) : 0, e.up_to ? l(e.up_to) : 1e400];
		return t !== null && n !== null && s >= t && s <= n && (!e.up_to_kg || c !== void 0 && c <= e.up_to_kg);
	});
	if (!u) return null;
	let d = u.price ? on(o, u.price, 1, i, [A(u)]) : D(o, 0, [A(u)]);
	return d.status === "known" ? {
		...d,
		status: "assumed",
		reasons: ["one_order_rate"]
	} : d;
}
function un(e, t, n, r) {
	let i = "international_shipping", a = e.forwarder.postage?.find((t) => t.warehouse === e.warehouse);
	if (!a) return O(i, "not_quoted");
	let o = A(a), s = cn(t.flatMap((e) => e.lines), n);
	if (!s) return O(i, "weight_unknown", [o]);
	let c = Math.ceil(Math.max(s.kg, s.cm3 / a.volume_divisor) * 10 - 1e-6) / 10, l = a.steps.find((e) => (c <= .5 ? Math.max(s.kg, s.cm3 / a.volume_divisor) : c) <= e.up_to_kg);
	if (!l) return O(i, "too_heavy", [o]);
	let u = on(i, {
		amount: l.amount - Math.round((l.up_to_kg - c) * 10) * l.per_100g,
		currency: a.currency
	}, 1, r, [o, ...s.sources]);
	return u.status === "known" ? {
		...u,
		status: "assumed",
		reasons: ["weight_assumed"]
	} : u;
}
var dn = (e, t) => (e.forwarder.tariff ?? []).filter((n) => n.kind_of_fee === t && (n.plan === null || n.plan === e.plan) && (n.warehouse === null || n.warehouse === e.warehouse));
function fn(e, t, n, r) {
	let i = on(e, t.amount, n, r, [A(t)]);
	return t.unclear && n > 0 && i.status === "known" ? {
		...i,
		status: "assumed",
		reasons: ["fee_unclear"]
	} : i;
}
var pn = (e) => E(e.map((e) => e.parcels ?? 1));
function mn(e, t, n) {
	let r = dn(e, "incoming"), i = dn(e, "outgoing"), a = r.filter((e) => e.basis !== "parcel"), o = [...r.filter((e) => e.basis === "parcel").map((e) => fn("forwarding", e, pn(t), n)), ...i.map((e) => fn("forwarding", e, 1, n))];
	if (a.length) for (let e of t.flatMap((e) => e.lines)) {
		let t = a.find((t) => t.basis === e.unit);
		o.push(t ? fn("forwarding", t, e.quantity, n) : O("forwarding", "not_published"));
	}
	return r.length && i.length || o.push(e.forwarder.postage?.some((t) => t.warehouse === e.warehouse) ? an("forwarding", 0, "fee_unclear") : O("forwarding", "not_published")), t.some((e) => e.parcels === null) && o.push(an("forwarding", 0, "parcels_assumed")), k("forwarding", o);
}
function hn(e, t, n) {
	let r = pn(t), i = t.some((e) => e.parcels === null) ? [an("consolidation", 0, "parcels_assumed")] : [];
	if (r < 2) return k("consolidation", [D("consolidation", 0), ...i]);
	let a = dn(e, "consolidation");
	return a.length ? k("consolidation", [...a.map((e) => fn("consolidation", e, e.basis === "parcel" ? r : 1, n)), ...i]) : O("consolidation", "not_published");
}
function gn(e, t, n) {
	let r = dn(e, "storage"), i = Math.min(...r.map((e) => e.free_days ?? 0)), a = r.map(A), o = r.length ? t === null ? an("warehouse", 0, "storage_assumed_free", a) : t <= i ? D("warehouse", 0, a) : O("warehouse", "storage_over_free", a) : O("warehouse", "not_published"), s = Math.max(1, Math.ceil((t ?? 0) / 30));
	return k("warehouse", [o, ...dn(e, "membership").map((e) => {
		let r = fn("warehouse", e, s, n);
		return t === null && r.status === "known" ? {
			...r,
			status: "assumed",
			reasons: ["months_assumed"]
		} : r;
	})]);
}
function _n(e, t, n, r) {
	if (!n) return D("insurance", 0);
	if (e.kind === "direct") return O("insurance", "not_quoted");
	let [i] = dn(e, "insurance");
	if (!i) return O("insurance", "not_published");
	if (t === null) return O("insurance", "no_rate");
	let a = fn("insurance", i, Math.ceil(Math.min(t, i.up_to ?? 1e400) / 100), r);
	return t > (i.up_to ?? 1e400) ? k("insurance", [a, an("insurance", 0, "insurance_over_limit")]) : a;
}
var er = (e, t, n) => t ? on(e, t.price, 1, n, t.source ? [A(t.source)] : []) : O(e, "not_quoted"), tr = ({ forwarder: e, warehouse: t }) => e.warehouses?.find((e) => e === t) ?? (e.warehouses?.length === 1 ? e.warehouses[0] : null);
function nr(e, t, n) {
	let r = "international_shipping", i = t.shop(e.supplier ?? ""), a = e.directShipping ? null : ln(i, "IL", e, t, n);
	if (a) return a;
	let o = i?.rates.some((e) => e.to === "IL") ? null : i?.israel_rate;
	if (e.directShipping || !o) return er(r, e.directShipping, n);
	let s = er(r, o, n);
	return s.status === "known" ? {
		...s,
		status: "assumed",
		reasons: ["one_order_rate"]
	} : s;
}
function rr(e, t, n, r, i) {
	let a = mt({
		...ir,
		lines: e.flatMap((e) => e.lines)
	}, i)?.goods;
	if (a === void 0) return null;
	let o = pt({
		amount: a,
		currency: "ILS"
	}, "USD", i), s = t.kind === "direct";
	return {
		purchases: e,
		goods: a,
		goodsUsd: o,
		local: s && e.every((e) => r.shop(e.supplier ?? "")?.country === "IL"),
		domestic: s ? D("domestic_shipping", 0) : k("domestic_shipping", e.map((e) => function(e, t, n, r) {
			let i = tr(t);
			return (e.domesticShipping || !i ? null : ln(n.shop(e.supplier ?? ""), i, e, n, r)) ?? er("domestic_shipping", e.domesticShipping, r);
		}(e, t, r, i))),
		international: s ? k("international_shipping", e.map((e) => nr(e, r, i))) : un(t, e, r, i),
		insurance: _n(t, o, n.insured, i),
		forwarding: s ? D("forwarding", 0) : mn(t, e, i),
		consolidation: s ? D("consolidation", 0) : hn(t, e, i)
	};
}
var ir = {
	lines: [],
	shipping: null,
	paymentFeePercent: null,
	conversionFeePercent: null,
	dutyPercent: null,
	vatPercent: null
}, ar = (e) => gt.find((t) => t.topic === e);
function or(e, t, n, r) {
	let i = n.purpose === "personal", [a, o, s] = [
		ar("vat_exempt"),
		ar("duty_exempt"),
		ar("vat")
	], c = (t) => i && e.goodsUsd !== null && e.goodsUsd <= t.up_to_usd, l = e.local || c(o) ? 0 : n.dutyPercent, u = [
		e.domestic,
		e.international,
		e.insurance
	], d = E(u.map((e) => e.ils ?? 0)), f = u.every((e) => e.status !== "missing"), p = (e, t) => t && e.status !== "missing" ? {
		...e,
		status: "missing",
		reasons: [...e.reasons, "base_incomplete"]
	} : e, m = mt({
		lines: [{
			label: "",
			quantity: 1,
			price: {
				amount: e.goods,
				currency: "ILS"
			}
		}],
		shipping: {
			amount: d,
			currency: "ILS"
		},
		paymentFeePercent: n.paymentFeePercent,
		conversionFeePercent: n.conversionFeePercent,
		dutyPercent: l,
		vatPercent: e.local || c(a) ? 0 : s.percent
	}, r), h = [
		e.forwarding,
		e.consolidation,
		t
	], g = m.goods + (m.shipping ?? 0) + E(h.map((e) => e.ils ?? 0)), _ = f && h.every((e) => e.status !== "missing"), v = (e, t) => t === null ? O(e, "not_quoted") : p(D(e, g * t / 100), t > 0 && !_), y = [v("payment_fee", n.paymentFeePercent), v("conversion_fee", n.conversionFeePercent)];
	if (e.local) return [
		...y,
		D("duty", 0),
		D("vat", 0),
		D("clearance", 0)
	];
	let b = m.duty === null ? O("duty", "duty_unverified") : c(o) ? D("duty", 0, [A(o)]) : p(D("duty", m.duty), m.duty > 0 && !f), x = c(a) ? D("vat", 0, [A(a)]) : p(c(o) ? D("vat", m.vat, [A(s)]) : an("vat", m.vat, "purchase_tax", [A(s)]), !f || m.duty === null);
	return [
		...y,
		b,
		x,
		sr(e, d, f, n, r)
	];
}
function sr(e, t, n, { purpose: r, carrier: i }, a) {
	let o = gt.filter((e) => e.topic === "clearance" && e.carrier === i);
	if (!o.length || r === "resale") return O("clearance", "carrier_unknown");
	let s = pt({
		amount: t,
		currency: "ILS"
	}, "USD", a);
	if (e.goodsUsd === null || s === null) return O("clearance", "no_rate");
	let c = {
		goods: e.goodsUsd,
		cif: e.goodsUsd + s
	}, l = o.filter((e) => c[e.measured_on] > e.over_usd && c[e.measured_on] <= (e.up_to_usd ?? 1e400)), u = l.length ? k("clearance", l.map((e) => on("clearance", e.fee, 1, a, [A(e)]))) : D("clearance", 0, [A(o[0])]);
	l.length && e.goodsUsd <= ar("vat_exempt").up_to_usd && u.status === "known" && (u = {
		...u,
		status: "assumed",
		reasons: ["fee_unclear"]
	});
	let d = o.some((e) => e.measured_on === "cif" && c.cif <= e.over_usd);
	return !n && d ? {
		...u,
		status: "missing",
		reasons: [...u.reasons, "base_incomplete"]
	} : u;
}
function cr(e, t, n) {
	let r = E(e.map((e) => e.goods));
	for (let i of e) i[t] = {
		...n,
		ils: n.ils === null ? null : r ? n.ils * i.goods / r : n.ils / e.length
	};
}
var lr = [
	["domestic_shipping", "domestic"],
	["international_shipping", "international"],
	["insurance", "insurance"],
	["forwarding", "forwarding"],
	["consolidation", "consolidation"]
];
function ur(e, t, n, r, i, a) {
	let o = e.kind === "direct" ? t.map((e) => {
		let t = a.shop(e.supplier ?? "")?.israel;
		return t === "confirmed" ? !0 : t === "no" || t === "forwarder" ? !1 : null;
	}) : [e.forwarder.ships_to_israel], s = ar("commercial").over_usd;
	return [
		...o.includes(!1) ? ["israel_no"] : [],
		...o.includes(null) ? ["israel_unconfirmed"] : [],
		...r.purpose === "resale" || n.some((e) => (e.goodsUsd ?? 0) > s) ? ["commercial_rules"] : [],
		...i.some((e) => e.reasons.includes("insurance_over_limit")) ? ["insurance_over_limit"] : []
	];
}
function dr(e, t, n, r, i) {
	let a = t.kind !== "direct" && en(t.forwarder.id) ? {
		...n,
		carrier: t.forwarder.id
	} : n, o = (t.kind === "consolidated" ? [e] : e.map((e) => [e])).map((e) => rr(e, t, a, r, i));
	if (!e.length || !o.every((e) => e !== null)) return null;
	let s = (e) => {
		let n = t.overrides?.[e];
		return n ? on(e, n, 1, i, []) : null;
	}, c = (e) => {
		let t = s(e.key);
		return t ? {
			...t,
			original: e
		} : {
			...e,
			original: null
		};
	}, l = /* @__PURE__ */ new Map();
	l.set("goods", c(D("goods", E(o.map((e) => e.goods)))));
	for (let [e, t] of lr) {
		let n = c(k(e, o.map((e) => e[t])));
		l.set(e, n), n.original && cr(o, t, n);
	}
	let u = c(t.kind === "direct" ? D("warehouse", 0) : gn(t, a.storageDays, i));
	l.set("warehouse", u);
	let d = o.map((e) => or(e, {
		...u,
		ils: u.ils === null ? null : u.ils / o.length
	}, a, i)), f = o.length > 1 && lr.slice(0, 3).some(([e]) => l.get(e).original);
	for (let e of [
		"payment_fee",
		"conversion_fee",
		"duty",
		"vat",
		"clearance"
	]) {
		let t = d.flatMap((t) => t.filter((t) => t.key === e)), n = f && (e === "vat" || e === "duty") && t.some((e) => e.ils) ? [an(e, 0, "shared_by_value")] : [];
		l.set(e, c(k(e, [...t, ...n])));
	}
	let p = tn.map((e) => l.get(e)), m = E(p.map((e) => e.ils ?? 0)), h = e.flatMap((e) => e.lines), g = fr(h, r), _ = nn(h.map((e) => e.product)), v = _.length === 1 ? r.product(_[0] ?? "") : void 0, y = v ? ht("booster_case", v) : null, b = g ? m / g : null, x = p.filter((e) => e.status === "missing").map((e) => e.key);
	return {
		route: t,
		parts: p,
		total: m,
		complete: !x.length,
		missing: x,
		assumed: p.filter((e) => e.status === "assumed").map((e) => e.key),
		shipments: o.length,
		boxes: g,
		perBox: b,
		perCase: b !== null && y ? b * y : null,
		warnings: ur(t, e, o, a, p, r)
	};
}
function fr(e, t) {
	let n = 0;
	for (let { product: r, unit: i, quantity: a } of e) {
		let e = t.product(r ?? ""), o = e && i ? ht(i, e) : null;
		if (o === null) return null;
		n += o * a;
	}
	return n;
}
function pr(e, t, n, r, i) {
	let a = t.map((t) => dr(e, t, n, r, i));
	return a.every((e) => e !== null) ? {
		routes: a,
		cheapest: a.filter((e) => e.complete && !e.warnings.includes("israel_no")).toSorted((e, t) => e.total - t.total)[0] ?? null
	} : null;
}
var mr = (e) => ({
	routeCost: (t, n, r, i) => dr(t, n, r, e, i),
	compareRoutes: (t, n, r, i) => pr(t, n, r, e, i)
}), hr = [
	"direct",
	"shipmycards",
	"redbox_us",
	"redbox_eu"
], gr = ut, _r = (e) => gr.find((t) => t.id === e), [ei, ti] = [_r("shipmycards"), _r("redbox-parcel")], ni = {
	direct: {
		id: "direct",
		kind: "direct"
	},
	shipmycards: {
		id: "shipmycards",
		kind: "forwarder",
		forwarder: ei,
		plan: null,
		warehouse: "AZ"
	},
	redbox_us: {
		id: "redbox_us",
		kind: "forwarder",
		forwarder: ti,
		plan: null,
		warehouse: "US"
	},
	redbox_eu: {
		id: "redbox_eu",
		kind: "forwarder",
		forwarder: ti,
		plan: null,
		warehouse: "NL"
	}
}, ri = ["payment_fee", "conversion_fee"], ii = {
	purpose: "personal",
	insured: !1,
	carrier: "dhl",
	storageDays: 0,
	paymentFeePercent: null,
	conversionFeePercent: null,
	dutyPercent: null
};
function ai(e, t) {
	let n = t.parts.filter((e) => e.status === "missing" && !ri.includes(e.key) && !e.reasons.includes("base_incomplete")), r = t.parts.filter((e) => e.ils && !ri.includes(e.key));
	return {
		way: e,
		total: t.total,
		missing: n.map((e) => e.key),
		parts: r,
		sources: t.parts.find((e) => e.key === "international_shipping").sources
	};
}
var oi = (e, t, n) => e ?? t ?? (n === "US" || null), si = [
	"postage",
	"insurance",
	"salestax",
	"note"
];
function ci({ ways: e, postage_below: t }, n) {
	let r = {
		postage: t !== null,
		insurance: e.some((e) => e.way.startsWith("redbox")),
		salestax: n === "US" && e.some((e) => e.way !== "direct"),
		note: e.length > 0
	};
	return si.filter((e) => r[e]);
}
function li({ price: e, deposit: t, unit: n, product: r, shop: i }, a) {
	if (t) return null;
	let { routeCost: o } = mr({
		shop: () => ({
			...i,
			rates: (i.rates ?? []).map((e) => ({
				url: "",
				checked_at: "",
				kind: "retailer_page",
				price: null,
				from: null,
				up_to: null,
				up_to_kg: null,
				...e
			}))
		}),
		product: () => r
	}), s = {
		direct: i.israel === "confirmed" ? !0 : i.israel === "no" || i.israel === "forwarder" ? !1 : null,
		shipmycards: i.america,
		redbox_us: i.america,
		redbox_eu: i.netherlands
	}, c = hr.filter((e) => s[e] && (i.country !== "IL" || e === "direct")), l = {
		id: "door",
		supplier: "door",
		lines: [{
			label: "",
			quantity: 1,
			price: e,
			product: "door",
			unit: n
		}],
		parcels: 1,
		domesticShipping: null,
		directShipping: null
	}, u = c.map((e) => o([l], ni[e], ii, a));
	if (!o([l], ni.direct, ii, a)) return null;
	let d = c.map((e, t) => ai(e, u[t])).toSorted((e, t) => e.missing.length - t.missing.length || e.total - t.total);
	return {
		ways: d,
		closed: hr.every((e) => s[e] === !1),
		postage_below: ui(d)
	};
}
function ui([e, ...t]) {
	let n = t.find((e) => e.way === "shipmycards");
	if (!e || !n) return null;
	let r = n.missing.filter((e) => e !== "international_shipping");
	if (r.length === n.missing.length || r.join() !== e.missing.join()) return null;
	let i = n.parts.some((e) => e.key === "vat"), a = (e.total - n.total) / (i ? 1.18 : 1);
	return a > 0 ? a : null;
}
// telegram/shipping.ts
var di = /* @__PURE__ */ new Set([
	"confirmed",
	"yes",
	"verified",
	"policy",
	"supported"
]), fi = /* @__PURE__ */ new Set([
	"no",
	"forwarder",
	"unsupported",
	"restricted"
]), j = (e) => di.has(e ?? "") ? !0 : !fi.has(e ?? "") && null;
// telegram/door.ts
function pi(e, t) {
	let { price: n, product: r, supplier: i, shipping: a } = e;
	if (n.minor === null || !n.currency) return null;
	let o = n.currency === "JPY" || n.currency === "KRW", s = i?.country ?? null;
	return li({
		price: {
			amount: n.minor / (o ? 1 : 100),
			currency: n.currency
		},
		deposit: n.kind === "deposit",
		unit: r.unit,
		product: {
			language: r.language,
			units: r.holds ?? []
		},
		shop: {
			country: s,
			israel: {
				true: "confirmed",
				false: "no",
				null: null
			}[`${j(a.israel)}`],
			rates: a.rates ?? [],
			america: oi(j(a.shipmycards), j(a.usa), s),
			netherlands: a.netherlands ?? null
		}
	}, {
		ilsPer: {
			ILS: 1,
			...t
		},
		date: "",
		source: ""
	});
}
var mi = (e, t) => e.about(t) ?? e.money({
	minor: Math.round(t ?? 0) * 100,
	currency: "ILS"
}), hi = (e, t) => e.site(`door.part.${t}`), gi = (e, { way: t }) => e.site(`door.way.${t}`), _i = (e, { missing: t }) => e.list(t.map((t) => hi(e, t))), ea = (e, t) => e.site(t.missing.length ? "door.sum.atleast" : "door.sum", { price: mi(e, t.total) });
function ta(e, t) {
	let n = pi(t, e.rates);
	if (!n) return null;
	let [r] = n.ways;
	return r ? `🏠 ${e.site(r.missing.length ? "door.best.atleast" : "door.best", {
		price: `<b>${mi(e, r.total)}</b>`,
		way: gi(e, r),
		parts: _i(e, r)
	})}` : `🏠 ${e.site(n.closed ? "door.none" : "door.unsaid")}`;
}
function na(e, t) {
	let n = pi(t, e.rates)?.ways[0];
	return n ? `🏠 ${ea(e, n)}` : null;
}
function ra(e, t) {
	let n = pi(t, e.rates);
	if (!n) return null;
	let [r] = n.ways;
	return {
		title: e.site("door.title"),
		ways: n.ways.map((t) => ({
			name: gi(e, t),
			sum: ea(e, t),
			without: t.missing.length ? e.site("door.missing.short", { parts: _i(e, t) }) : null
		})),
		none: r ? null : e.site(n.closed ? "door.closed" : "door.unknown"),
		made: r ? {
			title: e.site("door.breakdown", { way: gi(e, r) }),
			parts: r.parts.map((t) => ({
				name: hi(e, t.key),
				price: mi(e, t.ils)
			}))
		} : null,
		notes: ci(n, t.supplier?.country ?? null).map((t) => e.site(`door.${t}`, { price: mi(e, n.postage_below) }))
	};
}
// telegram/render.ts
var M = "https://almogma.github.io/NT/", ia = (e, t, n) => `${M}${n === "one-piece" ? "one-piece/" : ""}#/${e}?${new URLSearchParams(t)}`, N = {
	evidence: (e, t) => ia("opportunities", {
		id: e,
		open: "evidence"
	}, t),
	product: (e, t) => ia("products", { id: e }, t),
	shop: (e, t) => ia("suppliers", { id: e }, t),
	shipping: (e, t) => ia("suppliers", {
		id: e,
		tab: "shipping"
	}, t),
	reviews: (e, t) => ia("suppliers", { report: e }, t),
	prices: (e, t) => ia("prices", { product: e }, t),
	report: (e) => ia("reports", { date: e }),
	health: `${M}#/agents`,
	app: (e, t, n) => `${M}tg/?${new URLSearchParams({
		list: t,
		lang: e.language,
		cur: e.currency,
		...n && { offer: n }
	})}`
}, P = (e) => e && /^https:\/\/[^\s"<>]+$/.test(e) ? e : null;
function F(e) {
	let t = 0xdeadbeef, n = 0x41c6ce57;
	for (let r = 0; r < e.length; r++) {
		let i = e.charCodeAt(r);
		t = Math.imul(t ^ i, 0x9e3779b1), n = Math.imul(n ^ i, 0x5f356495);
	}
	return t = Math.imul(t ^ t >>> 16, 0x85ebca6b) ^ Math.imul(n ^ n >>> 13, 0xc2b2ae35), n = Math.imul(n ^ n >>> 16, 0x85ebca6b) ^ Math.imul(t ^ t >>> 13, 0xc2b2ae35), (4294967296 * (2097151 & n) + (t >>> 0)).toString(36);
}
function aa(e, t) {
	let n = [`${e}-${t}`, e].find((e) => lt.includes(e));
	return n ? `${M}bot/${n}.jpg?v=3` : null;
}
var I = (e) => `<b>${e}</b>`, L = (e) => e.filter(Boolean).join(" · "), oa = {
	super_hot: "success",
	hot_deal: "success",
	good_price: "success",
	shipmycards_deal: "success"
}, R = (e, t) => e.keep(w(t));
function sa(e, { product: t }) {
	return [I(e.keep(w(e.he && t.name_he || t.name))), L([
		t.code && e.keep(w(t.code)),
		e.unit(t.unit),
		e.language(t)
	])];
}
function z(e, { price: t }) {
	if (t.premium === null || !t.reference) return null;
	let n = t.reference.kind === "estimate" ? "estimate" : "official", r = Math.round(t.premium);
	return e.t(`${r > 0 ? "above" : r < 0 ? "below" : "at"}.${n}`, { n: Math.abs(r) });
}
function ca(e, t, n, r = !1) {
	let { price: i } = t;
	if (i.minor === null || !i.currency) return [`💰 ${e.t("price.none")}`];
	let a = {
		minor: i.minor,
		currency: i.currency
	}, o = z(e, t), s = !r && i.previous_minor && i.previous_minor !== i.minor ? {
		minor: i.previous_minor,
		currency: i.currency
	} : null;
	return [
		`💰 ${e.price(a, i.ils)}${i.kind === "deposit" ? ` · ${e.t("price.deposit")}` : ""}`,
		s && `${i.minor < s.minor ? "📉" : "📈"} ${la(e, e.money(s), e.money(a))}${i.change === null ? "" : ` (${e.keep(`${i.change > 0 ? "+" : "−"}${e.number(Math.abs(i.change), 1)}%`)})`}`,
		o && `🎯 ${o}`,
		n && i.reference ? `🏷 ${e.t(`reference.${i.reference.kind}`, { price: e.both(i.reference) })}` : null
	];
}
var la = (e, t, n) => `${t} ${e.he ? "←" : "→"} ${n}`;
function ua(e, t) {
	if (!t) return [];
	let n = L([e.country(t.country), t.city && e.keep(w(t.city))]);
	return [
		`🏪 ${I(R(e, t.name))}${n ? ` · ${n}` : ""}`,
		L([t.credibility === null ? e.t("credibility.none") : `🛡 ${ts(t.credibility)} ${e.keep(`${t.credibility}/100`)}`, t.rating !== null && t.reviews ? e.t("reviews", {
			rating: e.number(t.rating, 1),
			n: e.number(t.reviews)
		}) : null]),
		t.ships_from?.length ? `📍 ${e.t("ships.from", { place: e.list(t.ships_from.map((t) => e.country(t) ?? e.keep(w(t)))) })}` : null
	];
}
var da = {
	true: "✅",
	false: "❌",
	null: "❔"
}, fa = (e) => da[`${j(e)}`];
function B(e, t) {
	let n = e.about(t.cost_ils);
	return `🚚 ${[
		"israel",
		"usa",
		"shipmycards"
	].map((n) => `${e.t(`to.${n}`)} ${fa(t[n])}`).join(" · ")}${n ? ` · ${e.t("shipping.cost", { price: n })}` : ""}`;
}
var pa = ({ title: e, ways: t, none: n }) => [
	`🏠 ${I(e)}`,
	...t.map((e) => `• ${e.name}: ${I(e.sum)}${e.without ? ` (${e.without})` : ""}`),
	...n ? [n] : []
], ma = ({ made: e, notes: t }) => [...e ? [I(e.title), ...e.parts.map((e) => `• ${e.name}: ${e.price}`)] : [], ...t.map((e) => `ℹ️ ${e}`)];
function ha(e, { purchase: t }, n) {
	return [
		`📦 ${L([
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
function ga(e, t, n, r) {
	let i = [];
	for (let { id: a, value: o } of n) {
		let n = typeof o == "number" ? e.number(o, +(a === "good_reviews")) : o ? e.day(String(o)) : "", s = e.site(`opp.${t}.${a}`, { n });
		if (s && i.push(s), i.length === r) break;
	}
	return i;
}
var _a = "\0";
function V(e, t) {
	return t.map((e) => e.filter((e) => !!e)).filter((e) => e.length).map((t) => t[0] === _a ? `<blockquote expandable>${e.lines(t.slice(1))}</blockquote>` : e.lines(t)).join("\n\n");
}
var eo = {
	true: "ship.confirmed",
	false: "ship.no",
	null: "ship.unknown"
}, to = /* @__PURE__ */ new Set([
	"israel",
	"usa",
	"shipmycards",
	"arizona"
]);
function no(e, t, n) {
	let r = (t, r) => {
		if (to.has(t)) return e.t(eo[`${j(r === null ? null : String(r))}`]);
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
	return t.map((t) => `${e.site(`field.${t.field}`) ?? w(t.field.replaceAll("_", " "))}: ${la(e, r(t.field, t.before), I(r(t.field, t.after)))}`);
}
function ro(e, t, n, r = !1) {
	let i = n.detail === "full", { verification: a } = t, o = ga(e, "reason", a.why, i ? 6 : 3).map((e) => `✔️ ${e}`), s = ga(e, "limit", a.but, i ? 8 : 4).map((e) => `• ${e}`), c = a.sources.map(P).filter((e) => e !== null).slice(0, 4), l = L([`🕐 ${e.t("checked", { when: e.moment(a.verified_at) })}`, a.score !== null && e.t("score", { n: a.score })]);
	if (n.detail === "short") return [
		sa(e, t),
		[...ca(e, t, !1, r).slice(0, 3), r ? null : ta(e, t)],
		[
			ua(e, t.supplier)[0] ?? null,
			ua(e, t.supplier)[1] ?? null,
			B(e, t.shipping)
		],
		[l]
	];
	let u = ra(e, t), d = [
		...u ? ma(u) : [],
		...i ? [] : ca(e, t, !0).slice(3),
		...i ? [] : ha(e, t, !0).slice(3),
		s.length ? I(e.t("watch")) : null,
		...s,
		c.length ? `${e.t("sources")}: ${c.map((e, t) => `<a href="${w(e)}">${t + 1}. ${w(new URL(e).hostname.replace(/^www\./, ""))}</a>`).join(", ")}` : null
	];
	return [
		sa(e, t),
		ca(e, t, i, r),
		[...ua(e, t.supplier), B(e, t.shipping)],
		u ? pa(u) : [],
		ha(e, t, i),
		o.length ? [I(e.t("why")), ...o] : [],
		d.some(Boolean) ? [_a, ...d] : [],
		[l]
	];
}
function io(e, t, n) {
	let r = t.supplier?.id, i = (t, n, r, i) => e.t(r?.has(i) ? n : t);
	return [[{
		text: i("button.save", "button.saved", n?.saved, t.id),
		callback_data: `sv:${F(t.id)}`
	}, {
		text: i("button.follow", "button.followed", n?.followed, t.product.id),
		callback_data: `fo:${t.product.id}`
	}], r ? [{
		text: i("button.mute", "button.muted", n?.muted, r),
		callback_data: `mu:${r}`
	}] : []];
}
function ao(e, t, n, r = "") {
	let i = oa[r] ?? "primary";
	if (n.example) return [[{
		text: e.t("button.compare"),
		url: N.prices(t.product.id, t.game)
	}, {
		text: e.t("button.product"),
		url: N.product(t.product.id, t.game)
	}]];
	let a = P(t.url), o = t.supplier;
	return [
		a ? [{
			text: e.t("button.buy"),
			url: a,
			style: i
		}] : [],
		[{
			text: e.t("button.evidence"),
			url: N.evidence(t.id, t.game)
		}, {
			text: e.t("button.compare"),
			url: N.prices(t.product.id, t.game)
		}],
		o?.id ? [
			{
				text: e.t("button.shop"),
				url: N.shop(o.id, t.game)
			},
			{
				text: e.t("button.reviews"),
				url: N.reviews(o.id, t.game)
			},
			{
				text: e.t("button.shipping"),
				url: N.shipping(o.id, t.game)
			}
		] : [],
		...io(e, t, n.marks)
	];
}
var oo = (e, t) => [...e, ...t.under ?? []].filter((e) => e.length);
function so(e, t, n = {}) {
	let r = new T(t, n.rates);
	return {
		text: V(r, [
			[`${{
				super_hot: "🔥",
				hot: "⚡",
				hot_forwarding: "📮",
				needs_verification: "🔎"
			}[e.tier] ?? "🃏"} ${I(r.site(`opp.tier.${e.tier}`) ?? e.tier)}`, e.game === "one-piece" ? "🏴‍☠️ One Piece" : null],
			ns(r, e),
			...ro(r, e, t)
		]),
		photo: t.images ? aa(e.product.id, e.product.unit) : null,
		buttons: oo(ao(r, e, n), n)
	};
}
var co = {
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
}, lo = /* @__PURE__ */ new Set(["sold_out"]), uo = {
	restock: "in_stock",
	new_preorder: "preorder"
}, fo = /* @__PURE__ */ new Set([
	"new_preorder",
	"sealed_case",
	"wholesale"
]), po = (e) => e.changes?.some((e) => e.field === "state" && e.before === "sold_out" && e.after === "preorder") ?? !1;
function mo(e, t, n, r, i) {
	let { product: a, supplier: o, price: s, purchase: c, shipping: u } = n, d = !i && l.has(c.state), f = i || lo.has(c.state), p = fo.has(t.category) && po(t), m = e.t(p ? "now.again" : co[t.category] ?? "now.update"), h = i ? e.t("ended") : (p ? "preorder" : uo[t.category]) === c.state ? m : `${m} / ${e.state(c.state)}`, g = e.he && a.name_he || a.name, _ = L([
		n.game === "one-piece" && e.keep("One Piece"),
		e.unit(a.unit),
		e.keep(w(a.unit ? g.replace(/^(?:Booster Pack|Blister) /i, "") : g))
	]), v = P(n.url), y = s.minor !== null && s.currency ? {
		minor: s.minor,
		currency: s.currency
	} : null, b = t.changes?.some((e) => e.field === "price") ? no(e, t.changes.filter((e) => e.field === "price"), s.currency)[0] : null, x = y ? L([e.price(y, s.ils), s.kind === "deposit" && e.t("price.deposit")]) : e.t("price.none");
	return [
		L([o && `${e.flag(o.country) || "🏪"} ${I(R(e, o.name))}`, `${d ? "🟢" : f ? "🔴" : "🟡"} ${I(h)}`]),
		v ? `<a href="${w(v)}">${_}</a>` : _,
		L([`💰 ${x}`, [a.code && `<code>${w(a.code)}</code>`, e.language(a)].filter(Boolean).join(" ")]),
		r.detail !== "short" && b ? `${t.category === "price_rise" ? "📈" : "📉"} ${b}` : null,
		r.detail !== "short" && s.premium !== null && s.premium <= 0 && z(e, n) ? `🎯 ${z(e, n)}` : null,
		f ? null : ta(e, n),
		t.tags?.includes("radar") && d ? `📡 ${e.moment(n.verification.verified_at)}` : null,
		c.deadline && d ? `⏳ ${e.t("deadline", { date: e.day(c.deadline) })}` : null,
		`🛡 ${o?.credibility == null ? e.t("credibility.none") : `${o.credibility}/100`} · 🚚 ${["israel", "usa"].map((t) => `${e.t(`to.${t}`)} ${fa(u[t])}`).join(" ")}`
	];
}
function ho(e, t, n, r) {
	let { category: i } = r;
	if (n.example) return ao(e, t, n, i);
	let a = P(t.url);
	return r.tags?.includes("radar-only") ? ao(e, t, n, i).slice(0, 2) : [[...a ? [{
		text: e.t("button.to_shop"),
		url: a,
		style: oa[i] ?? "primary"
	}] : [], {
		text: e.t("button.more"),
		callback_data: `c:${F(t.id)}`
	}]];
}
var go = (e) => e.replace(/<[^>]*>/g, "").replace(/&\w+;/g, "&").length, _o = 1024;
function es(e, t, n = {}, r = !1) {
	let i = new T(t, n.rates), { icon: a, name: o } = i.category(te(e).includes("news") ? "news" : e.category), { card: s, supplier: c } = e, l = [e.tags?.includes("test") && `🧪 <i>${i.t("test")}</i>`, n.example && `🧪 <i>${i.t("example")}</i>`].filter((e) => !!e), u = [...l, `${a} ${I(o)}`], d = (e.also ?? []).slice(0, 5).map(({ title: e, url: t }) => {
		let n = P(t), r = w(i.pick(e));
		return `• ${n ? `<a href="${w(n)}">${r}</a>` : r}`;
	});
	d.length && d.unshift(I(i.t("also")));
	let f = e.changes?.length ? [I(i.t("changed")), ...no(i, e.changes, s?.price.currency ?? null)] : [];
	if (s) {
		let a = t.detail === "full" ? ro(i, s, t, !0).slice(1).flat().filter((e) => !!e && e !== _a) : [], o = V(i, [
			l,
			r || n.example ? [] : ns(i, s),
			mo(i, e, s, t, r),
			a.length ? [_a, ...a] : [],
			d
		]), c = t.images ? aa(s.product.id, s.product.unit) : null;
		return {
			text: o,
			photo: c,
			large: c !== null && go(o) <= _o,
			buttons: oo(ho(i, s, n, e), n)
		};
	}
	let p = c ? [...ua(i, c), B(i, c)] : [], m = P(e.url), h = [];
	return n.example || (m && h.push([{
		text: i.t(m.startsWith("https://almogma.github.io/NT/") ? "button.site" : "button.source"),
		url: m,
		style: e.category === "risk" ? "danger" : "primary"
	}]), e.category === "health" && h.push([{
		text: i.t("button.health"),
		url: N.health
	}]), c && (h.push([
		{
			text: i.t("button.shop"),
			url: N.shop(c.id)
		},
		{
			text: i.t("button.reviews"),
			url: N.reviews(c.id)
		},
		{
			text: i.t("button.shipping"),
			url: N.shipping(c.id)
		}
	]), h.push([{
		text: i.t(n.marks?.muted.has(c.id) ? "button.muted" : "button.mute"),
		callback_data: `mu:${c.id}`
	}]))), {
		text: V(i, [
			u,
			[I(w(i.pick(e.title)))],
			f,
			p,
			d,
			[`🕐 ${i.moment(e.at)}`]
		]),
		photo: null,
		buttons: oo(h, n)
	};
}
var ts = (e) => "▰".repeat(Math.round(e / 10)) + "▱".repeat(10 - Math.round(e / 10));
function ns(e, t) {
	let n = t.supplier?.credibility ?? null;
	return c(t) ? [] : [`⚠️ ${I(e.t(n === null ? "warn.unscored" : n < 70 ? "warn.low" : "warn.open"))}`];
}
function rs(e, t, n, r) {
	let i = new T(t, n.rates), { price: a, product: o, supplier: s, purchase: c } = e, l = a.minor !== null && a.currency ? {
		minor: a.minor,
		currency: a.currency
	} : null, u = s?.credibility ?? null;
	return {
		text: V(i, [
			[r],
			ns(i, e),
			[`${I(L([
				o.code && i.keep(w(o.code)),
				i.unit(o.unit),
				i.language(o)
			]) || i.keep(w(o.name)))}`],
			[
				l ? `💰 ${i.price(l, a.ils)}${a.kind === "deposit" ? ` · ${i.t("price.deposit")}` : ""}` : `💰 ${i.t("price.none")}`,
				l && z(i, e) && `🎯 ${z(i, e)}`,
				ta(i, e)
			],
			s ? [`🏪 ${I(R(i, s.name))}${s.country ? ` · ${i.country(s.country) ?? ""}` : ""}`, u === null ? null : `🛡 ${ts(u)} ${i.keep(`${u}/100`)}`] : [],
			[
				B(i, e.shipping),
				`📦 ${i.state(c.state)}`,
				c.deadline ? `⏰ ${i.t("deadline", { date: i.day(c.deadline) })}` : null
			],
			[`🕐 ${i.t("checked", { when: i.moment(e.verification.verified_at) })}`]
		]),
		photo: t.images ? aa(o.id, o.unit) : null,
		buttons: oo([], n)
	};
}
function is(e, t, n = {}) {
	let r = new T(t, n.rates), i = e.toSorted((e, t) => e.priority - t.priority).slice(0, 10), a = i.map((e, t) => {
		let { icon: n } = r.category(e.category);
		return e.card ? `${t + 1}. ${n} ${as(r, e.card)}${na(r, e.card) ? ` · ${na(r, e.card)}` : ""}` : `${t + 1}. ${n} ${os(r, e)}`;
	}), o = i.flatMap((e, t) => e.card && e.tags?.includes("radar-only") && P(e.card.url) ? [{
		text: `${t + 1}`,
		url: e.card.url
	}] : e.card ? [{
		text: `${t + 1}`,
		callback_data: `c:${F(e.card.id)}`
	}] : P(e.url) ? [{
		text: `${t + 1} 🔗`,
		url: P(e.url)
	}] : []);
	return {
		text: V(r, [[`📬 ${I(r.t("many", { n: e.length }))}`], ...a.map((e) => [e])]),
		photo: null,
		buttons: oo(ss(o, 5), n)
	};
}
function as(e, t) {
	let { price: n, product: r, supplier: i } = t, a = L([
		r.code && e.keep(w(r.code)),
		e.unit(r.unit),
		e.language(r)
	]) || e.keep(w(r.name)), o = n.minor !== null && n.currency ? I(e.both({
		minor: n.minor,
		currency: n.currency
	}, n.ils)) : e.t("price.none"), s = i ? `${R(e, i.name)}${i.credibility === null ? "" : ` (${i.credibility}/100)`}` : null;
	return `${I(a)}
${e.he ? "‏" : ""}${L([o, z(e, t)])}
${e.he ? "‏" : ""}${L([s, e.state(t.purchase.state)])}`;
}
var os = (e, { title: t, card: n }) => L([w(e.pick(t)), n && e.language(n.product)]), ss = (e, t) => Array.from({ length: Math.ceil(e.length / t) }, (n, r) => e.slice(r * t, (r + 1) * t)), H = {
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
}, cs = {
	do_not_pay: ["Do not pay", "לא לשלם"],
	ask_first: ["Ask first, pay nothing yet", "קודם לשאול, עוד לא לשלם"],
	reasonable: ["Looks reasonable. Order only on the shop's own site", "נראה סביר. להזמין רק באתר של החנות עצמה"]
}, ls = {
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
}, us = {
	product: ["which product exactly", "איזה מוצר בדיוק"],
	unit: ["pack, box or case", "חבילה, בוקס או קייס"],
	language: ["English or Japanese", "אנגלית או יפנית"],
	price: ["one clear price with its currency", "מחיר אחד ברור עם מטבע"],
	shop: ["a link to the site of a shop we know", "קישור לאתר של חנות שאנחנו מכירים"],
	payment: ["payment with buyer protection", "תשלום עם הגנת קונה"],
	refund: ["a written refund if the allocation is cut", "התחייבות בכתב להחזר אם ההקצאה תקוצץ"],
	shipping: ["where it ships to and the cost", "לאן שולחים וכמה זה עולה"]
}, ds = 4e3, fs = -40, ps = /* @__PURE__ */ new Map(), U = (e) => `(?<![a-z])(?:${e})(?![a-z])`;
function ms(e, t) {
	let n = ps.get(e);
	return n || ps.set(e, n = new RegExp(e, "iu")), n.exec(t);
}
var W = (e, t) => ms(e, t) !== null, hs = [
	"friends_and_family",
	"crypto",
	"gift_card"
], gs = {
	friends_and_family: U("friends? ?(?:and|&|n|\\+|/) ?family|f ?& ?f|paypal (?:ff|friends)|חברים ומשפחה|חברים ובני משפחה"),
	crypto: U("crypto|cryptocurrency|bitcoin|btc|usdt|ethereum") + "|ביטקוין|קריפטו",
	gift_card: U("gift ?cards?|steam cards?") + "|גיפט ?קארד|כרטיסי? מתנה",
	bank_transfer: U("bank transfer|wire transfer|western union|zelle|cash ?app|venmo|wise|revolut|virement|überweisung|bonifico") + "|銀行振込|匯款|העברה בנקאית",
	short_link: "(?<![a-z.])(?:bit\\.ly|tinyurl\\.com|t\\.ly|cutt\\.ly|is\\.gd|rb\\.gy)/",
	pressure: U("last (?:one|few|chance)|only \\d{1,3} left|hurry|act (?:fast|now)|today only") + "|אחרונים במלאי|רק היום|מהרו",
	private_chat: U("whats ?app|telegram|wechat|dm me|pm me|dm to order|pm to order") + "|וואטסאפ|ווטסאפ|בפרטי"
}, _s = U("goods ?(?:and|&) ?services|g ?& ?s|credit cards?|visa|mastercard") + "|כרטיס אשראי", ec = U("refund(?:s|ed|able)?|money back|erstattung|remboursement|reembolso") + "|返金|退款|החזר", tc = U("ships?|shipping|delivery|versand|livraison|envío") + "|送料|運費|משלוח";
function nc(e, t, n = /* @__PURE__ */ new Date()) {
	let r = e.slice(0, ds).normalize("NFKC").replace(/[\u2010-\u2015]/g, "-").replace(/[^\S\n]+/g, " "), i = r.toLowerCase(), a = {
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
	}, o = [...new Set([...i.matchAll(new RegExp(H.codes, "giu"))].map((e) => `${e[1]}-${e[2]}`.toUpperCase()))];
	if (!(W(H.game, i) || o.some((e) => e.startsWith(`${H.own_code}-`))) || W(H.other_games, i)) return a;
	a.about = !0;
	let s = Object.entries(H.language).filter(([, e]) => W(e, i)).map(([e]) => e);
	a.language = s.length === 1 ? s[0] : null, Object.assign(a, cc(i)), a.product = lc(i, o, a.language, t.products), a.price = gc(r), a.deadline = il(i, n), Object.assign(a, uc(i, t.shops));
	let c = (e, t) => void (t && a.warnings.push(e));
	for (let [e, t] of Object.entries(gs)) c(e, W(t, i));
	for (let [e, t] of H.suspicious) c(e, W(t, i));
	c("deposit", W(H.price_kinds.deposit, i)), c("interest_only", W(H.price_kinds.interest, i));
	let l = {
		product: a.product !== null || o.length === 1,
		unit: a.unit !== null,
		language: a.language !== null,
		price: a.price !== null,
		shop: a.shop !== null,
		payment: W(_s, i),
		refund: W(ec, i),
		shipping: W(tc, i)
	};
	return a.missing = Object.keys(us).filter((e) => !l[e]), a.verdict = ic(a), a;
}
function rc(e, t) {
	if (t === null || t > fs || e.warnings.includes("price_low")) return e;
	let n = {
		...e,
		warnings: [...e.warnings, "price_low"]
	};
	return {
		...n,
		verdict: ic(n)
	};
}
function ic(e) {
	return hs.some((t) => e.warnings.includes(t)) || !e.shop && e.warnings.includes("bank_transfer") ? "do_not_pay" : e.missing.some((e) => ![
		"payment",
		"refund",
		"shipping"
	].includes(e)) || e.warnings.length ? "ask_first" : "reasonable";
}
var ac = "(\\d{1,3}) ?[x×]? ?(?:sealed |booster |starter )*", oc = "(?:box(?:es)?|displays?|בוקסים|盒)", sc = "(?:cases?|cartons?|קייסים|箱)";
function cc(e) {
	let { levels: t } = H, n = W(t.case, e), r = e.replace(RegExp(`${ac}${oc}`, "giu"), " ").replace(/box(?:es)? (?=case|carton)/g, " "), i = W(t.box, n ? r : e);
	if (n && i || W(H.mixed_levels, e)) return {
		unit: null,
		quantity: null
	};
	let a = H.kinds.find(([, t]) => W(t, e))?.[0], o = a === "starter_deck" ? [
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
	let s = n ? 0 : i ? 1 : W(t.single, e) ? 2 : null;
	if (s === null) return {
		unit: null,
		quantity: null
	};
	let c = s < 2 ? ms(ac + (s ? oc : sc), e) : null;
	return {
		unit: o[s],
		quantity: c ? Number(c[1]) : null
	};
}
function lc(e, t, n, r) {
	let i = r.filter((e) => e.code && t.includes(e.code.toUpperCase()));
	if (!t.length) {
		let t = (e, t) => e.replace(RegExp(`-${t}$`), ""), n = H.names.filter(([, t]) => W(t, e)).map(([e]) => e), a = n.length > 1 ? n.filter((e) => e !== H.game_name) : n;
		a.length === 1 && (i = r.filter((e) => t(e.id, e.language) === a[0]));
	}
	return new Set(i.map((e) => e.code ?? e.id)).size > 1 ? null : (n && (i = i.filter((e) => e.language === n)), i.length === 1 ? i[0].id : null);
}
function uc(e, t) {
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
var dc = {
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
}, fc = /* @__PURE__ */ new Set(["JPY", "KRW"]), pc = `${Object.keys(dc).toSorted((e, t) => t.length - e.length).map((e) => e.replace("$", "\\$")).join("|")}|USD|EUR|GBP|ILS|NIS|JPY|SGD|HKD|TWD|CAD|AUD|MYR|THB|KRW|PHP|IDR|CHF|PLN|RON|SEK`, mc = "\\d{1,3}(?:[,.]\\d{3}){1,2}(?:[.,]\\d{2})?(?!\\d)|\\d{1,8}(?:[.,]\\d{1,2})?(?!\\d)", hc = RegExp(`(?<![A-Za-z])(${pc}) ?(${mc})|(?<![\\d.,-])(${mc}) ?(${pc})(?![A-Za-z])`, "gi");
function gc(e) {
	let t = /* @__PURE__ */ new Map();
	for (let [, n, r, i, a] of e.matchAll(hc)) {
		let e = (n ?? a).toUpperCase(), o = dc[e] ?? (e === "NIS" ? "ILS" : e), s = _c(r ?? i, o);
		s && t.set(`${s} ${o}`, {
			minor: s,
			currency: o
		});
	}
	return t.size === 1 ? [...t.values()][0] : null;
}
function _c(e, t) {
	let [, n, r] = /^(.*?)(?:[.,](\d{1,2}))?$/.exec(e), i = Number(n.replace(/[.,]/g, ""));
	return fc.has(t) ? i : i * 100 + Number((r ?? "").padEnd(2, "0"));
}
var el = [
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
], tl = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]{0,6}", nl = `(20\\d\\d)[-/.年](\\d{1,2})[-/.月](\\d{1,2})|(\\d{1,2})(?:st|nd|rd|th)? (${tl})(?:,? (20\\d\\d))?|(${tl}) (\\d{1,2})(?!\\d)(?:st|nd|rd|th)?(?:,? (20\\d\\d))?`, rl = [RegExp(`(?:(?<![a-z])(?:deadline|clos(?:es?|ing)|ends?|until|before|by)(?![a-z])|締切|〆切|截止|עד)[^\\n\\d]{0,25}?(?:${nl})`, "i"), RegExp(`(?:${nl})[^\\n\\d]{0,8}?(?:締切|〆切|まで|截止)`, "i")];
function il(e, t) {
	let n = t.toISOString().slice(0, 10);
	for (let t of rl) {
		let r = t.exec(e);
		if (!r) continue;
		let i = r[5] ?? r[7], a = i ? el.indexOf(i.slice(0, 3)) + 1 : Number(r[2]), o = Number(r[3] ?? r[4] ?? r[8]), s = r[1] ?? r[6] ?? r[9], c = (e) => new Date(Date.UTC(e, a - 1, o)).toISOString().slice(0, 10);
		if (a < 1 || a > 12 || new Date(Date.UTC(2028, a - 1, o)).getUTCDate() !== o) continue;
		let l = c(Number(s ?? n.slice(0, 4)));
		return !s && l < n ? c(Number(n.slice(0, 4)) + 1) : l;
	}
	return null;
}
// telegram/settings.ts
var al = ["he", "en"], ol = [
	"ILS",
	"USD",
	"EUR",
	"JPY"
], sl = [
	"short",
	"normal",
	"full"
], cl = [
	"instant",
	"hourly",
	"daily"
], ll = [
	"any",
	"reach",
	"direct"
], ul = {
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
function dl(e) {
	let t = new Set(e.categories);
	return Object.keys(S).find((e) => S[e].length === t.size && S[e].every((e) => t.has(e))) ?? null;
}
var fl = 1, pl = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_", ml = 24, hl = (e) => e === null ? 0 : e + 1, gl = (e) => e === 0 ? null : e - 1;
function _l(e) {
	let t = [], n = (e, n) => {
		for (let r = n - 1; r >= 0; r--) t.push(e >> r & 1);
	};
	n(fl, 4), n(al.indexOf(e.language), 2), n(ol.indexOf(e.currency), 3), n(sl.indexOf(e.detail), 2), n(Number(e.images), 1), n(cl.indexOf(e.frequency), 2), n(hl(e.quiet ? e.quiet.from : null), 5), n(e.quiet?.to ?? 0, 5), n(Number(e.urgent), 1), n(hl(e.minScore), 7), n(hl(e.maxPremium), 9), n(ll.indexOf(e.destinations), 2), n(hl(e.digest), 5);
	for (let t of b) n(Number(e.categories.includes(t)), 1);
	for (; t.length % 6;) t.push(0);
	let r = "";
	for (let e = 0; e < t.length; e += 6) r += pl[parseInt(t.slice(e, e + 6).join(""), 2)];
	return r;
}
function eu(e) {
	if (!/^[\w-]{8,40}$/.test(e)) return null;
	let t = [...e].map((e) => pl.indexOf(e).toString(2).padStart(6, "0")).join(""), n = 0, r = (e) => parseInt(t.slice(n, n += e).padEnd(e, "0") || "0", 2);
	if (r(4) !== fl) return null;
	let i = al[r(2)], a = ol[r(3)], o = sl[r(2)], s = r(1) === 1, c = cl[r(2)], l = gl(r(5)), u = r(5), d = r(1) === 1, f = gl(r(7)), p = gl(r(9)), m = ll[r(2)], h = gl(r(5)), g = b.filter(() => r(1) === 1);
	return !i || !a || !o || !c || !m || (l ?? 0) >= ml || u >= ml || (h ?? 0) >= ml || (f ?? 0) > 100 ? null : {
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
function tu(e, t, n, r, i = !1, a = !1) {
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
			let e = j(c.shipping.israel) === !0;
			if (t.destinations === "direct" && !e || t.destinations === "reach" && !e && j(c.shipping.shipmycards) !== !0) return o("destination");
		}
	}
	let u = e.critical === !0;
	return t.quiet && nu(t.quiet, au(r)) && !(t.urgent && u) ? {
		send: "later",
		at: ou(r, t.quiet.to)
	} : u || i || t.frequency === "instant" ? { send: "now" } : {
		send: "later",
		at: t.frequency === "hourly" ? ou(r, (au(r) + 1) % ml) : ou(r, t.digest ?? 8)
	};
}
var nu = ({ from: e, to: t }, n) => e <= t ? e <= n && n < t : n >= e || n < t, ru = new Intl.DateTimeFormat("en-CA", {
	timeZone: "Asia/Jerusalem",
	year: "numeric",
	month: "2-digit",
	day: "2-digit",
	hour: "2-digit",
	hourCycle: "h23"
}), iu = (e, t) => ru.formatToParts(e).find((e) => e.type === t).value, au = (e) => Number(iu(e, "hour")), G = (e) => `${iu(e, "year")}-${iu(e, "month")}-${iu(e, "day")}`;
function ou(e, t) {
	let n = Math.floor(e / 36e5) * 36e5;
	do
		n += 36e5;
	while (au(n) !== t && n - e < 936e5);
	return n;
}
// telegram/screens.ts
var su = {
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
	"help.text": ["Commands work at any hour. Send a link to a shop to hear its score, its warning signs and whether to pay there. The address of a shop we do not know goes on the public list of shops to check, without who asked. You can also forward a sale post here, to see what it leaves out and what is risky. The post is not kept. The bot never buys, pays or writes to a shop.", "הפקודות עובדות בכל שעה. אפשר לשלוח קישור לחנות, ולקבל ציון, סימני אזהרה והמלצה אם לשלם שם. כתובת של חנות לא מוכרת נכנסת לרשימת הבדיקה הציבורית, בלי מי ששאל. אפשר גם להעביר לכאן פוסט מכירה, ולקבל מה חסר בו ומה מסוכן. הפוסט לא נשמר. הבוט אף פעם לא קונה, לא משלם ולא כותב לחנויות."],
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
	check: ["🔎 Check a shop by its link", "🔎 בדיקת חנות לפי קישור"],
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
}, K = (e, t, n = {}) => su[t][+(e.language === "he")].replace(/\{(\w+)\}/g, (e, t) => String(n[t] ?? "")), q = (e) => new T(e.settings, e.data.rates), cu = (e, t, n) => ({
	text: K(e.settings, t),
	callback_data: n
}), J = (e) => [{
	text: q(e).t("button.menu"),
	callback_data: "m"
}], Y = (e, t) => ({
	text: e,
	photo: null,
	buttons: t.filter((e) => e.length)
}), lu = /* @__PURE__ */ "hot.latest.english.japanese.israel.usa.shipmycards.cases.onepiece.prices.drops.restocks.suppliers.releases.watchlist.status.daily.settings.help.check.mail.invite.friends.stock.urgent.monitorhealth.radar.reminders.ack.track.tracking.untrack".split(".");
function uu(e) {
	let t = q(e), n = [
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
		text: K(e.settings, "friends"),
		callback_data: "fr"
	}]];
	return Y(V(t, [
		[`🍥 ${I(K(e.settings, "menu.title"))}`],
		[K(e.settings, "menu.lead")],
		e.data.generated_at ? [`🕐 ${K(e.settings, "menu.updated", { when: t.moment(e.data.generated_at) })}`] : []
	]), [
		...n.map((t) => t.map((t) => cu(e, t, `l:${t}:0`))),
		...r,
		[{
			text: t.t("button.app"),
			web_app: { url: N.app(e.settings, "cases") },
			style: "primary"
		}],
		[{
			text: K(e.settings, "site"),
			url: M
		}]
	]);
}
var du = /* @__PURE__ */ new Set([
	"mail",
	"invite",
	"friends"
]), fu = lu.filter((e) => !du.has(e));
function pu(e, t) {
	let n = `https://t.me/share/url?url=${encodeURIComponent(t)}&text=${encodeURIComponent(K(e, "invite.share"))}`;
	return Y(V(new T(e), [
		[I(K(e, "invite"))],
		[K(e, "invite.text")],
		[`<code>${w(t)}</code>`]
	]), [[{
		text: K(e, "invite.send"),
		url: n,
		style: "primary"
	}]]);
}
function mu(e, t, n) {
	let r = new T(e), i = t.find((e) => e.chat === n);
	if (i) return Y(K(e, "friends.ask", { name: I(r.keep(w(i.name))) }), [[{
		text: K(e, "friends.remove"),
		callback_data: `fr:del:${i.chat}`,
		style: "danger"
	}, {
		text: r.t("button.back"),
		callback_data: "fr"
	}]]);
	let a = t.map((t) => `• ${I(r.keep(w(t.name)))} · ${K(e, "friends.since", { day: r.day(t.since) })}${t.blocked ? ` · ${K(e, "friends.blocked")}` : ""}`);
	return Y(V(r, [
		[I(K(e, "friends"))],
		a.length ? [K(e, "friends.lead")] : [K(e, "friends.none")],
		a
	]), [
		...t.map((e) => [{
			text: `✖️ ${e.name}`,
			callback_data: `fr:ask:${e.chat}`
		}]),
		[{
			text: K(e, "invite"),
			callback_data: "fr:new",
			style: "primary"
		}],
		[{
			text: r.t("button.menu"),
			callback_data: "m"
		}]
	]);
}
function hu(e, t) {
	let n = new T(e), r = (e) => `<code>${w(e)}</code>`;
	return Y(V(n, [
		[I(K(e, "mail"))],
		t.ready ? [K(e, "mail.ready", { when: t.last ? n.moment(new Date(t.last).toISOString()) : K(e, "mail.never") })] : [K(e, "mail.none"), r(t.address)],
		t.passed ? [K(e, "mail.passed", { name: r(t.passed) })] : []
	]), []);
}
function gu(e) {
	return Y(V(q(e), [
		[I(K(e.settings, "help"))],
		(e.friend ? fu : lu).map((t) => `/${t} · ${K(e.settings, t).replace(/^\S+ /, "")}`),
		[K(e.settings, "help.text")]
	]), [J(e)]);
}
var _u = (e, t) => t.map((t) => e.data.cards.find((e) => e.id === t)).filter((e) => e !== void 0), ed = (e, t) => _u(e, [...new Set(e.recent.filter((e) => t(e) && e.card).map((e) => e.card.id))]);
function td(e, t) {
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
		case "restocks": return ed(e, (e) => e.category === "restock" || po(e)).filter(u);
		case "watchlist": return n.filter((t) => e.marks.saved.has(t.id)).toSorted(m);
		default: return null;
	}
}
function nd(e, t, n, r, i) {
	let a = q(e);
	return [...n > 0 ? [{
		text: a.t("button.previous"),
		callback_data: `${t}:${n - 1}`
	}] : [], ...(n + 1) * i < r ? [{
		text: a.t("button.next"),
		callback_data: `${t}:${n + 1}`
	}] : []];
}
function rd(e, t, n) {
	let r = q(e), i = td(e, t) ?? [], o = [I(K(e.settings, t))];
	if (!i.length) {
		if (o.push(K(e.settings, t === "hot" ? "empty.hot" : t === "watchlist" ? "empty.watchlist" : "empty")), t === "hot" && (i = e.data.cards.filter((e) => u(e) && e.tier === "interesting" && g(e) && a(e.supplier)).toSorted(m).slice(0, 3)), !i.length) return Y(V(r, [o, ...t === "watchlist" ? ad(e) : []]), [[{
			text: r.t("button.app"),
			web_app: { url: N.app(e.settings, "cases") }
		}], J(e)]);
		o.push(I(K(e.settings, "empty.hot.near")));
	}
	let s = Math.min(n, i.length - 1), l = i[s];
	o[0] += ` · ${K(e.settings, "at", {
		i: s + 1,
		n: i.length
	})}`;
	let d = (n, r) => ({
		text: K(e.settings, r),
		callback_data: `l:${t}:${n}`
	}), f = s > 0 ? [d(s - 1, "previous")] : [], p = s + 1 < i.length ? [d(s + 1, "next")] : [], h = P(l.url), _ = [
		r.he ? [...p, ...f] : [...f, ...p],
		[...h ? [{
			text: r.t("button.buy"),
			url: h,
			...c(l) && { style: "primary" }
		}] : [], {
			text: r.t("button.details"),
			callback_data: `c:${F(l.id)}:${t}:${s}`
		}],
		[{
			text: r.t("button.app"),
			web_app: { url: N.app(e.settings, id.has(t) ? t : "all", F(l.id)) }
		}],
		J(e)
	], v = rs(l, e.settings, {
		rates: e.data.rates,
		under: _
	}, r.lines(o)), y = t === "watchlist" ? ad(e) : [];
	return y.some((e) => e.length) ? {
		...v,
		text: `${v.text}

${V(r, y)}`
	} : v;
}
var id = /* @__PURE__ */ new Set([
	"cases",
	"hot",
	"onepiece"
]);
function ad(e) {
	let t = q(e), n = e.data.products.filter((t) => e.marks.followed.has(t.id)).map((e) => `🔔 ${t.keep(w(L([e.code, e.name])))} · ${t.edition(e.language)}`), r = e.data.suppliers.filter((t) => e.marks.muted.has(t.id)).map((e) => `🔇 ${R(t, e.name)}`);
	return [n.length ? [I(K(e.settings, "following")), ...n] : [], r.length ? [I(K(e.settings, "muted")), ...r] : []];
}
function od(e, t, n, r) {
	let i = e.data.cards.find((e) => F(e.id) === t), a = [...n ? [{
		text: q(e).t("button.back"),
		callback_data: `l:${n}:${r ?? 0}`
	}] : [], ...J(e)];
	return i ? so(i, e.settings, {
		rates: e.data.rates,
		marks: e.marks,
		under: [a]
	}) : Y(K(e.settings, "gone"), [a]);
}
function sd(e, t) {
	let n = q(e), r = e.data.cards.filter((e) => u(e) && g(e) && a(e.supplier) && e.price.minor !== null && e.price.kind !== "deposit"), i = /* @__PURE__ */ new Map();
	for (let e of r) {
		let t = `${e.product.id}|${e.product.unit ?? ""}`;
		i.set(t, [...i.get(t) ?? [], e]);
	}
	let o = (e) => L([
		e.product.code ?? e.product.name,
		n.unit(e.product.unit),
		n.edition(e.product.language)
	]), s = (e) => e.toSorted((e, t) => (e.price.ils ?? 1e400) - (t.price.ils ?? 1e400)), c = t ? [...i].find(([e]) => F(e) === t)?.[1] : void 0;
	if (!c) {
		let t = [...i].toSorted((e, t) => t[1].length - e[1].length).slice(0, 12);
		return Y(V(n, [[I(K(e.settings, "prices"))], [K(e.settings, t.length ? "prices.pick" : "empty")]]), [...t.map(([e, t]) => [{
			text: `${o(t[0])} (${t.length})`,
			callback_data: `p:${F(e)}`
		}]), J(e)]);
	}
	let l = s(c).slice(0, 8), d = l.map((e, t) => {
		let r = e.supplier;
		return [
			`${t + 1}. ${I(n.both({
				minor: e.price.minor,
				currency: e.price.currency
			}, e.price.ils))}${z(n, e) ? ` · ${z(n, e)}` : ""}`,
			L([
				r && R(n, r.name),
				r && (r.credibility === null ? n.t("credibility.none") : n.t("credibility", { n: r.credibility })),
				e.product.language_stated === !1 && n.site("lang.unstated")
			]),
			B(n, {
				...e.shipping,
				cost_ils: null
			})
		];
	});
	return Y(V(n, [[I(w(o(l[0]))), K(e.settings, "prices.lead")], ...d]), [
		...ss(l.map((e, t) => ({
			text: `${t + 1}`,
			callback_data: `c:${F(e.id)}:prices:0`
		})), 4),
		[{
			text: n.t("button.compare"),
			url: N.prices(l[0].product.id)
		}],
		[{
			text: n.t("button.back"),
			callback_data: "l:prices:0"
		}, ...J(e)]
	]);
}
var X = 8;
function cd(e, t, n) {
	let r = q(e), i = e.data.suppliers.filter((e) => a(e) && (t === "suppliers" || j(e[t]) === !0)).toSorted((e, t) => (t.credibility ?? -1) - (e.credibility ?? -1) || e.name.localeCompare(t.name)), o = Math.min(n, Math.max(0, Math.ceil(i.length / X) - 1)), s = i.slice(o * X, (o + 1) * X), c = s.map((e, t) => `${o * X + t + 1}. ${I(R(r, e.name))} ${L([r.country(e.country), e.credibility === null ? r.t("credibility.none") : r.t("credibility", { n: e.credibility })])}`);
	return Y(V(r, [[I(K(e.settings, t)), i.length ? K(e.settings, "count", {
		from: o * X + 1,
		to: o * X + s.length,
		n: i.length
	}) : K(e.settings, "empty")], c]), [
		...ss(s.map((e, n) => ({
			text: `${o * X + n + 1}`,
			callback_data: `s:${e.id}:${t}:${o}`
		})), 4),
		nd(e, `l:${t}`, o, i.length, X),
		J(e)
	]);
}
function ld(e, t, n, r) {
	let i = q(e), a = [...n ? [{
		text: i.t("button.back"),
		callback_data: `l:${n}:${r ?? 0}`
	}] : [], ...J(e)], o = e.data.suppliers.find((e) => e.id === t);
	if (!o) return Y(K(e.settings, "gone"), [a]);
	let s = e.data.cards.filter((e) => u(e) && e.supplier?.id === t).toSorted(m).slice(0, 5), c = P(o.url);
	return Y(V(i, [
		ua(i, o),
		[B(i, o)],
		...s.map((e, t) => [`${t + 1}. ${as(i, e)}`])
	]), [
		s.map((e, t) => ({
			text: `${t + 1}`,
			callback_data: `c:${F(e.id)}`
		})),
		c ? [{
			text: i.t("button.buy"),
			url: c,
			style: "primary"
		}] : [],
		[
			{
				text: i.t("button.shop"),
				url: N.shop(t)
			},
			{
				text: i.t("button.reviews"),
				url: N.reviews(t)
			},
			{
				text: i.t("button.shipping"),
				url: N.shipping(t)
			}
		],
		[{
			text: i.t(e.marks.muted.has(t) ? "button.muted" : "button.mute"),
			callback_data: `mu:${t}`
		}],
		a
	]);
}
function ud(e, t) {
	let n = q(e).pick(t.title);
	if (e.data.releases.filter((t) => q(e).pick(t.title) === n).length < 2) return w(n);
	let r = /naruto-cardgame\.com\/(jp|en)\//.exec(t.url ?? "")?.[1];
	return w(n) + (r ? ` ${r === "jp" ? "🇯🇵" : "🇬🇧"}` : "");
}
function dd(e) {
	let t = q(e), n = G(e.now), r = e.data.releases.filter((e) => e.date >= n).toSorted((e, t) => e.date.localeCompare(t.date)).slice(0, 12);
	return Y(V(t, [[I(K(e.settings, "releases"))], ...r.length ? r.map((n) => [`${I(t.day(n.date))}`, `${P(n.url) ? `<a href="${w(n.url)}">${ud(e, n)}</a>` : ud(e, n)}`]) : [[K(e.settings, "releases.none")]]]), [J(e)]);
}
function fd(e) {
	let t = q(e), n = e.health, r = n?.worker.status ?? null, i = n?.counts;
	return Y(V(t, [
		[`${r === "ok" ? "🟢" : r === "late" ? "🟡" : r === "stopped" ? "🔴" : "⚪"} ${I(K(e.settings, r ? `status.${r}` : "status.unknown"))}`],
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
		n?.incidents?.length ? [I(K(e.settings, "status.incidents")), ...n.incidents.slice(0, 3).map((e) => `• ${t.moment(e.at)}: ${w(t.pick(e.what))}`)] : [],
		[`<i>${K(e.settings, "status.polling")}</i>`]
	]), [[{
		text: t.t("button.health"),
		url: N.health
	}], J(e)]);
}
var pd = /* @__PURE__ */ new Set([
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
]), md = /* @__PURE__ */ new Set([
	"booster_box",
	"booster_case",
	"starter_display",
	"display"
]);
function hd(e, t) {
	let n = q(e), r = new Map(e.data.cards.map((e) => [e.id, e])), i = (e) => !e.card || u(r.get(e.card.id) ?? e.card) || e.category === "risk", o = [...new Map(e.recent.filter((n) => i(n) && s(n) && Date.parse(n.at) >= t && te(n).some((e) => pd.has(e)) && !e.marks.muted.has(n.card?.supplier?.id ?? n.supplier?.id ?? "") && !n.tags?.some((e) => e === "test" || e === "roundup")).toReversed().map((e) => [e.key, e])).values()].toSorted((e, t) => e.priority - t.priority || t.at.localeCompare(e.at)), d = (e) => j(e.shipping.israel) || j(e.shipping.shipmycards) ? 2 : j(e.shipping.israel) === !1 && j(e.shipping.shipmycards) !== null ? 0 : 1, f = (t, n) => e.data.cards.filter((n) => u(n) && t(n) && a(n.supplier) && n.price.minor !== null && n.price.kind !== "deposit" && d(n) > 0 && !e.marks.muted.has(n.supplier?.id ?? "")).toSorted((e, t) => Number(c(t)) - Number(c(e)) || (e.price.premium ?? 999) - (t.price.premium ?? 999) || d(t) - d(e) || (e.price.ils ?? 1e9) - (t.price.ils ?? 1e9)).slice(0, n), p = f((e) => g(e) && md.has(e.product.unit ?? ""), 3), m = e.settings.categories.includes("one_piece") ? f(_, 2) : [], h = [...p, ...m], v = (e) => [`${h.indexOf(e) + 1}. ${as(n, e)}`, B(n, {
		...e.shipping,
		cost_ils: null
	})], y = e.data.cards.filter((t) => a(t.supplier) && (g(t) || _(t) && e.settings.categories.includes("one_piece"))), b = (e) => y.filter((t) => e(t.active ? t.purchase.state : "sold_out")).length, x = e.health?.worker.last_ok_at ?? e.data.generated_at, ee = o.slice(0, 5), ne = G(e.now), S = e.data.cards.filter((t) => u(t) && g(t) && a(t.supplier) && t.purchase.deadline && t.purchase.deadline >= ne && t.purchase.deadline <= G(e.now + 2592e5)).toSorted((e, t) => e.purchase.deadline.localeCompare(t.purchase.deadline)).slice(0, 2);
	return {
		...Y(V(n, [
			[`🧭 ${I(K(e.settings, "round.title"))} · ${n.moment(new Date(e.now).toISOString())}`],
			o.length ? [
				I(K(e.settings, "round.news")),
				...ee.map((e) => `${n.category(e.category).icon} ${os(n, e)}`),
				o.length > ee.length ? K(e.settings, "round.more", { n: o.length - ee.length }) : ""
			].filter(Boolean) : [K(e.settings, "round.quiet", { when: n.moment(x) })],
			...p.length ? [] : [[K(e.settings, "round.none")]],
			...p.length ? [[I(K(e.settings, "round.now"))], ...p.map(v)] : [],
			...m.length ? [[I(K(e.settings, "onepiece"))], ...m.map(v)] : [],
			[`👀 ${K(e.settings, "round.watched", {
				open: b((e) => l.has(e)),
				soon: b((e) => !l.has(e) && e !== "sold_out"),
				out: b((e) => e === "sold_out")
			})}`],
			S.map((t) => `⏰ ${n.day(t.purchase.deadline)}: ${K(e.settings, "digest.closes", {
				name: L([
					w(t.product.code ?? t.product.name),
					n.unit(t.product.unit),
					n.language(t.product)
				]),
				shop: R(n, t.supplier?.name ?? "")
			})}`)
		]), [
			h.map((e, t) => ({
				text: `${t + 1}`,
				callback_data: `c:${F(e.id)}`
			})),
			[{
				text: n.t("button.app"),
				web_app: { url: N.app(e.settings, "boxes") },
				style: "primary"
			}],
			J(e)
		]),
		photo: e.settings.images && p[0] ? aa(p[0].product.id, p[0].product.unit) : null
	};
}
var gd = 12096e5;
function _d(e, t = !1) {
	let n = q(e), r = e.recent.filter((e) => {
		let t = e.card?.supplier ?? e.supplier;
		return d(e) && (!t || a(t));
	}), i = /* @__PURE__ */ new Map();
	for (let e of new Map(r.map((e) => [`${e.category}|${e.key}`, e])).values()) x(e.category) && i.set(e.category, (i.get(e.category) ?? 0) + 1);
	let o = b.filter((e) => i.has(e)).map((e) => `${n.category(e).icon} ${n.category(e).name}: ${I(String(i.get(e)))}`), s = [...new Map(r.filter((e) => e.card && u(e.card) && e.category !== "needs_verification").map((e) => [e.card.id, e])).values()].toSorted((e, t) => e.priority - t.priority || m(e.card, t.card)).slice(0, 5), c = r.filter((e) => !e.card && [
		"official",
		"new_product",
		"risk",
		"shipping_update"
	].includes(e.category)).slice(0, 5), l = G(e.now), f = G(e.now + gd), p = [...e.data.releases.filter((e) => e.date >= l && e.date <= f).map((t) => ({
		date: t.date,
		text: ud(e, t)
	})), ...e.data.cards.filter((e) => u(e) && g(e) && a(e.supplier) && e.purchase.deadline && e.purchase.deadline >= l && e.purchase.deadline <= f).map((t) => ({
		date: t.purchase.deadline,
		text: K(e.settings, "digest.closes", {
			name: L([
				w(t.product.code ?? t.product.name),
				n.unit(t.product.unit),
				n.language(t.product)
			]),
			shop: R(n, t.supplier?.name ?? "")
		})
	}))].toSorted((e, t) => e.date.localeCompare(t.date)).slice(0, 6), h = e.health?.counts?.sources_failing;
	return Y(V(n, [
		[t && `🧪 <i>${n.t("example")}</i>`, `📰 ${I(K(e.settings, "digest.title"))} · ${n.day(new Date(e.now).toISOString())}`].filter((e) => !!e),
		o.length ? o : [K(e.settings, "digest.quiet")],
		s.length ? [I(K(e.settings, "digest.best")), ...s.map((e, t) => `${t + 1}. ${as(n, e.card)}`)] : [],
		c.map((e) => `${n.category(e.category).icon} ${os(n, e)}`),
		p.length ? [I(K(e.settings, "digest.dates")), ...p.map((e) => `📅 ${n.day(e.date)}: ${e.text}`)] : [],
		h ? [`⚠️ ${K(e.settings, "digest.failed", { n: h })}`] : []
	]), [
		t ? [] : s.map((e, t) => ({
			text: `${t + 1}`,
			callback_data: `c:${F(e.card.id)}`
		})),
		[{
			text: K(e.settings, "digest.report"),
			url: N.report(l)
		}],
		J(e)
	]);
}
var ef = (e) => `${String(e).padStart(2, "0")}:00`, tf = (e, t) => K(e, t ? "on" : "off"), nf = [
	{
		id: "language",
		text: (e) => K(e, "set.language"),
		press: (e) => ({ language: e.language === "he" ? "en" : "he" })
	},
	{
		id: "currency",
		text: (e) => K(e, "set.currency", { x: e.currency }),
		press: (e) => ({ currency: af(ol, e.currency) })
	},
	{
		id: "detail",
		text: (e) => K(e, "set.detail", { x: K(e, `detail.${e.detail}`) }),
		press: (e) => ({ detail: af(sl, e.detail) })
	},
	{
		id: "images",
		text: (e) => K(e, "set.images", { x: tf(e, e.images) }),
		press: (e) => ({ images: !e.images })
	},
	{
		id: "frequency",
		text: (e) => K(e, "set.frequency", { x: K(e, `frequency.${e.frequency}`) }),
		press: (e) => ({ frequency: af(cl, e.frequency) })
	},
	{
		id: "digest",
		text: (e) => K(e, "set.digest", { x: e.digest === null ? K(e, "off") : ef(e.digest) }),
		press: (e) => ({ digest: af([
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
		text: (e) => K(e, "set.quiet", { x: e.quiet ? `⁦${ef(e.quiet.from)}–${ef(e.quiet.to)}⁩` : K(e, "off") }),
		press: (e) => ({ quiet: rf[(rf.findIndex((t) => t?.from === e.quiet?.from && t?.to === e.quiet?.to) + 1) % rf.length] })
	},
	{
		id: "urgent",
		text: (e) => K(e, "set.urgent", { x: tf(e, e.urgent) }),
		press: (e) => ({ urgent: !e.urgent })
	},
	{
		id: "score",
		text: (e) => K(e, "set.score", { x: e.minScore ?? K(e, "any") }),
		press: (e) => ({ minScore: af([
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
		press: (e) => ({ maxPremium: af([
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
		press: (e) => ({ destinations: af(ll, e.destinations) })
	}
], rf = [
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
function af(e, t) {
	return e[(e.indexOf(t) + 1) % e.length];
}
function of(e, t, n = "") {
	if (t === "mode") return Object.hasOwn(S, n) ? {
		...e,
		categories: [...S[n]]
	} : null;
	if (t === "category") return x(n) ? {
		...e,
		categories: b.filter((t) => t === n !== e.categories.includes(t))
	} : null;
	let r = nf.find((e) => e.id === t);
	return r ? {
		...e,
		...r.press(e)
	} : null;
}
var sf = (e, t) => {
	let n = dl(t);
	return [
		`${K(t, "set.mode")}: ${I(K(t, n ? `mode.${n}` : "mode.own"))}`,
		...n ? [] : [t.categories.map((t) => e.category(t).name).join(", ") || K(t, "off")],
		...nf.map((e) => e.text(t))
	];
};
function cf(e) {
	let t = e.settings, n = dl(t);
	return Y(V(q(e), [[`⚙️ ${I(K(t, "set.title"))}`, K(t, "set.lead")], [`${K(t, "set.mode")}: ${I(K(t, n ? `mode.${n}` : "mode.own"))}`]]), [
		Object.keys(S).map((e) => ({
			text: K(t, `mode.${e}`),
			callback_data: `st:mode:${e}`,
			...e === n && { style: "success" }
		})),
		[{
			text: K(t, "set.categories", { n: t.categories.length }),
			callback_data: "sc"
		}],
		...ss(nf.map((e) => ({
			text: e.text(t),
			callback_data: `st:${e.id}`
		})), 1),
		[{
			text: K(t, "set.site"),
			url: `${M}#/alerts?bot=${_l(t)}`
		}],
		J(e)
	]);
}
function lf(e) {
	let t = e.settings, n = q(e), r = b.map((e) => ({
		text: `${t.categories.includes(e) ? "✅" : "▫️"} ${y[e][t.language === "he" ? 2 : 1]}`,
		callback_data: `st:category:${e}`
	}));
	return Y(V(n, [[I(K(t, "set.categories", { n: t.categories.length }))], [K(t, "set.lead")]]), [...ss(r, 2), [{
		text: n.t("button.back"),
		callback_data: "l:settings:0"
	}, ...J(e)]]);
}
function uf(e) {
	return Y(V(new T(e), [[I(K(e, "set.proposed"))], sf(new T(e), e)]), [[{
		text: K(e, "set.apply"),
		callback_data: `ap:${_l(e)}`,
		style: "success"
	}, {
		text: K(e, "set.cancel"),
		callback_data: "l:settings:0"
	}]]);
}
function df(e, t, n = "") {
	let r = q(e), i = e.settings, a = nc(t, {
		products: e.data.products,
		shops: e.data.suppliers.map((e) => ({
			id: e.id,
			name: e.name,
			site: e.url
		}))
	}, new Date(e.now));
	if (!a.about) return Y(K(i, "post.other"), [J(e)]);
	let o = (e) => e[+!!r.he], s = (t) => R(r, e.data.suppliers.find((e) => e.id === t)?.name ?? t), c = e.data.cards.find((e) => e.product.id === a.product && e.product.unit === a.unit && e.price.reference), l = c?.price.reference ?? null, u = (t) => {
		let n = t.currency === "ILS" ? 1 : e.data.rates[t.currency];
		return n ? t.minor / (t.currency === "JPY" || t.currency === "KRW" ? 1 : 100) * n : null;
	}, d = a.price && (a.quantity ?? 1) === 1 ? u(a.price) : null, f = l && u(l), p = d !== null && f ? (d / f - 1) * 100 : null, m = rc(a, p), h = e.data.products.find((e) => e.id === m.product), g = p === null || !l ? null : {
		...c,
		price: {
			...c.price,
			premium: p
		}
	}, _ = {
		do_not_pay: "⛔",
		ask_first: "✋",
		reasonable: "👍"
	}[m.verdict];
	return Y(V(r, [
		[K(i, "post.title"), `${_} ${I(o(cs[m.verdict]))}`],
		[
			L([
				h && r.keep(w(h.code ?? h.name)),
				r.unit(m.unit),
				m.language && r.edition(m.language),
				m.quantity && `×${m.quantity}`
			]) || null,
			m.price && `💰 ${I(r.both(m.price))}${g ? ` · ${z(r, g)}` : ""}`,
			m.deadline && `⏰ ${r.t("deadline", { date: r.day(m.deadline) })}`,
			m.shop && `🏪 ${K(i, "post.shop", { name: s(m.shop) })}`,
			...m.named.slice(0, 3).map((e) => `🏪 ${K(i, "post.named", { name: s(e) })}`)
		],
		m.warnings.length ? [I(K(i, "post.risks")), ...m.warnings.map((e) => `⚠️ ${o(ls[e])}`)] : [],
		m.missing.length ? [I(K(i, "post.missing")), ...m.missing.map((e) => `• ${o(us[e])}`)] : [],
		[`<i>${K(i, "post.kept")}</i>`]
	]), [
		[...m.product ? [{
			text: r.t("button.compare"),
			url: N.prices(m.product)
		}] : [], ...m.shop ? [{
			text: r.t("button.shop"),
			callback_data: `s:${m.shop}`
		}] : []],
		n && n.length <= 60 ? [{
			text: K(i, "check"),
			callback_data: `ck:${n}`
		}] : [],
		J(e)
	]);
}
function ff(e, t, n = 0) {
	switch (t) {
		case "start":
		case "menu": return uu(e);
		case "help": return gu(e);
		case "prices": return sd(e, null);
		case "israel":
		case "usa":
		case "shipmycards":
		case "suppliers": return cd(e, t, n);
		case "releases": return dd(e);
		case "status": return fd(e);
		case "daily": return _d(e);
		case "settings": return cf(e);
		default: return td(e, t) ? rd(e, t, n) : null;
	}
}
// telegram/deliver.ts
var pf = 36e5, mf = 72 * pf, hf = 10, gf = 40, _f = 8, ep = /* @__PURE__ */ new Set([
	"super_hot",
	"hot_deal",
	"good_price",
	"shipmycards_deal"
]);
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
async function tp({ call: t, chat: n }, i, a) {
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
async function np(e, t, n = NaN, r = /* @__PURE__ */ new Map()) {
	let { store: i } = e, { settings: a, marks: o, now: s } = t, c = {
		rates: t.data.rates,
		marks: o
	}, l = await i.take(s, gf), u = [], d = [], f = [];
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
		let c = Number.isFinite(n) && st(t, r) && se(t, n, s), l = t.tags?.includes(re);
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
		let p = c ? tu({
			...t,
			category: c
		}, a, o, s, !0, !0) : tu(t, a, o, s, e.status !== "new");
		c && p.send === "now" && (ep.has(t.category) || (t.category = c), t.tags = [...t.tags ?? [], "radar"]), !c && !l && p.send === "now" && t.card?.active && await i.superseded(t) ? d.push({
			id: e.id,
			status: "skipped",
			note: "superseded"
		}) : s - Date.parse(t.at) > mf ? d.push({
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
				await tp(e, o.message_id, es({
					...n,
					category: r.category
				}, a, c, l)), await i.settle([{
					id: t.id,
					status: "edited"
				}], s);
				continue;
			} catch (e) {
				if (rp(e)) {
					await i.settle([ip(t, e, s)], s);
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
	let p = u.length > _f ? u.filter((e) => e.event.critical) : u, m = u.filter((e) => !p.includes(e));
	for (let [t, n] of p.entries()) {
		let o = await i.earlier(n.event.key);
		try {
			let t = es(n.event, a, c), l = n.event.tags?.includes("radar") && r.has("reminders_since");
			l && t.buttons.push([{
				text: a.language === "he" ? "✅ ראיתי" : "✅ Seen",
				callback_data: "ack"
			}]);
			let u = await Z(e, t, o?.message_id);
			await i.settle([{
				id: n.row.id,
				status: "sent",
				message_id: u,
				alone: !0,
				note: l ? "pending-ack" : null
			}], s);
		} catch (e) {
			let r = rp(e) ? [...p.slice(t), ...m] : [n];
			if (await i.settle(r.map((t) => ip(t.row, e, s, t === n)), s), r.length > 1 || rp(e)) return;
		}
	}
	for (let t = 0; t < m.length; t += 10) {
		let n = m.slice(t, t + 10);
		try {
			let t = await Z(e, is(n.map((e) => e.event), a, c));
			await i.settle(n.map((e) => ({
				id: e.row.id,
				status: "sent",
				message_id: t
			})), s);
		} catch (e) {
			await i.settle(m.slice(t).map((t) => ip(t.row, e, s)), s);
			return;
		}
	}
}
var rp = (t) => !(t instanceof e) || t.code === 0 || t.code === 429 || t.code >= 500 || t.code === 401 || t.code === 403;
function ip(t, n, r, i = !0) {
	let a = n instanceof Error ? n.message.slice(0, 200) : "error", o = n instanceof e && n.retryAfter ? n.retryAfter * 1e3 : Math.min(2 ** t.attempts * 6e4, 6 * pf), s = i && t.attempts + 1 >= hf;
	return {
		id: t.id,
		status: s ? "dead" : "retry",
		next_at: r + o,
		failed: i,
		note: a
	};
}
function ap({ digest: e }, t, n) {
	if (e === null || t === G(n)) return !1;
	let r = au(n);
	return r >= e && r <= e + 5;
}
async function op(e, t) {
	await Z(e, _d(t)), await e.store.put("digest_day", G(t.now));
}
var sp = [
	8,
	11,
	14,
	17,
	20,
	23
];
function cp(e, t, n) {
	let r = au(n);
	if (!e.categories.includes("roundup") || e.quiet && nu(e.quiet, r) || r < sp[0]) return null;
	let i = `${G(n)} ${sp.findLast((e) => e <= r)}`;
	return t?.startsWith(i + " ") ? null : i;
}
async function lp(e, t, n, r) {
	let i = Number(r?.split(" ")[2] ?? 0);
	await Z(e, hd(t, Math.max(i, t.now - 24 * pf))), await e.store.put("round", `${n} ${t.now}`);
}
var up = (e) => (/* @__PURE__ */ new Date(e - mf)).toISOString(), dp = (e) => [
	"stock",
	"urgent",
	"monitorhealth"
].includes(e), fp = 6e4, pp = (e, t, n) => e <= t && t - e <= n * fp, mp = /* @__PURE__ */ new Set([
	"booster_box",
	"booster_case",
	"blister",
	"blister_case",
	"premium"
]), hp = (e) => Number(e.purchase.state === "in_stock"), gp = (e, t) => e?.supplier === t.supplier?.id && e?.product === t.product.id && e?.unit === t.product.unit;
function _p(e) {
	let t = e;
	return Array.isArray(t?.offers) && Array.isArray(t.sources) ? t : null;
}
function em(e) {
	let t = e?.cards;
	return Array.isArray(t) ? t : null;
}
function tm(e, t, n, r) {
	if (!e?.active || !e.product?.unit || !e.supplier?.id || !e.price || !e.verification || !l.has(e.purchase?.state) || !c(e) || !P(e.url) || e.verification.conflicts || e.purchase.quantity === 0) return null;
	let i = t.sources.find((t) => t?.url === e.url && gp(t.offer, e));
	if (!i?.status_reliable || i.health !== "ok" || i.failures || !i.last_checked_at) return null;
	let a = t.offers.find((t) => gp(t, e));
	if (!a || a.state !== e.purchase.state || a.price_minor !== e.price.minor || a.currency !== e.price.currency) return null;
	let o = Date.parse(a.checked_at);
	return !pp(o, n, r) || Date.parse(i.last_checked_at) !== o || Math.floor(Date.parse(e.verification.verified_at) / 1e3) !== Math.floor(o / 1e3) ? null : o;
}
function nm(e, t, n, r, i) {
	let a = _p(i), o = em(r)?.find((t) => t?.id === e.id && (t.game ?? "naruto") === (e.game ?? "naruto"));
	if (!a || !o || o.url !== e.url || o.product?.id !== e.product.id || o.product?.unit !== e.product.unit || o.supplier?.id !== e.supplier?.id || o.purchase?.state !== e.purchase.state) return null;
	let s = tm(o, a, n, 15);
	return s !== null && s > t ? o : null;
}
function rm(e, t, n, r) {
	let i = t.find((t) => gp(t, e))?.points;
	if (!Array.isArray(i) || i.at(-1)?.state !== e.purchase.state) return null;
	for (let e = i.length - 1; e > 0; e--) {
		let t = i[e], a = i[e - 1], o = Date.parse(t.at);
		if (!pp(o, r, 15) || o > n || !(Date.parse(a.at) < o)) return null;
		if (a.state !== t.state) return a.state === "sold_out" || t.state === "preorder" && ["announced", "interest_list"].includes(a.state) ? o : null;
	}
	return null;
}
function im(e, t, n) {
	let r = e.sources.filter((e) => e?.offer && e.status_reliable);
	if (!r.length) return n ? "ממתין לסבב ניטור עם נתוני דפי מוצר" : "Waiting for a pass with product page metadata";
	let i = 0, a = 0, o = 0, s = 0;
	for (let e of r) e.health === "failing" || e.failures ? o++ : e.health !== "ok" || !e.last_checked_at ? s++ : pp(Date.parse(e.last_checked_at), t, 15) ? i++ : a++;
	return n ? `נבדקו ב־15 דקות: ${i} · ישנים: ${a} · נכשלו: ${o} · ממתינים: ${s}` : `Checked in 15 min: ${i} · Stale: ${a} · Failed: ${o} · Waiting: ${s}`;
}
async function am(e, t, n, r, i) {
	let a = t === "one-piece" ? "one-piece/" : "", [o, s] = await Promise.all([i(a + "live"), e === "monitorhealth" ? null : i(a + "cards")]), c = _p(o), l = n.he ? "הנתונים אינם זמינים" : "Data unavailable";
	if (!c) return l;
	if (e === "monitorhealth" || !c.sources.some((e) => e?.offer && e.status_reliable)) return im(c, r, n.he);
	let u = em(s);
	if (!u) return l;
	let d = e === "urgent", f = u.flatMap((e) => {
		if ((e?.game ?? "naruto") !== t || t === "one-piece" && !mp.has(e.product?.unit ?? "")) return [];
		let n = tm(e, c, r, d ? 15 : 60);
		if (n === null) return [];
		let i = d ? rm(e, c.history ?? [], n, r) : n;
		return i === null ? [] : [{
			c: e,
			at: n,
			order: i
		}];
	}).sort((e, t) => (d ? 0 : hp(t.c) - hp(e.c)) || t.order - e.order);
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
async function om(e, t, n, r) {
	let i = new T(t), a = {
		stock: ["In stock or open for pre-order · checked within 60 minutes", "במלאי או פתוח להזמנה מוקדמת · נבדק בשעה האחרונה"],
		urgent: ["Restocks and preorder openings · 15 min", "חזר למלאי או נפתח להזמנה מוקדמת · 15 דקות"],
		monitorhealth: ["Stock page checks", "מצב בדיקות המלאי"]
	}, o = await Promise.all(["naruto", h].map((t) => am(e, t, i, n, r).catch(() => i.he ? "הנתונים אינם זמינים" : "Data unavailable"))), s = i.he ? ["נארוטו", "וואן פיס"] : ["Naruto", "One Piece"], c = i.lines([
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
			url: M + l
		}, {
			text: s[1],
			url: M + "one-piece/" + l
		}]]
	};
}
// telegram/reminders.ts
var sm = "reminders_since";
async function cm(e, t, n, r) {
	let i = t.meta.has(sm);
	return n === "on" && t.meta.has("radar_since") && !i ? (await e.put(sm, String(r)), i = !0) : n === "off" && (await e.drop(sm), i = !1), {
		text: t.settings.language === "he" ? `תזכורת מלאי • ${i ? "פעילה" : "כבויה"}
תזכורת אחת אחרי שתי דקות לפחות, רק לאחר בדיקת זמינות חדשה. לחצו ״ראיתי״ או השיבו להודעה עם /ack לביטול.
${i ? "/reminders off" : "/radar on → /reminders on"}` : `Stock reminder • ${i ? "on" : "off"}
One reminder after at least two minutes and a fresh check. Tap Seen or reply with /ack to dismiss.
${i ? "/reminders off" : "/radar on → /reminders on"}`,
		photo: null,
		buttons: []
	};
}
async function lm(e, t, n, r) {
	let i = Number(t.meta.get(sm)), a = Number(t.meta.get(C));
	if (!Number.isFinite(i) || !Number.isFinite(a)) return;
	let o = /* @__PURE__ */ new Map(), s = 0;
	for (let c of await e.store.reminders(n)) {
		if (s >= 3) break;
		let l = JSON.parse(c.json), u = se(l, Math.max(i, a), n);
		if (!u || !l.card || !st(l, t.meta)) continue;
		let d = (l.game ?? l.card.game) === "one-piece" ? "one-piece/" : "";
		o.has(d) || o.set(d, Promise.all([r(d + "cards"), r(d + "live")]));
		let [f, p] = await o.get(d), m = nm(l.card, c.sent_at, n, f, p);
		if (!m || await e.store.superseded(l)) continue;
		let h = {
			...l,
			category: u,
			card: m
		}, { settings: g, marks: _, meta: v } = await e.store.memory();
		if (!st(l, v) || tu(h, g, _, n, !0, !0).send !== "now") continue;
		let y = es(h, {
			...g,
			images: !1
		}, { marks: _ });
		y.text = (g.language === "he" ? "🔔 תזכורת מלאי\n" : "🔔 Stock reminder\n") + y.text, await e.store.claimReminder(c.id, i, e.chat) && (await Z(e, y, c.message_id), s++);
	}
}
// telegram/mail.ts
var um = (e) => {
	let t = [...e.replace(/[\p{C}\p{Z}\s]+/gu, " ").trim()];
	return t.length > 200 ? `${t.slice(0, 199).join("")}…` : t.join("");
};
function dm(e) {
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
var fm = (e) => new URL(e).hostname.replace(/^www\./, "");
function pm(e, t) {
	let n = t.filter((t) => {
		let n = P(t.url);
		return n && /^\/(?:[a-z]{2}(?:[-_][a-z]{2})?\/?)?$/i.test(new URL(n).pathname) && (e === fm(n) || e.endsWith(`.${fm(n)}`));
	});
	return n.length === 1 ? n[0] : null;
}
var mm = (e) => /@([a-z0-9.-]+\.[a-z0-9-]{2,})>?\s*$/i.exec(e)?.[1]?.toLowerCase() ?? null, hm = (e) => e.normalize("NFKD").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
function gm(e, t) {
	for (let n of [e.from, e.reply ?? ""]) {
		let e = mm(n), r = e && pm(e, t);
		if (r) return r;
	}
	let n = hm(e.from.replace(/<[^<>]*>\s*$/, "")), r = n ? t.filter((e) => hm(e.name) === n) : [];
	return r.length === 1 ? r[0] : null;
}
var _m = (e) => um(mm(e.from) ?? "?");
function eh(e, t, n) {
	let r = n.filter((e) => e.supplier?.id === t.id && (g(e) || _(e)) && P(e.url)).toSorted(m), i = hm(e.subject), a = r.filter((e) => e.product.code && i.includes(hm(e.product.code))), o = /\bcase\b|carton/i.test(e.subject) ? "booster_case" : "booster_box";
	return a.find((e) => e.product.unit === o) ?? a[0] ?? (r.length === 1 ? r[0] : null);
}
var th = /in stock|re-?stock|available|now live|pre-?orders?\b|disponib|de retour|pr[ée]commande|preordin|prenota|verfügbar|auf lager|vorbestell|i lager|dostępn|op voorraad|på lager|skladem|naskladn|入荷|予約/i;
function nh(e, t, n, r) {
	let i = new T(n, t.rates), o = (e) => `<code>${w(um(e))}</code>`;
	if (e.id.startsWith("test-")) return {
		text: V(i, [[
			`📬 ${I(i.t("mail.test"))}`,
			o(e.subject),
			`🕐 ${i.moment(e.at)}`
		]]),
		photo: null,
		buttons: []
	};
	let s = gm(e, t.suppliers);
	if (!s || !a(s) || r.has(s.id)) return null;
	let c = eh(e, s, t.cards), [l, u] = [P(c?.url), P(s.url)], d = l ?? u;
	return {
		text: V(i, [
			[`📬 ${I(i.t(th.test(e.subject) ? "mail.stock" : "mail.news", { name: R(i, s.name) }))}`, um(e.subject) && o(e.subject)],
			c ? sa(i, c) : [],
			[
				`🛡 ${s.credibility}/100`,
				B(i, s),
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
			url: N.shop(s.id)
		}]]
	};
}
// telegram/check.ts
var rh = {
	title: ["🔎 Shop check", "🔎 בדיקת חנות"],
	result: ["🔎 The check of the shop you asked about", "🔎 תוצאת הבדיקה של החנות ששאלת עליה"],
	ask: ["Send me the address of a shop, for example /check example.com, and I will say what is known about it and whether to pay there.", "אפשר לשלוח לי כתובת של חנות, למשל ‎/check example.com, ואגיד מה ידוע עליה ואם כדאי לשלם שם."],
	"advice.ok": ["👍 Fine to pay there, by credit card or PayPal", "👍 אפשר לשלם שם, בכרטיס אשראי או ב-PayPal"],
	"advice.careful": ["✋ Only with care", "✋ רק בזהירות"],
	"advice.no": ["⛔ Do not pay there", "⛔ לא לשלם שם"],
	"advice.unknown": ["❔ Not enough is known. Do not pay in advance", "❔ אין מספיק מידע. לא לשלם מראש"],
	low_score: ["The score is low.", "הציון נמוך."],
	middling_score: ["The score is below 70: a small order at most.", "הציון מתחת ל-70: לכל היותר הזמנה קטנה."],
	few_reviews: ["The score rests on few reviews: a small order at most.", "הציון נשען על מעט ביקורות: לכל היותר הזמנה קטנה."],
	orders_unknown: ["We found nothing on how it handles online orders: a small first order at most.", "לא מצאנו מידע על הזמנות אונליין אצלה: לכל היותר הזמנה ראשונה קטנה."],
	no_protection: ["No payment with buyer protection is known there. Money that was sent is hard to get back.", "לא ידוע שם על תשלום עם הגנת קונה. קשה לקבל בחזרה כסף שהועבר."],
	payment_unknown: ["Its payment methods were not confirmed. Pay only if a credit card or PayPal is offered.", "אמצעי התשלום לא אומתו. לשלם רק אם יש כרטיס אשראי או PayPal."],
	preorders: ["Buyers report trouble with pre-orders: better to buy only what is in stock.", "קונים מדווחים על בעיות בהזמנות מוקדמות: עדיף לקנות רק מה שבמלאי."],
	card: ["Pay by credit card or PayPal, not by transfer.", "לשלם בכרטיס אשראי או ב-PayPal, לא בהעברה."],
	warnings: ["Warning signs", "סימני אזהרה"],
	none: ["We found no warning signs in what we read.", "לא מצאנו סימני אזהרה במה שקראנו."],
	source: ["source", "מקור"],
	address: ["The address we know: {site}. Another one is not this shop.", "הכתובת שאנחנו מכירים: {site}. כתובת אחרת היא לא החנות הזאת."],
	evidence: ["The score rests on evidence and is no guarantee. Evidence from {when}.", "הציון מבוסס על ראיות ואינו הבטחה. הראיות מ-{when}."],
	new: ["We do not know this shop yet, so it has no score.", "אנחנו עוד לא מכירים את החנות הזאת, ולכן אין לה ציון."],
	"site.soon": ["The website itself is being checked now. The first result should come here within about 15 minutes.", "האתר עצמו נבדק עכשיו. תוצאה ראשונה אמורה להגיע לכאן בתוך כרבע שעה."],
	research: ["The shop is first in line for the research, which runs every 6 hours. You will hear from me when it has a score.", "החנות בראש התור למחקר, שרץ כל 6 שעות. אעדכן אותך כשיהיה לה ציון."],
	site: ["The website", "האתר עצמו"],
	"site.clean": ["This says nothing of the shop behind it. Until there is a score, do not pay in advance.", "זה לא אומר דבר על החנות שמאחוריו. עד שיש ציון, לא לשלם מראש."],
	left: ["You decided to leave this shop out.", "החלטת להשאיר את החנות הזאת בחוץ."],
	"left.friend": ["This shop was left out of the bot on purpose.", "החנות הזאת הושארה בכוונה מחוץ לבוט."],
	official: ["This is an address of Bandai, the maker of the cards, and not of a shop that we score.", "זו כתובת של Bandai, היצרנית של הקלפים, ולא של חנות שאנחנו נותנים לה ציון."],
	market: ["This is a marketplace or a social network. What counts there is the seller and not the site, and I cannot score a seller from a link.", "זה אתר מסחר או רשת חברתית. מה שקובע שם הוא המוכר ולא האתר, ואי אפשר לתת ציון למוכר לפי קישור."],
	"market.pay": ["Pay only inside the site's own checkout, never by a transfer or in a private chat. You can also paste the seller's post here.", "לשלם רק בקופה של האתר עצמו, אף פעם לא בהעברה או בשיחה פרטית. אפשר גם להדביק לכאן את הפוסט של המוכר."],
	short: ["A short link hides where it leads, so I did not open it. Do not log in or pay there. Send the shop's own address.", "קישור מקוצר מסתיר לאן הוא מוביל, ולכן לא פתחתי אותו. לא להתחבר ולא לשלם שם. אפשר לשלוח את הכתובת של החנות עצמה."],
	bad: ["I did not find the address of a shop here.", "לא מצאתי כאן כתובת של חנות."],
	many: ["You already have {n} shops waiting for a check. I will take this one when some are done.", "כבר יש לך {n} חנויות שמחכות לבדיקה. אפשר לשלוח את זאת שוב כשחלק מהן יסתיימו."],
	nodata: ["The shops' data is not available at the moment. Until it is, do not pay there. It is worth trying again in a few minutes.", "נתוני החנויות לא זמינים כרגע. עד שיחזרו, לא לשלם שם. כדאי לנסות שוב בעוד כמה דקות."],
	over: ["A month has passed, and there is still not enough evidence for a score. Do not pay there in advance.", "עבר חודש, ועדיין אין מספיק ראיות לציון. לא לשלם שם מראש."],
	"button.shop": ["🏪 The shop in the bot", "🏪 החנות בבוט"]
}, Q = ({ language: e }, t, n = {}) => rh[t][+(e === "he")].replace(/\{(\w+)\}/g, (e, t) => String(n[t] ?? "")), ih = /^(?=.{4,100}$)(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+(?:[a-z]{2,}|xn--[a-z0-9-]+)$/;
function ah(e) {
	let t = /^https?:\/\//i.test(e) ? e : `https://${e}`;
	if (!URL.canParse(t)) return null;
	let { hostname: n, pathname: r } = new URL(t), i = n.replace(/^www\./, "").replace(/\.$/, "");
	return ih.test(i) ? {
		host: i,
		path: r.replace(/\/+$/, "")
	} : null;
}
var oh = /https?:\/\/[^\s<>"]+/gi;
function sh(e, t, n = !1) {
	let r = e.trim(), [i] = [...r.match(oh) ?? [], ...t];
	if (i) return {
		found: ah(i.replace(/[).,;!?'\]]+$/, "")),
		alone: r.replace(oh, "").trim() === ""
	};
	let a = n ? r.split(/\s+/)[0] ?? "" : r, o = /^[^\s@]+\.[^\s@]{2,}$/u.test(a) ? ah(a) : null;
	return {
		found: o,
		alone: o !== null
	};
}
var ch = /* @__PURE__ */ new Set([
	"ac",
	"co",
	"com",
	"gov",
	"net",
	"or",
	"org"
]), lh = /* @__PURE__ */ new Set([
	"myshopify.com",
	"wixsite.com",
	"square.site",
	"blogspot.com",
	"weebly.com",
	"tcgplayerpro.com",
	"bigcartel.com",
	"wordpress.com",
	"github.io",
	"thebase.in",
	"base.shop",
	"stores.jp",
	"booth.pm",
	"sumupstore.com",
	"webnode.page",
	"company.site",
	"carrd.co"
]), uh = (e, t) => t.split(" ").map((t) => `${e}.${t}`), dh = /* @__PURE__ */ new Set([
	...uh("ebay", "com co.uk de fr it es ca com.au ie nl at ch be pl com.hk com.sg com.my ph"),
	...uh("amazon", "com co.uk de fr it es ca co.jp nl se pl com.au sg com.be"),
	...uh("carousell", "com sg com.my com.hk ph"),
	...uh("shopee", "sg com.my ph tw co.th co.id vn"),
	...uh("lazada", "sg com.my com.ph co.th co.id vn"),
	...uh("mercari", "com jp"),
	...uh("vinted", "com fr de it es nl pl co.uk"),
	...uh("allegro", "pl cz"),
	"etsy.com",
	"aliexpress.com",
	"alibaba.com",
	"temu.com",
	"walmart.com",
	"cardmarket.com",
	"tcgplayer.com",
	"whatnot.com",
	"rakuten.co.jp",
	"yad2.co.il",
	"facebook.com",
	"fb.com",
	"instagram.com",
	"tiktok.com",
	"x.com",
	"twitter.com",
	"reddit.com",
	"discord.com",
	"discord.gg",
	"whatsapp.com",
	"wa.me",
	"t.me",
	"telegram.me",
	"youtube.com",
	"youtu.be",
	"linktr.ee",
	"google.com"
]), fh = /* @__PURE__ */ new Set([
	"bit.ly",
	"tinyurl.com",
	"t.ly",
	"cutt.ly",
	"is.gd",
	"rb.gy",
	"t.co",
	"goo.gl",
	"ow.ly",
	"buff.ly",
	"s.id",
	"shorturl.at",
	"lnkd.in",
	"fb.me",
	"amzn.to",
	"ebay.us"
]), ph = /* @__PURE__ */ new Set([
	"naruto-cardgame.com",
	"onepiece-cardgame.com",
	"bandai.com",
	"bandai.co.jp",
	"bandai-tcg-plus.com",
	"p-bandai.com",
	"p-bandai.jp"
]);
function mh(e) {
	let t = e.split("."), n = t.length > 2 && t.at(-1).length === 2 && ch.has(t.at(-2)) ? 3 : 2, r = t.slice(-n).join(".");
	return lh.has(r) ? e : r;
}
function hh(e, { host: t, path: n }) {
	let r = mh(t), i = `${t}${n}`.toLowerCase(), a = e.shops.find((e) => e.site.includes("/") && `${i}/`.startsWith(`${e.site.toLowerCase()}/`));
	if (a) return {
		kind: "shop",
		shop: a
	};
	if (fh.has(r)) return { kind: "short" };
	if (ph.has(r)) return { kind: "official" };
	if (dh.has(r)) return { kind: "market" };
	let o = e.left_out.find((e) => mh(e.host) === r);
	if (o) return {
		kind: "left",
		left: o
	};
	let s = e.shops.filter((e) => !e.site.includes("/") && mh(e.site) === r), c = s.find((e) => e.site === t) ?? s[0];
	return c ? {
		kind: "shop",
		shop: c
	} : {
		kind: "new",
		asked: e.asked.find((e) => mh(e.host) === r) ?? null
	};
}
var gh = (e) => e.kind === "new" || e.kind === "shop" && e.shop.advice === "unknown", _h = (e) => [{
	text: e.t("button.menu"),
	callback_data: "m"
}], eg = (e, t) => ({
	text: e,
	photo: null,
	buttons: t
}), tg = (e, t) => e.keep(`<code>${w(t)}</code>`), ng = (e, t, { text: n, text_he: r, url: i }) => `${w(e.he ? r : n)}${P(i) ? ` <a href="${w(i)}">${Q(t, "source")}</a>` : ""}`;
function rg(e, t, n, r, i) {
	let a = [...n.advice === "no" && n.score !== null && n.score < 60 ? ["low_score"] : [], ...n.because].filter((e) => Object.hasOwn(rh, e)), o = n.advice === "careful" && !n.because.some((e) => e === "no_protection" || e === "payment_unknown");
	return eg(V(e, [
		[r],
		[`🏪 ${I(R(e, n.name))}${n.country ? ` · ${e.country(n.country)}` : ""}`, L([n.score === null ? e.t("credibility.none") : `🛡 ${ts(n.score)} ${e.keep(`${n.score}/100`)}`, n.rating !== null && n.reviews ? e.t("reviews", {
			rating: e.number(n.rating, 1),
			n: e.number(n.reviews)
		}) : null])],
		[
			I(Q(t, `advice.${n.advice}`)),
			...a.map((e) => `• ${Q(t, e)}`),
			...o ? [`• ${Q(t, "card")}`] : []
		],
		n.warnings.length ? [I(Q(t, "warnings")), ...n.warnings.map((n) => `⚠️ ${ng(e, t, n)}`)] : n.score === null ? [] : [Q(t, "none")],
		i,
		[`🔗 ${Q(t, "address", { site: tg(e, n.site) })}`, n.score !== null && n.checked_at ? `<i>${Q(t, "evidence", { when: e.day(n.checked_at) })}</i>` : ""].filter(Boolean)
	]), [[{
		text: Q(t, "button.shop"),
		callback_data: `s:${n.id}`
	}, {
		text: e.t("button.reviews"),
		url: N.reviews(n.id)
	}], _h(e)]);
}
var ig = {
	passed: "✅",
	failed: "⚠️",
	unknown: "❔"
};
function ag(e, t, n, r, i, a) {
	let o = r?.checks.some((e) => e.id === "phishing_lists" && e.result === "failed"), s = r?.checked_at ? r.checks : [];
	return eg(V(e, [
		[i, `🔗 ${tg(e, n)}`],
		[I(Q(t, o ? "advice.no" : "advice.unknown")), Q(t, "new")],
		s.length ? [
			I(Q(t, "site")),
			...s.map((n) => `${ig[n.result]} ${ng(e, t, n)}`),
			...o ? [] : [Q(t, "site.clean")]
		] : [],
		a
	]), [_h(e)]);
}
function og(e, t, n, r, i = {}) {
	let a = new T(e), o = I(Q(e, i.title ?? "title")), s = i.over ? [Q(e, "over")] : r === "full" ? [Q(e, "many", { n: 10 })] : r === "waiting" ? [Q(e, "research")] : [];
	switch (n.kind) {
		case "shop": return rg(a, e, n.shop, o, s);
		case "new": return ag(a, e, t.host, n.asked, o, r === "waiting" && !n.asked?.checked_at ? [Q(e, "site.soon"), ...s] : s);
		case "left": return eg(V(a, [
			[o, `🏪 ${I(R(a, n.left.name))}`],
			[I(Q(e, "advice.no")), Q(e, i.friend ? "left.friend" : "left")],
			[`⚠️ ${ng(a, e, n.left)}`]
		]), [_h(a)]);
		case "market": return eg(V(a, [
			[o],
			[Q(e, "market")],
			[Q(e, "market.pay")]
		]), [_h(a)]);
		default: return eg(V(a, [[o], [Q(e, n.kind)]]), [_h(a)]);
	}
}
var sg = (e, t) => eg(V(new T(e), [[I(Q(e, "title"))], [Q(e, t)]]), [_h(new T(e))]), cg = 6e4, lg = 1440 * cg, ug = 30 * lg;
async function dg(e, t, n, r, i, a, o) {
	if (!i) return sg(n, "bad");
	if (!r) return sg(n, "nodata");
	let s = hh(r, i), c = "no";
	if (gh(s)) {
		let n = s.kind === "new" && s.asked?.checked_at, r = s.kind === "shop" ? s.shop.site : i.host;
		ih.test(r) && (c = await e.ask({
			host: r,
			chat: t,
			at: o,
			state: n ? "checked" : "new"
		}, 10) ? "waiting" : "full");
	}
	return og(n, i, s, c, { friend: a });
}
var fg = (e, t) => [...new Set(e.filter((e) => e.state === "new" && t - e.at < lg).map((e) => e.host))].slice(0, 10), pg = (e, t, n) => e.length > 0 && n - t >= (e.some((e) => e.state !== "checked" && n - e.at < lg) ? 3 : 30) * cg;
async function mg(t, n, r, i, a) {
	for (let o of n) {
		let n = i.get(o.chat);
		if (!n) continue;
		let s = {
			host: o.host,
			path: ""
		}, c = hh(r, s), l = (e, t = !1) => Z(n.to, og(n.settings, s, c, e, {
			title: "result",
			friend: n.friend,
			over: t
		}));
		try {
			gh(c) ? a - o.at >= ug ? (await l("no", !0), await t.forgetAsk(o)) : o.state !== "checked" && (c.kind === "new" && c.asked?.checked_at ? (await l("waiting"), await t.moveAsk(o, "checked")) : r.asked.some((e) => mh(e.host) === mh(o.host)) && await t.moveAsk(o, c.kind === "new" ? "listed" : "checked")) : (await l("no"), await t.forgetAsk(o));
		} catch (n) {
			n instanceof e && n.code === 403 && await t.forgetAsk(o), console.error(n instanceof Error ? n.message : "error");
		}
	}
}
// telegram/examples.ts
var hg = {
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
function gg(e = /* @__PURE__ */ new Date()) {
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
		supplier: hg,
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
var _g = (e) => ({
	minor: e,
	currency: "USD"
}), e_ = {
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
			before: _g(13900),
			after: _g(10900)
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
		supplier: hg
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
		supplier: hg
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
			...hg,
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
}, t_ = /* @__PURE__ */ new Set([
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
function n_(e, t = /* @__PURE__ */ new Date()) {
	let n = gg(t), r = e_[e]?.(n);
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
		card: t_.has(e) ? null : {
			...n,
			...r?.card
		}
	};
}
var r_ = (e = /* @__PURE__ */ new Date()) => [
	"price_drop",
	"new_supplier",
	"shipping_update",
	"sealed_case"
].map((t) => n_(t, e)), i_ = "('new', 'later', 'retry', 'sending')", a_ = (e) => !e.tags?.includes("owner-only"), o_ = "status = ?, next_at = ?, message_id = COALESCE(?, message_id), alone = ?, sent_at = CASE WHEN ? THEN ? ELSE sent_at END, attempts = attempts + ?, note = ?", s_ = (e, t) => [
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
function c_(e, t) {
	var n, r;
	let i = new Map(e.map((e) => [e.key, e.value])), a = (e) => new Set(t.filter((t) => t.kind === e).map((e) => e.id)), o = i.get("settings");
	return {
		meta: i,
		settings: (n = o ? JSON.parse(o) : null, r = {
			...ul,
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
var l_ = class {
	db;
	constructor(e) {
		this.db = e;
	}
	async memory() {
		let [e, t] = await this.db.batch([this.db.prepare("SELECT key, value FROM meta"), this.db.prepare("SELECT kind, id FROM marks")]);
		return c_(e.results, t.results);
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
		})), a = new Set(e.filter(a_).map((e) => e.id));
		for (let e = 0; e < i.length; e += 100) {
			let n = i.slice(e, e + 100);
			await this.db.batch([this.db.prepare("INSERT OR IGNORE INTO events (id, key, at, category, json, status)\n            SELECT value->>'id', value->>'key', value->>'at', value->>'category', value->>'json', CASE WHEN value->>'at' < ? THEN 'old' ELSE 'new' END FROM json_each(?)").bind(t, JSON.stringify(n)), this.db.prepare("INSERT OR IGNORE INTO inbox (chat, id, status)\n            SELECT f.chat, e.id, 'new' FROM json_each(?) AS n JOIN events AS e ON e.id = n.value JOIN friends AS f WHERE e.status <> 'old' AND e.at >= f.since AND f.blocked = 0").bind(JSON.stringify(n.map((e) => e.id).filter((e) => a.has(e))))]);
		}
	}
	async take(e, t) {
		let { results: n } = await this.db.prepare(`UPDATE events SET status = 'sending', next_at = ?, note = status WHERE id IN (SELECT id FROM events WHERE status IN ${i_} AND next_at <= ? ORDER BY at LIMIT ?) RETURNING id, key, json, note AS status, attempts`).bind(e + 6e5, e, t).all();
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
		return await this.db.prepare(`SELECT 1 AS yes FROM events WHERE status IN ${i_} AND next_at <= ? LIMIT 1`).bind(e).first() !== null;
	}
	async settle(e, t) {
		e.length && await this.db.batch(e.map((e) => this.update(e, t)));
	}
	update = (e, t) => this.db.prepare(`UPDATE events SET ${o_} WHERE id = ?`).bind(...s_(e, t));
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
		let t = await this.db.prepare(`SELECT SUM(status = 'sent' AND sent_at > ?1) AS sent, SUM(status IN ${i_}) AS waiting, SUM(status = 'dead' AND at > ?2) AS failed FROM events`).bind(e - 864e5, (/* @__PURE__ */ new Date(e - 864e5)).toISOString()).first();
		return {
			sent: t?.sent ?? 0,
			waiting: t?.waiting ?? 0,
			failed: t?.failed ?? 0
		};
	}
	async ask({ host: e, chat: t, at: n, state: r }, i) {
		let [, a] = await this.db.batch([this.db.prepare("INSERT OR IGNORE INTO asks SELECT ?1, ?2, ?3, ?4 WHERE (SELECT COUNT(*) FROM asks WHERE chat = ?2) < ?5").bind(e, t, n, r, i), this.db.prepare("SELECT 1 FROM asks WHERE host = ? AND chat = ?").bind(e, t)]);
		return a.results.length > 0;
	}
	asks = async () => (await this.db.prepare("SELECT host, chat, at, state FROM asks ORDER BY at").all()).results;
	moveAsk = ({ host: e, chat: t }, n) => this.db.prepare("UPDATE asks SET state = ? WHERE host = ? AND chat = ?").bind(n, e, t).run();
	forgetAsk = ({ host: e, chat: t }) => this.db.prepare("DELETE FROM asks WHERE host = ? AND chat = ?").bind(e, t).run();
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
				store: new u_(this.db, e),
				memory: c_(o(t.results), o(n.results))
			};
		});
	}
	friend = async (e) => (await this.friends()).find((t) => t.chat === e) ?? null;
	async waiting(e) {
		return new Set((await this.db.prepare(`SELECT DISTINCT chat FROM inbox WHERE status IN ${i_} AND next_at <= ?`).bind(e).all()).results.map((e) => e.chat));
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
		"inbox",
		"asks"
	].map((t) => this.db.prepare(`DELETE FROM ${t} WHERE chat = ?`).bind(e)));
	block = (e) => this.db.batch([this.db.prepare("UPDATE friends SET blocked = 1 WHERE chat = ?").bind(e), this.db.prepare(`UPDATE inbox SET status = 'skipped', note = 'blocked' WHERE chat = ? AND status IN ${i_}`).bind(e)]);
	unblock = (e) => this.db.prepare("UPDATE friends SET blocked = 0 WHERE chat = ?").bind(e).run();
}, u_ = class extends l_ {
	chat;
	constructor(e, t) {
		super(e), this.chat = t;
	}
	async memory() {
		let [e, t] = await this.db.batch([this.db.prepare("SELECT key, value FROM friend_meta WHERE chat = ?").bind(this.chat), this.db.prepare("SELECT kind, id FROM friend_marks WHERE chat = ?").bind(this.chat)]);
		return c_(e.results, t.results);
	}
	put = (e, t) => this.db.prepare("INSERT INTO friend_meta VALUES (?, ?, ?) ON CONFLICT (chat, key) DO UPDATE SET value = excluded.value").bind(this.chat, e, t).run();
	drop = (e) => this.db.prepare("DELETE FROM friend_meta WHERE chat = ? AND key = ?").bind(this.chat, e).run();
	async toggle(e, t, n) {
		return !(await this.db.prepare("DELETE FROM friend_marks WHERE chat = ? AND kind = ? AND id = ?").bind(this.chat, e, t).run()).meta.changes && (await this.db.prepare("INSERT OR IGNORE INTO friend_marks VALUES (?, ?, ?, ?)").bind(this.chat, e, t, n).run(), !0);
	}
	async take(e, t) {
		let { results: n } = await this.db.prepare(`UPDATE inbox SET status = 'sending', next_at = ?1, note = status WHERE chat = ?2 AND id IN (
          SELECT i.id FROM inbox AS i JOIN events AS e ON e.id = i.id WHERE i.chat = ?2 AND i.status IN ${i_} AND i.next_at <= ?3 ORDER BY e.at LIMIT ?4)
        RETURNING id, (SELECT key FROM events WHERE events.id = inbox.id) AS key, (SELECT json FROM events WHERE events.id = inbox.id) AS json, note AS status, attempts`).bind(e + 6e5, this.chat, e, t).all();
		return n;
	}
	since = async (e) => (await super.since(e)).filter(a_);
	async due(e) {
		return await this.db.prepare(`SELECT 1 AS yes FROM inbox WHERE chat = ? AND status IN ${i_} AND next_at <= ? LIMIT 1`).bind(this.chat, e).first() !== null;
	}
	update = (e, t) => this.db.prepare(`UPDATE inbox SET ${o_} WHERE id = ? AND chat = ?`).bind(...s_(e, t), this.chat);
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
		let t = await this.db.prepare(`SELECT SUM(i.status = 'sent' AND i.sent_at > ?1) AS sent, SUM(i.status IN ${i_}) AS waiting, SUM(i.status = 'dead' AND e.at > ?2) AS failed FROM inbox AS i JOIN events AS e ON e.id = i.id WHERE i.chat = ?3`).bind(e - 864e5, (/* @__PURE__ */ new Date(e - 864e5)).toISOString(), this.chat).first();
		return {
			sent: t?.sent ?? 0,
			waiting: t?.waiting ?? 0,
			failed: t?.failed ?? 0
		};
	}
}, d_ = 6e4, f_ = 30 * d_, p_ = (e, t) => e === "no key" ? t ? "אין לבוט מפתח של GitHub, ולכן אי אפשר להפעיל מכאן מחדש." : "The bot has no key for GitHub, so it cannot be started again from here." : e >= 200 && e < 300 ? t ? "ביקשתי מ-GitHub להפעיל מחדש." : "I asked GitHub to start it again." : e === 401 || e === 403 ? t ? `GitHub דחה את הבקשה להפעיל מחדש (${e}). ייתכן שהמפתח פג, ואז צריך מפתח חדש ב-Cloudflare בשם GITHUB_TOKEN.` : `GitHub refused to start it again (${e}). The key may have ended, and then a new one is needed in Cloudflare as GITHUB_TOKEN.` : t ? `לא הצלחתי להפעיל מחדש (${e ? `GitHub ענה ${e}` : "GitHub לא ענה"}). אנסה שוב.` : `It could not be started again (${e ? `GitHub answered ${e}` : "GitHub did not answer"}). I will try again.`;
async function m_({ store: e }, t, n, r) {
	let i = {
		stopped: n.has("stopped_since"),
		news: []
	}, a = new Date(r).toISOString(), o = t?.worker?.last_ok_at, s = Number(n.get("unread_since") ?? 0);
	if (!o) {
		if (!s) await e.put("unread_since", String(r));
		else if (r - s > f_ && !n.has("unread_told")) {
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
	}) : s && await e.drop("unread_since"), i.stopped = r - Date.parse(o) > (t.stopped_after_minutes ?? 90) * d_, i.stopped !== n.has("stopped_since")) return i.news.push(i.stopped ? {
		at: o,
		set: [["stopped_since", o]],
		title: (e, t, n) => (n ? `הניטור נעצר. הבדיקה המלאה האחרונה הסתיימה ב-${t(o)}. הצעות חדשות לא יגיעו עד שיחזור. ` : `The monitoring stopped. The last whole check ended at ${t(o)}. New offers will not arrive until it is back. `) + p_(e, n)
	} : {
		at: a,
		set: [["back_at", String(r)]],
		drop: ["stopped_since"],
		title: (e, t, n) => n ? "הניטור חזר לפעול. מה שהתפספס נבדק עכשיו." : "The monitoring is back. What was missed is being checked now."
	}), i;
	let c = t.quick_ok_at;
	if (i.stopped || !c) return i;
	let l = n.has("quick_since");
	return l && r - Date.parse(c) <= f_ ? i.news.push({
		at: a,
		drop: ["quick_since"],
		title: (e, t, n) => n ? "הבדיקות הקצרות חזרו לפעול." : "The short checks are back."
	}) : !l && r - Math.max(Date.parse(c), Number(n.get("back_at") ?? 0)) > f_ && i.news.push({
		at: c,
		set: [["quick_since", c]],
		title: (e, t, n) => (n ? `הבדיקות הקצרות נעצרו. האחרונה הסתיימה ב-${t(c)}. הבדיקות המלאות ממשיכות, אבל התראות על מלאי יגיעו מאוחר יותר. ` : `The short checks stopped. The last one ended at ${t(c)}. The whole checks go on, but stock alerts will come later. `) + p_(e, n)
	}), i;
}
async function h_(e, t, { news: n }, r) {
	let i = new T(t);
	for (let { title: a, at: o, set: s = [], drop: c = [] } of n) {
		let n = {
			en: a(r, (e) => i.moment(e), !1),
			he: a(r, (e) => i.moment(e), !0)
		};
		t.categories.includes("health") && await Z(e, es({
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
function g_(e, t, n) {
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
var __ = (e) => Array.from(new Uint8Array(e), (e) => e.toString(16).padStart(2, "0")).join(""), e1 = (e) => new TextEncoder().encode(e), t1 = async (e) => __(await crypto.subtle.digest("SHA-256", e1(e)));
async function n1(e) {
	let t = await crypto.subtle.importKey("raw", e1(e), {
		name: "HMAC",
		hash: "SHA-256"
	}, !1, ["sign"]);
	return __(await crypto.subtle.sign("HMAC", t, e1("tcg-ma webhook")));
}
var r1 = {
	version: 1,
	generated_at: "",
	rates: {},
	cards: [],
	suppliers: [],
	products: [],
	releases: []
};
async function $(e, t) {
	let n = await fetch(`${e.DATA}/${t}.json`, { cf: {
		cacheTtl: 60,
		cacheEverything: !0
	} }).catch(() => null);
	return n?.ok ? await n.json().catch(() => null) : null;
}
async function i1(e, t, n, r, i) {
	let [a, o, s, c] = await Promise.all([
		$(e, "cards"),
		i.health ? $(e, "health") : null,
		i.news ? t.since((/* @__PURE__ */ new Date(r - 864e5)).toISOString()) : [],
		i.health ? t.delivery(r) : {
			sent: 0,
			waiting: 0,
			failed: 0
		}
	]);
	return {
		data: a ?? r1,
		found: a !== null,
		health: o,
		recent: s,
		delivery: c,
		settings: n.settings,
		marks: n.marks,
		now: r,
		friend: t instanceof u_
	};
}
var a1 = /* @__PURE__ */ new Set(["restocks", "daily"]), o1 = /* @__PURE__ */ new Set(["status", "daily"]), s1 = /* @__PURE__ */ new Set([
	"settings",
	"help",
	"status",
	"start",
	"menu"
]), c1 = "https://t.me/tcg_ma_bot", l1 = 864e5;
async function u1(e, t, n) {
	if ((await e.friends()).length >= 10) return {
		text: K(t, "invite.full", { n: 10 }),
		photo: null,
		buttons: []
	};
	let r = __(crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(16)).buffer);
	return await e.invite(await t1(r), n + l1, n), pu(t, `${c1}?start=join_${r}`);
}
var d1 = ({ from: e }) => [e?.first_name, e?.last_name].filter(Boolean).join(" ").replace(/[\p{C}\s]+/gu, " ").trim().slice(0, 40) || "Telegram", f1 = 5;
async function p1(e, t, n, r) {
	let { settings: i, meta: a } = t;
	if (!a.entries().some(([e, t]) => e.startsWith("invite:") && Number(t) > r)) return !1;
	let { id: o } = n.chat;
	if (a.has(`asked:${o}`)) return a.get(`asked:${o}`) !== "";
	let s = d1(n);
	if (!await e.store.knock(o, s, f1)) return !1;
	let c = new T(i).keep(w(s)) + (n.from?.username ? ` (@${w(n.from.username)})` : "");
	return await Z({
		...e,
		chat: Number(a.get("owner"))
	}, {
		text: K(i, "knock.asks", { name: c }),
		photo: null,
		buttons: [[{
			text: K(i, "knock.yes"),
			callback_data: `fr:yes:${o}`,
			style: "primary"
		}, {
			text: K(i, "knock.no"),
			callback_data: `fr:no:${o}`
		}]]
	}), !0;
}
async function m1(e, t, { chat: n, store: r, memory: i }, a) {
	let o = {
		...t,
		chat: n,
		store: r
	};
	await Z(o, {
		text: K(i.settings, "welcome"),
		photo: null,
		buttons: []
	});
	let s = await i1(e, r, i, a, {
		news: !0,
		health: !0
	});
	if (await Z(o, uu(s)), !s.found) return;
	await Z(o, hd(s, a - 864e5));
	let c = cp(i.settings, void 0, a);
	c && await r.put("round", `${c} ${a}`);
}
async function h1(e, t, n, r, i) {
	let { store: a } = e;
	if ((await a.friends()).length >= 10 || !await a.takeInvite(await t1(r), i)) return !1;
	let o = d1(n);
	await a.admit(n.chat.id, o, i);
	let { settings: s, meta: c } = t;
	return await Z({
		...e,
		chat: Number(c.get("owner"))
	}, {
		text: K(s, "friends.joined", { name: new T(s).keep(w(o)) }),
		photo: null,
		buttons: []
	}).catch(() => null), !0;
}
async function g1(t, n, r, i, a, o = !1) {
	if (!i.length) return;
	let s = await r.waiting(a), c, l = !1;
	for (let { chat: u, store: d, memory: f, blocked: p } of i) {
		if (p) continue;
		let { settings: i, marks: m, meta: h } = f, g = l || !o ? null : cp(i, h.get("round"), a), _ = !l && !g && o && ap(i, h.get("digest_day"), a);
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
				c ??= i1(t, r, f, a, {
					news: o,
					health: o
				});
				let e = await c, n = {
					...e,
					recent: e.recent.filter(a_),
					settings: i,
					marks: m,
					friend: !0
				};
				s.has(u) && await np(y, n, Number(h.get(C)), h), _ && await op(y, n), g && n.data.generated_at && await lp(y, n, g, h.get("round"));
			}
			o && await lm(y, f, a, (e) => $(t, e));
		} catch (e) {
			console.error(e instanceof Error ? e.message : "error");
		}
		v && await r.block(u);
	}
}
function _1(e) {
	let t = e.map((e) => Number(e.meta.get(C))).filter(Number.isFinite);
	return t.length ? Math.min(...t) : NaN;
}
async function e0(e, t, n, r, i, a) {
	let o = await i1(e, t, n, a, {
		news: a1.has(r),
		health: o1.has(r)
	});
	return !o.found && !s1.has(r) ? {
		text: K(n.settings, "nodata"),
		photo: null,
		buttons: [[{
			text: new T(n.settings).t("button.menu"),
			callback_data: "m"
		}]]
	} : ff(o, r, i);
}
async function t0(e, t, n, r) {
	let { store: i } = t;
	if (n.chat.type !== "private") return;
	let a = n.chat.id, o = await i.memory(), s = String(a) === o.meta.get("owner"), [, c = "", l = ""] = /^\/([a-z]+)(?:@\w+)?(?:\s+([\w-]+))?/i.exec(n.text ?? "") ?? [], u = (e) => Z({
		...t,
		chat: a
	}, e), d = (e) => ({
		text: K(o.settings, e),
		photo: null,
		buttons: []
	});
	if (!s) {
		let s = JSON.parse(o.meta.get("pair") ?? "null");
		if (c === "start" && l.startsWith("pair_") && s && r < s.until && await t1(l.slice(5)) === s.hash) {
			await i.put("owner", String(a)), await i.drop("pair"), await u(d("paired")), await u(await e0(e, i, o, "menu", 0, r));
			return;
		}
		let f = await i.friend(a);
		if (!f && c === "start" && l.startsWith("join_")) {
			if (!await h1(t, o, n, l.slice(5), r)) return void await u(d(await p1(t, o, n, r) ? "knock.sent" : "invite.bad"));
			f = await i.friend(a);
		}
		if (!f) {
			let e = await p1(t, o, n, r);
			(e || c === "start") && await u(d(e ? "knock.sent" : "private"));
			return;
		}
		if (f.blocked && await i.unblock(a), {store: i, memory: o} = f, c === "start" && l.startsWith("join_")) return void await m1(e, t, f, r);
		if (du.has(c.toLowerCase())) return void await u(d("unknown"));
	}
	if (c === "start" && l.startsWith("join_")) return void await u(d("invite.own"));
	if (c === "start" && l.startsWith("pair_")) return void await u(d("paired"));
	if (c === "start" && l.startsWith("set_")) {
		let e = eu(l.slice(4));
		await u(e ? uf(e) : d("set.bad"));
		return;
	}
	if (c === "start" && l.startsWith("test_")) {
		let t = l.slice(5), n = await i1(e, i, o, r, {});
		if (t === "daily") return void await u(_d({
			...n,
			recent: r_(new Date(r)),
			health: null
		}, !0));
		await u(es(n_(x(t) ? t : b[0], new Date(r)), o.settings, {
			rates: n.data.rates,
			example: !0
		}));
		return;
	}
	let f = c.toLowerCase(), p = await ct(i, o.meta, n.text ?? "", o.settings.language);
	if (p) return void await u(p);
	if (dp(f)) return void await u(await om(f, o.settings, r, (t) => $(e, t)));
	if (f === "reminders") return void await u(await cm(i, o, l.toLowerCase(), r));
	if (f === "ack") {
		let e = n.reply_to_message?.message_id, t = e && await i.acknowledge(e), r = o.settings.language === "he";
		await u({
			text: t ? r ? "התזכורת בוטלה" : "Reminder dismissed" : r ? "השיבו להתראה עם תזכורת פעילה באמצעות /ack" : "Reply to a pending stock alert with /ack",
			photo: null,
			buttons: []
		});
		return;
	}
	if (f === "radar" && l.toLowerCase() === "off" && await i.drop(sm), f === "radar" || c === "start" && l === "radar") {
		await u(await oe(i, o.meta.has(C), l.toLowerCase(), r, o.settings.language));
		return;
	}
	if (f === "invite") return void await u(await u1(i, o.settings, r));
	if (f === "friends") return void await u(mu(o.settings, await i.friends()));
	if (f === "mail") {
		/^[0-9a-f]{64}$/i.test(l) && await i.put("mail_key", l.toLowerCase()), await u(hu(o.settings, {
			ready: o.meta.has("mail_key") || l.length === 64,
			address: new URL("/mail", e.ADDRESS).href,
			last: await i.lastMail(),
			passed: o.meta.get("mail_passed")
		}));
		return;
	}
	let m = (n.entities ?? n.caption_entities ?? []).flatMap((e) => e.url ?? []), h = n.text ?? n.caption ?? "";
	if (f === "check") {
		let t = h.replace(/^\S+\s*/, "");
		if (!t && !m.length) return void await u(sg(o.settings, "ask"));
		await u(await dg(i, a, o.settings, await $(e, "shops"), sh(t, m, !0).found, !s, r));
	} else if (c) await u(await e0(e, i, o, c.toLowerCase(), 0, r) ?? d("unknown"));
	else {
		let t = sh(h, m);
		if ((t.alone || t.found && !nc(h, {
			products: [],
			shops: []
		}).about) && t.found) return void await u(await dg(i, a, o.settings, await $(e, "shops"), t.found, !s, r));
		let n = [h, ...m].join("\n").trim();
		await u(n ? df(await i1(e, i, o, r, {}), n, t.found?.host) : d("post.empty"));
	}
}
var n0 = {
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
async function r0(e, t, n, r) {
	let { store: i } = t, { call: a } = t, o = await i.memory(), { message: s } = n, c = (e) => a("answerCallbackQuery", {
		callback_query_id: n.id,
		...e && { text: e }
	}).catch(() => null), l = s?.chat.type === "private" && String(s.chat.id) === o.meta.get("owner"), u = s?.chat.type === "private" && !l ? await i.friend(s.chat.id) : null;
	if (!s || !(l || u)) return void await c(K(o.settings, "private"));
	u && ({store: i, memory: o} = u);
	let d = {
		...t,
		chat: s.chat.id
	}, [f = "", p = "", m, h] = (n.data ?? "").split(":"), g = (e) => Promise.all([c(), e && (s.photo ? Z(d, e, s.message_id) : tp(d, s.message_id, e))]), _ = () => i1(e, i, o, r, {});
	if (f === "ack" && n.from.id === s.chat.id) {
		let e = await i.acknowledge(s.message_id), t = o.settings.language === "he";
		await c(e ? t ? "התזכורת בוטלה" : "Reminder dismissed" : t ? "אין תזכורת פעילה" : "No pending reminder");
		return;
	}
	if (f === "fr") {
		if (!l) return void await c();
		if (p === "new") return void await Promise.all([c(), Z(d, await u1(i, o.settings, r))]);
		if (p === "yes" || p === "no") {
			let n = Number(m), { settings: a } = o, l = async (e, t = "") => Promise.all([c(), tp(d, s.message_id, {
				text: K(a, e, {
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
			f && await m1(e, t, f, r);
			return;
		}
		p === "del" && await i.dismiss(Number(m));
		let n = mu(o.settings, await i.friends(), p === "ask" ? Number(m) : void 0);
		await (p === "del" ? Promise.all([c(K(o.settings, "friends.removed")), tp(d, s.message_id, n)]) : g(n));
		return;
	}
	let v = n0[f];
	if (v) {
		let e = p;
		if (f === "sv" && (e = o.marks.saved.values().find((e) => F(e) === p) ?? (await _()).data.cards.find((e) => F(e.id) === p)?.id), !e) return void await c(K(o.settings, "gone"));
		let t = await i.toggle(v.kind, e, r), l = new T(o.settings).t(t ? v.on : v.off), u = (s.reply_markup?.inline_keyboard ?? []).map((e) => e.map((e) => e.callback_data === n.data ? {
			...e,
			text: l
		} : e));
		await Promise.all([c(K(o.settings, v.said[+!t])), a("editMessageReplyMarkup", {
			chat_id: s.chat.id,
			message_id: s.message_id,
			reply_markup: { inline_keyboard: u }
		})]);
		return;
	}
	let y = async (e) => (await i.put("settings", JSON.stringify(e)), {
		...i0(o, r),
		settings: e,
		friend: u !== null
	});
	switch (f) {
		case "m":
			await g(uu(await _()));
			return;
		case "l":
			await g(await e0(e, i, o, p, Number(m) || 0, r));
			return;
		case "c":
			await g(od(await _(), p, m, h));
			return;
		case "p":
			await g(sd(await _(), p));
			return;
		case "s":
			await g(ld(await _(), p, m, h));
			return;
		case "ck":
			await Promise.all([c(), Z(d, await dg(i, d.chat, o.settings, await $(e, "shops"), sh(p, [], !0).found, !l, r))]);
			return;
		case "sc":
			await g(lf(i0(o, r)));
			return;
		case "st": {
			let e = of(o.settings, p, m);
			await (e ? y(e).then((e) => g(p === "category" ? lf(e) : cf(e))) : c());
			return;
		}
		case "ap": {
			let e = eu(p);
			if (!e) return void await c(K(o.settings, "set.bad"));
			let t = await y(e);
			await Promise.all([c(K(e, "set.applied")), tp(d, s.message_id, cf(t))]);
			return;
		}
		default: await c();
	}
}
var i0 = (e, t) => ({
	data: r1,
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
}), a0 = (e, t) => t.map((t) => ({
	command: t,
	description: K({ language: e }, t)
}));
async function o0(e, t, n, r, i) {
	let a = a0("he", lu), o = r.get("owner"), s = await t1([
		n,
		await t1(t),
		JSON.stringify(a),
		o,
		N.app(ul, "cases")
	].join());
	if (r.get("registered") !== s) {
		if (await e("setMyCommands", { commands: a0("he", fu) }), await e("setMyCommands", {
			commands: a0("en", fu),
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
				commands: a0("en", lu),
				language_code: "en",
				scope: t
			});
		}
		await e("setWebhook", {
			url: n,
			secret_token: await n1(t),
			allowed_updates: ["message", "callback_query"],
			max_connections: 5
		}), await e("setChatMenuButton", { menu_button: {
			type: "web_app",
			text: "TCG MA",
			web_app: { url: N.app(ul, "cases") }
		} }), await i.put("registered", s);
	}
}
var s0 = 1e6, c0 = 3e5;
async function l0(e, t, n) {
	let r = {
		name: "HMAC",
		hash: "SHA-256"
	}, i = await crypto.subtle.importKey("raw", e1(e), r, !1, ["sign"]), a = await crypto.subtle.importKey("raw", await crypto.subtle.sign("HMAC", i, e1("tcg-ma event")), r, !1, ["verify"]);
	return /^[0-9a-f]{64}$/.test(n) ? crypto.subtle.verify("HMAC", a, Uint8Array.from(n.match(/../g), (e) => parseInt(e, 16)), e1(t)) : !1;
}
async function u0(e, t, n, r, i) {
	if (Number(r.headers.get("content-length") ?? 0) > s0) return 413;
	let a = await r.text();
	if (!await l0(n, a, r.headers.get("x-signature") ?? "")) return 403;
	let { sent_at: o, events: s, radar: c } = JSON.parse(a);
	if (!(Math.abs(i - Date.parse(o)) < c0)) return 403;
	let { store: l } = t, u = await l.memory(), d = Number(u.meta.get("owner")), f = u.meta.get("from");
	if (!d || !f) return 503;
	let p = f > up(i) ? f : up(i);
	await l.add(s, p);
	let m = await l.friends(), h = _1([u, ...m.map((e) => e.memory)]);
	return Number.isFinite(h) && c.length && (await l.cancelOldRadar(c), await l.add(ce(c, h, i), up(i))), await l.due(i) && await np(g_({
		...t,
		chat: d
	}, u.meta, i), await i1(e, l, u, i, {}), Number(u.meta.get(C)), u.meta), await g1(e, t.call, l, m, i), 200;
}
var d0 = 18e5, f0 = 18e4;
async function p0(e, t, n, r, i, a, o = []) {
	let s = fg(o, a), [c, l, u, d] = i ? [
		"monitor.yml",
		"started_at",
		d0,
		{ inputs: { planned: "true" } }
	] : [
		"quick.yml",
		"quick_at",
		f0,
		s.length ? { inputs: { asked: s.join(" ") } } : {}
	], f = e.GITHUB_TOKEN?.trim();
	if (!f) return "no key";
	let p = `${l}_answer`, m = r.get(p);
	if (a - Number(r.get(l) ?? 0) < u) return Number(m ?? 204);
	await t.store.put(l, String(a));
	let h = await fetch(`https://api.github.com/repos/Almogma/NT/actions/workflows/${c}/dispatches`, {
		method: "POST",
		headers: {
			authorization: `Bearer ${f}`,
			accept: "application/vnd.github+json",
			"user-agent": "tcg-ma-bot",
			"content-type": "application/json"
		},
		body: JSON.stringify({
			ref: "claude/project-thread-d43y0l",
			...d
		}),
		signal: AbortSignal.timeout(1e4)
	}).catch(() => null), g = h?.status ?? 0;
	return m !== String(g) && await t.store.put(p, String(g)), h?.ok ? (r.has("key_refused") && await t.store.drop("key_refused"), g) : (console.error(`GitHub did not start ${c}: ${g}`), i || ![401, 403].includes(g) || r.has("key_refused") || (await t.call("sendMessage", {
		chat_id: t.chat,
		text: K(n, "key.refused")
	}), await t.store.put("key_refused", String(a))), g);
}
async function m0(e, t, n = "") {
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
async function h0(e, t, n, r) {
	let i = new l_(e.DB), a = await i.memory();
	await o0(r, e.TELEGRAM_BOT_TOKEN, t, a.meta, i);
	let o = await m0(e, a.meta.get("outbox_tag"));
	if (o) {
		let { events: e } = await o.json(), t = a.meta.get("from") ?? new Date(n).toISOString();
		await i.add(e, t > up(n) ? t : up(n)), a.meta.has("from") || await i.put("from", t), await i.put("outbox_tag", o.headers.get("etag") ?? "");
	}
	let s = Number(a.meta.get("owner"));
	if (!s) return;
	let c = g_({
		call: r,
		chat: s,
		store: i
	}, a.meta, n), l = await i.friends(), u = Number(a.meta.get(C)), d = _1([a, ...l.map((e) => e.memory)]);
	if (Number.isFinite(d)) try {
		let t = await m0(e, a.meta.get("radar_tag"), "one-piece/");
		if (t) {
			let { events: e } = await t.json();
			await i.cancelOldRadar(e), await i.add(ce(e, d, n), up(n)), await i.put("radar_tag", t.headers.get("etag") ?? "");
		}
	} catch {
		console.error("One Piece stock radar unavailable");
	}
	let f = ap(a.settings, a.meta.get("digest_day"), n), p = cp(a.settings, a.meta.get("round"), n), m = f || p || await i.due(n) ? await i1(e, i, a, n, {
		news: f || p !== null,
		health: !0
	}) : {
		...i0(a, n),
		health: await $(e, "health")
	}, h = [], g = await i.asks().catch((e) => (h.push(e), []));
	for (let t of [
		async () => {
			let t = await m_(c, m.health, a.meta, n);
			await h_(c, a.settings, t, await p0(e, c, a.settings, a.meta, t.stopped, n, g));
		},
		() => np(c, m, u, a.meta),
		() => lm(c, a, n, (t) => $(e, t)),
		async () => {
			f && await op(c, m);
		},
		async () => {
			p && m.data.generated_at && await lp(c, m, p, a.meta.get("round"));
		}
	]) await t().catch((e) => h.push(e));
	if (await i.put("ticked_at", String(n)), await g1(e, r, i, l, n, !0).catch((e) => h.push(e)), pg(g, Number(a.meta.get("asks_at") ?? 0), n)) {
		let t = /* @__PURE__ */ new Map([[s, {
			to: c,
			settings: a.settings,
			friend: !1
		}]]);
		for (let e of l) e.blocked || t.set(e.chat, {
			to: {
				call: r,
				chat: e.chat,
				store: e.store
			},
			settings: e.memory.settings,
			friend: !0
		});
		await i.put("asks_at", String(n));
		let o = await $(e, "shops");
		o && await mg(i, g, o, t, n).catch((e) => h.push(e));
	}
	for (let e of h) console.error(e instanceof Error ? e.message : "error");
}
var g0 = 2592e5;
async function _0(t, n, r, i) {
	let { store: a } = n, o = await a.memory(), s = o.meta.get("mail_key"), c = /^Bearer (\S+)$/.exec(r.headers.get("authorization") ?? "")?.[1];
	if (!s || !c || await t1(c) !== s) return 401;
	let l = Number(o.meta.get("owner"));
	if (!l) return 503;
	let u = dm(await r.text());
	if (!u) return 400;
	if (!await a.takeMail(u.id, i) || i - Date.parse(u.at) > g0) return 200;
	try {
		let e = nh(u, await $(t, "cards") ?? r1, o.settings, o.marks.muted);
		return e ? await Z({
			...n,
			chat: l
		}, e) : await a.put("mail_passed", _m(u)), 200;
	} catch (t) {
		return await a.returnMail(u.id), console.error(t instanceof e ? t.message : "a mail was not told of"), 503;
	}
}
var ev = {
	async fetch(e, n) {
		let { pathname: r } = new URL(e.url), i = n.TELEGRAM_BOT_TOKEN?.trim();
		if (r === "/health" && e.method === "GET") {
			let e = new l_(n.DB), { meta: t } = await e.memory(), r = Number(t.get("ticked_at") ?? 0), a = Number(t.get("owner_failed_at") ?? 0), o = {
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
		if (r === "/mail" && e.method === "POST" && i) return new Response(null, { status: await _0(n, {
			call: t(i),
			store: new l_(n.DB)
		}, e, Date.now()) });
		if (r === "/event" && e.method === "POST" && i) {
			let r = await u0(n, {
				call: t(i),
				store: new l_(n.DB)
			}, i, e, Date.now()).catch((e) => (console.error(e instanceof Error ? e.message : "error"), 500));
			return new Response(null, { status: r });
		}
		if (r !== "/telegram" || e.method !== "POST" || !i) return new Response(null, { status: 404 });
		let [a, o] = await Promise.all([t1(e.headers.get("x-telegram-bot-api-secret-token") ?? ""), n1(i).then(t1)]);
		if (a !== o) return new Response(null, { status: 403 });
		let s = await e.json(), c = {
			call: t(i),
			store: new l_(n.DB)
		};
		try {
			s.message ? await t0(n, c, s.message, Date.now()) : s.callback_query && await r0(n, c, s.callback_query, Date.now());
		} catch (e) {
			console.error(e instanceof Error ? e.message : "error");
		}
		return new Response(null, { status: 200 });
	},
	async scheduled(e, n) {
		let r = n.TELEGRAM_BOT_TOKEN?.trim();
		r && await h0(n, n.ADDRESS, e.scheduledTime, t(r));
	}
};
export { ev as default };
