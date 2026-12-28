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
}, c = (e) => a(e.supplier) && e.tier !== "needs_verification" && e.tier !== "expired", l = /* @__PURE__ */ new Set(["preorder", "in_stock"]), u = [
	"super_hot",
	"hot",
	"hot_forwarding",
	"interesting",
	"standard",
	"needs_verification",
	"expired"
], d = new Set(u.slice(0, 3)), f = (e, t) => Number(c(t)) - Number(c(e)) || Number(l.has(t.purchase.state)) - Number(l.has(e.purchase.state)) || u.indexOf(e.tier) - u.indexOf(t.tier) || (t.verification.score ?? 0) - (e.verification.score ?? 0), p = (e) => (e.game ?? "naruto") === "naruto", m = (e) => e.game === "one-piece" && /^(blister(_case)?|premium)$/.test(e.product.unit ?? ""), h = (e) => /_case$/.test(e.product.unit ?? ""), g = {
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
}, _ = Object.keys(g), v = (e) => Object.hasOwn(g, e), y = /* @__PURE__ */ new Set(["update", "social"]);
function b(e) {
	let { category: t, tags: n = [] } = e;
	if ((e.game ?? e.card?.game) === "one-piece") return n.includes("push") && e.card && m(e.card) ? ["one_piece"] : [];
	let r = [t, ...n];
	return n.includes("push") ? t === "official" || t === "new_product" && !e.card ? [...r, "official"] : y.has(t) ? [...r, "news"] : x.has(t) || e.card ? [...r, "trusted_offer"] : r : r;
}
var x = /* @__PURE__ */ new Set([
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
}, ee = "radar_since", te = "radar-only", ne = 9e5, re = /* @__PURE__ */ new Set([
	"booster_box",
	"booster_case",
	"blister",
	"blister_case"
]);
async function ie(e, t, n, r, i) {
	n === "on" && !t && await e.put(ee, String(r)), n === "off" && await e.drop(ee);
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
function ae(e, t, n) {
	let r = e.card;
	if (!r?.active || !c(r) || !re.has(r.product.unit ?? "") || !r.url.startsWith("https://") || r.verification.conflicts || r.purchase.quantity === 0 || e.tags?.includes("test")) return null;
	let i = Date.parse(e.at), a = Date.parse(r.verification.verified_at);
	if (!(i >= t && i <= n && n - i <= ne && a <= n && Math.abs(a - i) < 1e3)) return null;
	let o = r.purchase.state, s = e.changes?.find((e) => e.field === "state" && e.after === o);
	return o === "in_stock" && s?.before === "sold_out" ? "restock" : o === "preorder" && [
		"sold_out",
		"announced",
		"interest_list"
	].includes(String(s?.before)) ? "new_preorder" : null;
}
function oe(e, t, n) {
	let r = /* @__PURE__ */ new Map(), i = (e, t) => !t || Date.parse(e.at) > Date.parse(t.at);
	for (let a of e) a.game === "one-piece" && a.card && (!a.card.active || ae(a, t, n)) && i(a, r.get(a.key)) && r.set(a.key, a);
	return [...r.values()].filter((e) => e.card.active && !(e.tags?.includes("push") && m(e.card))).map((e) => ({
		...e,
		tags: [...e.tags ?? [], te]
	}));
}
// telegram/pictures.ts
var se = /* @__PURE__ */ "anniversary-4-en.anniversary-4-ja.dp-01-en.dp-01-en-display.dp-01-en-double_case.eb-02-blister-fr.eb-02-blister-fr-blister_case.eb-03-blister-en.eb-03-blister-en-blister_case.eb-03-blister-fr.eb-03-blister-fr-blister_case.eb-05-blister-fr.eb-05-blister-fr-blister_case.limited-set-en.limited-set-ja.nt-01-en.nt-01-en-blister.nt-01-en-blister_case.nt-01-en-booster_box.nt-01-en-booster_case.nt-01-ja.nt-01-ja-blister.nt-01-ja-blister_case.nt-01-ja-booster_box.nt-01-ja-booster_case.op-09-blister-en.op-09-blister-en-blister_case.op-09-blister-fr.op-09-blister-fr-blister_case.op-10-blister-fr.op-10-blister-fr-blister_case.op-11-blister-fr.op-11-blister-fr-blister_case.op-12-blister-fr.op-12-blister-fr-blister_case.op-13-blister-en.op-13-blister-en-blister_case.op-13-blister-fr.op-13-blister-fr-blister_case.op-14-blister-fr.op-14-blister-fr-blister_case.op-15-blister-en.op-15-blister-en-blister_case.op-15-blister-fr.op-15-blister-fr-blister_case.op-16-blister-en.op-16-blister-en-blister_case.op-16-blister-fr.op-16-blister-fr-blister_case.op-17-blister-en.op-17-blister-en-blister_case.op-17-blister-fr.op-17-blister-fr-blister_case.op-18-blister-en.op-18-blister-en-blister_case.op-18-blister-fr.op-18-blister-fr-blister_case.pcc-00-en.pcc-00-ja.playmat-001-en.playmat-001-ja.playmat-arriving-en.playmat-arriving-ja.prb-01-blister-fr.prb-01-blister-fr-blister_case.prb-02-blister-en.prb-02-blister-en-blister_case.prb-02-blister-fr.prb-02-blister-fr-blister_case.st-01-en.st-01-en-starter_case.st-01-en-starter_display.st-01-ja.st-01-ja-starter_case.st-01-ja-starter_display.st-02-en.st-02-en-starter_case.st-02-en-starter_display.st-02-ja.st-02-ja-starter_case.st-02-ja-starter_display.st-03-en.st-03-en-starter_case.st-03-en-starter_display.st-03-ja.st-03-ja-starter_case.st-03-ja-starter_display".split("."), ce = /* @__PURE__ */ new Set([
	"confirmed",
	"yes",
	"verified",
	"policy",
	"supported"
]), le = /* @__PURE__ */ new Set([
	"no",
	"forwarder",
	"unsupported",
	"restricted"
]), C = (e) => ce.has(e ?? "") ? !0 : !le.has(e ?? "") && null, ue = {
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
}, de = {
	"allocation.level.high": ["High", "גבוה"],
	"allocation.level.medium": ["Medium", "בינוני"],
	"allocation.level.low": ["Low", "נמוך"],
	"allocation.level.unknown": ["Not known", "לא ידוע"]
}, et = {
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
}, tt = {
	"kind.starter_case": ["Starter deck case", "קייס חפיסות התחלה"],
	"kind.double_case": ["Double pack case", "קייס חבילות כפולות"]
}, nt = {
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
}, rt = {
	...et,
	...tt,
	...de,
	...ue,
	...nt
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
		return rt[e]?.[+!!this.he].replace(/\{(\w+)\}/g, (e, n) => String(t[n] ?? ""));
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
	state = (e) => this.site(`state.${e}`) ?? e.replaceAll("_", " ");
	list = (e) => new Intl.ListFormat(this.locale, { type: "conjunction" }).format(e);
}, E = "https://almogma.github.io/NT/", D = (e, t, n) => `${E}${n === "one-piece" ? "one-piece/" : ""}#/${e}?${new URLSearchParams(t)}`, O = {
	evidence: (e, t) => D("opportunities", {
		id: e,
		open: "evidence"
	}, t),
	product: (e, t) => D("products", { id: e }, t),
	shop: (e, t) => D("suppliers", { id: e }, t),
	shipping: (e, t) => D("suppliers", {
		id: e,
		tab: "shipping"
	}, t),
	reviews: (e, t) => D("suppliers", { report: e }, t),
	prices: (e, t) => D("prices", { product: e }, t),
	report: (e) => D("reports", { date: e }),
	health: `${E}#/agents`,
	app: (e, t, n) => `${E}tg/?${new URLSearchParams({
		list: t,
		lang: e.language,
		cur: e.currency,
		...n && { offer: n }
	})}`
}, k = (e) => e && /^https:\/\/[^\s"<>]+$/.test(e) ? e : null;
function A(e) {
	let t = 0xdeadbeef, n = 0x41c6ce57;
	for (let r = 0; r < e.length; r++) {
		let i = e.charCodeAt(r);
		t = Math.imul(t ^ i, 0x9e3779b1), n = Math.imul(n ^ i, 0x5f356495);
	}
	return t = Math.imul(t ^ t >>> 16, 0x85ebca6b) ^ Math.imul(n ^ n >>> 13, 0xc2b2ae35), n = Math.imul(n ^ n >>> 16, 0x85ebca6b) ^ Math.imul(t ^ t >>> 13, 0xc2b2ae35), (4294967296 * (2097151 & n) + (t >>> 0)).toString(36);
}
function it(e, t) {
	let n = [`${e}-${t}`, e].find((e) => se.includes(e));
	return n ? `${E}bot/${n}.jpg?v=3` : null;
}
var j = (e) => `<b>${e}</b>`, M = (e) => e.filter(Boolean).join(" · "), at = {
	super_hot: "success",
	hot_deal: "success",
	good_price: "success",
	shipmycards_deal: "success"
}, N = (e, t) => e.keep(w(t));
function ot(e, { product: t }) {
	return [j(e.keep(w(e.he && t.name_he || t.name))), M([
		t.code && e.keep(w(t.code)),
		e.unit(t.unit),
		e.edition(t.language)
	])];
}
function P(e, { price: t }) {
	if (t.premium === null || !t.reference) return null;
	let n = t.reference.kind === "estimate" ? "estimate" : "official", r = Math.round(t.premium);
	return e.t(`${r > 0 ? "above" : r < 0 ? "below" : "at"}.${n}`, { n: Math.abs(r) });
}
function st(e, t, n, r = !1) {
	let { price: i } = t;
	if (i.minor === null || !i.currency) return [`💰 ${e.t("price.none")}`];
	let a = {
		minor: i.minor,
		currency: i.currency
	}, o = P(e, t), s = !r && i.previous_minor && i.previous_minor !== i.minor ? {
		minor: i.previous_minor,
		currency: i.currency
	} : null;
	return [
		`💰 ${e.price(a, i.ils)}${i.kind === "deposit" ? ` · ${e.t("price.deposit")}` : ""}`,
		s && `${i.minor < s.minor ? "📉" : "📈"} ${ct(e, e.money(s), e.money(a))}${i.change === null ? "" : ` (${e.keep(`${i.change > 0 ? "+" : "−"}${e.number(Math.abs(i.change), 1)}%`)})`}`,
		o && `🎯 ${o}`,
		n && i.reference ? `🏷 ${e.t(`reference.${i.reference.kind}`, { price: e.both(i.reference) })}` : null,
		n && i.landed_ils !== null ? `🧾 ${e.t("landed", { price: e.about(i.landed_ils) ?? e.money({
			minor: Math.round(i.landed_ils) * 100,
			currency: "ILS"
		}) })}${i.landed_unknown.length ? `, ${e.t("landed.without", { parts: e.list(i.landed_unknown.map((t) => e.site(`part.${t}`) ?? t)) })}` : ""}` : null
	];
}
var ct = (e, t, n) => `${t} ${e.he ? "←" : "→"} ${n}`;
function F(e, t) {
	if (!t) return [];
	let n = M([e.country(t.country), t.city && e.keep(w(t.city))]);
	return [
		`🏪 ${j(N(e, t.name))}${n ? ` · ${n}` : ""}`,
		M([t.credibility === null ? e.t("credibility.none") : `🛡 ${cr(t.credibility)} ${e.keep(`${t.credibility}/100`)}`, t.rating !== null && t.reviews ? e.t("reviews", {
			rating: e.number(t.rating, 1),
			n: e.number(t.reviews)
		}) : null]),
		t.ships_from?.length ? `📍 ${e.t("ships.from", { place: e.list(t.ships_from.map((t) => e.country(t) ?? e.keep(w(t)))) })}` : null
	];
}
var lt = {
	true: "✅",
	false: "❌",
	null: "❔"
}, ut = (e) => lt[`${C(e)}`];
function I(e, t) {
	let n = e.about(t.cost_ils);
	return `🚚 ${[
		"israel",
		"usa",
		"shipmycards"
	].map((n) => `${e.t(`to.${n}`)} ${ut(t[n])}`).join(" · ")}${n ? ` · ${e.t("shipping.cost", { price: n })}` : ""}`;
}
function dt(e, { purchase: t }, n) {
	return [
		`📦 ${M([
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
function en(e, t, n, r) {
	let i = [];
	for (let { id: a, value: o } of n) {
		let n = typeof o == "number" ? e.number(o, +(a === "good_reviews")) : o ? e.day(String(o)) : "", s = e.site(`opp.${t}.${a}`, { n });
		if (s && i.push(s), i.length === r) break;
	}
	return i;
}
var tn = "\0";
function L(e, t) {
	return t.map((e) => e.filter((e) => !!e)).filter((e) => e.length).map((t) => t[0] === tn ? `<blockquote expandable>${e.lines(t.slice(1))}</blockquote>` : e.lines(t)).join("\n\n");
}
var nn = {
	true: "ship.confirmed",
	false: "ship.no",
	null: "ship.unknown"
}, rn = /* @__PURE__ */ new Set([
	"israel",
	"usa",
	"shipmycards",
	"arizona"
]);
function an(e, t, n) {
	let r = (t, r) => {
		if (rn.has(t)) return e.t(nn[`${C(r === null ? null : String(r))}`]);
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
	return t.map((t) => `${e.site(`field.${t.field}`) ?? w(t.field.replaceAll("_", " "))}: ${ct(e, r(t.field, t.before), j(r(t.field, t.after)))}`);
}
function on(e, t, n, r = !1) {
	let i = n.detail === "full", { verification: a } = t, o = en(e, "reason", a.why, i ? 6 : 3).map((e) => `✔️ ${e}`), s = en(e, "limit", a.but, i ? 8 : 4).map((e) => `• ${e}`), c = a.sources.map(k).filter((e) => e !== null).slice(0, 4), l = M([`🕐 ${e.t("checked", { when: e.moment(a.verified_at) })}`, a.score !== null && e.t("score", { n: a.score })]);
	if (n.detail === "short") return [
		ot(e, t),
		st(e, t, !1, r).slice(0, 3),
		[
			F(e, t.supplier)[0] ?? null,
			F(e, t.supplier)[1] ?? null,
			I(e, t.shipping)
		],
		[l]
	];
	let u = [
		...i ? [] : st(e, t, !0).slice(3),
		...i ? [] : dt(e, t, !0).slice(3),
		s.length ? j(e.t("watch")) : null,
		...s,
		c.length ? `${e.t("sources")}: ${c.map((e, t) => `<a href="${w(e)}">${t + 1}. ${w(new URL(e).hostname.replace(/^www\./, ""))}</a>`).join(", ")}` : null
	];
	return [
		ot(e, t),
		st(e, t, i, r),
		[...F(e, t.supplier), I(e, t.shipping)],
		dt(e, t, i),
		o.length ? [j(e.t("why")), ...o] : [],
		u.some(Boolean) ? [tn, ...u] : [],
		[l]
	];
}
function sn(e, t, n) {
	let r = t.supplier?.id, i = (t, n, r, i) => e.t(r?.has(i) ? n : t);
	return [[{
		text: i("button.save", "button.saved", n?.saved, t.id),
		callback_data: `sv:${A(t.id)}`
	}, {
		text: i("button.follow", "button.followed", n?.followed, t.product.id),
		callback_data: `fo:${t.product.id}`
	}], r ? [{
		text: i("button.mute", "button.muted", n?.muted, r),
		callback_data: `mu:${r}`
	}] : []];
}
function cn(e, t, n, r = "") {
	let i = at[r] ?? "primary";
	if (n.example) return [[{
		text: e.t("button.compare"),
		url: O.prices(t.product.id, t.game)
	}, {
		text: e.t("button.product"),
		url: O.product(t.product.id, t.game)
	}]];
	let a = k(t.url), o = t.supplier;
	return [
		a ? [{
			text: e.t("button.buy"),
			url: a,
			style: i
		}] : [],
		[{
			text: e.t("button.evidence"),
			url: O.evidence(t.id, t.game)
		}, {
			text: e.t("button.compare"),
			url: O.prices(t.product.id, t.game)
		}],
		o?.id ? [
			{
				text: e.t("button.shop"),
				url: O.shop(o.id, t.game)
			},
			{
				text: e.t("button.reviews"),
				url: O.reviews(o.id, t.game)
			},
			{
				text: e.t("button.shipping"),
				url: O.shipping(o.id, t.game)
			}
		] : [],
		...sn(e, t, n.marks)
	];
}
var R = (e, t) => [...e, ...t.under ?? []].filter((e) => e.length);
function ln(e, t, n = {}) {
	let r = new T(t, n.rates);
	return {
		text: L(r, [
			[`${{
				super_hot: "🔥",
				hot: "⚡",
				hot_forwarding: "📮",
				needs_verification: "🔎"
			}[e.tier] ?? "🃏"} ${j(r.site(`opp.tier.${e.tier}`) ?? e.tier)}`, e.game === "one-piece" ? "🏴‍☠️ One Piece" : null],
			lr(r, e),
			...on(r, e, t)
		]),
		photo: t.images ? it(e.product.id, e.product.unit) : null,
		buttons: R(cn(r, e, n), n)
	};
}
var un = {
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
}, dn = /* @__PURE__ */ new Set(["sold_out"]), er = {
	restock: "in_stock",
	new_preorder: "preorder"
}, tr = /* @__PURE__ */ new Set([
	"new_preorder",
	"sealed_case",
	"wholesale"
]), nr = (e) => e.changes?.some((e) => e.field === "state" && e.before === "sold_out" && e.after === "preorder") ?? !1;
function rr(e, t, n, r, i) {
	let { product: a, supplier: o, price: s, purchase: c, shipping: u } = n, d = !i && l.has(c.state), f = i || dn.has(c.state), p = tr.has(t.category) && nr(t), m = e.t(p ? "now.again" : un[t.category] ?? "now.update"), h = i ? e.t("ended") : (p ? "preorder" : er[t.category]) === c.state ? m : `${m} / ${e.state(c.state)}`, g = e.he && a.name_he || a.name, _ = M([
		n.game === "one-piece" && e.keep("One Piece"),
		e.unit(a.unit),
		e.keep(w(a.unit ? g.replace(/^(?:Booster Pack|Blister) /i, "") : g))
	]), v = k(n.url), y = s.minor !== null && s.currency ? {
		minor: s.minor,
		currency: s.currency
	} : null, b = t.changes?.some((e) => e.field === "price") ? an(e, t.changes.filter((e) => e.field === "price"), s.currency)[0] : null, x = y ? M([e.price(y, s.ils), s.kind === "deposit" && e.t("price.deposit")]) : e.t("price.none");
	return [
		M([o && `${e.flag(o.country) || "🏪"} ${j(N(e, o.name))}`, `${d ? "🟢" : f ? "🔴" : "🟡"} ${j(h)}`]),
		v ? `<a href="${w(v)}">${_}</a>` : _,
		M([`💰 ${x}`, [a.code && `<code>${w(a.code)}</code>`, e.edition(a.language)].filter(Boolean).join(" ")]),
		r.detail !== "short" && b ? `${t.category === "price_rise" ? "📈" : "📉"} ${b}` : null,
		r.detail !== "short" && s.premium !== null && s.premium <= 0 && P(e, n) ? `🎯 ${P(e, n)}` : null,
		t.tags?.includes("radar") && d ? `📡 ${e.moment(n.verification.verified_at)}` : null,
		c.deadline && d ? `⏳ ${e.t("deadline", { date: e.day(c.deadline) })}` : null,
		`🛡 ${o?.credibility == null ? e.t("credibility.none") : `${o.credibility}/100`} · 🚚 ${["israel", "usa"].map((t) => `${e.t(`to.${t}`)} ${ut(u[t])}`).join(" ")}`
	];
}
function ir(e, t, n, r) {
	let { category: i } = r;
	if (n.example) return cn(e, t, n, i);
	let a = k(t.url);
	return r.tags?.includes("radar-only") ? cn(e, t, n, i).slice(0, 2) : [[...a ? [{
		text: e.t("button.to_shop"),
		url: a,
		style: at[i] ?? "primary"
	}] : [], {
		text: e.t("button.more"),
		callback_data: `c:${A(t.id)}`
	}]];
}
var ar = (e) => e.replace(/<[^>]*>/g, "").replace(/&\w+;/g, "&").length, or = 1024;
function sr(e, t, n = {}, r = !1) {
	let i = new T(t, n.rates), { icon: a, name: o } = i.category(b(e).includes("news") ? "news" : e.category), { card: s, supplier: c } = e, l = [e.tags?.includes("test") && `🧪 <i>${i.t("test")}</i>`, n.example && `🧪 <i>${i.t("example")}</i>`].filter((e) => !!e), u = [...l, `${a} ${j(o)}`], d = (e.also ?? []).slice(0, 5).map(({ title: e, url: t }) => {
		let n = k(t), r = w(i.pick(e));
		return `• ${n ? `<a href="${w(n)}">${r}</a>` : r}`;
	});
	d.length && d.unshift(j(i.t("also")));
	let f = e.changes?.length ? [j(i.t("changed")), ...an(i, e.changes, s?.price.currency ?? null)] : [];
	if (s) {
		let a = t.detail === "full" ? on(i, s, t, !0).slice(1).flat().filter((e) => !!e && e !== tn) : [], o = L(i, [
			l,
			r || n.example ? [] : lr(i, s),
			rr(i, e, s, t, r),
			a.length ? [tn, ...a] : [],
			d
		]), c = t.images ? it(s.product.id, s.product.unit) : null;
		return {
			text: o,
			photo: c,
			large: c !== null && ar(o) <= or,
			buttons: R(ir(i, s, n, e), n)
		};
	}
	let p = c ? [...F(i, c), I(i, c)] : [], m = k(e.url), h = [];
	return n.example || (m && h.push([{
		text: i.t(m.startsWith("https://almogma.github.io/NT/") ? "button.site" : "button.source"),
		url: m,
		style: e.category === "risk" ? "danger" : "primary"
	}]), e.category === "health" && h.push([{
		text: i.t("button.health"),
		url: O.health
	}]), c && (h.push([
		{
			text: i.t("button.shop"),
			url: O.shop(c.id)
		},
		{
			text: i.t("button.reviews"),
			url: O.reviews(c.id)
		},
		{
			text: i.t("button.shipping"),
			url: O.shipping(c.id)
		}
	]), h.push([{
		text: i.t(n.marks?.muted.has(c.id) ? "button.muted" : "button.mute"),
		callback_data: `mu:${c.id}`
	}]))), {
		text: L(i, [
			u,
			[j(w(i.pick(e.title)))],
			f,
			p,
			d,
			[`🕐 ${i.moment(e.at)}`]
		]),
		photo: null,
		buttons: R(h, n)
	};
}
var cr = (e) => "▰".repeat(Math.round(e / 10)) + "▱".repeat(10 - Math.round(e / 10));
function lr(e, t) {
	let n = t.supplier?.credibility ?? null;
	return c(t) ? [] : [`⚠️ ${j(e.t(n === null ? "warn.unscored" : n < 70 ? "warn.low" : "warn.open"))}`];
}
function ur(e, t, n, r) {
	let i = new T(t, n.rates), { price: a, product: o, supplier: s, purchase: c } = e, l = a.minor !== null && a.currency ? {
		minor: a.minor,
		currency: a.currency
	} : null, u = s?.credibility ?? null;
	return {
		text: L(i, [
			[r],
			lr(i, e),
			[`${j(M([
				o.code && i.keep(w(o.code)),
				i.unit(o.unit),
				i.edition(o.language)
			]) || i.keep(w(o.name)))}`],
			[l ? `💰 ${i.price(l, a.ils)}${a.kind === "deposit" ? ` · ${i.t("price.deposit")}` : ""}` : `💰 ${i.t("price.none")}`, l && P(i, e) && `🎯 ${P(i, e)}`],
			s ? [`🏪 ${j(N(i, s.name))}${s.country ? ` · ${i.country(s.country) ?? ""}` : ""}`, u === null ? null : `🛡 ${cr(u)} ${i.keep(`${u}/100`)}`] : [],
			[
				I(i, e.shipping),
				`📦 ${i.state(c.state)}`,
				c.deadline ? `⏰ ${i.t("deadline", { date: i.day(c.deadline) })}` : null
			],
			[`🕐 ${i.t("checked", { when: i.moment(e.verification.verified_at) })}`]
		]),
		photo: t.images ? it(o.id, o.unit) : null,
		buttons: R([], n)
	};
}
function dr(e, t, n = {}) {
	let r = new T(t, n.rates), i = e.toSorted((e, t) => e.priority - t.priority).slice(0, 10), a = i.map((e, t) => {
		let { icon: n } = r.category(e.category);
		return e.card ? `${t + 1}. ${n} ${ei(r, e.card)}` : `${t + 1}. ${n} ${w(r.pick(e.title))}`;
	}), o = i.flatMap((e, t) => e.card && e.tags?.includes("radar-only") && k(e.card.url) ? [{
		text: `${t + 1}`,
		url: e.card.url
	}] : e.card ? [{
		text: `${t + 1}`,
		callback_data: `c:${A(e.card.id)}`
	}] : k(e.url) ? [{
		text: `${t + 1} 🔗`,
		url: k(e.url)
	}] : []);
	return {
		text: L(r, [[`📬 ${j(r.t("many", { n: e.length }))}`], ...a.map((e) => [e])]),
		photo: null,
		buttons: R(z(o, 5), n)
	};
}
function ei(e, t) {
	let { price: n, product: r, supplier: i } = t, a = M([
		r.code && e.keep(w(r.code)),
		e.unit(r.unit),
		e.edition(r.language)
	]) || e.keep(w(r.name)), o = n.minor !== null && n.currency ? j(e.both({
		minor: n.minor,
		currency: n.currency
	}, n.ils)) : e.t("price.none"), s = i ? `${N(e, i.name)}${i.credibility === null ? "" : ` (${i.credibility}/100)`}` : null;
	return `${j(a)}
${e.he ? "‏" : ""}${M([o, P(e, t)])}
${e.he ? "‏" : ""}${M([s, e.state(t.purchase.state)])}`;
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
}, ti = {
	do_not_pay: ["Do not pay", "לא לשלם"],
	ask_first: ["Ask first, pay nothing yet", "קודם לשאול, עוד לא לשלם"],
	reasonable: ["Looks reasonable. Order only on the shop's own site", "נראה סביר. להזמין רק באתר של החנות עצמה"]
}, ni = {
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
}, ri = {
	product: ["which product exactly", "איזה מוצר בדיוק"],
	unit: ["pack, box or case", "חבילה, בוקס או קייס"],
	language: ["English or Japanese", "אנגלית או יפנית"],
	price: ["one clear price with its currency", "מחיר אחד ברור עם מטבע"],
	shop: ["a link to the site of a shop we know", "קישור לאתר של חנות שאנחנו מכירים"],
	payment: ["payment with buyer protection", "תשלום עם הגנת קונה"],
	refund: ["a written refund if the allocation is cut", "התחייבות בכתב להחזר אם ההקצאה תקוצץ"],
	shipping: ["where it ships to and the cost", "לאן שולחים וכמה זה עולה"]
}, ii = 4e3, ai = -40, oi = /* @__PURE__ */ new Map(), V = (e) => `(?<![a-z])(?:${e})(?![a-z])`;
function si(e, t) {
	let n = oi.get(e);
	return n || oi.set(e, n = new RegExp(e, "iu")), n.exec(t);
}
var H = (e, t) => si(e, t) !== null, ci = [
	"friends_and_family",
	"crypto",
	"gift_card"
], li = {
	friends_and_family: V("friends? ?(?:and|&|n|\\+|/) ?family|f ?& ?f|paypal (?:ff|friends)|חברים ומשפחה|חברים ובני משפחה"),
	crypto: V("crypto|cryptocurrency|bitcoin|btc|usdt|ethereum") + "|ביטקוין|קריפטו",
	gift_card: V("gift ?cards?|steam cards?") + "|גיפט ?קארד|כרטיסי? מתנה",
	bank_transfer: V("bank transfer|wire transfer|western union|zelle|cash ?app|venmo|wise|revolut|virement|überweisung|bonifico") + "|銀行振込|匯款|העברה בנקאית",
	short_link: "(?<![a-z.])(?:bit\\.ly|tinyurl\\.com|t\\.ly|cutt\\.ly|is\\.gd|rb\\.gy)/",
	pressure: V("last (?:one|few|chance)|only \\d{1,3} left|hurry|act (?:fast|now)|today only") + "|אחרונים במלאי|רק היום|מהרו",
	private_chat: V("whats ?app|telegram|wechat|dm me|pm me|dm to order|pm to order") + "|וואטסאפ|ווטסאפ|בפרטי"
}, ui = V("goods ?(?:and|&) ?services|g ?& ?s|credit cards?|visa|mastercard") + "|כרטיס אשראי", di = V("refund(?:s|ed|able)?|money back|erstattung|remboursement|reembolso") + "|返金|退款|החזר", ea = V("ships?|shipping|delivery|versand|livraison|envío") + "|送料|運費|משלוח";
function ta(e, t, n = /* @__PURE__ */ new Date()) {
	let r = e.slice(0, ii).normalize("NFKC").replace(/[\u2010-\u2015]/g, "-").replace(/[^\S\n]+/g, " "), i = r.toLowerCase(), a = {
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
	a.language = s.length === 1 ? s[0] : null, Object.assign(a, sa(i)), a.product = ca(i, o, a.language, t.products), a.price = ro(r), a.deadline = lo(i, n), Object.assign(a, la(i, t.shops));
	let c = (e, t) => void (t && a.warnings.push(e));
	for (let [e, t] of Object.entries(li)) c(e, H(t, i));
	for (let [e, t] of B.suspicious) c(e, H(t, i));
	c("deposit", H(B.price_kinds.deposit, i)), c("interest_only", H(B.price_kinds.interest, i));
	let l = {
		product: a.product !== null || o.length === 1,
		unit: a.unit !== null,
		language: a.language !== null,
		price: a.price !== null,
		shop: a.shop !== null,
		payment: H(ui, i),
		refund: H(di, i),
		shipping: H(ea, i)
	};
	return a.missing = Object.keys(ri).filter((e) => !l[e]), a.verdict = ra(a), a;
}
function na(e, t) {
	if (t === null || t > ai || e.warnings.includes("price_low")) return e;
	let n = {
		...e,
		warnings: [...e.warnings, "price_low"]
	};
	return {
		...n,
		verdict: ra(n)
	};
}
function ra(e) {
	return ci.some((t) => e.warnings.includes(t)) || !e.shop && e.warnings.includes("bank_transfer") ? "do_not_pay" : e.missing.some((e) => ![
		"payment",
		"refund",
		"shipping"
	].includes(e)) || e.warnings.length ? "ask_first" : "reasonable";
}
var ia = "(\\d{1,3}) ?[x×]? ?(?:sealed |booster |starter )*", aa = "(?:box(?:es)?|displays?|בוקסים|盒)", oa = "(?:cases?|cartons?|קייסים|箱)";
function sa(e) {
	let { levels: t } = B, n = H(t.case, e), r = e.replace(RegExp(`${ia}${aa}`, "giu"), " ").replace(/box(?:es)? (?=case|carton)/g, " "), i = H(t.box, n ? r : e);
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
	let c = s < 2 ? si(ia + (s ? aa : oa), e) : null;
	return {
		unit: o[s],
		quantity: c ? Number(c[1]) : null
	};
}
function ca(e, t, n, r) {
	let i = r.filter((e) => e.code && t.includes(e.code.toUpperCase()));
	if (!t.length) {
		let t = (e, t) => e.replace(RegExp(`-${t}$`), ""), n = B.names.filter(([, t]) => H(t, e)).map(([e]) => e), a = n.length > 1 ? n.filter((e) => e !== B.game_name) : n;
		a.length === 1 && (i = r.filter((e) => t(e.id, e.language) === a[0]));
	}
	return new Set(i.map((e) => e.code ?? e.id)).size > 1 ? null : (n && (i = i.filter((e) => e.language === n)), i.length === 1 ? i[0].id : null);
}
function la(e, t) {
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
var ua = {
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
}, da = /* @__PURE__ */ new Set(["JPY", "KRW"]), eo = `${Object.keys(ua).toSorted((e, t) => t.length - e.length).map((e) => e.replace("$", "\\$")).join("|")}|USD|EUR|GBP|ILS|NIS|JPY|SGD|HKD|TWD|CAD|AUD|MYR|THB|KRW|PHP|IDR|CHF|PLN|RON|SEK`, to = "\\d{1,3}(?:[,.]\\d{3}){1,2}(?:[.,]\\d{2})?(?!\\d)|\\d{1,8}(?:[.,]\\d{1,2})?(?!\\d)", no = RegExp(`(?<![A-Za-z])(${eo}) ?(${to})|(?<![\\d.,-])(${to}) ?(${eo})(?![A-Za-z])`, "gi");
function ro(e) {
	let t = /* @__PURE__ */ new Map();
	for (let [, n, r, i, a] of e.matchAll(no)) {
		let e = (n ?? a).toUpperCase(), o = ua[e] ?? (e === "NIS" ? "ILS" : e), s = io(r ?? i, o);
		s && t.set(`${s} ${o}`, {
			minor: s,
			currency: o
		});
	}
	return t.size === 1 ? [...t.values()][0] : null;
}
function io(e, t) {
	let [, n, r] = /^(.*?)(?:[.,](\d{1,2}))?$/.exec(e), i = Number(n.replace(/[.,]/g, ""));
	return da.has(t) ? i : i * 100 + Number((r ?? "").padEnd(2, "0"));
}
var ao = [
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
], oo = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]{0,6}", so = `(20\\d\\d)[-/.年](\\d{1,2})[-/.月](\\d{1,2})|(\\d{1,2})(?:st|nd|rd|th)? (${oo})(?:,? (20\\d\\d))?|(${oo}) (\\d{1,2})(?!\\d)(?:st|nd|rd|th)?(?:,? (20\\d\\d))?`, co = [RegExp(`(?:(?<![a-z])(?:deadline|clos(?:es?|ing)|ends?|until|before|by)(?![a-z])|締切|〆切|截止|עד)[^\\n\\d]{0,25}?(?:${so})`, "i"), RegExp(`(?:${so})[^\\n\\d]{0,8}?(?:締切|〆切|まで|截止)`, "i")];
function lo(e, t) {
	let n = t.toISOString().slice(0, 10);
	for (let t of co) {
		let r = t.exec(e);
		if (!r) continue;
		let i = r[5] ?? r[7], a = i ? ao.indexOf(i.slice(0, 3)) + 1 : Number(r[2]), o = Number(r[3] ?? r[4] ?? r[8]), s = r[1] ?? r[6] ?? r[9], c = (e) => new Date(Date.UTC(e, a - 1, o)).toISOString().slice(0, 10);
		if (a < 1 || a > 12 || new Date(Date.UTC(2028, a - 1, o)).getUTCDate() !== o) continue;
		let l = c(Number(s ?? n.slice(0, 4)));
		return !s && l < n ? c(Number(n.slice(0, 4)) + 1) : l;
	}
	return null;
}
// telegram/settings.ts
var uo = ["he", "en"], es = [
	"ILS",
	"USD",
	"EUR",
	"JPY"
], ts = [
	"short",
	"normal",
	"full"
], ns = [
	"instant",
	"hourly",
	"daily"
], rs = [
	"any",
	"reach",
	"direct"
], is = {
	language: "he",
	currency: "ILS",
	detail: "normal",
	images: !0,
	categories: _.filter((e) => S.deals.includes(e)),
	frequency: "instant",
	quiet: null,
	urgent: !1,
	minScore: null,
	maxPremium: null,
	destinations: "any",
	digest: null
};
function as(e) {
	let t = new Set(e.categories);
	return Object.keys(S).find((e) => S[e].length === t.size && S[e].every((e) => t.has(e))) ?? null;
}
var os = 1, ss = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_", cs = 24, ls = (e) => e === null ? 0 : e + 1, us = (e) => e === 0 ? null : e - 1;
function ds(e) {
	let t = [], n = (e, n) => {
		for (let r = n - 1; r >= 0; r--) t.push(e >> r & 1);
	};
	n(os, 4), n(uo.indexOf(e.language), 2), n(es.indexOf(e.currency), 3), n(ts.indexOf(e.detail), 2), n(Number(e.images), 1), n(ns.indexOf(e.frequency), 2), n(ls(e.quiet ? e.quiet.from : null), 5), n(e.quiet?.to ?? 0, 5), n(Number(e.urgent), 1), n(ls(e.minScore), 7), n(ls(e.maxPremium), 9), n(rs.indexOf(e.destinations), 2), n(ls(e.digest), 5);
	for (let t of _) n(Number(e.categories.includes(t)), 1);
	for (; t.length % 6;) t.push(0);
	let r = "";
	for (let e = 0; e < t.length; e += 6) r += ss[parseInt(t.slice(e, e + 6).join(""), 2)];
	return r;
}
function ec(e) {
	if (!/^[\w-]{8,40}$/.test(e)) return null;
	let t = [...e].map((e) => ss.indexOf(e).toString(2).padStart(6, "0")).join(""), n = 0, r = (e) => parseInt(t.slice(n, n += e).padEnd(e, "0") || "0", 2);
	if (r(4) !== os) return null;
	let i = uo[r(2)], a = es[r(3)], o = ts[r(2)], s = r(1) === 1, c = ns[r(2)], l = us(r(5)), u = r(5), d = r(1) === 1, f = us(r(7)), p = us(r(9)), m = rs[r(2)], h = us(r(5)), g = _.filter(() => r(1) === 1);
	return !i || !a || !o || !c || !m || (l ?? 0) >= cs || u >= cs || (h ?? 0) >= cs || (f ?? 0) > 100 ? null : {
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
function tc(e) {
	let t = {
		...is,
		...e && typeof e == "object" ? e : {}
	};
	return {
		...t,
		categories: t.categories.filter(v)
	};
}
function nc(e, t, n, r, i = !1, a = !1) {
	let o = (e) => ({
		send: "no",
		because: e
	}), { card: c } = e, l = c?.supplier?.id ?? e.supplier?.id;
	if (l && n.muted.has(l) && e.category !== "risk") return o("muted");
	if (!s(e) && e.category !== "risk") return o("credibility");
	if (!(c && (n.followed.has(c.product.id) || n.saved.has(c.id)))) {
		if (!a && !b(e).some((e) => v(e) && t.categories.includes(e))) return o("category");
		if (c && x.has(e.category)) {
			if (t.minScore !== null && (c.verification.score ?? -1) < t.minScore) return o("score");
			if (t.maxPremium !== null && (c.price.premium ?? 1e400) > t.maxPremium) return o("premium");
			let e = C(c.shipping.israel) === !0;
			if (t.destinations === "direct" && !e || t.destinations === "reach" && !e && C(c.shipping.shipmycards) !== !0) return o("destination");
		}
	}
	let u = e.critical === !0;
	return t.quiet && rc(t.quiet, U(r)) && !(t.urgent && u) ? {
		send: "later",
		at: oc(r, t.quiet.to)
	} : u || i || t.frequency === "instant" ? { send: "now" } : {
		send: "later",
		at: t.frequency === "hourly" ? oc(r, (U(r) + 1) % cs) : oc(r, t.digest ?? 8)
	};
}
var rc = ({ from: e, to: t }, n) => e <= t ? e <= n && n < t : n >= e || n < t, ic = new Intl.DateTimeFormat("en-CA", {
	timeZone: "Asia/Jerusalem",
	year: "numeric",
	month: "2-digit",
	day: "2-digit",
	hour: "2-digit",
	hourCycle: "h23"
}), ac = (e, t) => ic.formatToParts(e).find((e) => e.type === t).value, U = (e) => Number(ac(e, "hour")), W = (e) => `${ac(e, "year")}-${ac(e, "month")}-${ac(e, "day")}`;
function oc(e, t) {
	let n = Math.floor(e / 36e5) * 36e5;
	do
		n += 36e5;
	while (U(n) !== t && n - e < 936e5);
	return n;
}
// telegram/screens.ts
var sc = {
	"menu.title": ["TCG MA · Naruto", "TCG MA · נארוטו"],
	"menu.lead": ["Offers, shops and news from the app, checked around the clock.", "הצעות, חנויות וחדשות מהאפליקציה, בבדיקה לאורך כל היממה."],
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
}, G = (e, t, n = {}) => sc[t][+(e.language === "he")].replace(/\{(\w+)\}/g, (e, t) => String(n[t] ?? "")), K = (e) => new T(e.settings, e.data.rates), cc = (e, t, n) => ({
	text: G(e.settings, t),
	callback_data: n
}), q = (e) => [{
	text: K(e).t("button.menu"),
	callback_data: "m"
}], J = (e, t) => ({
	text: e,
	photo: null,
	buttons: t.filter((e) => e.length)
}), lc = [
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
function uc(e) {
	let t = K(e);
	return J(L(t, [
		[`🍥 ${j(G(e.settings, "menu.title"))}`],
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
		].map((t) => t.map((t) => cc(e, t, `l:${t}:0`))),
		[{
			text: t.t("button.app"),
			web_app: { url: O.app(e.settings, "cases") },
			style: "primary"
		}],
		[{
			text: G(e.settings, "site"),
			url: E
		}]
	]);
}
function dc(e, t) {
	let n = new T(e), r = [j(G(e, "mail"))];
	if (!("key" in t)) return J(L(n, [r, [t.ready ? G(e, "mail.ready", { when: t.last ? n.moment(new Date(t.last).toISOString()) : G(e, "mail.never") }) : G(e, "mail.none")]]), []);
	let i = (t, n) => [`${j(G(e, t))}`, `<code>${w(n)}</code>`];
	return J(L(n, [
		r,
		[G(e, "mail.key")],
		i("mail.address", t.address),
		i("mail.secret", t.key),
		[G(e, "mail.hide")]
	]), []);
}
function el(e) {
	return J(L(K(e), [
		[j(G(e.settings, "help"))],
		lc.map((t) => `/${t} · ${G(e.settings, t).replace(/^\S+ /, "")}`),
		[G(e.settings, "help.text")]
	]), [q(e)]);
}
var tl = (e, t) => t.map((t) => e.data.cards.find((e) => e.id === t)).filter((e) => e !== void 0), nl = (e, t) => tl(e, [...new Set(e.recent.filter((e) => t(e) && e.card).map((e) => e.card.id))]);
function rl(e, t) {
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
		case "restocks": return nl(e, (e) => e.category === "restock" || nr(e)).filter((e) => l.has(e.purchase.state));
		case "watchlist": return n.filter((t) => e.marks.saved.has(t.id)).toSorted(f);
		default: return null;
	}
}
function il(e, t, n, r, i) {
	let a = K(e);
	return [...n > 0 ? [{
		text: a.t("button.previous"),
		callback_data: `${t}:${n - 1}`
	}] : [], ...(n + 1) * i < r ? [{
		text: a.t("button.next"),
		callback_data: `${t}:${n + 1}`
	}] : []];
}
function al(e, t, n) {
	let r = K(e), i = rl(e, t) ?? [], o = [j(G(e.settings, t))];
	if (!i.length) {
		if (o.push(G(e.settings, t === "hot" ? "empty.hot" : t === "watchlist" ? "empty.watchlist" : "empty")), t === "hot" && (i = e.data.cards.filter((e) => e.active && e.tier === "interesting" && p(e) && a(e.supplier)).toSorted(f).slice(0, 3)), !i.length) return J(L(r, [o, ...t === "watchlist" ? sl(e) : []]), [[{
			text: r.t("button.app"),
			web_app: { url: O.app(e.settings, "cases") }
		}], q(e)]);
		o.push(j(G(e.settings, "empty.hot.near")));
	}
	let s = Math.min(n, i.length - 1), l = i[s];
	o[0] += ` · ${G(e.settings, "at", {
		i: s + 1,
		n: i.length
	})}`;
	let u = (n, r) => ({
		text: G(e.settings, r),
		callback_data: `l:${t}:${n}`
	}), d = s > 0 ? [u(s - 1, "previous")] : [], m = s + 1 < i.length ? [u(s + 1, "next")] : [], h = k(l.url), g = [
		r.he ? [...m, ...d] : [...d, ...m],
		[...h ? [{
			text: r.t("button.buy"),
			url: h,
			...c(l) && { style: "primary" }
		}] : [], {
			text: r.t("button.details"),
			callback_data: `c:${A(l.id)}:${t}:${s}`
		}],
		[{
			text: r.t("button.app"),
			web_app: { url: O.app(e.settings, ol.has(t) ? t : "all", A(l.id)) }
		}],
		q(e)
	], _ = ur(l, e.settings, {
		rates: e.data.rates,
		under: g
	}, r.lines(o)), v = t === "watchlist" ? sl(e) : [];
	return v.some((e) => e.length) ? {
		..._,
		text: `${_.text}

${L(r, v)}`
	} : _;
}
var ol = /* @__PURE__ */ new Set([
	"cases",
	"hot",
	"onepiece"
]);
function sl(e) {
	let t = K(e), n = e.data.products.filter((t) => e.marks.followed.has(t.id)).map((e) => `🔔 ${t.keep(w(M([e.code, e.name])))} · ${t.edition(e.language)}`), r = e.data.suppliers.filter((t) => e.marks.muted.has(t.id)).map((e) => `🔇 ${N(t, e.name)}`);
	return [n.length ? [j(G(e.settings, "following")), ...n] : [], r.length ? [j(G(e.settings, "muted")), ...r] : []];
}
function cl(e, t, n, r) {
	let i = e.data.cards.find((e) => A(e.id) === t), a = [...n ? [{
		text: K(e).t("button.back"),
		callback_data: `l:${n}:${r ?? 0}`
	}] : [], ...q(e)];
	return i ? ln(i, e.settings, {
		rates: e.data.rates,
		marks: e.marks,
		under: [a]
	}) : J(G(e.settings, "gone"), [a]);
}
function ll(e, t) {
	let n = K(e), r = e.data.cards.filter((e) => e.active && p(e) && a(e.supplier) && l.has(e.purchase.state) && e.price.minor !== null && e.price.kind !== "deposit"), i = /* @__PURE__ */ new Map();
	for (let e of r) {
		let t = `${e.product.id}|${e.product.unit ?? ""}`;
		i.set(t, [...i.get(t) ?? [], e]);
	}
	let o = (e) => M([
		e.product.code ?? e.product.name,
		n.unit(e.product.unit),
		n.edition(e.product.language)
	]), s = (e) => e.toSorted((e, t) => (e.price.ils ?? 1e400) - (t.price.ils ?? 1e400)), c = t ? [...i].find(([e]) => A(e) === t)?.[1] : void 0;
	if (!c) {
		let t = [...i].toSorted((e, t) => t[1].length - e[1].length).slice(0, 12);
		return J(L(n, [[j(G(e.settings, "prices"))], [G(e.settings, t.length ? "prices.pick" : "empty")]]), [...t.map(([e, t]) => [{
			text: `${o(t[0])} (${t.length})`,
			callback_data: `p:${A(e)}`
		}]), q(e)]);
	}
	let u = s(c).slice(0, 8), d = u.map((e, t) => {
		let r = e.supplier;
		return [
			`${t + 1}. ${j(n.both({
				minor: e.price.minor,
				currency: e.price.currency
			}, e.price.ils))}${P(n, e) ? ` · ${P(n, e)}` : ""}`,
			M([r && N(n, r.name), r && (r.credibility === null ? n.t("credibility.none") : n.t("credibility", { n: r.credibility }))]),
			I(n, {
				...e.shipping,
				cost_ils: null
			})
		];
	});
	return J(L(n, [[j(w(o(u[0]))), G(e.settings, "prices.lead")], ...d]), [
		...z(u.map((e, t) => ({
			text: `${t + 1}`,
			callback_data: `c:${A(e.id)}:prices:0`
		})), 4),
		[{
			text: n.t("button.compare"),
			url: O.prices(u[0].product.id)
		}],
		[{
			text: n.t("button.back"),
			callback_data: "l:prices:0"
		}, ...q(e)]
	]);
}
var Y = 8;
function ul(e, t, n) {
	let r = K(e), i = e.data.suppliers.filter((e) => a(e) && (t === "suppliers" || C(e[t]) === !0)).toSorted((e, t) => (t.credibility ?? -1) - (e.credibility ?? -1) || e.name.localeCompare(t.name)), o = Math.min(n, Math.max(0, Math.ceil(i.length / Y) - 1)), s = i.slice(o * Y, (o + 1) * Y), c = s.map((e, t) => `${o * Y + t + 1}. ${j(N(r, e.name))} ${M([r.country(e.country), e.credibility === null ? r.t("credibility.none") : r.t("credibility", { n: e.credibility })])}`);
	return J(L(r, [[j(G(e.settings, t)), i.length ? G(e.settings, "count", {
		from: o * Y + 1,
		to: o * Y + s.length,
		n: i.length
	}) : G(e.settings, "empty")], c]), [
		...z(s.map((e, n) => ({
			text: `${o * Y + n + 1}`,
			callback_data: `s:${e.id}:${t}:${o}`
		})), 4),
		il(e, `l:${t}`, o, i.length, Y),
		q(e)
	]);
}
function dl(e, t, n, r) {
	let i = K(e), a = [...n ? [{
		text: i.t("button.back"),
		callback_data: `l:${n}:${r ?? 0}`
	}] : [], ...q(e)], o = e.data.suppliers.find((e) => e.id === t);
	if (!o) return J(G(e.settings, "gone"), [a]);
	let s = e.data.cards.filter((e) => e.active && e.supplier?.id === t).toSorted(f).slice(0, 5), c = k(o.url);
	return J(L(i, [
		F(i, o),
		[I(i, o)],
		...s.map((e, t) => [`${t + 1}. ${ei(i, e)}`])
	]), [
		s.map((e, t) => ({
			text: `${t + 1}`,
			callback_data: `c:${A(e.id)}`
		})),
		c ? [{
			text: i.t("button.buy"),
			url: c,
			style: "primary"
		}] : [],
		[
			{
				text: i.t("button.shop"),
				url: O.shop(t)
			},
			{
				text: i.t("button.reviews"),
				url: O.reviews(t)
			},
			{
				text: i.t("button.shipping"),
				url: O.shipping(t)
			}
		],
		[{
			text: i.t(e.marks.muted.has(t) ? "button.muted" : "button.mute"),
			callback_data: `mu:${t}`
		}],
		a
	]);
}
function eu(e, t) {
	let n = K(e).pick(t.title);
	if (e.data.releases.filter((t) => K(e).pick(t.title) === n).length < 2) return w(n);
	let r = /naruto-cardgame\.com\/(jp|en)\//.exec(t.url ?? "")?.[1];
	return w(n) + (r ? ` ${r === "jp" ? "🇯🇵" : "🇬🇧"}` : "");
}
function tu(e) {
	let t = K(e), n = W(e.now), r = e.data.releases.filter((e) => e.date >= n).toSorted((e, t) => e.date.localeCompare(t.date)).slice(0, 12);
	return J(L(t, [[j(G(e.settings, "releases"))], ...r.length ? r.map((n) => [`${j(t.day(n.date))}`, `${k(n.url) ? `<a href="${w(n.url)}">${eu(e, n)}</a>` : eu(e, n)}`]) : [[G(e.settings, "releases.none")]]]), [q(e)]);
}
function nu(e) {
	let t = K(e), n = e.health, r = n?.worker.status ?? null, i = n?.counts;
	return J(L(t, [
		[`${r === "ok" ? "🟢" : r === "late" ? "🟡" : r === "stopped" ? "🔴" : "⚪"} ${j(G(e.settings, r ? `status.${r}` : "status.unknown"))}`],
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
		n?.incidents?.length ? [j(G(e.settings, "status.incidents")), ...n.incidents.slice(0, 3).map((e) => `• ${t.moment(e.at)}: ${w(t.pick(e.what))}`)] : [],
		[`<i>${G(e.settings, "status.polling")}</i>`]
	]), [[{
		text: t.t("button.health"),
		url: O.health
	}], q(e)]);
}
var ru = /* @__PURE__ */ new Set([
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
]), iu = /* @__PURE__ */ new Set([
	"booster_box",
	"booster_case",
	"starter_display",
	"display"
]);
function au(e, t) {
	let n = K(e), r = [...new Map(e.recent.filter((n) => s(n) && Date.parse(n.at) >= t && b(n).some((e) => ru.has(e)) && !e.marks.muted.has(n.card?.supplier?.id ?? n.supplier?.id ?? "") && !n.tags?.some((e) => e === "test" || e === "roundup")).toReversed().map((e) => [e.key, e])).values()].toSorted((e, t) => e.priority - t.priority || t.at.localeCompare(e.at)), i = (e) => C(e.shipping.israel) || C(e.shipping.shipmycards) ? 2 : C(e.shipping.israel) === !1 && C(e.shipping.shipmycards) !== null ? 0 : 1, o = (t, n) => e.data.cards.filter((n) => n.active && l.has(n.purchase.state) && t(n) && a(n.supplier) && n.price.minor !== null && n.price.kind !== "deposit" && i(n) > 0 && !e.marks.muted.has(n.supplier?.id ?? "")).toSorted((e, t) => Number(c(t)) - Number(c(e)) || (e.price.premium ?? 999) - (t.price.premium ?? 999) || i(t) - i(e) || (e.price.ils ?? 1e9) - (t.price.ils ?? 1e9)).slice(0, n), u = o((e) => p(e) && iu.has(e.product.unit ?? ""), 3), d = e.settings.categories.includes("one_piece") ? o(m, 2) : [], f = [...u, ...d], h = (e) => [`${f.indexOf(e) + 1}. ${ei(n, e)}`, I(n, {
		...e.shipping,
		cost_ils: null
	})], g = e.data.cards.filter((t) => a(t.supplier) && (p(t) || m(t) && e.settings.categories.includes("one_piece"))), _ = (e) => g.filter((t) => e(t.active ? t.purchase.state : "sold_out")).length, v = e.health?.worker.last_ok_at ?? e.data.generated_at, y = r.slice(0, 5), x = W(e.now), S = e.data.cards.filter((t) => t.active && p(t) && a(t.supplier) && t.purchase.deadline && t.purchase.deadline >= x && t.purchase.deadline <= W(e.now + 2592e5)).toSorted((e, t) => e.purchase.deadline.localeCompare(t.purchase.deadline)).slice(0, 2);
	return {
		...J(L(n, [
			[`🧭 ${j(G(e.settings, "round.title"))} · ${n.moment(new Date(e.now).toISOString())}`],
			r.length ? [
				j(G(e.settings, "round.news")),
				...y.map((e) => `${n.category(e.category).icon} ${w(n.pick(e.title))}`),
				r.length > y.length ? G(e.settings, "round.more", { n: r.length - y.length }) : ""
			].filter(Boolean) : [G(e.settings, "round.quiet", { when: n.moment(v) })],
			...u.length ? [] : [[G(e.settings, "round.none")]],
			...u.length ? [[j(G(e.settings, "round.now"))], ...u.map(h)] : [],
			...d.length ? [[j(G(e.settings, "onepiece"))], ...d.map(h)] : [],
			[`👀 ${G(e.settings, "round.watched", {
				open: _((e) => l.has(e)),
				soon: _((e) => !l.has(e) && e !== "sold_out"),
				out: _((e) => e === "sold_out")
			})}`],
			S.map((t) => `⏰ ${n.day(t.purchase.deadline)}: ${G(e.settings, "digest.closes", {
				name: M([w(t.product.code ?? t.product.name), n.unit(t.product.unit)]),
				shop: N(n, t.supplier?.name ?? "")
			})}`)
		]), [
			f.map((e, t) => ({
				text: `${t + 1}`,
				callback_data: `c:${A(e.id)}`
			})),
			[{
				text: n.t("button.app"),
				web_app: { url: O.app(e.settings, "boxes") },
				style: "primary"
			}],
			q(e)
		]),
		photo: e.settings.images && u[0] ? it(u[0].product.id, u[0].product.unit) : null
	};
}
var ou = 12096e5;
function su(e, t = !1) {
	let n = K(e), r = e.recent.filter((e) => {
		let t = e.card?.supplier ?? e.supplier;
		return !t || a(t);
	}), i = /* @__PURE__ */ new Map();
	for (let e of new Map(r.map((e) => [`${e.category}|${e.key}`, e])).values()) v(e.category) && i.set(e.category, (i.get(e.category) ?? 0) + 1);
	let o = _.filter((e) => i.has(e)).map((e) => `${n.category(e).icon} ${n.category(e).name}: ${j(String(i.get(e)))}`), s = [...new Map(r.filter((e) => e.card?.active && e.category !== "needs_verification").map((e) => [e.card.id, e])).values()].toSorted((e, t) => e.priority - t.priority || f(e.card, t.card)).slice(0, 5), c = r.filter((e) => !e.card && [
		"official",
		"new_product",
		"risk",
		"shipping_update"
	].includes(e.category)).slice(0, 5), l = W(e.now), u = W(e.now + ou), d = [...e.data.releases.filter((e) => e.date >= l && e.date <= u).map((t) => ({
		date: t.date,
		text: eu(e, t)
	})), ...e.data.cards.filter((e) => e.active && p(e) && a(e.supplier) && e.purchase.deadline && e.purchase.deadline >= l && e.purchase.deadline <= u).map((t) => ({
		date: t.purchase.deadline,
		text: G(e.settings, "digest.closes", {
			name: M([w(t.product.code ?? t.product.name), n.unit(t.product.unit)]),
			shop: N(n, t.supplier?.name ?? "")
		})
	}))].toSorted((e, t) => e.date.localeCompare(t.date)).slice(0, 6), m = e.health?.counts?.sources_failing;
	return J(L(n, [
		[t && `🧪 <i>${n.t("example")}</i>`, `📰 ${j(G(e.settings, "digest.title"))} · ${n.day(new Date(e.now).toISOString())}`].filter((e) => !!e),
		o.length ? o : [G(e.settings, "digest.quiet")],
		s.length ? [j(G(e.settings, "digest.best")), ...s.map((e, t) => `${t + 1}. ${ei(n, e.card)}`)] : [],
		c.map((e) => `${n.category(e.category).icon} ${w(n.pick(e.title))}`),
		d.length ? [j(G(e.settings, "digest.dates")), ...d.map((e) => `📅 ${n.day(e.date)}: ${e.text}`)] : [],
		m ? [`⚠️ ${G(e.settings, "digest.failed", { n: m })}`] : []
	]), [
		t ? [] : s.map((e, t) => ({
			text: `${t + 1}`,
			callback_data: `c:${A(e.card.id)}`
		})),
		[{
			text: G(e.settings, "digest.report"),
			url: O.report(l)
		}],
		q(e)
	]);
}
var cu = (e) => `${String(e).padStart(2, "0")}:00`, lu = (e, t) => G(e, t ? "on" : "off"), uu = [
	{
		id: "language",
		text: (e) => G(e, "set.language"),
		press: (e) => ({ language: e.language === "he" ? "en" : "he" })
	},
	{
		id: "currency",
		text: (e) => G(e, "set.currency", { x: e.currency }),
		press: (e) => ({ currency: X(es, e.currency) })
	},
	{
		id: "detail",
		text: (e) => G(e, "set.detail", { x: G(e, `detail.${e.detail}`) }),
		press: (e) => ({ detail: X(ts, e.detail) })
	},
	{
		id: "images",
		text: (e) => G(e, "set.images", { x: lu(e, e.images) }),
		press: (e) => ({ images: !e.images })
	},
	{
		id: "frequency",
		text: (e) => G(e, "set.frequency", { x: G(e, `frequency.${e.frequency}`) }),
		press: (e) => ({ frequency: X(ns, e.frequency) })
	},
	{
		id: "digest",
		text: (e) => G(e, "set.digest", { x: e.digest === null ? G(e, "off") : cu(e.digest) }),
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
		text: (e) => G(e, "set.quiet", { x: e.quiet ? `⁦${cu(e.quiet.from)}–${cu(e.quiet.to)}⁩` : G(e, "off") }),
		press: (e) => ({ quiet: du[(du.findIndex((t) => t?.from === e.quiet?.from && t?.to === e.quiet?.to) + 1) % du.length] })
	},
	{
		id: "urgent",
		text: (e) => G(e, "set.urgent", { x: lu(e, e.urgent) }),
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
		press: (e) => ({ destinations: X(rs, e.destinations) })
	}
], du = [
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
function ed(e, t, n = "") {
	if (t === "mode") return Object.hasOwn(S, n) ? {
		...e,
		categories: [...S[n]]
	} : null;
	if (t === "category") return v(n) ? {
		...e,
		categories: _.filter((t) => t === n !== e.categories.includes(t))
	} : null;
	let r = uu.find((e) => e.id === t);
	return r ? {
		...e,
		...r.press(e)
	} : null;
}
var td = (e, t) => {
	let n = as(t);
	return [
		`${G(t, "set.mode")}: ${j(G(t, n ? `mode.${n}` : "mode.own"))}`,
		...n ? [] : [t.categories.map((t) => e.category(t).name).join(", ") || G(t, "off")],
		...uu.map((e) => e.text(t))
	];
};
function nd(e) {
	let t = e.settings, n = as(t);
	return J(L(K(e), [[`⚙️ ${j(G(t, "set.title"))}`, G(t, "set.lead")], [`${G(t, "set.mode")}: ${j(G(t, n ? `mode.${n}` : "mode.own"))}`]]), [
		Object.keys(S).map((e) => ({
			text: G(t, `mode.${e}`),
			callback_data: `st:mode:${e}`,
			...e === n && { style: "success" }
		})),
		[{
			text: G(t, "set.categories", { n: t.categories.length }),
			callback_data: "sc"
		}],
		...z(uu.map((e) => ({
			text: e.text(t),
			callback_data: `st:${e.id}`
		})), 1),
		[{
			text: G(t, "set.site"),
			url: `${E}#/alerts?bot=${ds(t)}`
		}],
		q(e)
	]);
}
function rd(e) {
	let t = e.settings, n = K(e), r = _.map((e) => ({
		text: `${t.categories.includes(e) ? "✅" : "▫️"} ${g[e][t.language === "he" ? 2 : 1]}`,
		callback_data: `st:category:${e}`
	}));
	return J(L(n, [[j(G(t, "set.categories", { n: t.categories.length }))], [G(t, "set.lead")]]), [...z(r, 2), [{
		text: n.t("button.back"),
		callback_data: "l:settings:0"
	}, ...q(e)]]);
}
function id(e) {
	return J(L(new T(e), [[j(G(e, "set.proposed"))], td(new T(e), e)]), [[{
		text: G(e, "set.apply"),
		callback_data: `ap:${ds(e)}`,
		style: "success"
	}, {
		text: G(e, "set.cancel"),
		callback_data: "l:settings:0"
	}]]);
}
function ad(e, t) {
	let n = K(e), r = e.settings, i = ta(t, {
		products: e.data.products,
		shops: e.data.suppliers.map((e) => ({
			id: e.id,
			name: e.name,
			site: e.url
		}))
	}, new Date(e.now));
	if (!i.about) return J(G(r, "post.other"), [q(e)]);
	let a = (e) => e[+!!n.he], o = (t) => N(n, e.data.suppliers.find((e) => e.id === t)?.name ?? t), s = e.data.cards.find((e) => e.product.id === i.product && e.product.unit === i.unit && e.price.reference), c = s?.price.reference ?? null, l = (t) => {
		let n = t.currency === "ILS" ? 1 : e.data.rates[t.currency];
		return n ? t.minor / (t.currency === "JPY" || t.currency === "KRW" ? 1 : 100) * n : null;
	}, u = i.price && (i.quantity ?? 1) === 1 ? l(i.price) : null, d = c && l(c), f = u !== null && d ? (u / d - 1) * 100 : null, p = na(i, f), m = e.data.products.find((e) => e.id === p.product), h = f === null || !c ? null : {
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
	return J(L(n, [
		[G(r, "post.title"), `${g} ${j(a(ti[p.verdict]))}`],
		[
			M([
				m && n.keep(w(m.code ?? m.name)),
				n.unit(p.unit),
				p.language && n.edition(p.language),
				p.quantity && `×${p.quantity}`
			]) || null,
			p.price && `💰 ${j(n.both(p.price))}${h ? ` · ${P(n, h)}` : ""}`,
			p.deadline && `⏰ ${n.t("deadline", { date: n.day(p.deadline) })}`,
			p.shop && `🏪 ${G(r, "post.shop", { name: o(p.shop) })}`,
			...p.named.slice(0, 3).map((e) => `🏪 ${G(r, "post.named", { name: o(e) })}`)
		],
		p.warnings.length ? [j(G(r, "post.risks")), ...p.warnings.map((e) => `⚠️ ${a(ni[e])}`)] : [],
		p.missing.length ? [j(G(r, "post.missing")), ...p.missing.map((e) => `• ${a(ri[e])}`)] : [],
		[`<i>${G(r, "post.kept")}</i>`]
	]), [[...p.product ? [{
		text: n.t("button.compare"),
		url: O.prices(p.product)
	}] : [], ...p.shop ? [{
		text: n.t("button.shop"),
		callback_data: `s:${p.shop}`
	}] : []], q(e)]);
}
function od(e, t, n = 0) {
	switch (t) {
		case "start":
		case "menu": return uc(e);
		case "help": return el(e);
		case "prices": return ll(e, null);
		case "israel":
		case "usa":
		case "shipmycards":
		case "suppliers": return ul(e, t, n);
		case "releases": return tu(e);
		case "status": return nu(e);
		case "daily": return su(e);
		case "settings": return nd(e);
		default: return rl(e, t) ? al(e, t, n) : null;
	}
}
// telegram/deliver.ts
var sd = 36e5, cd = 72 * sd, ld = 10, ud = 40, dd = 8, ef = /* @__PURE__ */ new Set([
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
async function tf({ call: t, chat: n }, i, a) {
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
async function nf(e, t, n = NaN) {
	let { store: r } = e, { settings: i, marks: a, now: o } = t, s = {
		rates: t.data.rates,
		marks: a
	}, c = await r.take(o, ud), l = [], u = [], d = [];
	for (let e of c) {
		let t = JSON.parse(e.json);
		if (t.key === "health:monitoring" || t.category === "digest" || t.tags?.includes("roundup")) {
			u.push({
				id: e.id,
				status: "skipped",
				note: "said by the bot itself"
			});
			continue;
		}
		let s = Number.isFinite(n) && ae(t, n, o), c = t.tags?.includes(te);
		if (s && await r.superseded(t)) {
			u.push({
				id: e.id,
				status: "skipped",
				note: "superseded"
			});
			continue;
		}
		if (c && !s) {
			u.push({
				id: e.id,
				status: "skipped",
				note: "radar off or stale"
			});
			continue;
		}
		let f = s ? nc({
			...t,
			category: s
		}, i, a, o, !0, !0) : nc(t, i, a, o, e.status !== "new");
		s && f.send === "now" && (ef.has(t.category) || (t.category = s), t.tags = [...t.tags ?? [], "radar"]), o - Date.parse(t.at) > cd ? u.push({
			id: e.id,
			status: "dead",
			note: "too old"
		}) : f.send === "later" ? u.push({
			id: e.id,
			status: "later",
			next_at: f.at
		}) : c && f.send === "no" ? u.push({
			id: e.id,
			status: "skipped",
			note: f.because
		}) : f.send === "no" ? d.push({
			row: e,
			event: t,
			because: f.because
		}) : l.push({
			row: e,
			event: t
		});
	}
	await r.settle(u, o);
	for (let { row: t, event: n, because: a } of d) {
		let c = n.card && a !== "muted" ? await r.earlier(n.key) : null;
		if (c?.alone && n.card) {
			let a = JSON.parse(c.json), l = !n.card.active || n.card.purchase.state === "sold_out";
			try {
				await tf(e, c.message_id, sr({
					...n,
					category: a.category
				}, i, s, l)), await r.settle([{
					id: t.id,
					status: "edited"
				}], o);
				continue;
			} catch (e) {
				if (rf(e)) {
					await r.settle([af(t, e, o)], o);
					continue;
				}
			}
		}
		await r.settle([{
			id: t.id,
			status: "skipped",
			note: a
		}], o);
	}
	l.sort((e, t) => e.event.priority - t.event.priority || e.event.at.localeCompare(t.event.at));
	let f = l.length > dd ? l.filter((e) => e.event.critical) : l, p = l.filter((e) => !f.includes(e));
	for (let [t, n] of f.entries()) {
		let a = await r.earlier(n.event.key);
		try {
			let t = await Z(e, sr(n.event, i, s), a?.message_id);
			await r.settle([{
				id: n.row.id,
				status: "sent",
				message_id: t,
				alone: !0
			}], o);
		} catch (e) {
			let i = rf(e) ? [...f.slice(t), ...p] : [n];
			if (await r.settle(i.map((t) => af(t.row, e, o, t === n)), o), i.length > 1 || rf(e)) return;
		}
	}
	for (let t = 0; t < p.length; t += 10) {
		let n = p.slice(t, t + 10);
		try {
			let t = await Z(e, dr(n.map((e) => e.event), i, s));
			await r.settle(n.map((e) => ({
				id: e.row.id,
				status: "sent",
				message_id: t
			})), o);
		} catch (e) {
			await r.settle(p.slice(t).map((t) => af(t.row, e, o)), o);
			return;
		}
	}
}
var rf = (t) => !(t instanceof e) || t.code === 0 || t.code === 429 || t.code >= 500 || t.code === 401 || t.code === 403;
function af(t, n, r, i = !0) {
	let a = n instanceof Error ? n.message.slice(0, 200) : "error", o = n instanceof e && n.retryAfter ? n.retryAfter * 1e3 : Math.min(2 ** t.attempts * 6e4, 6 * sd), s = i && t.attempts + 1 >= ld;
	return {
		id: t.id,
		status: s ? "dead" : "retry",
		next_at: r + o,
		failed: i,
		note: a
	};
}
function of({ digest: e }, t, n) {
	if (e === null || t === W(n)) return !1;
	let r = U(n);
	return r >= e && r <= e + 5;
}
async function sf(e, t) {
	await Z(e, su(t)), await e.store.put("digest_day", W(t.now));
}
var cf = [
	8,
	11,
	14,
	17,
	20,
	23
];
function lf(e, t, n) {
	let r = U(n);
	if (!e.categories.includes("roundup") || e.quiet && rc(e.quiet, r) || r < cf[0]) return null;
	let i = `${W(n)} ${cf.findLast((e) => e <= r)}`;
	return t?.startsWith(i + " ") ? null : i;
}
async function uf(e, t, n, r) {
	let i = Number(r?.split(" ")[2] ?? 0);
	await Z(e, au(t, Math.max(i, t.now - 24 * sd))), await e.store.put("round", `${n} ${t.now}`);
}
async function df(e, t, n, r, i) {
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
	return t.categories.includes("health") && await Z(e, sr({
		id: "watch",
		key: "health:monitor",
		at: l,
		category: "health",
		priority: 1,
		title: c
	}, t)), await (s ? e.store.put("stopped_since", a) : e.store.drop("stopped_since")), s;
}
var ep = (e) => (/* @__PURE__ */ new Date(e - cd)).toISOString(), tp = (e) => {
	let t = [...e.replace(/[\p{C}\p{Z}\s]+/gu, " ").trim()];
	return t.length > 200 ? `${t.slice(0, 199).join("")}…` : t.join("");
};
function np(e) {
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
var rp = (e) => new URL(e).hostname.replace(/^www\./, "");
function ip(e, t) {
	let n = t.filter((t) => {
		let n = k(t.url);
		return n && /^\/(?:[a-z]{2}(?:[-_][a-z]{2})?\/?)?$/i.test(new URL(n).pathname) && (e === rp(n) || e.endsWith(`.${rp(n)}`));
	});
	return n.length === 1 ? n[0] : null;
}
function ap(e, t, n, r) {
	let i = new T(n, t.rates), a = /@([a-z0-9.-]+\.[a-z0-9-]{2,})>?\s*$/i.exec(e.from)?.[1]?.toLowerCase() ?? null, o = a ? ip(a, t.suppliers) : null;
	if (o && r.has(o.id)) return null;
	let s = (e) => `<code>${w(tp(e))}</code>`, c = k(o?.url);
	return {
		text: L(i, [[
			`📬 ${o ? j(i.t("mail.from", { name: N(i, o.name) })) : i.t("mail.from", { name: s(a ?? "?") })}`,
			o ? null : `✍️ ${s(e.from.replace(/<[^<>]*>\s*$/, ""))}`,
			tp(e.subject) && s(e.subject),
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
			url: O.shop(o.id)
		}]] : []
	};
}
// telegram/examples.ts
var op = {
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
function sp(e = /* @__PURE__ */ new Date()) {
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
		supplier: op,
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
var cp = (e) => ({
	minor: e,
	currency: "USD"
}), lp = {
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
			before: cp(13900),
			after: cp(10900)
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
		supplier: op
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
		supplier: op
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
			...op,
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
}, up = /* @__PURE__ */ new Set([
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
function dp(e, t = /* @__PURE__ */ new Date()) {
	let n = sp(t), r = lp[e]?.(n);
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
		card: up.has(e) ? null : {
			...n,
			...r?.card
		}
	};
}
var em = (e = /* @__PURE__ */ new Date()) => [
	"price_drop",
	"new_supplier",
	"shipping_update",
	"sealed_case"
].map((t) => dp(t, e)), tm = "('new', 'later', 'retry', 'sending')", nm = class {
	db;
	constructor(e) {
		this.db = e;
	}
	async memory() {
		let [e, t] = await this.db.batch([this.db.prepare("SELECT key, value FROM meta"), this.db.prepare("SELECT kind, id FROM marks")]), n = new Map(e.results.map((e) => [e.key, e.value])), r = (e) => new Set(t.results.filter((t) => t.kind === e).map((e) => e.id)), i = n.get("settings");
		return {
			meta: n,
			settings: tc(i ? JSON.parse(i) : null),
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
		let { results: n } = await this.db.prepare("SELECT value AS id FROM json_each(?) WHERE NOT EXISTS (SELECT 1 FROM events WHERE id = value)").bind(JSON.stringify(e.map((e) => e.id))).all(), r = new Set(n.map((e) => e.id)), i = e.filter((e) => r.has(e.id)).map((e) => ({
			id: e.id,
			key: e.key,
			at: e.at,
			category: e.category,
			json: JSON.stringify(e)
		}));
		for (let e = 0; e < i.length; e += 100) await this.db.prepare("INSERT OR IGNORE INTO events (id, key, at, category, json, status)\n          SELECT value->>'id', value->>'key', value->>'at', value->>'category', value->>'json', CASE WHEN value->>'at' < ? THEN 'old' ELSE 'new' END FROM json_each(?)").bind(t, JSON.stringify(i.slice(e, e + 100))).run();
	}
	async take(e, t) {
		let { results: n } = await this.db.prepare(`UPDATE events SET status = 'sending', next_at = ?, note = status WHERE id IN (SELECT id FROM events WHERE status IN ${tm} AND next_at <= ? ORDER BY at LIMIT ?) RETURNING id, key, json, note AS status, attempts`).bind(e + 6e5, e, t).all();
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
	async due(e) {
		return await this.db.prepare(`SELECT 1 AS yes FROM events WHERE status IN ${tm} AND next_at <= ? LIMIT 1`).bind(e).first() !== null;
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
		let t = await this.db.prepare(`SELECT SUM(status = 'sent' AND sent_at > ?1) AS sent, SUM(status IN ${tm}) AS waiting, SUM(status = 'dead' AND at > ?2) AS failed FROM events`).bind(e - 864e5, (/* @__PURE__ */ new Date(e - 864e5)).toISOString()).first();
		return {
			sent: t?.sent ?? 0,
			waiting: t?.waiting ?? 0,
			failed: t?.failed ?? 0
		};
	}
}, rm = (e) => Array.from(new Uint8Array(e), (e) => e.toString(16).padStart(2, "0")).join(""), im = (e) => new TextEncoder().encode(e), Q = async (e) => rm(await crypto.subtle.digest("SHA-256", im(e)));
async function am(e) {
	let t = await crypto.subtle.importKey("raw", im(e), {
		name: "HMAC",
		hash: "SHA-256"
	}, !1, ["sign"]);
	return rm(await crypto.subtle.sign("HMAC", t, im("tcg-ma webhook")));
}
var om = {
	version: 1,
	generated_at: "",
	rates: {},
	cards: [],
	suppliers: [],
	products: [],
	releases: []
};
async function sm(e, t) {
	let n = await fetch(`${e.DATA}/${t}.json`, { cf: {
		cacheTtl: 60,
		cacheEverything: !0
	} }).catch(() => null);
	return n?.ok ? await n.json().catch(() => null) : null;
}
async function $(e, t, n, r, i) {
	let [a, o, s, c] = await Promise.all([
		sm(e, "cards"),
		i.health ? sm(e, "health") : null,
		i.news ? t.since((/* @__PURE__ */ new Date(r - 864e5)).toISOString()) : [],
		i.health ? t.delivery(r) : {
			sent: 0,
			waiting: 0,
			failed: 0
		}
	]);
	return {
		data: a ?? om,
		found: a !== null,
		health: o,
		recent: s,
		delivery: c,
		settings: n.settings,
		marks: n.marks,
		now: r
	};
}
var cm = /* @__PURE__ */ new Set(["restocks", "daily"]), lm = /* @__PURE__ */ new Set(["status", "daily"]), um = /* @__PURE__ */ new Set([
	"settings",
	"help",
	"status",
	"start",
	"menu"
]);
async function dm(e, t, n, r, i, a) {
	let o = await $(e, t, n, a, {
		news: cm.has(r),
		health: lm.has(r)
	});
	return !o.found && !um.has(r) ? {
		text: G(n.settings, "nodata"),
		photo: null,
		buttons: [[{
			text: new T(n.settings).t("button.menu"),
			callback_data: "m"
		}]]
	} : od(o, r, i);
}
async function eh(e, t, n, r) {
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
		s === "start" && c.startsWith("pair_") && t && r < t.until && await Q(c.slice(5)) === t.hash ? (await i.put("owner", String(a)), await i.drop("pair"), await l(u("paired")), await l(await dm(e, i, o, "menu", 0, r))) : s === "start" && await l(u("private"));
	} else {
		if (s === "start" && c.startsWith("pair_")) return void await l(u("paired"));
		if (s === "start" && c.startsWith("set_")) {
			let e = ec(c.slice(4));
			await l(e ? id(e) : u("set.bad"));
		} else if (s === "start" && c.startsWith("test_")) {
			let t = c.slice(5), n = await $(e, i, o, r, {});
			if (t === "daily") return void await l(su({
				...n,
				recent: em(new Date(r)),
				health: null
			}, !0));
			await l(sr(dp(v(t) ? t : _[0], new Date(r)), o.settings, {
				rates: n.data.rates,
				example: !0
			}));
		} else if (s.toLowerCase() === "radar" || s === "start" && c === "radar") await l(await ie(i, o.meta.has(ee), c.toLowerCase(), r, o.settings.language));
		else if (s.toLowerCase() === "mail") {
			if (c.toLowerCase() !== "new") return void await l(dc(o.settings, {
				ready: o.meta.has("mail_key"),
				last: await i.lastMail()
			}));
			let t = rm(crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(32)).buffer);
			await i.put("mail_key", await Q(t)), await l(dc(o.settings, {
				address: new URL("/mail", e.ADDRESS).href,
				key: t
			}));
		} else if (s) await l(await dm(e, i, o, s.toLowerCase(), 0, r) ?? u("unknown"));
		else {
			let t = [n.text ?? n.caption ?? "", ...(n.entities ?? n.caption_entities ?? []).flatMap((e) => e.url ?? [])].join("\n").trim();
			await l(t ? ad(await $(e, i, o, r, {}), t) : u("post.empty"));
		}
	}
}
var th = {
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
async function nh(e, t, n, r) {
	let { store: i, call: a } = t, o = await i.memory(), { message: s } = n, c = (e) => a("answerCallbackQuery", {
		callback_query_id: n.id,
		...e && { text: e }
	}).catch(() => null);
	if (!s || s.chat.type !== "private" || String(s.chat.id) !== o.meta.get("owner")) return void await c(G(o.settings, "private"));
	let l = {
		...t,
		chat: s.chat.id
	}, [u = "", d = "", f, p] = (n.data ?? "").split(":"), m = (e) => Promise.all([c(), e && (s.photo ? Z(l, e, s.message_id) : tf(l, s.message_id, e))]), h = () => $(e, i, o, r, {}), g = th[u];
	if (g) {
		let e = d;
		if (u === "sv" && (e = o.marks.saved.values().find((e) => A(e) === d) ?? (await h()).data.cards.find((e) => A(e.id) === d)?.id), !e) return void await c(G(o.settings, "gone"));
		let t = await i.toggle(g.kind, e, r), l = new T(o.settings).t(t ? g.on : g.off), f = (s.reply_markup?.inline_keyboard ?? []).map((e) => e.map((e) => e.callback_data === n.data ? {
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
		...rh(o, r),
		settings: e
	});
	switch (u) {
		case "m":
			await m(uc(await h()));
			return;
		case "l":
			await m(await dm(e, i, o, d, Number(f) || 0, r));
			return;
		case "c":
			await m(cl(await h(), d, f, p));
			return;
		case "p":
			await m(ll(await h(), d));
			return;
		case "s":
			await m(dl(await h(), d, f, p));
			return;
		case "sc":
			await m(rd(rh(o, r)));
			return;
		case "st": {
			let e = ed(o.settings, d, f);
			await (e ? _(e).then((e) => m(d === "category" ? rd(e) : nd(e))) : c());
			return;
		}
		case "ap": {
			let e = ec(d);
			if (!e) return void await c(G(o.settings, "set.bad"));
			let t = await _(e);
			await Promise.all([c(G(e, "set.applied")), tf(l, s.message_id, nd(t))]);
			return;
		}
		default: await c();
	}
}
var rh = (e, t) => ({
	data: om,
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
}), ih = (e) => lc.map((t) => ({
	command: t,
	description: G({ language: e }, t)
}));
async function ah(e, t, n, r, i) {
	let a = ih("he"), o = await Q([
		n,
		await Q(t),
		JSON.stringify(a),
		O.app(is, "cases")
	].join());
	r.get("registered") !== o && (await e("setMyCommands", { commands: a }), await e("setMyCommands", {
		commands: ih("en"),
		language_code: "en"
	}), await e("setWebhook", {
		url: n,
		secret_token: await am(t),
		allowed_updates: ["message", "callback_query"],
		max_connections: 5
	}), await e("setChatMenuButton", { menu_button: {
		type: "web_app",
		text: "TCG MA",
		web_app: { url: O.app(is, "cases") }
	} }), await i.put("registered", o));
}
var oh = 18e5, sh = 18e4;
async function ch(e, t, n, r, i, a) {
	let [o, s, c, l] = i ? [
		"monitor.yml",
		"started_at",
		oh,
		{ inputs: { planned: "true" } }
	] : [
		"quick.yml",
		"quick_at",
		sh,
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
async function lh(e, t, n = "") {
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
async function uh(e, t, n, r) {
	let i = new nm(e.DB), a = await i.memory();
	await ah(r, e.TELEGRAM_BOT_TOKEN, t, a.meta, i);
	let o = await lh(e, a.meta.get("outbox_tag"));
	if (o) {
		let { events: e } = await o.json(), t = a.meta.get("from") ?? new Date(n).toISOString();
		await i.add(e, t > ep(n) ? t : ep(n)), a.meta.has("from") || await i.put("from", t), await i.put("outbox_tag", o.headers.get("etag") ?? "");
	}
	let s = Number(a.meta.get("owner"));
	if (!s) return;
	let c = {
		call: r,
		chat: s,
		store: i
	}, l = Number(a.meta.get(ee));
	if (Number.isFinite(l)) try {
		let t = await lh(e, a.meta.get("radar_tag"), "one-piece/");
		if (t) {
			let { events: e } = await t.json();
			await i.cancelOldRadar(e), await i.add(oe(e, l, n), ep(n)), await i.put("radar_tag", t.headers.get("etag") ?? "");
		}
	} catch {
		console.error("One Piece stock radar unavailable");
	}
	let u = of(a.settings, a.meta.get("digest_day"), n), d = lf(a.settings, a.meta.get("round"), n), f = u || d || await i.due(n) ? await $(e, i, a, n, {
		news: u || d !== null,
		health: !0
	}) : {
		...rh(a, n),
		health: await sm(e, "health")
	}, p = [];
	for (let t of [
		async () => ch(e, c, a.settings, a.meta, await df(c, a.settings, f.health, a.meta, n), n),
		() => nf(c, f, l),
		async () => {
			u && await sf(c, f);
		},
		async () => {
			d && f.data.generated_at && await uf(c, f, d, a.meta.get("round"));
		}
	]) await t().catch((e) => p.push(e));
	await i.put("ticked_at", String(n));
	for (let e of p) console.error(e instanceof Error ? e.message : "error");
}
var dh = 2592e5;
async function eg(t, n, r, i) {
	let { store: a } = n, o = await a.memory(), s = o.meta.get("mail_key"), c = /^Bearer (\S+)$/.exec(r.headers.get("authorization") ?? "")?.[1];
	if (!s || !c || await Q(c) !== s) return 401;
	let l = Number(o.meta.get("owner"));
	if (!l) return 503;
	let u = np(await r.text());
	if (!u) return 400;
	if (!await a.takeMail(u.id, i) || i - Date.parse(u.at) > dh) return 200;
	try {
		let e = ap(u, await sm(t, "cards") ?? om, o.settings, o.marks.muted);
		return e && await Z({
			...n,
			chat: l
		}, e), 200;
	} catch (t) {
		return await a.returnMail(u.id), console.error(t instanceof e ? t.message : "a mail was not told of"), 503;
	}
}
var tg = {
	async fetch(e, n) {
		let { pathname: r } = new URL(e.url), i = n.TELEGRAM_BOT_TOKEN?.trim();
		if (r === "/health" && e.method === "GET") {
			let e = new nm(n.DB), { meta: t } = await e.memory(), r = Number(t.get("ticked_at") ?? 0), a = {
				connected: !!(i && t.get("owner")),
				last_run_at: r ? new Date(r).toISOString() : null,
				delivery: await e.delivery(Date.now())
			};
			return Response.json(a, { headers: {
				"access-control-allow-origin": "https://almogma.github.io",
				"cache-control": "public, max-age=60"
			} });
		}
		if (r === "/mail" && e.method === "POST" && i) return new Response(null, { status: await eg(n, {
			call: t(i),
			store: new nm(n.DB)
		}, e, Date.now()) });
		if (r !== "/telegram" || e.method !== "POST" || !i) return new Response(null, { status: 404 });
		let [a, o] = await Promise.all([Q(e.headers.get("x-telegram-bot-api-secret-token") ?? ""), am(i).then(Q)]);
		if (a !== o) return new Response(null, { status: 403 });
		let s = await e.json(), c = {
			call: t(i),
			store: new nm(n.DB)
		};
		try {
			s.message ? await eh(n, c, s.message, Date.now()) : s.callback_query && await nh(n, c, s.callback_query, Date.now());
		} catch (e) {
			console.error(e instanceof Error ? e.message : "error");
		}
		return new Response(null, { status: 200 });
	},
	async scheduled(e, n) {
		let r = n.TELEGRAM_BOT_TOKEN?.trim();
		r && await uh(n, n.ADDRESS, e.scheduledTime, t(r));
	}
};
export { tg as default };
