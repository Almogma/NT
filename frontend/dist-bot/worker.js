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
}, c = (e) => {
	let { id: t, product: n, price: r, shipping: i, purchase: a, verification: o } = e ?? {};
	return typeof t == "string" && typeof n?.id == "string" && typeof n.name == "string" && typeof n.language == "string" && !!r && (r.minor === null || Number.isFinite(r.minor)) && !!i && typeof a?.state == "string" && !Number.isNaN(Date.parse(o?.verified_at ?? ""));
}, l = (e) => a(e.supplier) && e.tier !== "needs_verification" && e.tier !== "expired", u = /* @__PURE__ */ new Set(["preorder", "in_stock"]), d = 864e5, f = (e, t) => t - Date.parse(e.verification.verified_at) <= d, p = (e) => e.active && u.has(e.purchase.state) && e.purchase.quantity !== 0, m = (e, t) => p(e) && f(e, t) && !e.held, h = (e) => !e.card || m(e.card, Date.parse(e.at)) || e.category === "risk" || e.category === "sold_out", g = [
	"super_hot",
	"hot",
	"hot_forwarding",
	"interesting",
	"standard",
	"needs_verification",
	"expired"
], _ = new Set(g.slice(0, 3)), v = (e, t) => Number(t?.product.language === "en") - Number(e?.product.language === "en"), y = (e, t) => v(e, t) || Number(l(t)) - Number(l(e)) || Number(u.has(t.purchase.state)) - Number(u.has(e.purchase.state)) || g.indexOf(e.tier) - g.indexOf(t.tier) || (t.verification.score ?? 0) - (e.verification.score ?? 0), b = "one-piece", x = (e) => (e.game ?? "naruto") === "naruto", S = (e) => e.game === "one-piece" && /^(blister(_case)?|premium)$/.test(e.product.unit ?? ""), ee = (e) => /_case$/.test(e.product.unit ?? ""), te = {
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
}, C = Object.keys(te), ne = (e) => Object.hasOwn(te, e), re = /* @__PURE__ */ new Set(["update", "social"]), ie = ({ card: e, category: t, key: n, also: r }) => !e && !!r?.length && (t === "new_supplier" || n === "rest");
function ae(e) {
	let { category: t, tags: n = [] } = e;
	if ((e.game ?? e.card?.game) === "one-piece") return n.includes("push") && (e.card ? S(e.card) : ie(e)) ? ["one_piece"] : [];
	let r = [t, ...n];
	return n.includes("push") ? t === "official" || t === "new_product" && !e.card ? [...r, "official"] : re.has(t) ? [...r, "news"] : oe.has(t) || e.card ? [...r, "trusted_offer"] : r : r;
}
var oe = /* @__PURE__ */ new Set([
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
]), se = {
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
}, ce = /*#__PURE__*/ JSON.parse("[{\"id\":\"forward2me\",\"name\":\"Forward2me\",\"website\":\"https://www.forward2me.com/\",\"warehouses\":[\"GB\",\"US\",\"DE\",\"JP\",\"TR\"],\"ships_to_israel\":null,\"evidence\":[{\"url\":\"https://www.forward2me.com/\",\"checked_at\":\"2026-12-23T11:24:00Z\",\"kind\":\"retailer_page\",\"text\":\"Says it ships worldwide. Israel is not named on its home page.\",\"text_he\":\"מציינת שהיא שולחת לכל העולם. ישראל לא מוזכרת בדף הבית.\",\"quote\":\"Shop in the UK, US, Germany, Japan, or Turkey then ship worldwide.\"}],\"fees\":[],\"restrictions\":[],\"verified_at\":\"2026-12-23T11:24:00Z\",\"tariff\":[]},{\"id\":\"forwardme\",\"name\":\"ForwardMe\",\"website\":\"https://forwardme.com/\",\"warehouses\":[\"US\",\"TR\"],\"ships_to_israel\":true,\"evidence\":[{\"url\":\"https://forwardme.com/shipping/us-to-israel\",\"checked_at\":\"2026-12-23T20:38:00Z\",\"kind\":\"retailer_page\",\"text\":\"Ships directly to Israel with DHL, FedEx and UPS.\",\"text_he\":\"שולחת ישירות לישראל עם DHL, ‏FedEx ו-UPS.\",\"quote\":\"ship directly to Israel with DHL, FedEx, and UPS\"}],\"fees\":[{\"url\":\"https://forwardme.com/shipping/us-to-israel\",\"checked_at\":\"2026-12-23T20:38:00Z\",\"kind\":\"retailer_page\",\"text\":\"Express starts at $24.99 and economy at $9.99.\",\"text_he\":\"משלוח מהיר מתחיל ב-24.99 דולר, וחסכוני ב-9.99 דולר.\",\"quote\":null}],\"restrictions\":[{\"url\":\"https://www.forwardme.com/blog/ship-trading-cards-internationally\",\"checked_at\":\"2026-12-23T20:38:00Z\",\"kind\":\"retailer_page\",\"text\":\"Advises tracked shipping for sealed booster boxes, and insurance for cards worth $100 or more.\",\"text_he\":\"ממליצה על משלוח עם מעקב לבוקסים אטומים, ועל ביטוח לקלפים בשווי 100 דולר ומעלה.\",\"quote\":\"For cards worth $100 or more, shipping insurance is worth it.\"}],\"verified_at\":\"2026-12-23T20:38:00Z\",\"tariff\":[]},{\"id\":\"globalshopaholics\",\"name\":\"Global Shopaholics\",\"website\":\"https://globalshopaholics.com/\",\"warehouses\":[\"US\"],\"ships_to_israel\":true,\"evidence\":[{\"url\":\"https://globalshopaholics.com/il/\",\"checked_at\":\"2026-12-23T20:38:00Z\",\"kind\":\"retailer_page\",\"text\":\"Forwards parcels to Israel from a warehouse in Delaware, where there is no sales tax. Delivery takes 3 to 15 days.\",\"text_he\":\"מעבירה חבילות לישראל ממחסן בדלאוור, שאין בה מס מכירה. המשלוח לוקח 3 עד 15 ימים.\",\"quote\":\"במחסן שלנו במדינת דלאוור\"}],\"fees\":[{\"url\":\"https://globalshopaholics.com/il/\",\"checked_at\":\"2026-12-23T20:38:00Z\",\"kind\":\"retailer_page\",\"text\":\"Sign-up is free. Insurance costs up to 2% of the declared value, at least $10.\",\"text_he\":\"ההרשמה חינם. ביטוח עולה עד 2% מהערך המוצהר, ולפחות 10 דולר.\",\"quote\":null}],\"restrictions\":[],\"verified_at\":\"2026-12-23T20:38:00Z\",\"tariff\":[]},{\"id\":\"meest-shopping\",\"name\":\"Meest Shopping\",\"website\":\"https://meest.shopping/il/\",\"warehouses\":[],\"ships_to_israel\":true,\"evidence\":[{\"url\":\"https://meest.shopping/il/catalog/view/amazon-il\",\"checked_at\":\"2026-12-23T20:38:00Z\",\"kind\":\"retailer_page\",\"text\":\"Delivers purchases from foreign online stores to Israel. The page read does not list its warehouses.\",\"text_he\":\"מביאה לישראל קניות מחנויות מקוונות בחו\\\"ל. הדף שנקרא לא מפרט איפה המחסנים.\",\"quote\":\"Meest Shopping delivers your package to Israel.\"}],\"fees\":[],\"restrictions\":[],\"verified_at\":\"2026-12-23T20:38:00Z\",\"tariff\":[]},{\"id\":\"meest-us\",\"name\":\"Meest USA\",\"website\":\"https://us.meest.com/\",\"warehouses\":[\"US\"],\"ships_to_israel\":true,\"evidence\":[{\"url\":\"https://us.meest.com/delivery-to-israel-from-usa\",\"checked_at\":\"2026-12-23T20:38:00Z\",\"kind\":\"retailer_page\",\"text\":\"Ships parcels from the US to Israel with tracking.\",\"text_he\":\"שולחת חבילות מארה\\\"ב לישראל עם מעקב.\",\"quote\":null}],\"fees\":[{\"url\":\"https://us.meest.com/delivery-to-israel-from-usa\",\"checked_at\":\"2026-12-23T20:38:00Z\",\"kind\":\"retailer_page\",\"text\":\"Expedited delivery starts at $76.09.\",\"text_he\":\"משלוח מהיר מתחיל ב-76.09 דולר.\",\"quote\":\"from $76.09\"}],\"restrictions\":[{\"url\":\"https://us.meest.com/delivery-to-israel-from-usa\",\"checked_at\":\"2026-12-23T20:38:00Z\",\"kind\":\"retailer_page\",\"text\":\"Up to 44 lb (20 kg) and 48×24×24 inches a parcel, and up to $1,000 declared value per item.\",\"text_he\":\"עד 20 ק\\\"ג ו-48×24×24 אינץ' לחבילה, ועד 1,000 דולר ערך מוצהר לפריט.\",\"quote\":null}],\"verified_at\":\"2026-12-23T20:38:00Z\",\"tariff\":[]},{\"id\":\"myus\",\"name\":\"MyUS\",\"website\":\"https://www.myus.com/\",\"warehouses\":[\"US\"],\"ships_to_israel\":true,\"evidence\":[{\"url\":\"https://www.myus.com/where-we-ship/israel/\",\"checked_at\":\"2026-12-23T19:00:00Z\",\"kind\":\"retailer_page\",\"text\":\"MyUS says it ships to any city within Israel.\",\"text_he\":\"לפי MyUS, היא שולחת לכל עיר בישראל.\",\"quote\":\"can ship to any city within Israel\"}],\"fees\":[{\"url\":\"https://www.myus.com/where-we-ship/israel/\",\"checked_at\":\"2026-12-23T19:00:00Z\",\"kind\":\"retailer_page\",\"text\":\"Free sign-up and up to 30 days of free package storage.\",\"text_he\":\"הרשמה חינם ואחסון חבילות חינם עד 30 יום.\",\"quote\":\"Get up to 30 days of free package storage\"}],\"restrictions\":[{\"url\":\"https://www.myus.com/where-we-ship/israel/\",\"checked_at\":\"2026-12-23T19:00:00Z\",\"kind\":\"retailer_page\",\"text\":\"Some items cannot legally be exported to Israel; the page does not mention trading cards or value limits.\",\"text_he\":\"יש פריטים שאסור לייצא לישראל; העמוד לא מזכיר קלפי אספנות או מגבלות ערך.\",\"quote\":\"MyUS cannot legally export some items to Israel due to customs laws\"}],\"verified_at\":\"2026-12-23T19:00:00Z\",\"tariff\":[{\"url\":\"https://www.myus.com/faq/shipping-consolidation/myus-service-costs/\",\"checked_at\":\"2026-12-23T11:37:00Z\",\"kind\":\"retailer_page\",\"text\":\"$3.50 of protection for each $100 of declared value.\",\"text_he\":\"3.50 דולר הגנה לכל 100 דולר של ערך מוצהר.\",\"quote\":null,\"kind_of_fee\":\"insurance\",\"basis\":\"per_100_usd\",\"amount\":{\"amount\":3.5,\"currency\":\"USD\"},\"plan\":null,\"warehouse\":null,\"free_days\":null,\"up_to\":null,\"unclear\":false},{\"url\":\"https://www.myus.com/faq/shipping-consolidation/myus-service-costs/\",\"checked_at\":\"2026-12-23T11:37:00Z\",\"kind\":\"retailer_page\",\"text\":\"Premium plan: 30 days of free storage, then $1.25 a day, or $2 for oversized packages.\",\"text_he\":\"מנוי Premium: אחסון חינם ל-30 יום, ואחר כך 1.25 דולר ליום, או 2 דולר לחבילה גדולה.\",\"quote\":null,\"kind_of_fee\":\"storage\",\"basis\":\"days\",\"amount\":null,\"plan\":\"premium\",\"warehouse\":null,\"free_days\":30,\"up_to\":null,\"unclear\":false}]},{\"id\":\"planet-express\",\"name\":\"Planet Express\",\"website\":\"https://planetexpress.com/\",\"warehouses\":[\"US\",\"GB\"],\"ships_to_israel\":true,\"evidence\":[{\"url\":\"https://planetexpress.com/?p=14792\",\"checked_at\":\"2026-12-23T20:38:00Z\",\"kind\":\"retailer_page\",\"text\":\"Delivers to all parts of Israel by USPS, FedEx and DHL.\",\"text_he\":\"מגיעה לכל חלקי ישראל עם USPS, ‏FedEx ו-DHL.\",\"quote\":\"We cover almost 100 % of the cities in Israel.\"}],\"fees\":[{\"url\":\"https://planetexpress.com/?p=14792\",\"checked_at\":\"2026-12-23T20:38:00Z\",\"kind\":\"retailer_page\",\"text\":\"Slower methods cost about $10 to $30. The price examples on the page date from 2020.\",\"text_he\":\"השיטות האיטיות עולות בערך 10 עד 30 דולר. דוגמאות המחיר בדף הן משנת 2020.\",\"quote\":\"Cheaper methods costs between $10 to $30.\"}],\"restrictions\":[{\"url\":\"https://planetexpress.com/?p=14792\",\"checked_at\":\"2026-12-23T20:38:00Z\",\"kind\":\"retailer_page\",\"text\":\"The list of goods it cannot send to Israel does not include trading cards.\",\"text_he\":\"קלפי משחק לא מופיעים ברשימת הפריטים שהיא לא יכולה לשלוח לישראל.\",\"quote\":null}],\"verified_at\":\"2026-12-23T20:38:00Z\",\"tariff\":[{\"url\":\"https://planetexpress.com/pricing/\",\"checked_at\":\"2026-12-23T11:39:00Z\",\"kind\":\"retailer_page\",\"text\":\"$2 for each package sent out.\",\"text_he\":\"2 דולר לכל חבילה יוצאת.\",\"quote\":null,\"kind_of_fee\":\"outgoing\",\"basis\":\"parcel\",\"amount\":{\"amount\":2,\"currency\":\"USD\"},\"plan\":null,\"warehouse\":null,\"free_days\":null,\"up_to\":null,\"unclear\":false},{\"url\":\"https://planetexpress.com/pricing/\",\"checked_at\":\"2026-12-23T11:39:00Z\",\"kind\":\"retailer_page\",\"text\":\"Premium plan: $5 for each combined shipment.\",\"text_he\":\"מנוי Premium: ‏5 דולר לכל משלוח מאוחד.\",\"quote\":null,\"kind_of_fee\":\"consolidation\",\"basis\":\"shipment\",\"amount\":{\"amount\":5,\"currency\":\"USD\"},\"plan\":\"premium\",\"warehouse\":null,\"free_days\":null,\"up_to\":null,\"unclear\":false},{\"url\":\"https://planetexpress.com/pricing/\",\"checked_at\":\"2026-12-23T11:39:00Z\",\"kind\":\"retailer_page\",\"text\":\"Premium plan: $2 more for each package in it.\",\"text_he\":\"מנוי Premium: עוד 2 דולר לכל חבילה שבו.\",\"quote\":null,\"kind_of_fee\":\"consolidation\",\"basis\":\"parcel\",\"amount\":{\"amount\":2,\"currency\":\"USD\"},\"plan\":\"premium\",\"warehouse\":null,\"free_days\":null,\"up_to\":null,\"unclear\":false},{\"url\":\"https://planetexpress.com/pricing/\",\"checked_at\":\"2026-12-23T11:39:00Z\",\"kind\":\"retailer_page\",\"text\":\"Premium plan: $10 a month, or $50 a year.\",\"text_he\":\"מנוי Premium: ‏10 דולר לחודש, או 50 דולר לשנה.\",\"quote\":null,\"kind_of_fee\":\"membership\",\"basis\":\"month\",\"amount\":{\"amount\":10,\"currency\":\"USD\"},\"plan\":\"premium\",\"warehouse\":null,\"free_days\":null,\"up_to\":null,\"unclear\":false},{\"url\":\"https://planetexpress.com/pricing/\",\"checked_at\":\"2026-12-23T11:39:00Z\",\"kind\":\"retailer_page\",\"text\":\"Free mailbox: 10 days of free storage, then $0.01 a pound a day.\",\"text_he\":\"תיבה חינם: אחסון חינם ל-10 ימים, ואחר כך 0.01 דולר לליברה ליום.\",\"quote\":null,\"kind_of_fee\":\"storage\",\"basis\":\"days\",\"amount\":null,\"plan\":\"free\",\"warehouse\":null,\"free_days\":10,\"up_to\":null,\"unclear\":false},{\"url\":\"https://planetexpress.com/pricing/\",\"checked_at\":\"2026-12-23T11:39:00Z\",\"kind\":\"retailer_page\",\"text\":\"Premium plan: 60 days of free storage, then $0.01 a pound a day.\",\"text_he\":\"מנוי Premium: אחסון חינם ל-60 ימים, ואחר כך 0.01 דולר לליברה ליום.\",\"quote\":null,\"kind_of_fee\":\"storage\",\"basis\":\"days\",\"amount\":null,\"plan\":\"premium\",\"warehouse\":null,\"free_days\":60,\"up_to\":null,\"unclear\":false}]},{\"id\":\"remambo\",\"name\":\"Remambo\",\"website\":\"https://www.remambo.jp/\",\"warehouses\":[\"JP\"],\"ships_to_israel\":true,\"evidence\":[{\"url\":\"https://www.remambo.jp/news?set_lang=en\",\"checked_at\":\"2026-12-23T20:38:00Z\",\"kind\":\"retailer_page\",\"text\":\"Buys from Japanese shops for you and ships abroad. FedEx shipping to Israel resumed in April 2026.\",\"text_he\":\"קונה עבורך מחנויות יפניות ושולחת לחו\\\"ל. המשלוח לישראל ב-FedEx חודש באפריל 2026.\",\"quote\":\"resumed to Israel, Qatar, Kuwait, UAE\"}],\"fees\":[],\"restrictions\":[{\"url\":\"https://www.remambo.jp/news?set_lang=en\",\"checked_at\":\"2026-12-23T20:38:00Z\",\"kind\":\"retailer_page\",\"text\":\"On that notice, Japan Post, DHL and UPS were still affected. Check before ordering.\",\"text_he\":\"באותה הודעה, Japan Post, ‏DHL ו-UPS עדיין היו מושפעות. כדאי לבדוק לפני הזמנה.\",\"quote\":null}],\"verified_at\":\"2026-12-23T20:38:00Z\",\"tariff\":[]},{\"id\":\"shipito\",\"name\":\"Shipito\",\"website\":\"https://www.shipito.com/\",\"warehouses\":[\"US\"],\"ships_to_israel\":true,\"evidence\":[{\"url\":\"https://www.shipito.com/en/ship-from-us\",\"checked_at\":\"2026-12-23T20:38:00Z\",\"kind\":\"retailer_page\",\"text\":\"Israel is a destination in its shipping estimate form.\",\"text_he\":\"ישראל מופיעה כיעד בטופס הערכת עלות המשלוח.\",\"quote\":\"Israel\"}],\"fees\":[{\"url\":\"https://www.shipito.com/en/ship-from-us\",\"checked_at\":\"2026-12-23T20:38:00Z\",\"kind\":\"retailer_page\",\"text\":\"No sign-up or setup fee for the US address.\",\"text_he\":\"אין דמי הרשמה או הקמה עבור הכתובת האמריקאית.\",\"quote\":\"No signup or setup fees\"}],\"restrictions\":[],\"verified_at\":\"2026-12-24T06:42:00Z\",\"tariff\":[{\"url\":\"https://www.shipito.com/shop-pricing2\",\"checked_at\":\"2026-12-24T06:42:00Z\",\"kind\":\"retailer_page\",\"text\":\"Free account: $3.25 for each incoming package.\",\"text_he\":\"חשבון חינם: ‏3.25 דולר לכל חבילה נכנסת.\",\"quote\":null,\"kind_of_fee\":\"incoming\",\"basis\":\"parcel\",\"amount\":{\"amount\":3.25,\"currency\":\"USD\"},\"plan\":\"free\",\"warehouse\":null,\"free_days\":null,\"up_to\":null,\"unclear\":false},{\"url\":\"https://www.shipito.com/shop-pricing2\",\"checked_at\":\"2026-12-24T06:42:00Z\",\"kind\":\"retailer_page\",\"text\":\"Free account: $5.50 for each package that is combined.\",\"text_he\":\"חשבון חינם: ‏5.50 דולר לכל חבילה שמאחדים.\",\"quote\":null,\"kind_of_fee\":\"consolidation\",\"basis\":\"parcel\",\"amount\":{\"amount\":5.5,\"currency\":\"USD\"},\"plan\":\"free\",\"warehouse\":null,\"free_days\":null,\"up_to\":null,\"unclear\":false},{\"url\":\"https://www.shipito.com/shop-pricing2\",\"checked_at\":\"2026-12-24T06:42:00Z\",\"kind\":\"retailer_page\",\"text\":\"Free account: 7 days of free storage. The daily fee after that is not on the page.\",\"text_he\":\"חשבון חינם: אחסון חינם ל-7 ימים. התעריף היומי אחרי זה לא מופיע בדף.\",\"quote\":null,\"kind_of_fee\":\"storage\",\"basis\":\"days\",\"amount\":null,\"plan\":\"free\",\"warehouse\":null,\"free_days\":7,\"up_to\":null,\"unclear\":false},{\"url\":\"https://www.shipito.com/shop-pricing2\",\"checked_at\":\"2026-12-24T06:42:00Z\",\"kind\":\"retailer_page\",\"text\":\"Premium plan: $2.25 for each incoming package.\",\"text_he\":\"מנוי Premium: ‏2.25 דולר לכל חבילה נכנסת.\",\"quote\":null,\"kind_of_fee\":\"incoming\",\"basis\":\"parcel\",\"amount\":{\"amount\":2.25,\"currency\":\"USD\"},\"plan\":\"premium\",\"warehouse\":null,\"free_days\":null,\"up_to\":null,\"unclear\":false},{\"url\":\"https://www.shipito.com/shop-pricing2\",\"checked_at\":\"2026-12-24T06:42:00Z\",\"kind\":\"retailer_page\",\"text\":\"Premium plan: $3.25 for each package that is combined.\",\"text_he\":\"מנוי Premium: ‏3.25 דולר לכל חבילה שמאחדים.\",\"quote\":null,\"kind_of_fee\":\"consolidation\",\"basis\":\"parcel\",\"amount\":{\"amount\":3.25,\"currency\":\"USD\"},\"plan\":\"premium\",\"warehouse\":null,\"free_days\":null,\"up_to\":null,\"unclear\":false},{\"url\":\"https://www.shipito.com/shop-pricing2\",\"checked_at\":\"2026-12-24T06:42:00Z\",\"kind\":\"retailer_page\",\"text\":\"Premium plan: 45 days of free storage. The daily fee after that is not on the page.\",\"text_he\":\"מנוי Premium: אחסון חינם ל-45 ימים. התעריף היומי אחרי זה לא מופיע בדף.\",\"quote\":null,\"kind_of_fee\":\"storage\",\"basis\":\"days\",\"amount\":null,\"plan\":\"premium\",\"warehouse\":null,\"free_days\":45,\"up_to\":null,\"unclear\":false}]},{\"id\":\"shipmycards\",\"name\":\"ShipMyCards\",\"website\":\"https://www.shipmycards.com/\",\"warehouses\":[\"US\"],\"ships_to_israel\":null,\"evidence\":[{\"url\":\"https://www.shipmycards.com/services/shipping-addresses-instructions/\",\"checked_at\":\"2026-12-23T19:10:35Z\",\"kind\":\"retailer_page\",\"text\":\"Gives US receiving addresses in Litchfield Park, Arizona and Lafayette, Oregon; the page read does not say which countries it ships to.\",\"text_he\":\"נותנת כתובות קבלה בארה\\\"ב, ב-Litchfield Park באריזונה וב-Lafayette באורגון; העמוד שנקרא לא מציין לאילו מדינות היא שולחת.\",\"quote\":\"591 E Plaza Cir, Unit 2294, Litchfield Park, AZ 85340, United States\"},{\"url\":\"https://www.shipmycards.com/faq/\",\"checked_at\":\"2026-12-23T20:04:00Z\",\"kind\":\"retailer_page\",\"text\":\"Ships abroad by FedEx, ePost and ePacket to eligible destinations. The page names no countries, so ask about yours.\",\"text_he\":\"שולחת לחו\\\"ל ב-FedEx, ‏ePost ו-ePacket ליעדים מתאימים. הדף לא מציין מדינות, ולכן צריך לשאול על ישראל.\",\"quote\":\"eligible destinations\"},{\"url\":\"https://www.shipmycards.com/faq/\",\"checked_at\":\"2026-12-23T20:04:00Z\",\"kind\":\"retailer_page\",\"text\":\"Accepts sealed packs, boxes and cases.\",\"text_he\":\"מקבלת חבילות, בוקסים וקייסים אטומים.\",\"quote\":\"sealed packs, boxes and cases\"}],\"fees\":[{\"url\":\"https://www.shipmycards.com/faq/\",\"checked_at\":\"2026-12-23T20:04:00Z\",\"kind\":\"retailer_page\",\"text\":\"Outgoing shipments carry a $3 processing fee plus postage.\",\"text_he\":\"על כל משלוח יוצא יש דמי טיפול של 3 דולר, ומעליהם דמי המשלוח.\",\"quote\":null},{\"url\":\"https://www.shipmycards.com/faq/\",\"checked_at\":\"2026-12-23T20:04:00Z\",\"kind\":\"retailer_page\",\"text\":\"Insurance costs $1.50 per $100 of coverage. FedEx cover is limited to $5,000 on the standard plan.\",\"text_he\":\"ביטוח עולה 1.50 דולר לכל 100 דולר כיסוי. ב-FedEx הכיסוי מוגבל ל-5,000 דולר בתוכנית הרגילה.\",\"quote\":\"$1.50 per $100 of coverage\"}],\"restrictions\":[{\"url\":\"https://www.shipmycards.com/services/shipping-addresses-instructions/\",\"checked_at\":\"2026-12-23T19:10:35Z\",\"kind\":\"retailer_page\",\"text\":\"Tracking devices such as AirTags are not permitted in incoming shipments.\",\"text_he\":\"אסור לכלול במשלוחים נכנסים מכשירי מעקב כמו AirTag.\",\"quote\":\"Tracking devices such as Apple AirTags are not permitted in incoming shipments.\"},{\"url\":\"https://www.shipmycards.com/services/shipping-addresses-instructions/\",\"checked_at\":\"2026-12-23T19:10:35Z\",\"kind\":\"retailer_page\",\"text\":\"Contact ShipMyCards before sending unusual, oversized or heavy items.\",\"text_he\":\"יש לפנות ל-ShipMyCards לפני שליחת פריטים חריגים, גדולים או כבדים.\",\"quote\":null},{\"url\":\"https://www.shipmycards.com/faq/\",\"checked_at\":\"2026-12-24T06:42:00Z\",\"kind\":\"retailer_page\",\"text\":\"ePost takes up to 20 lb and ePacket up to 4 lb and $400 of customs value.\",\"text_he\":\"ב-ePost אפשר לשלוח עד 20 ליברות, וב-ePacket עד 4 ליברות ועד 400 דולר ערך מוצהר למכס.\",\"quote\":null},{\"url\":\"https://www.shipmycards.com/services/shipping-addresses-instructions/\",\"checked_at\":\"2026-12-24T06:42:00Z\",\"kind\":\"retailer_page\",\"text\":\"Suggests its Oregon address only when the saved sales tax is worth more than the higher fees, and advises against sending large or heavy items there.\",\"text_he\":\"ממליצה על הכתובת באורגון רק כשהחיסכון במס המכירה גדול מהעמלות הגבוהות יותר, ולא לשלוח לשם פריטים גדולים או כבדים.\",\"quote\":null}],\"verified_at\":\"2026-12-24T06:42:00Z\",\"tariff\":[{\"url\":\"https://www.shipmycards.com/services/service-fees/\",\"checked_at\":\"2026-12-24T06:42:00Z\",\"kind\":\"retailer_page\",\"text\":\"Arizona: $2 for each incoming package.\",\"text_he\":\"אריזונה: ‏2 דולר לכל חבילה נכנסת.\",\"quote\":null,\"kind_of_fee\":\"incoming\",\"basis\":\"parcel\",\"amount\":{\"amount\":2,\"currency\":\"USD\"},\"plan\":null,\"warehouse\":\"AZ\",\"free_days\":null,\"up_to\":null,\"unclear\":false},{\"url\":\"https://www.shipmycards.com/services/service-fees/\",\"checked_at\":\"2026-12-24T06:42:00Z\",\"kind\":\"retailer_page\",\"text\":\"Arizona: $20 for a sealed case.\",\"text_he\":\"אריזונה: ‏20 דולר לקייס אטום.\",\"quote\":null,\"kind_of_fee\":\"incoming\",\"basis\":\"booster_case\",\"amount\":{\"amount\":20,\"currency\":\"USD\"},\"plan\":null,\"warehouse\":\"AZ\",\"free_days\":null,\"up_to\":null,\"unclear\":false},{\"url\":\"https://www.shipmycards.com/services/service-fees/\",\"checked_at\":\"2026-12-24T06:42:00Z\",\"kind\":\"retailer_page\",\"text\":\"Arizona: $5 for a box of cards. The page does not say whether a sealed booster box counts as one.\",\"text_he\":\"אריזונה: ‏5 דולר לבוקס קלפים. הדף לא אומר אם בוקס בוסטרים אטום נחשב כזה.\",\"quote\":null,\"kind_of_fee\":\"incoming\",\"basis\":\"booster_box\",\"amount\":{\"amount\":5,\"currency\":\"USD\"},\"plan\":null,\"warehouse\":\"AZ\",\"free_days\":null,\"up_to\":null,\"unclear\":true},{\"url\":\"https://www.shipmycards.com/services/service-fees/\",\"checked_at\":\"2026-12-24T06:42:00Z\",\"kind\":\"retailer_page\",\"text\":\"Oregon: $5 for each incoming package.\",\"text_he\":\"אורגון: ‏5 דולר לכל חבילה נכנסת.\",\"quote\":null,\"kind_of_fee\":\"incoming\",\"basis\":\"parcel\",\"amount\":{\"amount\":5,\"currency\":\"USD\"},\"plan\":null,\"warehouse\":\"OR\",\"free_days\":null,\"up_to\":null,\"unclear\":false},{\"url\":\"https://www.shipmycards.com/services/service-fees/\",\"checked_at\":\"2026-12-24T06:42:00Z\",\"kind\":\"retailer_page\",\"text\":\"Oregon: $45 for a sealed case. It may vary with size and the cost of forwarding to Arizona.\",\"text_he\":\"אורגון: ‏45 דולר לקייס אטום. הסכום עשוי להשתנות לפי הגודל ועלות ההעברה לאריזונה.\",\"quote\":null,\"kind_of_fee\":\"incoming\",\"basis\":\"booster_case\",\"amount\":{\"amount\":45,\"currency\":\"USD\"},\"plan\":null,\"warehouse\":\"OR\",\"free_days\":null,\"up_to\":null,\"unclear\":true},{\"url\":\"https://www.shipmycards.com/services/service-fees/\",\"checked_at\":\"2026-12-24T06:42:00Z\",\"kind\":\"retailer_page\",\"text\":\"Oregon: $10 for a box of cards. The page does not say whether a sealed booster box counts as one. It may vary with size and the cost of forwarding to Arizona.\",\"text_he\":\"אורגון: ‏10 דולר לבוקס קלפים. הדף לא אומר אם בוקס בוסטרים אטום נחשב כזה. הסכום עשוי להשתנות לפי הגודל ועלות ההעברה לאריזונה.\",\"quote\":null,\"kind_of_fee\":\"incoming\",\"basis\":\"booster_box\",\"amount\":{\"amount\":10,\"currency\":\"USD\"},\"plan\":null,\"warehouse\":\"OR\",\"free_days\":null,\"up_to\":null,\"unclear\":true},{\"url\":\"https://www.shipmycards.com/faq/\",\"checked_at\":\"2026-12-24T06:42:00Z\",\"kind\":\"retailer_page\",\"text\":\"$3 processing for each outgoing shipment, plus postage.\",\"text_he\":\"3 דולר טיפול לכל משלוח יוצא, ומעליהם דמי המשלוח.\",\"quote\":\"Outgoing shipments have a standard $3 processing fee, plus postage and any optional services.\",\"kind_of_fee\":\"outgoing\",\"basis\":\"shipment\",\"amount\":{\"amount\":3,\"currency\":\"USD\"},\"plan\":null,\"warehouse\":null,\"free_days\":null,\"up_to\":null,\"unclear\":false},{\"url\":\"https://www.shipmycards.com/faq/\",\"checked_at\":\"2026-12-24T06:42:00Z\",\"kind\":\"retailer_page\",\"text\":\"$1.50 for each $100 of cover. FedEx cover stops at $5,000 on the standard plan.\",\"text_he\":\"1.50 דולר לכל 100 דולר כיסוי. ב-FedEx הכיסוי מוגבל ל-5,000 דולר בתוכנית הרגילה.\",\"quote\":\"The published rate is $1.50 per $100 of coverage.\",\"kind_of_fee\":\"insurance\",\"basis\":\"per_100_usd\",\"amount\":{\"amount\":1.5,\"currency\":\"USD\"},\"plan\":null,\"warehouse\":null,\"free_days\":null,\"up_to\":5000,\"unclear\":false},{\"url\":\"https://www.shipmycards.com/faq/\",\"checked_at\":\"2026-12-24T06:42:00Z\",\"kind\":\"retailer_page\",\"text\":\"Large items must ship within 90 days. After that, the incoming fee is charged again every 90 days.\",\"text_he\":\"פריטים גדולים צריכים לצאת תוך 90 יום. אחרי זה דמי הקליטה נגבים שוב כל 90 יום.\",\"quote\":\"Large items must be shipped within 90 days.\",\"kind_of_fee\":\"storage\",\"basis\":\"days\",\"amount\":null,\"plan\":null,\"warehouse\":null,\"free_days\":90,\"up_to\":null,\"unclear\":false}]},{\"id\":\"tenso\",\"name\":\"Tenso\",\"website\":\"https://www.tenso.com/\",\"warehouses\":[\"JP\"],\"ships_to_israel\":null,\"evidence\":[{\"url\":\"https://www.tenso.com/en/static/notice\",\"checked_at\":\"2026-12-23T10:53:00Z\",\"kind\":\"retailer_page\",\"text\":\"Suspended DHL and Japan Post shipping to Israel on 4 March 2026. No later notice about Israel was found on the first page of its notices.\",\"text_he\":\"השעתה ב-4 במרץ 2026 את המשלוחים לישראל ב-DHL וב-Japan Post. בעמוד הראשון של ההודעות לא נמצאה הודעה מאוחרת יותר על ישראל.\",\"quote\":\"DHL: United Arab Emirates (UAE), Israel, Pakistan, Qatar, Saudi Arabia\"}],\"fees\":[],\"restrictions\":[],\"verified_at\":\"2026-12-23T10:53:00Z\",\"tariff\":[]},{\"id\":\"mailboxde\",\"name\":\"Mailboxde\",\"website\":\"https://www.mailboxde.com/\",\"warehouses\":[\"DE\"],\"ships_to_israel\":true,\"evidence\":[{\"url\":\"https://www.mailboxde.com/israel.html\",\"checked_at\":\"2026-12-30T09:54:00Z\",\"kind\":\"retailer_page\",\"text\":\"Gives an address in Germany and lists postage prices to Israel.\",\"text_he\":\"נותנת כתובת בגרמניה ומפרסמת מחירי משלוח לישראל.\",\"quote\":null},{\"url\":\"https://www.trustpilot.com/review/mailboxde.com\",\"checked_at\":\"2026-12-30T09:54:00Z\",\"kind\":\"third_party_report\",\"text\":\"Rated 3.8 from 393 reviews on Trustpilot.\",\"text_he\":\"דירוג 3.8 מ-393 ביקורות ב-Trustpilot.\",\"quote\":null}],\"fees\":[{\"url\":\"https://www.mailboxde.com/israel.html\",\"checked_at\":\"2026-12-30T09:54:00Z\",\"kind\":\"retailer_page\",\"text\":\"Postage to Israel by Deutsche Post: EUR 28.05 to 31.22 for 1 kg and EUR 39.58 to 40.51 for 5 kg. By Czech Post, up to 2 kg: EUR 22.04 for 1 kg and EUR 33.87 for 2 kg.\",\"text_he\":\"משלוח לישראל ב-Deutsche Post: ‏28.05 עד 31.22 אירו ל-1 ק\\\"ג, ו-39.58 עד 40.51 אירו ל-5 ק\\\"ג. ב-Czech Post, עד 2 ק\\\"ג: ‏22.04 אירו ל-1 ק\\\"ג ו-33.87 אירו ל-2 ק\\\"ג.\",\"quote\":null},{\"url\":\"https://www.mailboxde.com/faq.html\",\"checked_at\":\"2026-12-30T09:54:00Z\",\"kind\":\"retailer_page\",\"text\":\"For parcels that leave the EU: EUR 3.24 for forwarding and EUR 2.20 for the customs declaration. The online identity check costs EUR 0.80.\",\"text_he\":\"לחבילות שיוצאות מהאיחוד האירופי: 3.24 אירו על ההעברה ו-2.20 אירו על הצהרת המכס. אימות הזהות המקוון עולה 0.80 אירו.\",\"quote\":null}],\"restrictions\":[{\"url\":\"https://www.mailboxde.com/israel.html\",\"checked_at\":\"2026-12-30T09:54:00Z\",\"kind\":\"retailer_page\",\"text\":\"A shipment to Israel may be worth up to EUR 1,000. Deutsche Post parcels are insured up to EUR 500, Czech Post ones up to EUR 100.\",\"text_he\":\"משלוח לישראל יכול להיות בשווי עד 1,000 אירו. ב-Deutsche Post יש ביטוח עד 500 אירו, וב-Czech Post עד 100 אירו.\",\"quote\":null},{\"url\":\"https://www.mailboxde.com/prohibited-goods.html\",\"checked_at\":\"2026-12-30T09:54:00Z\",\"kind\":\"retailer_page\",\"text\":\"Bars works and collections of special cultural or historic value. The page does not name trading cards, so ask first.\",\"text_he\":\"אוסרת יצירות ואוספים בעלי ערך תרבותי או היסטורי מיוחד. קלפי אספנות לא מוזכרים בעמוד, ולכן כדאי לשאול קודם.\",\"quote\":null}],\"verified_at\":\"2026-12-30T09:54:00Z\",\"tariff\":[]},{\"id\":\"colisexpat\",\"name\":\"ColisExpat\",\"website\":\"https://www.colisexpat.com/\",\"warehouses\":[\"DE\",\"FR\",\"GB\",\"US\",\"ES\",\"IT\"],\"ships_to_israel\":true,\"evidence\":[{\"url\":\"https://www.colisexpat.com/en/delivery-shipping/israel/\",\"checked_at\":\"2026-12-26T22:35:00Z\",\"kind\":\"retailer_page\",\"text\":\"Forwards parcels to Israel from addresses in Germany, France, the UK, the US, Spain and Italy.\",\"text_he\":\"מעבירה חבילות לישראל מכתובות בגרמניה, צרפת, בריטניה, ארה\\\"ב, ספרד ואיטליה.\",\"quote\":null}],\"fees\":[],\"restrictions\":[{\"url\":\"https://www.colisexpat.com/en/delivery-shipping/israel/\",\"checked_at\":\"2026-12-26T22:35:00Z\",\"kind\":\"retailer_page\",\"text\":\"Parcels up to 30 kg. The page read gives no price to Israel.\",\"text_he\":\"חבילות עד 30 ק\\\"ג. בדף שנקרא אין מחיר לישראל.\",\"quote\":null}],\"verified_at\":\"2026-12-26T22:35:00Z\",\"tariff\":[]},{\"id\":\"redbox-parcel\",\"name\":\"Redbox Parcel\",\"website\":\"https://redboxparcel.com/\",\"warehouses\":[\"US\",\"NL\"],\"ships_to_israel\":true,\"evidence\":[{\"url\":\"https://redboxparcel.com/home\",\"checked_at\":\"2026-12-30T09:54:00Z\",\"kind\":\"retailer_page\",\"text\":\"An Israeli company that forwards parcels to Israel from the US and from a warehouse in the Netherlands.\",\"text_he\":\"חברה ישראלית שמעבירה חבילות לישראל מארה\\\"ב וממחסן בהולנד.\",\"quote\":null},{\"url\":\"https://www.google.com/maps/search/redbox+parcel+%D7%99%D7%A9%D7%A8%D7%90%D7%9C\",\"checked_at\":\"2026-12-30T09:54:00Z\",\"kind\":\"third_party_report\",\"text\":\"Rated 4.3 from 121 reviews on Google.\",\"text_he\":\"דירוג 4.3 מ-121 ביקורות בגוגל.\",\"quote\":null}],\"fees\":[{\"url\":\"https://redboxparcel.com/redboxPricing\",\"checked_at\":\"2026-12-30T10:00:00Z\",\"kind\":\"retailer_page\",\"text\":\"From Western Europe to a pickup point in Israel: $19.50 up to 1 kg, $24 up to 1.5 kg, $28 up to 2 kg, $36 up to 3 kg. Home delivery costs $6 more. From 4.1 to 20 kg only to the door: $52 up to 5 kg, $77 up to 10 kg.\",\"text_he\":\"ממערב אירופה לנקודת איסוף בישראל: ‏19.50 דולר עד 1 ק\\\"ג, 24 דולר עד 1.5 ק\\\"ג, 28 דולר עד 2 ק\\\"ג, 36 דולר עד 3 ק\\\"ג. שליח עד הבית מוסיף 6 דולר. מ-4.1 עד 20 ק\\\"ג רק עד הבית: 52 דולר עד 5 ק\\\"ג, 77 דולר עד 10 ק\\\"ג.\",\"quote\":null},{\"url\":\"https://redboxparcel.com/redboxPricing\",\"checked_at\":\"2026-12-30T10:00:00Z\",\"kind\":\"retailer_page\",\"text\":\"Charges by real weight or by volume (centimetres multiplied, divided by 5,000), whichever is higher. Joining parcels costs $3 each, and storage is free for 21 days.\",\"text_he\":\"גובה לפי המשקל בפועל או לפי הנפח (מכפלת הסנטימטרים חלקי 5,000), הגבוה מביניהם. איחוד חבילות עולה 3 דולר לחבילה, והאחסון חינם ל-21 ימים.\",\"quote\":null},{\"url\":\"https://redboxparcel.com/redboxPricing\",\"checked_at\":\"2026-12-30T10:30:00Z\",\"kind\":\"retailer_page\",\"text\":\"From the US to the door: $27 up to 1 kg, $37 up to 2 kg, $47 up to 3 kg, $61 up to 5 kg, $95 up to 10 kg.\",\"text_he\":\"מארה\\\"ב ועד הבית: 27 דולר עד 1 ק\\\"ג, 37 עד 2 ק\\\"ג, 47 עד 3 ק\\\"ג, 61 עד 5 ק\\\"ג ו-95 עד 10 ק\\\"ג.\",\"quote\":null}],\"tariff\":[{\"url\":\"https://redboxparcel.com/redboxPricing\",\"checked_at\":\"2026-12-30T10:30:00Z\",\"kind\":\"retailer_page\",\"text\":\"Joining parcels costs $3 for each one.\",\"text_he\":\"איחוד חבילות עולה 3 דולר לכל חבילה.\",\"quote\":null,\"kind_of_fee\":\"consolidation\",\"basis\":\"parcel\",\"amount\":{\"amount\":3,\"currency\":\"USD\"},\"plan\":null,\"warehouse\":null,\"free_days\":null,\"up_to\":null,\"unclear\":false},{\"url\":\"https://redboxparcel.com/redboxPricing\",\"checked_at\":\"2026-12-30T10:30:00Z\",\"kind\":\"retailer_page\",\"text\":\"Storage is free for 21 days, and then costs $4 a week.\",\"text_he\":\"האחסון חינם ל-21 ימים, ואחר כך עולה 4 דולר לשבוע.\",\"quote\":null,\"kind_of_fee\":\"storage\",\"basis\":\"days\",\"amount\":null,\"plan\":null,\"warehouse\":null,\"free_days\":21,\"up_to\":null,\"unclear\":false}],\"restrictions\":[{\"url\":\"https://redboxparcel.com/TnC.pdf\",\"checked_at\":\"2026-12-30T09:54:00Z\",\"kind\":\"retailer_page\",\"text\":\"Its insurance does not cover collectible cards.\",\"text_he\":\"הביטוח שלה לא מכסה קלפי אספנות.\",\"quote\":null},{\"url\":\"https://redboxparcel.com/TnC.pdf\",\"checked_at\":\"2026-12-30T09:54:00Z\",\"kind\":\"retailer_page\",\"text\":\"No parcel over 20 kg or larger than 60 x 40 x 40 cm. More than a reasonable quantity, or a value over $1,000, counts as a commercial import.\",\"text_he\":\"לא מקבלת חבילה מעל 20 ק\\\"ג או גדולה מ-60 על 40 על 40 ס\\\"מ. כמות מעבר לסביר, או שווי מעל 1,000 דולר, נחשבים ליבוא מסחרי.\",\"quote\":null},{\"url\":\"https://redboxparcel.com/redboxPricing\",\"checked_at\":\"2026-12-30T10:00:00Z\",\"kind\":\"retailer_page\",\"text\":\"A parcel worth over $250 is delivered only to the door, for $6 more.\",\"text_he\":\"חבילה בשווי מעל 250 דולר נשלחת רק עד הבית, בתוספת 6 דולר.\",\"quote\":null}],\"verified_at\":\"2026-12-30T10:30:00Z\",\"postage\":[{\"url\":\"https://redboxparcel.com/redboxPricing\",\"checked_at\":\"2026-12-30T10:30:00Z\",\"kind\":\"retailer_page\",\"text\":\"From Western Europe to the door, by weight or volume, up to 20 kg. Taxes and state fees are extra.\",\"text_he\":\"ממערב אירופה ועד הבית, לפי משקל או נפח, עד 20 ק\\\"ג. מסים ואגרות מדינה בנפרד.\",\"quote\":null,\"warehouse\":\"NL\",\"currency\":\"USD\",\"volume_divisor\":5000,\"steps\":[{\"up_to_kg\":0.25,\"amount\":21,\"per_100g\":0},{\"up_to_kg\":0.5,\"amount\":23.5,\"per_100g\":0},{\"up_to_kg\":1,\"amount\":25.5,\"per_100g\":0},{\"up_to_kg\":1.5,\"amount\":30,\"per_100g\":0.9},{\"up_to_kg\":4,\"amount\":50,\"per_100g\":0.8},{\"up_to_kg\":5,\"amount\":52,\"per_100g\":0.8},{\"up_to_kg\":10,\"amount\":77,\"per_100g\":0.5},{\"up_to_kg\":11,\"amount\":84,\"per_100g\":0.7},{\"up_to_kg\":12,\"amount\":90,\"per_100g\":0.6},{\"up_to_kg\":13,\"amount\":95,\"per_100g\":0.5},{\"up_to_kg\":14,\"amount\":101,\"per_100g\":0.6},{\"up_to_kg\":16,\"amount\":111,\"per_100g\":0.5},{\"up_to_kg\":17,\"amount\":117,\"per_100g\":0.6},{\"up_to_kg\":18,\"amount\":122,\"per_100g\":0.5},{\"up_to_kg\":19,\"amount\":128,\"per_100g\":0.6},{\"up_to_kg\":20,\"amount\":133,\"per_100g\":0.5}]},{\"url\":\"https://redboxparcel.com/redboxPricing\",\"checked_at\":\"2026-12-30T10:30:00Z\",\"kind\":\"retailer_page\",\"text\":\"From the US to the door, by weight or volume, up to 20 kg. Taxes and state fees are extra.\",\"text_he\":\"מארה\\\"ב ועד הבית, לפי משקל או נפח, עד 20 ק\\\"ג. מסים ואגרות מדינה בנפרד.\",\"quote\":null,\"warehouse\":\"US\",\"currency\":\"USD\",\"volume_divisor\":5000,\"steps\":[{\"up_to_kg\":0.25,\"amount\":21,\"per_100g\":0},{\"up_to_kg\":0.5,\"amount\":24,\"per_100g\":0},{\"up_to_kg\":1,\"amount\":27,\"per_100g\":0},{\"up_to_kg\":4,\"amount\":57,\"per_100g\":1},{\"up_to_kg\":5,\"amount\":61,\"per_100g\":1},{\"up_to_kg\":7,\"amount\":71,\"per_100g\":0.5},{\"up_to_kg\":8,\"amount\":78.5,\"per_100g\":0.75},{\"up_to_kg\":9,\"amount\":88,\"per_100g\":1},{\"up_to_kg\":10,\"amount\":95,\"per_100g\":0.75},{\"up_to_kg\":11,\"amount\":105,\"per_100g\":1},{\"up_to_kg\":11.1,\"amount\":105.5,\"per_100g\":0},{\"up_to_kg\":12,\"amount\":114,\"per_100g\":1},{\"up_to_kg\":12.1,\"amount\":114.5,\"per_100g\":0},{\"up_to_kg\":13,\"amount\":123,\"per_100g\":1},{\"up_to_kg\":13.1,\"amount\":123.5,\"per_100g\":0},{\"up_to_kg\":14,\"amount\":132,\"per_100g\":1},{\"up_to_kg\":14.1,\"amount\":132.5,\"per_100g\":0},{\"up_to_kg\":15,\"amount\":141,\"per_100g\":1},{\"up_to_kg\":15.1,\"amount\":141.5,\"per_100g\":0},{\"up_to_kg\":16,\"amount\":150,\"per_100g\":1},{\"up_to_kg\":16.1,\"amount\":150.5,\"per_100g\":0},{\"up_to_kg\":17,\"amount\":159,\"per_100g\":1},{\"up_to_kg\":17.1,\"amount\":159.5,\"per_100g\":0},{\"up_to_kg\":18,\"amount\":168,\"per_100g\":1},{\"up_to_kg\":18.1,\"amount\":168.5,\"per_100g\":0},{\"up_to_kg\":19,\"amount\":177,\"per_100g\":1},{\"up_to_kg\":19.1,\"amount\":177.5,\"per_100g\":0},{\"up_to_kg\":20,\"amount\":186,\"per_100g\":1}]}]},{\"id\":\"dealtas\",\"name\":\"DealTas\",\"website\":\"https://www.dealtas.com/\",\"warehouses\":[\"US\",\"DE\"],\"ships_to_israel\":true,\"evidence\":[{\"url\":\"https://www.dealtas.com/\",\"checked_at\":\"2026-12-30T09:54:00Z\",\"kind\":\"retailer_page\",\"text\":\"Forwards parcels to Israel from the US and Europe.\",\"text_he\":\"מעבירה חבילות לישראל מארה\\\"ב ומאירופה.\",\"quote\":null},{\"url\":\"https://www.ynet.co.il/economy/article/rk00efjlzyg\",\"checked_at\":\"2026-12-30T09:54:00Z\",\"kind\":\"third_party_report\",\"text\":\"Israeli press reported in October 2024 that its European address is in Germany.\",\"text_he\":\"בעיתונות הישראלית דווח באוקטובר 2024 שהכתובת האירופית שלה נמצאת בגרמניה.\",\"quote\":null}],\"fees\":[{\"url\":\"https://www.dealtas.com/page/faq\",\"checked_at\":\"2026-12-30T09:54:00Z\",\"kind\":\"retailer_page\",\"text\":\"Shipping from Europe costs at least $25. The page read gives no price by weight from Europe.\",\"text_he\":\"משלוח מאירופה עולה לפחות 25 דולר. בעמוד שנקרא אין מחיר לפי משקל מאירופה.\",\"quote\":null}],\"tariff\":[],\"restrictions\":[{\"url\":\"https://www.dealtas.com/page/terms\",\"checked_at\":\"2026-12-30T09:54:00Z\",\"kind\":\"retailer_page\",\"text\":\"A commercial shipment costs $60 more to clear. Cover is up to $100 on two of its three services, and more can be bought.\",\"text_he\":\"שחרור של משלוח מסחרי עולה 60 דולר נוספים. הכיסוי הוא עד 100 דולר בשניים משלושת השירותים שלה, ואפשר לקנות יותר.\",\"quote\":null}],\"verified_at\":\"2026-12-30T09:54:00Z\"}]");
// src/exchange.ts
function le(e, t, n) {
	if (e.currency === t) return e.amount;
	let r = n?.ilsPer[e.currency], i = n?.ilsPer[t];
	return r && i ? e.amount * r / i : null;
}
// src/units.ts
function ue(e, t) {
	return e === "booster_box" ? 1 : e === "booster_case" ? t.units.find((t) => t.kind === e)?.quantity ?? null : null;
}
// ../data/import_rules.json
var de = /*#__PURE__*/ JSON.parse("[{\"url\":\"https://www.kolzchut.org.il/he/%D7%96%D7%9B%D7%95%D7%AA%D7%95%D7%9F_%D7%91%D7%A0%D7%95%D7%A9%D7%90_%D7%99%D7%91%D7%95%D7%90_%D7%90%D7%99%D7%A9%D7%99_(%D7%97%D7%91%D7%99%D7%9C%D7%95%D7%AA_%D7%9E%D7%97%D7%95%22%D7%9C)\",\"checked_at\":\"2026-12-30T21:50:00Z\",\"kind\":\"third_party_report\",\"text\":\"A personal order of up to $75 is free of import tax. Shipping listed separately does not count towards the $75. For a while in 2026 the limit was higher, and that ended on 1 June.\",\"text_he\":\"הזמנה אישית של עד 75 דולר פטורה ממסי יבוא. משלוח שרשום בנפרד לא נספר ב-75 הדולר. במשך תקופה ב-2026 הסכום היה גבוה יותר, וזה הסתיים ב-1 ביוני.\",\"quote\":\"מוצרים שעלו עד 75 דולר פטורים מכל מס (בין 25.02.2026 ל-01.06.2026 הפטור ניתן עד 130 דולר).\",\"id\":\"vat-exempt\",\"topic\":\"vat_exempt\",\"percent\":null,\"fee\":null,\"over_usd\":null,\"up_to_usd\":75,\"measured_on\":\"goods\",\"carrier\":null,\"valid_from\":\"2026-06-01\"},{\"url\":\"https://fs.knesset.gov.il/25/Committees/25_cs_mmm_11334773.pdf\",\"checked_at\":\"2026-12-31T07:00:00Z\",\"kind\":\"official_statement\",\"text\":\"A personal order of $75 to $500 pays VAT but no customs duty.\",\"text_he\":\"הזמנה אישית של 75 עד 500 דולר חייבת במע״מ אבל לא במכס.\",\"quote\":\"ועד סכום של 500 דולר יש פטור ממכס\",\"id\":\"duty-exempt\",\"topic\":\"duty_exempt\",\"percent\":null,\"fee\":null,\"over_usd\":null,\"up_to_usd\":500,\"measured_on\":\"goods\",\"carrier\":null},{\"url\":\"https://www.btl.gov.il/Laws1/03_0022_000228.pdf\",\"checked_at\":\"2026-12-30T20:23:00Z\",\"kind\":\"official_statement\",\"text\":\"Import VAT is 18%, on the goods with shipping and insurance.\",\"text_he\":\"מע״מ היבוא הוא 18%, על הסחורה יחד עם המשלוח והביטוח.\",\"quote\":\"החל ביום 1.1.2025 השיעור הנקוב בסעיף 1 הוא 18%.\",\"id\":\"vat\",\"topic\":\"vat\",\"percent\":18,\"fee\":null,\"over_usd\":null,\"up_to_usd\":null,\"measured_on\":\"goods\",\"carrier\":null,\"valid_from\":\"2025-01-01\"},{\"url\":\"https://www.vtaxlaw.co.il/en/insights/tax-regulation-news/personal-import-vat-exemption\",\"checked_at\":\"2026-12-23T16:54:00Z\",\"kind\":\"third_party_report\",\"text\":\"Goods bought for resale are not a personal import, so the exemptions do not apply.\",\"text_he\":\"סחורה שנקנית למכירה אינה יבוא אישי, ולכן הפטורים לא חלים עליה.\",\"quote\":\"A business ordering inventory for resale does not meet the definition of personal import,\",\"id\":\"resale\",\"topic\":\"resale\",\"percent\":null,\"fee\":null,\"over_usd\":null,\"up_to_usd\":null,\"measured_on\":\"goods\",\"carrier\":null},{\"url\":\"https://www.im-ex-port.co.il/%D7%9E%D7%9B%D7%A1-%D7%95%D7%9E%D7%A2%D7%9E-%D7%A2%D7%9C-%D7%99%D7%91%D7%95%D7%90-%D7%90%D7%99%D7%A9%D7%99/\",\"checked_at\":\"2026-12-23T14:30:00Z\",\"kind\":\"third_party_report\",\"text\":\"Above $1,000 a personal order is treated like a commercial import.\",\"text_he\":\"הזמנה אישית מעל 1,000 דולר מטופלת כמו יבוא מסחרי.\",\"quote\":\"מעל 1,000 דולר | כמו ביבוא מסחרי\",\"id\":\"commercial-1000\",\"topic\":\"commercial\",\"percent\":null,\"fee\":null,\"over_usd\":1000,\"up_to_usd\":null,\"measured_on\":\"goods\",\"carrier\":null},{\"url\":\"https://fs.knesset.gov.il/25/Committees/25_cs_mmm_11334773.pdf\",\"checked_at\":\"2026-12-31T07:00:00Z\",\"kind\":\"official_statement\",\"text\":\"A personal quantity is up to 30 units of one kind in a shipment of up to $1,000, and up to 5 units above that.\",\"text_he\":\"כמות אישית היא עד 30 יחידות מאותו סוג במשלוח של עד 1,000 דולר, ועד 5 יחידות מעל הסכום הזה.\",\"quote\":\"ובמשלוח שערכו מעל 1,000 דולר – חמש יחידות מאותו סוג באותו המשלוח.\",\"id\":\"quantity-1000\",\"topic\":\"quantity\",\"percent\":null,\"fee\":null,\"over_usd\":1000,\"up_to_usd\":null,\"measured_on\":\"goods\",\"carrier\":null},{\"url\":\"https://fs.knesset.gov.il/25/Committees/25_cs_mmm_11334773.pdf\",\"checked_at\":\"2026-12-31T07:00:00Z\",\"kind\":\"official_statement\",\"text\":\"Parcels from one supplier that arrive within 72 hours are taxed as one shipment.\",\"text_he\":\"חבילות מאותו ספק שמגיעות בתוך 72 שעות ממוסות כמשלוח אחד.\",\"quote\":\"משלוחים מאותו ספק שהגיעו בטווח של 72 שעות יאוחדו למשלוח אחד מבחינת חישוב המיסים.\",\"id\":\"one-shipment-72h\",\"topic\":\"one_shipment\",\"percent\":null,\"fee\":null,\"over_usd\":null,\"up_to_usd\":null,\"measured_on\":\"goods\",\"carrier\":null,\"hours\":72},{\"url\":\"https://mydhl.express.dhl/content/dam/downloads/il/en/rate-guide/service_and_rate_guide_for_personal_goods_shippers_il_en.pdf.coredownload.pdf\",\"checked_at\":\"2026-12-24T05:24:00Z\",\"kind\":\"supplier_document\",\"text\":\"DHL charges about ₪31 to clear a shipment of $75 to $150.\",\"text_he\":\"DHL גובה כ-31 ש״ח על שחרור משלוח של 75 עד 150 דולר.\",\"quote\":null,\"id\":\"dhl-service-75\",\"topic\":\"clearance\",\"percent\":null,\"fee\":{\"amount\":31,\"currency\":\"ILS\"},\"over_usd\":75,\"up_to_usd\":150,\"measured_on\":\"goods\",\"carrier\":\"dhl\",\"unclear\":true},{\"url\":\"https://mydhl.express.dhl/content/dam/downloads/il/en/rate-guide/service_and_rate_guide_for_personal_goods_shippers_il_en.pdf.coredownload.pdf\",\"checked_at\":\"2026-12-24T05:24:00Z\",\"kind\":\"supplier_document\",\"text\":\"DHL charges about ₪71.60 to clear a shipment of $150 to $1,000.\",\"text_he\":\"DHL גובה כ-71.60 ש״ח על שחרור משלוח של 150 עד 1,000 דולר.\",\"quote\":null,\"id\":\"dhl-service-150\",\"topic\":\"clearance\",\"percent\":null,\"fee\":{\"amount\":71.6,\"currency\":\"ILS\"},\"over_usd\":150,\"up_to_usd\":1000,\"measured_on\":\"goods\",\"carrier\":\"dhl\",\"unclear\":true},{\"url\":\"https://mydhl.express.dhl/content/dam/downloads/il/en/rate-guide/service_and_rate_guide_for_personal_goods_shippers_il_en.pdf.coredownload.pdf\",\"checked_at\":\"2026-12-24T05:24:00Z\",\"kind\":\"supplier_document\",\"text\":\"DHL charges about ₪361.08 to clear a shipment over $1,000.\",\"text_he\":\"DHL גובה כ-361.08 ש״ח על שחרור משלוח מעל 1,000 דולר.\",\"quote\":null,\"id\":\"dhl-service-1000\",\"topic\":\"clearance\",\"percent\":null,\"fee\":{\"amount\":361.08,\"currency\":\"ILS\"},\"over_usd\":1000,\"up_to_usd\":null,\"measured_on\":\"goods\",\"carrier\":\"dhl\",\"unclear\":true},{\"url\":\"https://mydhl.express.dhl/content/dam/downloads/il/en/rate-guide/service_and_rate_guide_for_personal_goods_shippers_il_en.pdf.coredownload.pdf\",\"checked_at\":\"2026-12-24T05:24:00Z\",\"kind\":\"supplier_document\",\"text\":\"A computer fee of ₪20.50 applies above $100, shipping included.\",\"text_he\":\"מעל 100 דולר כולל משלוח יש אגרת מחשב של 20.50 ש״ח.\",\"quote\":null,\"id\":\"dhl-computer-100\",\"topic\":\"clearance\",\"percent\":null,\"fee\":{\"amount\":20.5,\"currency\":\"ILS\"},\"over_usd\":100,\"up_to_usd\":1000,\"measured_on\":\"cif\",\"carrier\":\"dhl\"},{\"url\":\"https://mydhl.express.dhl/content/dam/downloads/il/en/rate-guide/service_and_rate_guide_for_personal_goods_shippers_il_en.pdf.coredownload.pdf\",\"checked_at\":\"2026-12-24T05:24:00Z\",\"kind\":\"supplier_document\",\"text\":\"A computer fee of ₪41.50 applies above $1,000, shipping included.\",\"text_he\":\"מעל 1,000 דולר כולל משלוח אגרת המחשב היא 41.50 ש״ח.\",\"quote\":null,\"id\":\"dhl-computer-1000\",\"topic\":\"clearance\",\"percent\":null,\"fee\":{\"amount\":41.5,\"currency\":\"ILS\"},\"over_usd\":1000,\"up_to_usd\":null,\"measured_on\":\"cif\",\"carrier\":\"dhl\"},{\"url\":\"https://mydhl.express.dhl/content/dam/downloads/il/en/rate-guide/service_and_rate_guide_for_personal_goods_shippers_il_en.pdf.coredownload.pdf\",\"checked_at\":\"2026-12-24T05:24:00Z\",\"kind\":\"supplier_document\",\"text\":\"A security fee of ₪48.50 applies above $500, shipping included.\",\"text_he\":\"מעל 500 דולר כולל משלוח יש אגרת ביטחון של 48.50 ש״ח.\",\"quote\":null,\"id\":\"dhl-security\",\"topic\":\"clearance\",\"percent\":null,\"fee\":{\"amount\":48.5,\"currency\":\"ILS\"},\"over_usd\":500,\"up_to_usd\":null,\"measured_on\":\"cif\",\"carrier\":\"dhl\"},{\"url\":\"https://redboxparcel.com/redboxPricing\",\"checked_at\":\"2026-12-30T10:30:00Z\",\"kind\":\"retailer_page\",\"text\":\"Redbox collects a computer fee of ₪21 above $100.\",\"text_he\":\"רדבוקס גובה אגרת מחשב של 21 ש״ח מעל 100 דולר.\",\"quote\":null,\"id\":\"redbox-computer-100\",\"topic\":\"clearance\",\"percent\":null,\"fee\":{\"amount\":21,\"currency\":\"ILS\"},\"over_usd\":100,\"up_to_usd\":1000,\"measured_on\":\"cif\",\"carrier\":\"redbox-parcel\"},{\"url\":\"https://redboxparcel.com/redboxPricing\",\"checked_at\":\"2026-12-30T10:30:00Z\",\"kind\":\"retailer_page\",\"text\":\"Redbox collects a computer fee of ₪42 above $1,000.\",\"text_he\":\"רדבוקס גובה אגרת מחשב של 42 ש״ח מעל 1,000 דולר.\",\"quote\":null,\"id\":\"redbox-computer-1000\",\"topic\":\"clearance\",\"percent\":null,\"fee\":{\"amount\":42,\"currency\":\"ILS\"},\"over_usd\":1000,\"up_to_usd\":null,\"measured_on\":\"cif\",\"carrier\":\"redbox-parcel\"},{\"url\":\"https://redboxparcel.com/redboxPricing\",\"checked_at\":\"2026-12-30T10:30:00Z\",\"kind\":\"retailer_page\",\"text\":\"Redbox collects a security fee of ₪49 above $500.\",\"text_he\":\"רדבוקס גובה אגרת ביטחון של 49 ש״ח מעל 500 דולר.\",\"quote\":null,\"id\":\"redbox-security\",\"topic\":\"clearance\",\"percent\":null,\"fee\":{\"amount\":49,\"currency\":\"ILS\"},\"over_usd\":500,\"up_to_usd\":null,\"measured_on\":\"cif\",\"carrier\":\"redbox-parcel\"},{\"url\":\"https://redboxparcel.com/redboxPricing\",\"checked_at\":\"2026-12-30T10:30:00Z\",\"kind\":\"retailer_page\",\"text\":\"Redbox charges $65 to release goods worth over $1,000. Airport storage is extra.\",\"text_he\":\"רדבוקס גובה 65 דולר על שחרור סחורה בשווי מעל 1,000 דולר. אחסנה בשדה התעופה בנפרד.\",\"quote\":null,\"id\":\"redbox-release\",\"topic\":\"clearance\",\"percent\":null,\"fee\":{\"amount\":65,\"currency\":\"USD\"},\"over_usd\":1000,\"up_to_usd\":null,\"measured_on\":\"goods\",\"carrier\":\"redbox-parcel\"}]"), fe = [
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
// src/landedcost.ts
function pe(e, t) {
	let n = 0;
	for (let { price: r, quantity: i } of e.lines) {
		let e = le(r, "ILS", t);
		if (e === null) return null;
		n += e * i;
	}
	let r = [], i = (e, t) => (e === null && r.push(t), e ?? 0), a = e.shipping && le(e.shipping, "ILS", t), o = i(a, "shipping"), s = n + o, c = i(e.paymentFeePercent, "payment_fee"), l = i(e.conversionFeePercent, "conversion_fee"), u = e.paymentFeePercent === null && e.conversionFeePercent === null ? null : s * (c + l) / 100, d = e.dutyPercent === null ? null : s * e.dutyPercent / 100;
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
// src/ways.ts
var me = de, he = fe, ge = (e) => me.some((t) => t.topic === "clearance" && t.carrier === e), _e = [
	"goods",
	"sales_tax",
	"domestic_shipping",
	"transit_import",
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
], et = (e) => e === null ? e : Math.round(e * 100) / 100, w = (e) => e.reduce((e, t) => e + t, 0), tt = (e) => [...new Set(e)], nt = [
	"known",
	"assumed",
	"missing"
], T = (e, t, n = []) => ({
	key: e,
	status: "known",
	ils: t,
	reasons: [],
	sources: n
}), rt = (e, t, n, r = []) => ({
	key: e,
	status: "assumed",
	ils: t,
	reasons: [n],
	sources: r
}), E = (e, t, n = []) => ({
	key: e,
	status: "missing",
	ils: null,
	reasons: [t],
	sources: n
});
function D(e, t) {
	let n = t.flatMap((e) => e.ils === null ? [] : [e.ils]), r = new Map(t.flatMap((e) => e.sources).map((e) => [e.url, e]));
	return {
		key: e,
		status: nt[Math.max(0, ...t.map((e) => nt.indexOf(e.status)))],
		ils: n.length || !t.length ? w(n) : null,
		reasons: tt(t.flatMap((e) => e.reasons)),
		sources: [...r.values()]
	};
}
function it(e, t, n, r, i) {
	let a = le(t, "ILS", r);
	return a === null ? E(e, "no_rate", i) : T(e, a * n, i);
}
var O = ({ url: e, checked_at: t, kind: n }) => ({
	url: e,
	checked_at: t,
	kind: n
});
function at(e, t) {
	let n = he.find((n) => n.unit === e && n.language === t.language) ?? he.find((t) => t.unit === e && t.language === null);
	if (n) return {
		kg: n.kg,
		cm3: n.cm ? n.cm[0] * n.cm[1] * n.cm[2] : 0,
		sources: [O(n)]
	};
	let r = t.units.find((t) => t.kind === e), i = r && r.contains !== e ? at(r.contains, t) : null;
	return i && {
		kg: i.kg * r.quantity,
		cm3: i.cm3 * r.quantity,
		sources: i.sources
	};
}
function ot(e, t) {
	let n = e.map((e) => {
		let n = t.product(e.product ?? ""), r = n && e.unit ? at(e.unit, n) : null;
		return r && {
			...r,
			kg: r.kg * e.quantity,
			cm3: r.cm3 * e.quantity
		};
	});
	return !n.length || !n.every((e) => e !== null) ? null : {
		kg: w(n.map((e) => e.kg)),
		cm3: w(n.map((e) => e.cm3)),
		sources: n.flatMap((e) => e.sources)
	};
}
function st(e, t, n, r, i) {
	let a = e?.rates.filter((e) => e.to === t) ?? [];
	if (!a.length) return null;
	let o = t === "IL" ? "international_shipping" : "domestic_shipping", s = pe({
		...on,
		lines: n.lines
	}, i)?.goods, c = a.some((e) => e.up_to_kg) ? ot(n.lines, r)?.kg : void 0;
	if (s === void 0) return null;
	let l = (e) => le(e, "ILS", i), u = a.find((e) => {
		let [t, n] = [e.from ? l(e.from) : 0, e.up_to ? l(e.up_to) : 1e400];
		return t !== null && n !== null && et(s) >= et(t) && et(s) <= et(n) && (!e.up_to_kg || c !== void 0 && c <= e.up_to_kg);
	});
	if (!u) return null;
	let d = u.price ? it(o, u.price, 1, i, [O(u)]) : T(o, 0, [O(u)]);
	return d.status === "known" ? {
		...d,
		status: "assumed",
		reasons: ["one_order_rate"]
	} : d;
}
function ct(e, t, n, r) {
	let i = "international_shipping", a = e.forwarder.postage?.find((t) => t.warehouse === e.warehouse);
	if (!a) return E(i, "not_quoted");
	let o = O(a), s = ot(t.flatMap((e) => e.lines), n);
	if (!s) return E(i, "weight_unknown", [o]);
	let c = Math.ceil(Math.max(s.kg, s.cm3 / a.volume_divisor) * 10 - 1e-6) / 10, l = a.steps.find((e) => (c <= .5 ? Math.max(s.kg, s.cm3 / a.volume_divisor) : c) <= e.up_to_kg);
	if (!l) return E(i, "too_heavy", [o]);
	let u = it(i, {
		amount: l.amount - Math.round((l.up_to_kg - c) * 10) * l.per_100g,
		currency: a.currency
	}, 1, r, [o, ...s.sources]);
	return u.status === "known" ? {
		...u,
		status: "assumed",
		reasons: ["weight_assumed"]
	} : u;
}
var lt = (e, t) => (e.forwarder.tariff ?? []).filter((n) => n.kind_of_fee === t && (n.plan === null || n.plan === e.plan) && (n.warehouse === null || n.warehouse === e.warehouse));
function ut(e, t, n, r) {
	let i = it(e, t.amount, n, r, [O(t)]);
	return t.unclear && n > 0 && i.status === "known" ? {
		...i,
		status: "assumed",
		reasons: ["fee_unclear"]
	} : i;
}
var dt = (e) => w(e.map((e) => e.parcels ?? 1));
function ft(e, t, n) {
	let r = lt(e, "incoming"), i = lt(e, "outgoing"), a = r.filter((e) => e.basis !== "parcel"), o = [...r.filter((e) => e.basis === "parcel").map((e) => ut("forwarding", e, dt(t), n)), ...i.map((e) => ut("forwarding", e, 1, n))];
	if (a.length) for (let e of t.flatMap((e) => e.lines)) {
		let t = a.find((t) => t.basis === e.unit);
		o.push(t ? ut("forwarding", t, e.quantity, n) : E("forwarding", "not_published"));
	}
	return r.length && i.length || o.push(e.forwarder.postage?.some((t) => t.warehouse === e.warehouse) ? rt("forwarding", 0, "fee_unclear") : E("forwarding", "not_published")), t.some((e) => e.parcels === null) && o.push(rt("forwarding", 0, "parcels_assumed")), D("forwarding", o);
}
function pt(e, t, n) {
	let r = dt(t), i = t.some((e) => e.parcels === null) ? [rt("consolidation", 0, "parcels_assumed")] : [];
	if (r < 2) return D("consolidation", [T("consolidation", 0), ...i]);
	let a = lt(e, "consolidation");
	return a.length ? D("consolidation", [...a.map((e) => ut("consolidation", e, e.basis === "parcel" ? r : 1, n)), ...i]) : E("consolidation", "not_published");
}
function mt(e, t, n) {
	let r = lt(e, "storage"), i = Math.min(...r.map((e) => e.free_days ?? 0)), a = r.map(O), o = r.length ? t === null ? rt("warehouse", 0, "storage_assumed_free", a) : t <= i ? T("warehouse", 0, a) : E("warehouse", "storage_over_free", a) : E("warehouse", "not_published"), s = Math.max(1, Math.ceil((t ?? 0) / 30));
	return D("warehouse", [o, ...lt(e, "membership").map((e) => {
		let r = ut("warehouse", e, s, n);
		return t === null && r.status === "known" ? {
			...r,
			status: "assumed",
			reasons: ["months_assumed"]
		} : r;
	})]);
}
function ht(e, t, n, r) {
	if (!n) return T("insurance", 0);
	if (e.kind === "direct") return E("insurance", "not_quoted");
	let [i] = lt(e, "insurance");
	if (!i) return E("insurance", "not_published");
	if (t === null) return E("insurance", "no_rate");
	let a = ut("insurance", i, Math.ceil(Math.min(t, i.up_to ?? 1e400) / 100), r);
	return t > (i.up_to ?? 1e400) ? D("insurance", [a, rt("insurance", 0, "insurance_over_limit")]) : a;
}
var gt = (e, t, n) => t ? it(e, t.price, 1, n, t.source ? [O(t.source)] : []) : E(e, "not_quoted"), _t = ({ forwarder: e, warehouse: t }) => e.warehouses?.find((e) => e === t) ?? (e.warehouses?.length === 1 ? e.warehouses[0] : null), en = /* @__PURE__ */ new Set(/* @__PURE__ */ "AT.BE.BG.CY.CZ.DE.DK.EE.ES.FI.FR.GR.HR.HU.IE.IT.LT.LU.LV.MT.NL.PL.PT.RO.SE.SI.SK".split("."));
function tn(e, t) {
	let n = e?.country ?? null, r = n !== null && t !== null && (n === t || en.has(n) && en.has(t)), i = t === "US" && e?.usa_duty === "included";
	return r || i ? T("transit_import", 0) : E("transit_import", "transit_unverified");
}
var nn = (e, t, n) => (e === "US" || e === null) && (t === "US" || t === null) && n !== "OR" ? E("sales_tax", "sales_tax_unverified") : T("sales_tax", 0);
function rn(e, t, n) {
	let r = "international_shipping", i = t.shop(e.supplier ?? ""), a = e.directShipping ? null : st(i, "IL", e, t, n);
	if (a) return a;
	let o = i?.rates.some((e) => e.to === "IL") ? null : i?.israel_rate;
	if (e.directShipping || !o) return gt(r, e.directShipping, n);
	let s = gt(r, o, n);
	return s.status === "known" ? {
		...s,
		status: "assumed",
		reasons: ["one_order_rate"]
	} : s;
}
function an(e, t, n, r, i) {
	let a = pe({
		...on,
		lines: e.flatMap((e) => e.lines)
	}, i)?.goods;
	if (a === void 0) return null;
	let o = et(le({
		amount: a,
		currency: "ILS"
	}, "USD", i)), s = t.kind === "direct", c = e.map((e) => r.shop(e.supplier ?? "")?.country ?? null);
	return {
		purchases: e,
		goods: a,
		goodsUsd: o,
		local: s && e.every((e) => r.shop(e.supplier ?? "")?.country === "IL"),
		salesTax: s ? T("sales_tax", 0) : D("sales_tax", c.map((e) => nn(e, _t(t), t.warehouse))),
		transit: s ? T("transit_import", 0) : D("transit_import", e.map((e) => tn(r.shop(e.supplier ?? ""), _t(t)))),
		domestic: s ? T("domestic_shipping", 0) : D("domestic_shipping", e.map((e) => function(e, t, n, r) {
			let i = _t(t);
			return (e.domesticShipping || !i ? null : st(n.shop(e.supplier ?? ""), i, e, n, r)) ?? gt("domestic_shipping", e.domesticShipping, r);
		}(e, t, r, i))),
		international: s ? D("international_shipping", e.map((e) => rn(e, r, i))) : ct(t, e, r, i),
		insurance: ht(t, o, n.insured, i),
		forwarding: s ? T("forwarding", 0) : ft(t, e, i),
		consolidation: s ? T("consolidation", 0) : pt(t, e, i)
	};
}
var on = {
	lines: [],
	shipping: null,
	paymentFeePercent: null,
	conversionFeePercent: null,
	dutyPercent: null,
	vatPercent: null
}, sn = (e, t) => (!e.valid_from || e.valid_from <= t) && (!e.valid_to || t <= e.valid_to), cn = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }), ln = () => {
	let e = cn.format(/* @__PURE__ */ new Date());
	return me.filter((t) => sn(t, e));
}, un = (e) => ln().find((t) => t.topic === e), dn = () => un("vat").percent, fn = () => un("one_shipment").hours;
function pn(e, t, n, r) {
	let i = n.purpose === "personal", [a, o, s] = [
		un("vat_exempt"),
		un("duty_exempt"),
		un("vat")
	], c = (t) => i && e.goodsUsd !== null && e.goodsUsd <= t.up_to_usd, l = e.local || c(o) ? 0 : n.dutyPercent, u = [
		e.salesTax,
		e.domestic,
		e.transit,
		e.international,
		e.insurance
	], d = w(u.map((e) => e.ils ?? 0)), f = u.every((e) => e.status !== "missing"), p = (e, t) => t && e.status !== "missing" ? {
		...e,
		status: "missing",
		reasons: [...e.reasons, "base_incomplete"]
	} : e, m = pe({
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
	], g = m.goods + (m.shipping ?? 0) + w(h.map((e) => e.ils ?? 0)), _ = f && h.every((e) => e.status !== "missing"), v = (e, t) => t === null ? E(e, "not_quoted") : p(T(e, g * t / 100), t > 0 && !_), y = [v("payment_fee", n.paymentFeePercent), v("conversion_fee", n.conversionFeePercent)];
	if (e.local) return [
		...y,
		T("duty", 0),
		T("vat", 0),
		T("clearance", 0)
	];
	let b = m.duty === null ? E("duty", "duty_unverified") : c(o) ? T("duty", 0, [O(o)]) : p(T("duty", m.duty), m.duty > 0 && !f), x = c(a) ? T("vat", 0, [O(a)]) : p(c(o) ? T("vat", m.vat, [O(s)]) : rt("vat", m.vat, "purchase_tax", [O(s)]), !f || m.duty === null);
	return [
		...y,
		b,
		x,
		mn(e, d, f, n, r)
	];
}
function mn(e, t, n, { purpose: r, carrier: i }, a) {
	let o = ln().filter((e) => e.topic === "clearance" && e.carrier === i);
	if (!o.length || r === "resale") return E("clearance", "carrier_unknown");
	let s = le({
		amount: t,
		currency: "ILS"
	}, "USD", a);
	if (e.goodsUsd === null || s === null) return E("clearance", "no_rate");
	let c = {
		goods: e.goodsUsd,
		cif: et(e.goodsUsd + s)
	}, l = (e, t) => t > e.over_usd && t <= (e.up_to_usd ?? 1e400), u = o.filter((e) => l(e, c[e.measured_on])), d = u.length ? D("clearance", u.map((e) => it("clearance", e.fee, 1, a, [O(e)]))) : T("clearance", 0, [O(o[0])]);
	u.length && e.goodsUsd <= un("vat_exempt").up_to_usd && d.status === "known" && (d = {
		...d,
		status: "assumed",
		reasons: ["fee_unclear"]
	}), d.status === "known" && o.some((e) => e.unclear && l(e, c.goods) !== l(e, c.cif)) && (d = {
		...d,
		status: "assumed",
		reasons: ["tier_unclear"]
	});
	let f = o.some((e) => e.measured_on === "cif" && c.cif <= e.over_usd);
	return !n && f ? {
		...d,
		status: "missing",
		reasons: [...d.reasons, "base_incomplete"]
	} : d;
}
function hn(e, t, n) {
	let r = w(e.map((e) => e.goods));
	for (let i of e) i[t] = {
		...n,
		ils: n.ils === null ? null : r ? n.ils * i.goods / r : n.ils / e.length
	};
}
var gn = [
	["sales_tax", "salesTax"],
	["domestic_shipping", "domestic"],
	["transit_import", "transit"],
	["international_shipping", "international"],
	["insurance", "insurance"],
	["forwarding", "forwarding"],
	["consolidation", "consolidation"]
];
function _n(e, t, n, r, i, a) {
	let o = e.kind === "direct" ? t.map((e) => {
		let t = a.shop(e.supplier ?? "")?.israel;
		return t === "confirmed" ? !0 : t === "no" || t === "forwarder" ? !1 : null;
	}) : [e.forwarder.ships_to_israel], s = un("commercial").over_usd;
	return [
		...o.includes(!1) ? ["israel_no"] : [],
		...o.includes(null) ? ["israel_unconfirmed"] : [],
		...r.purpose === "resale" || n.some((e) => (e.goodsUsd ?? 0) > s) ? ["commercial_rules"] : [],
		...i.some((e) => e.reasons.includes("insurance_over_limit")) ? ["insurance_over_limit"] : []
	];
}
function er(e, t, n, r, i) {
	let a = t.kind !== "direct" && ge(t.forwarder.id) ? {
		...n,
		carrier: t.forwarder.id
	} : n, o = (t.kind === "consolidated" ? [e] : e.map((e) => [e])).map((e) => an(e, t, a, r, i));
	if (!e.length || !o.every((e) => e !== null)) return null;
	let s = (e) => {
		let n = t.overrides?.[e];
		return n ? it(e, n, 1, i, []) : null;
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
	l.set("goods", c(T("goods", w(o.map((e) => e.goods)))));
	for (let [e, t] of gn) {
		let n = c(D(e, o.map((e) => e[t])));
		l.set(e, n), n.original && hn(o, t, n);
	}
	let u = c(t.kind === "direct" ? T("warehouse", 0) : mt(t, a.storageDays, i));
	l.set("warehouse", u);
	let d = o.map((e) => pn(e, {
		...u,
		ils: u.ils === null ? null : u.ils / o.length
	}, a, i)), f = o.length > 1 && gn.slice(0, 5).some(([e]) => l.get(e).original);
	for (let e of [
		"payment_fee",
		"conversion_fee",
		"duty",
		"vat",
		"clearance"
	]) {
		let t = d.flatMap((t) => t.filter((t) => t.key === e)), n = f && (e === "vat" || e === "duty") && t.some((e) => e.ils) ? [rt(e, 0, "shared_by_value")] : [];
		l.set(e, c(D(e, [...t, ...n])));
	}
	let p = _e.map((e) => l.get(e)), m = w(p.map((e) => e.ils ?? 0)), h = e.flatMap((e) => e.lines), g = tr(h, r), _ = tt(h.map((e) => e.product)), v = _.length === 1 ? r.product(_[0] ?? "") : void 0, y = v ? ue("booster_case", v) : null, b = g ? m / g : null, x = p.filter((e) => e.status === "missing").map((e) => e.key);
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
		warnings: _n(t, e, o, a, p, r)
	};
}
function tr(e, t) {
	let n = 0;
	for (let { product: r, unit: i, quantity: a } of e) {
		let e = t.product(r ?? ""), o = e && i ? ue(i, e) : null;
		if (o === null) return null;
		n += o * a;
	}
	return n;
}
function nr(e, t, n, r, i) {
	let a = t.map((t) => er(e, t, n, r, i));
	return a.every((e) => e !== null) ? {
		routes: a,
		cheapest: a.filter((e) => e.complete && !e.warnings.includes("israel_no")).toSorted((e, t) => e.total - t.total)[0] ?? null
	} : null;
}
var rr = (e) => e.filter((e) => e.status === "missing" && !e.reasons.includes("base_incomplete")), ir = (e) => ({
	routeCost: (t, n, r, i) => er(t, n, r, e, i),
	compareRoutes: (t, n, r, i) => nr(t, n, r, e, i)
}), ar = [
	"direct",
	"shipmycards",
	"redbox_us",
	"redbox_eu"
], or = ce, sr = (e) => or.find((t) => t.id === e), [cr, lr] = [sr("shipmycards"), sr("redbox-parcel")], ur = {
	direct: {
		id: "direct",
		kind: "direct"
	},
	shipmycards: {
		id: "shipmycards",
		kind: "forwarder",
		forwarder: cr,
		plan: null,
		warehouse: "AZ"
	},
	redbox_us: {
		id: "redbox_us",
		kind: "forwarder",
		forwarder: lr,
		plan: null,
		warehouse: "US"
	},
	redbox_eu: {
		id: "redbox_eu",
		kind: "forwarder",
		forwarder: lr,
		plan: null,
		warehouse: "NL"
	}
}, dr = ["payment_fee", "conversion_fee"], fr = {
	purpose: "personal",
	insured: !1,
	carrier: "dhl",
	storageDays: 0,
	paymentFeePercent: null,
	conversionFeePercent: null,
	dutyPercent: null
}, pr = (e) => e.missing.length + Number(e.warnings.includes("israel_unconfirmed")), mr = (e, t) => e && t ? pr(e) - pr(t) || Number(e.warnings.includes("israel_unconfirmed")) - Number(t.warnings.includes("israel_unconfirmed")) || e.total - t.total : Number(!e) - Number(!t);
function hr(e, { price: t, unit: n, product: r }, i, a) {
	if (e?.boxes && (n === null ? 0 : ue(n, r) ?? 0) * i < e.boxes) return !0;
	if (!e?.amount) return !1;
	let o = le(t, e.amount.currency, a);
	return o === null || Math.round(o * i * 100) < Math.round(e.amount.amount * 100);
}
var gr = (e, t, n) => e ?? t ?? (n === "US" || null), _r = ["israel_unconfirmed", "commercial_rules"], ei = (e) => _r.filter((t) => e.warnings.includes(t)), ti = [
	"postage",
	"insurance",
	"together",
	"note"
];
function ni({ ways: e, postage_below: t }, n) {
	let r = {
		postage: t !== null,
		insurance: e.some((e) => e.way.startsWith("redbox")),
		together: n !== "IL" && e.some((e) => !e.missing.includes("duty")),
		note: e.length > 0
	};
	return ti.filter((e) => r[e]);
}
function ri(e, t) {
	let { price: n, deposit: r, unit: i, units: a = 1, product: o, shop: s } = e;
	if (r) return null;
	let { routeCost: c } = ir({
		shop: () => ({
			...s,
			rates: (s.rates ?? []).map((e) => ({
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
		product: () => o
	}), l = {
		direct: s.israel === "confirmed" ? !0 : s.israel === "no" || s.israel === "forwarder" ? !1 : null,
		shipmycards: s.america,
		redbox_us: s.america,
		redbox_eu: s.netherlands
	}, u = ar.filter((e) => l[e] && (s.country !== "IL" || e === "direct")), d = {
		id: "door",
		supplier: "door",
		lines: [{
			label: "",
			quantity: a,
			price: n,
			product: "door",
			unit: i
		}],
		parcels: 1,
		domesticShipping: null,
		directShipping: null
	}, f = u.map((e) => c([d], ur[e], fr, t));
	if (!c([d], ur.direct, fr, t)) return null;
	if (hr(s.minimum, e, a, t)) return {
		ways: [],
		closed: !1,
		postage_below: null,
		least: s.minimum
	};
	let p = u.map((e, t) => function(e, t) {
		let n = rr(t.parts).filter((e) => !dr.includes(e.key)), r = t.parts.filter((e) => e.ils && !dr.includes(e.key));
		return {
			way: e,
			total: t.total,
			missing: n.map((e) => e.key),
			parts: r,
			sources: t.parts.find((e) => e.key === "international_shipping").sources,
			warnings: t.warnings
		};
	}(e, f[t])).toSorted(mr);
	return {
		ways: p,
		closed: ar.every((e) => l[e] === !1),
		postage_below: ii(p),
		least: null
	};
}
function ii([e, ...t]) {
	let n = t.find((e) => e.way === "shipmycards");
	if (!e || !n) return null;
	let r = n.missing.filter((e) => e !== "international_shipping");
	if (r.length === n.missing.length || r.join() !== e.missing.join()) return null;
	let i = n.parts.some((e) => e.key === "vat"), a = (e.total - n.total) / (i ? 1 + dn() / 100 : 1);
	return a > 0 ? a : null;
}
// telegram/shipping.ts
var ai = /* @__PURE__ */ new Set([
	"confirmed",
	"yes",
	"verified",
	"policy",
	"supported"
]), oi = /* @__PURE__ */ new Set([
	"no",
	"forwarder",
	"unsupported",
	"restricted"
]), k = (e) => ai.has(e ?? "") ? !0 : !oi.has(e ?? "") && null;
// telegram/door.ts
function si(e, t, n = 1) {
	let { price: r, product: i, supplier: a, shipping: o } = e;
	if (r.minor === null || !r.currency) return null;
	let s = r.currency === "JPY" || r.currency === "KRW", c = a?.country ?? null, l = r.minor / (s ? 1 : 100), u = r.ils && l ? { [r.currency]: r.ils / l } : {};
	return ri({
		price: {
			amount: l,
			currency: r.currency
		},
		deposit: r.kind === "deposit",
		unit: i.unit,
		units: n,
		product: {
			language: i.language,
			units: i.holds ?? []
		},
		shop: {
			country: c,
			israel: {
				true: "confirmed",
				false: "no",
				null: null
			}[`${k(o.israel)}`],
			rates: o.rates ?? [],
			america: gr(k(o.shipmycards), k(o.usa), c),
			netherlands: o.netherlands ?? null,
			minimum: o.minimum ?? null,
			usa_duty: o.usa_duty ?? null
		}
	}, {
		ilsPer: {
			...u,
			ILS: 1,
			...t
		},
		date: "",
		source: ""
	});
}
var ci = (e, t) => e.about(t) ?? e.money({
	minor: Math.round(t ?? 0) * 100,
	currency: "ILS"
}), li = (e, t) => e.site(`door.part.${t}`), ui = (e, { way: t }) => e.site(`door.way.${t}`), di = (e, { missing: t }) => e.list(t.map((t) => li(e, t))), fi = (e, t) => e.site(t.missing.length ? "door.sum.atleast" : "door.sum", { price: ci(e, t.total) }), pi = (e, t) => ei(t).map((t) => e.site(`door.warn.${t}`));
function mi(e, { closed: t, least: n }, r) {
	return n?.amount ? e.site("door.least.amount", { amount: e.money({
		minor: Math.round(n.amount.amount * (n.amount.currency === "JPY" || n.amount.currency === "KRW" ? 1 : 100)),
		currency: n.amount.currency
	}) }) : n ? e.site("door.least.boxes", { n: e.number(n.boxes ?? 0) }) : r === "short" ? e.site(t ? "door.none" : "door.unsaid") : e.site(t ? "door.closed" : "door.unknown");
}
function hi(e, t) {
	let n = si(t, e.rates);
	if (!n) return null;
	let [r] = n.ways;
	return r ? `🏠 ${e.site(r.missing.length ? "door.best.atleast" : "door.best", {
		price: `<b>${ci(e, r.total)}</b>`,
		way: ui(e, r),
		parts: di(e, r)
	})}${pi(e, r).map((e) => `. ⚠️ ${e}`).join("")}` : `🏠 ${mi(e, n, "short")}`;
}
function gi(e, t) {
	let n = si(t, e.rates);
	if (!n) return null;
	let [r] = n.ways;
	return {
		title: e.site("door.title"),
		ways: n.ways.map((t) => ({
			name: ui(e, t),
			sum: fi(e, t),
			without: [t.missing.length ? e.site("door.missing.short", { parts: di(e, t) }) : null, ...pi(e, t)].filter(Boolean).join(". ") || null
		})),
		none: r ? null : mi(e, n, "long"),
		made: r ? {
			title: e.site("door.breakdown", { way: ui(e, r) }),
			parts: r.parts.map((t) => ({
				name: li(e, t.key),
				price: ci(e, t.ils)
			}))
		} : null,
		notes: ni(n, t.supplier?.country ?? null).map((t) => e.site(`door.${t}`, {
			price: ci(e, n.postage_below),
			hours: fn()
		}))
	};
}
// telegram/plan.ts
var _i = {
	b: "booster_box",
	c: "booster_case"
}, ea = Object.keys(_i), ta = "plan", na = "plan_bought:", ra = {
	b: null,
	c: null,
	budget: null,
	every_language: !1
}, ia = 12;
function aa(e) {
	try {
		return JSON.parse(e);
	} catch {
		return null;
	}
}
function oa(e) {
	let t = aa(e.get("plan") ?? "null");
	if (!t) return null;
	let n = [...e].flatMap(([e, t]) => {
		let n = e.startsWith("plan_bought:") ? aa(t) : null;
		return n ? [{
			...n,
			id: e.slice(12)
		}] : [];
	});
	return {
		...ra,
		...t,
		bought: n.toSorted((e, t) => e.at - t.at)
	};
}
var sa = (e) => e.reduce((e, t) => e + t, 0), ca = ({ bought: e }) => sa(e.map((e) => e.ils)), la = ({ bought: e }, t) => sa(e.filter((e) => e.unit === t).map((e) => e.count)), ua = (e) => e.budget === null ? null : e.budget - ca(e), da = (e, t) => Math.max(0, (e[t]?.count ?? 0) - la(e, t)), fa = (e, t, n = 0) => sa(ea.map((r) => Math.max(0, da(e, r) - (r === t ? n : 0)) * (e[r]?.great ?? e[r]?.max ?? 0))), pa = (e) => ea.find((t) => _i[t] === e.product.unit), ma = [
	"great",
	"consider",
	"edge"
], ha = (e, t) => Math.round(e * 100) <= Math.round(t * 100), ga = ({ great: e, max: t }, n) => n === "great" ? e ?? t : t * (n === "consider" ? .95 : 1.05), _a = (e, t) => ((e.great ?? e.max) < e.max ? ma : ma.slice(0, 1)).find((n) => ha(t, ga(e, n))) ?? null;
function eo(e, t, n, r, i) {
	let [a, o] = [r, i];
	for (; a < o;) {
		let r = Math.ceil((a + o) / 2), i = (si(e, t, r)?.ways ?? []).map((e) => e.total);
		ha(Math.min(...i), n) ? a = r : o = r - 1;
	}
	return a;
}
function to(e, t, n, r) {
	let i = pa(e), a = i && t?.[i];
	if (!t || !a || !x(e) || !m(e, r) || !(t.every_language || e.product.language === "en")) return null;
	let o = ua(t);
	if (o !== null && o <= 0) return {
		is: "budget",
		left: 0
	};
	let { price: s, purchase: c } = e;
	if (s.kind === "deposit") return {
		is: "unknown",
		why: "deposit"
	};
	let u = s.minor !== null && s.currency ? s.ils ?? s.minor / (s.currency === "JPY" || s.currency === "KRW" ? 1 : 100) * (s.currency === "ILS" ? 1 : n[s.currency] ?? NaN) : NaN;
	if (!(u > 0)) return {
		is: "unknown",
		why: "price"
	};
	let d = da(t, i), f = d > 0, p = o === null ? 1e400 : Math.floor((o + .005) / u), h = Math.min(c.max_per_customer ?? 1e400, c.quantity ?? 1e400, p), g = !_a(a, u);
	if (p < 1 && !g) return {
		is: "budget",
		left: o
	};
	let _ = f && !g ? Array.from({ length: Math.min(d, h, ia) }, (e, t, n = Math.min(d, h, ia)) => n - t) : Array.from({ length: Math.max(1, Math.min(h, ia)) }, (e, t) => t + 1), v = 1e400, y = !1, b = !1, S = !1, ee = null, te = null, C = (e, t, n) => !n || ma.indexOf(e) < ma.indexOf(n.band) || e === n.band && Math.round(t * 100) < Math.round(n.short * 100), ne = (e, n) => o === null ? 0 : Math.max(0, fa(t, i, e) - (o - n));
	for (let r of _) {
		let s = si(e, n, r);
		S ||= !!s?.least;
		for (let n of s?.ways ?? []) {
			let s = n.total / r, c = _a(a, s), u = ne(r, n.total);
			c ? o !== null && !ha(n.total, o) ? b = !0 : !pr(n) && l(e) ? C(c, u, ee) && (ee = {
				is: "fits",
				count: r,
				way: n,
				band: c,
				counted: f,
				wanted: a.count !== null,
				ceiling: null,
				short: u
			}) : C(c, u, te) && (te = {
				is: "maybe",
				count: r,
				way: n,
				band: c,
				counted: f,
				wanted: a.count !== null,
				ceiling: null,
				short: u,
				room: n.missing.length ? Math.min(ga(a, c) * r, o === null ? 1e400 : u ? o : o - fa(t, i, r)) - n.total : null,
				verify: !l(e)
			}) : s - a.max < v && ([v, y] = [s - a.max, pr(n) > 0]);
		}
		if (ee?.band === "great" && !ee.short || (!f || g) && !s?.least) break;
	}
	if (g) return Number.isFinite(v) ? {
		is: "dear",
		over: v,
		least: y
	} : {
		is: "dear",
		over: u - a.max,
		least: !0
	};
	let re = ee ?? te;
	return re && !f && o !== null ? {
		...re,
		ceiling: eo(e, n, o, re.count, h)
	} : re ?? (b ? {
		is: "budget",
		left: o
	} : Number.isFinite(v) ? {
		is: "dear",
		over: v,
		least: y
	} : {
		is: "unknown",
		why: S ? "minimum" : "door"
	});
}
var no = {
	fits: "✅",
	maybe: "🟡",
	dear: "🔴",
	budget: "⛔",
	unknown: "❔"
}, ro = (e) => "band" in e && e.band === "edge" ? "🟠" : e.is === "fits" && e.band === "consider" ? "🤔" : no[e.is], io = (e) => "band" in e ? e.band === "edge" ? "plan.edge" : `plan.${e.is}.${e.band}${e.counted ? "" : ".any"}` : `plan.${e.is}`;
function ao(e, t) {
	if (!t) return null;
	let n = (t, n = {}) => e.site(t, n), r = `${ro(t)} <b>${n(io(t), { n: "count" in t ? t.count : 0 })}</b>`;
	switch (t.is) {
		case "fits":
		case "maybe": {
			let { way: i, count: a } = t, o = [
				t.ceiling !== null && t.band !== "edge" && n("plan.ceiling", { n: t.ceiling }),
				t.is === "maybe" && i.missing.length > 0 && (t.room === null ? null : n(`plan.room.${t.band}`, {
					price: ci(e, Math.floor(t.room)),
					parts: di(e, i)
				})),
				!t.counted && t.wanted && n("plan.enough"),
				t.short >= 1 && n(i.missing.length ? "plan.short.least" : "plan.short", { price: ci(e, Math.ceil(t.short)) }),
				...ei(i).filter((e) => e !== "commercial_rules" || a > 1).map((e) => n(`door.warn.${e}`)),
				t.is === "maybe" && t.verify && n("plan.verify")
			].filter(Boolean);
			return `${r} · ${n(a > 1 ? "plan.sum" : "plan.sum.one", {
				price: fi(e, i),
				n: a
			})}${o.map((e) => `. ${e}`).join("")}`;
		}
		case "dear": return `${r} (${n(t.least ? "plan.over.least" : "plan.over", { price: ci(e, Math.ceil(t.over)) })})`;
		case "budget": return `${r} (${n("plan.left", { price: ci(e, Math.floor(t.left)) })})`;
		case "unknown": return `${r}: ${n(`plan.why.${t.why}`)}`;
	}
}
var oo = (e, t) => t ? `${ro(t)} ${e.site("band" in t ? io(t) : `${io(t)}.short`, { n: "count" in t ? t.count : 0 })}` : null, so = new Map(Object.entries({
	box: "b",
	boxes: "b",
	בוקס: "b",
	בוקסים: "b",
	case: "c",
	cases: "c",
	קייס: "c",
	קייסים: "c",
	budget: "budget",
	תקציב: "budget",
	bought: "bought",
	קניתי: "bought"
})), co = /* @__PURE__ */ new Set([
	"עד",
	"יחידות",
	"שקל",
	"שקלים",
	"max",
	"up",
	"to",
	"ils",
	"nis"
]), lo = /* @__PURE__ */ new Set([
	"ללא",
	"בלי",
	"none",
	"off",
	"-"
]);
function uo(e, t) {
	let n = e.toLowerCase().replace(/₪|ש["״'׳]*ח/g, " ").replace(/(\d),(?=\d{3}(?!\d))/g, "$1").replace(/(\d)\s*[-–]\s*(?=\d)/g, "$1-").replace(/[,;:=]/g, " ").split(/\s+/).filter((e) => e && !co.has(e)), r = {
		plan: {},
		bought: []
	}, i = (e, t, r = !1) => {
		let i = n[0];
		if (i === void 0 || so.has(i)) return;
		if (n.shift(), lo.has(i)) return null;
		let a = /^\d+(\.\d+)?$/.test(i) ? Number(i) : NaN;
		return a >= e && a <= t && (!r || Number.isInteger(a)) ? a : NaN;
	}, a = (e) => Number.isNaN(e);
	if (!n.length) return null;
	for (; n.length;) {
		let e = so.get(n.shift());
		if (!e) return null;
		if (e === "budget") {
			let e = i(1, 1e7);
			if (e === void 0 || a(e)) return null;
			r.plan.budget = e;
		} else if (e === "bought") {
			let e = so.get(n.shift() ?? ""), [t, o] = [i(1, 999, !0), i(0, 1e7)];
			if (e !== "b" && e !== "c" || !t || o == null || a(o)) return null;
			r.bought.push({
				unit: e,
				count: t,
				ils: o
			});
		} else {
			let [, o, s] = /^(\d+)-(\d+)$/.exec(n[0] ?? "") ?? [];
			s && (n[0] = s);
			let c = i(1, 1e6);
			if (o && !(Number(o) >= 1 && Number(o) < c)) return null;
			let l = c === null ? void 0 : i(1, 999, !0);
			if (c === void 0 || a(c) || a(l)) return null;
			r.plan[e] = c === null ? null : {
				...o && { great: Number(o) },
				max: c,
				count: l === void 0 ? t[e]?.count ?? null : l
			};
		}
	}
	return r;
}
var fo = (e) => e !== null && "band" in e && e.band === "great", A = "radar_since", po = "radar-only", mo = 9e5, ho = /* @__PURE__ */ new Set([
	"booster_box",
	"booster_case",
	"blister",
	"blister_case"
]);
async function go(e, t, n, r, i, a = !0) {
	n === "on" && !t && await e.put(A, String(r)), n === "off" && await e.drop(A);
	let o = n === "on" || t && n !== "off", s = i === "he" ? `📡 ניטור מלאי • ${o ? "פעיל" : "כבוי"}
התראות מיידיות על חזרה למלאי ופתיחת הזמנות מוקדמות בחנויות אמינות. כולל בוקסים, קייסים ובליסטרים של נארוטו ווואן פיס. שעות השקט והמסננים נשמרים.

${o ? "לכיבוי" : "להפעלה"} <code>/radar ${o ? "off" : "on"}</code>` : `📡 Stock radar • ${o ? "on" : "off"}
Immediate restocks and preorder openings at trusted shops for Naruto and One Piece boxes, cases and blisters. Quiet hours and filters still apply.

<code>/radar ${o ? "off" : "on"}</code>`;
	return {
		text: o && !a ? `${s}

${i === "he" ? "וואן פיס כבוי ב-/settings, ולכן לא יגיע גם מכאן." : "One Piece is switched off in /settings, so it does not come this way either."}` : s,
		photo: null,
		buttons: []
	};
}
function _o(e, t, n) {
	let r = e.card;
	if (!r?.active || !l(r) || !ho.has(r.product.unit ?? "") || !r.url.startsWith("https://") || r.verification.conflicts || r.purchase.quantity === 0 || e.tags?.includes("test")) return null;
	let i = Date.parse(e.at), a = Date.parse(r.verification.verified_at);
	if (!(i >= t && i <= n && n - i <= mo && a <= n && Math.abs(a - i) < 1e3)) return null;
	let o = r.purchase.state, s = e.changes?.find((e) => e.field === "state" && e.after === o);
	return o === "in_stock" && s?.before === "sold_out" ? "restock" : o === "preorder" && [
		"sold_out",
		"announced",
		"interest_list"
	].includes(String(s?.before)) ? "new_preorder" : null;
}
function es(e, t, n) {
	let r = /* @__PURE__ */ new Map(), i = (e, t) => !t || Date.parse(e.at) > Date.parse(t.at);
	for (let a of e) a.game === "one-piece" && c(a.card) && (!a.card.active || _o(a, t, n)) && i(a, r.get(a.key)) && r.set(a.key, a);
	return [...r.values()].filter((e) => e.card.active && !(e.tags?.includes("push") && S(e.card))).map((e) => ({
		...e,
		tags: [...e.tags ?? [], po]
	}));
}
// src/messages/agent.ts
var ts = {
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
	"opp.limit.no_protected_payment": ["No protected way to pay: if it does not arrive, nobody returns the money", "אין דרך תשלום מוגנת: אם היא לא תגיע, אף אחד לא יחזיר את הכסף"],
	"opp.limit.price_too_low": ["The price is too low to be believed before a person looks at it", "המחיר נמוך מכדי להאמין לו לפני שאדם בדק אותו"],
	"opp.limit.price_fell_far": ["The price fell by {n}%, which is too much to be believed before a person looks at it", "המחיר ירד ב-{n}%, וזה יותר מדי מכדי להאמין לו לפני שאדם בדק אותו"],
	"opp.limit.fall_cleared_shops": ["The price fell by {n}% lately. At least three other credible stores ask about the same", "המחיר ירד לאחרונה ב-{n}%. לפחות שלוש חנויות אמינות אחרות מבקשות בערך אותו דבר"],
	"opp.limit.fall_cleared_time": ["The price fell by {n}% and has stood for two weeks. Nobody checked why", "המחיר ירד ב-{n}% ועומד כבר שבועיים. אף אחד לא בדק למה"],
	"opp.limit.fall_cleared_person": ["The price fell by {n}%, and a person saw the new price at the store", "המחיר ירד ב-{n}%, ואדם ראה את המחיר החדש בחנות"],
	"opp.limit.no_reviews": ["No customer reviews were found", "לא נמצאו ביקורות של לקוחות"],
	"opp.limit.no_order_reviews": ["No reviews of online orders were found, only of the store itself", "לא נמצאו ביקורות על הזמנות באתר, רק על החנות עצמה"],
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
}, ns = {
	"allocation.level.high": ["High", "גבוה"],
	"allocation.level.medium": ["Medium", "בינוני"],
	"allocation.level.low": ["Low", "נמוך"],
	"allocation.level.unknown": ["Not known", "לא ידוע"]
}, rs = {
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
}, is = {
	"door.way.direct": ["directly from the store", "במשלוח ישיר מהחנות"],
	"door.way.shipmycards": ["through ShipMyCards", "דרך ShipMyCards"],
	"door.way.redbox_us": ["through Redbox in the USA", "דרך Redbox בארה״ב"],
	"door.way.redbox_eu": ["through Redbox in Europe", "דרך Redbox באירופה"],
	"door.title": ["To your door, estimate for one unit", "עד הבית, הערכה ליחידה אחת"],
	"door.short": ["To your door", "עד הבית"],
	"door.warn.israel_unconfirmed": ["Ask it first whether it sends to Israel", "כדאי לשאול אותה קודם אם היא שולחת לישראל"],
	"door.warn.commercial_rules": ["Over $1,000 it may count as a commercial import", "מעל 1,000 דולר זה עלול להיחשב יבוא מסחרי"],
	"door.least.amount": ["The store takes only orders of {amount} and up", "החנות מקבלת רק הזמנות מ-{amount} ומעלה"],
	"door.least.boxes": ["The store takes only orders of {n} boxes and up", "החנות מקבלת רק הזמנות מ-{n} בוקסים ומעלה"],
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
	"door.together": ["Parcels from one store that arrive within {hours} hours are taxed together, so splitting an order may not save tax.", "חבילות מאותה חנות שמגיעות בתוך {hours} שעות ממוסות יחד, ולכן פיצול הזמנה לא תמיד חוסך מס."],
	"door.note": ["For one unit in an order: with several together, shipping costs less for each. The weight is what stores state for the same kind of product. Card and conversion fees are not included.", "ליחידה אחת בהזמנה: כשמזמינים כמה יחד, המשלוח לכל אחת זול יותר. המשקל הוא לפי חנויות שמציינות אותו למוצר מאותו סוג. עמלות כרטיס והמרה לא כלולות."],
	"door.part.goods": ["price", "מחיר"],
	"door.part.sales_tax": ["US sales tax", "מס מכירה בארה״ב"],
	"door.part.transit_import": ["import charges abroad", "מיסי יבוא בחו״ל"],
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
}, as = {
	"kind.starter_case": ["Starter deck case", "קייס חפיסות התחלה"],
	"kind.double_case": ["Double pack case", "קייס חבילות כפולות"]
}, os = {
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
	"state.was": ["Was open, last read {when}", "היה פתוח, נקרא לאחרונה {when}"],
	quantity: ["{n} on offer", "{n} יחידות בהצעה"],
	limit: ["up to {n} per customer", "עד {n} ללקוח"],
	deposit: ["Deposit {price}", "מקדמה {price}"],
	deadline: ["Orders close {date}", "ההזמנות נסגרות {date}"],
	allocation: ["Allocation confidence: {level}", "ודאות ההקצאה: {level}"],
	"allocation.short": ["Allocation: {level}", "הקצאה: {level}"],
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
	"grade.title": ["Class", "דירוג"],
	"grade.critical": ["Critical", "קריטית"],
	"grade.exceptional": ["Exceptional", "יוצאת דופן"],
	"grade.strong": ["Strong", "חזקה"],
	"grade.interesting": ["Interesting", "מעניינת"],
	"grade.standard": ["Standard listing", "מודעה רגילה"],
	"grade.insufficient_evidence": ["Insufficient evidence", "אין מספיק ראיות"],
	"grade.high_risk": ["High risk", "סיכון גבוה"],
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
	"also.more": ["and {n} more", "ועוד {n}"],
	many: ["{n} updates", "{n} עדכונים"],
	"warn.unscored": ["Not verified: this seller has no credibility score. Do not pay in advance.", "לא מאומת: למוכר הזה אין ציון אמינות. לא לשלם מראש."],
	"warn.low": ["Not verified: this shop's credibility score is low. Do not pay in advance.", "לא מאומת: ציון האמינות של החנות הזאת נמוך. לא לשלם מראש."],
	"warn.open": ["This offer still needs to be verified.", "ההצעה הזאת עוד דורשת אימות."],
	"plan.fits.great": ["A great price for the plan, buy {n}", "מחיר מצוין לפי התוכנית, לקנות {n}"],
	"plan.fits.great.any": ["A great price for the plan", "מחיר מצוין לפי התוכנית"],
	"plan.fits.consider": ["Worth a thought, up to {n}", "שווה לשקול לפי התוכנית, עד {n}"],
	"plan.fits.consider.any": ["Worth a thought", "שווה לשקול לפי התוכנית"],
	"plan.maybe.great": ["May be a great price for the plan, up to {n}", "אולי מחיר מצוין לפי התוכנית, עד {n}"],
	"plan.maybe.great.any": ["May be a great price for the plan", "אולי מחיר מצוין לפי התוכנית"],
	"plan.maybe.consider": ["May be worth a thought, up to {n}", "אולי שווה לשקול לפי התוכנית, עד {n}"],
	"plan.maybe.consider.any": ["May be worth a thought", "אולי שווה לשקול לפי התוכנית"],
	"plan.edge": ["Probably too dear for the plan", "כנראה יקר מדי לתוכנית"],
	"plan.room.great": ["It stays great only if {parts} come to no more than {price}", "נשאר מצוין רק אם {parts} לא יעלו ביחד על {price}"],
	"plan.room.consider": ["Worth it only if {parts} come to no more than {price}", "שווה לשקול רק אם {parts} לא יעלו ביחד על {price}"],
	"plan.room.edge": ["And {parts} are still to be added", "ועוד לא כולל {parts}"],
	"plan.dear": ["Dear by the plan", "יקר לפי התוכנית"],
	"plan.budget": ["More than the plan's budget, skip it", "חורג מתקציב התוכנית, לדלג"],
	"plan.unknown": ["Cannot be measured against the plan", "אי אפשר לבדוק מול התוכנית"],
	"plan.dear.short": ["Dear", "יקר"],
	"plan.budget.short": ["Over the budget", "חורג מהתקציב"],
	"plan.unknown.short": ["Cannot be measured", "אי אפשר לבדוק"],
	"plan.sum": ["{price} to your door for {n}", "{price} עד הבית ל-{n}"],
	"plan.sum.one": ["{price} to your door", "{price} עד הבית"],
	"plan.verify": ["The offer itself still needs to be verified", "ההצעה עצמה עוד דורשת אימות"],
	"plan.over": ["{price} above your limit for one", "{price} מעל המקסימום ליחידה"],
	"plan.over.least": ["at least {price} above your limit for one", "לפחות {price} מעל המקסימום ליחידה"],
	"plan.left": ["{price} left", "נשארו {price}"],
	"plan.why.deposit": ["only a deposit is shown", "מוצגת רק מקדמה"],
	"plan.why.price": ["the price is not known", "המחיר לא ידוע"],
	"plan.why.door": ["the price to your door is not known", "המחיר עד הבית לא ידוע"],
	"plan.why.minimum": ["the shop's smallest order is larger than the plan", "ההזמנה הקטנה ביותר בחנות גדולה מהתוכנית"],
	"plan.enough": ["The number you wanted was bought already", "הכמות שרצית כבר נקנתה"],
	"plan.short": ["⚠️ After it {price} would be missing for the rest of the plan at great prices", "⚠️ אחרי הקנייה יחסרו {price} להשלמת שאר התוכנית במחיר מצוין"],
	"plan.short.least": ["⚠️ After it at least {price} would be missing for the rest of the plan at great prices", "⚠️ אחרי הקנייה יחסרו לפחות {price} להשלמת שאר התוכנית במחיר מצוין"],
	"plan.rest": ["All that is still wanted costs up to {price} at great prices", "כל מה שעוד חסר עולה עד {price} במחיר מצוין"],
	"plan.rest.over": ["⚠️ {price} more than what is left", "⚠️ {price} יותר ממה שנשאר"],
	"plan.ceiling": ["The budget that is left is enough for {n} at most", "התקציב שנשאר מספיק לכל היותר ל-{n}"],
	"plan.unset": ["not set", "לא נקבע"],
	"plan.limit": ["up to {price} to your door, at least {n}", "עד {price} עד הבית, לפחות {n}"],
	"plan.limit.any": ["up to {price} to your door, no set number", "עד {price} עד הבית, בלי כמות קבועה"],
	"plan.range": ["great up to {great}, worth a thought up to {price}", "מצוין עד {great}, לשקול עד {price}"],
	"plan.range.end": ["to your door, at least {n}", "עד הבית, לפחות {n}"],
	"plan.range.end.any": ["to your door, no set number", "עד הבית, בלי כמות קבועה"],
	"plan.have": ["{n} bought", "נקנו {n}"],
	"plan.budget.name": ["Budget", "תקציב"],
	"plan.spent": ["{price} spent, {left} left", "יצאו {price}, נשארו {left}"],
	"plan.languages.en": ["Only offers in English", "רק הצעות באנגלית"],
	"plan.languages.all": ["Offers in every language", "הצעות בכל השפות"],
	"plan.bought": ["Bought", "מה נקנה"],
	"plan.now": ["Fits now", "מתאים עכשיו"],
	"plan.now.none": ["None of the open offers fits the plan.", "אף אחת מההצעות הפתוחות לא מתאימה לתוכנית."],
	"plan.now.empty": ["No offer of this kind is open now.", "אין כרגע הצעה פתוחה מהסוג הזה."],
	"plan.how": ["To set or change", "איך קובעים ומשנים"],
	"plan.how.box": ["/plan box price count", "/plan בוקס מחיר כמות"],
	"plan.how.case": ["/plan case price count", "/plan קייס מחיר כמות"],
	"plan.how.budget": ["/plan budget sum", "/plan תקציב סכום"],
	"plan.how.bought": ["/plan bought box count sum", "/plan קניתי בוקס כמות סכום"],
	"plan.how.more": ["Two prices, such as 100-200, mean great up to the first and worth a thought up to the second. Prices are in shekels, to your door, for one. The plan is kept only in this bot, and friends do not see it. The bot never buys.", "שני מחירים, כמו 100-200, הם מצוין עד הראשון ולשקול עד השני. המחירים בשקלים, עד הבית, ליחידה אחת. התוכנית נשמרת רק בבוט הזה, וחברים לא רואים אותה. הבוט אף פעם לא קונה."],
	"plan.saved": ["The plan was saved", "התוכנית נשמרה"],
	"plan.bad": ["I did not understand, so nothing was changed.", "לא הבנתי, ולכן שום דבר לא השתנה."],
	"plan.button.all": ["🌍 Count every language", "🌍 לכלול את כל השפות"],
	"plan.button.en": ["🇬🇧 English only", "🇬🇧 רק אנגלית"],
	"plan.button.undo": ["↩️ Remove the last purchase", "↩️ מחיקת הקנייה האחרונה"],
	"plan.button.clear": ["🗑 Delete the plan", "🗑 מחיקת התוכנית"],
	"plan.button.sure": ["Yes, delete it with the purchases", "כן, למחוק עם הקניות"],
	"plan.button.bought": ["🧾 I bought it", "🧾 קניתי"],
	"plan.button.kept": ["↩️ Noted: {n}. Undo", "↩️ נרשם: {n}. ביטול"],
	"plan.toast.how": ["How many did you buy?", "כמה נקנו?"],
	"plan.toast.kept": ["Noted: {n}, about {price}", "נרשמו {n}, בערך {price}"],
	"plan.toast.already": ["This was noted already", "הקנייה כבר נרשמה"],
	"plan.toast.gone": ["Removed from the plan", "הקנייה נמחקה מהתוכנית"],
	"orders.number": ["order {n}", "הזמנה {n}"],
	"orders.allocated": ["{n} confirmed", "אושרו {n}"],
	"orders.today": ["today", "היום"],
	"orders.tomorrow": ["tomorrow", "מחר"],
	"orders.days": ["in {n} days", "בעוד {n} ימים"],
	"orders.a": ["The store has not confirmed the allocation yet. The release is on {day}, {left}.", "החנות עוד לא אישרה הקצאה. ההשקה ב-{day}, {left}."],
	"orders.a.todo": ["It is worth asking how much of the order is certain and when it is sent. You can ask Claude to write to the store.", "כדאי לשאול כמה מההזמנה מובטח ומתי היא תישלח. אפשר לבקש מ-Claude לכתוב לחנות."],
	"orders.s": ["Shipping is not paid yet: {price}.", "המשלוח עוד לא שולם: {price}."],
	"orders.s.todo": ["Pay only through the store's own page or PayPal invoice, and check the order number on it.", "לשלם רק דרך האתר של החנות או חשבונית PayPal שלה, ולוודא שמספר ההזמנה מופיע שם."],
	"orders.s.ask": ["The allocation is confirmed, and the shipping is not paid. No shipping price is recorded yet.", "ההקצאה אושרה, והמשלוח עוד לא שולם. עדיין לא רשום מחיר למשלוח."],
	"orders.s.ask.todo": ["If the store sent a price, tell Claude to record it. If not, it is worth asking for one.", "אם החנות שלחה מחיר, אפשר לבקש מ-Claude לרשום אותו. אם לא, כדאי לבקש אותו ממנה."],
	"orders.d": ["The last day to open a dispute about the payment is {day}, {left}.", "היום האחרון לפתוח מחלוקת על התשלום הוא {day}, {left}."],
	"orders.d.todo": ["If the goods have not arrived, ask the store in writing for a date or a refund, and open the dispute before that day. At PayPal it has to become a claim within 20 days of opening, or it closes.", "אם הסחורה לא הגיעה, לבקש מהחנות בכתב מועד או החזר, ולפתוח את המחלוקת לפני היום הזה. ב-PayPal צריך להפוך אותה לתביעה תוך 20 יום מהפתיחה, אחרת היא נסגרת."],
	"orders.d.release": ["The release is on {day}, so the goods will probably not arrive while a dispute is still possible.", "ההשקה ב-{day}, ולכן הסחורה כנראה לא תגיע בזמן שעוד אפשר לפתוח מחלוקת."],
	"orders.all": ["📦 All my orders", "📦 כל ההזמנות שלי"],
	"orders.mark.a": ["Mark: allocation confirmed", "לסמן שההקצאה אושרה"],
	"orders.mark.s": ["Mark: shipping paid", "לסמן שהמשלוח שולם"],
	"orders.mark.d": ["Mark: everything arrived", "לסמן שהכול הגיע"],
	"orders.undo.a": ["Undo: allocation confirmed", "ביטול הסימון שההקצאה אושרה"],
	"orders.undo.s": ["Undo: shipping paid", "ביטול הסימון שהמשלוח שולם"],
	"orders.undo.d": ["Undo: everything arrived", "ביטול הסימון שהכול הגיע"],
	"orders.toast.done": ["Marked. No more reminders about this.", "סומן. לא יגיעו עוד תזכורות על זה."],
	"orders.toast.undone": ["The mark was removed", "הסימון בוטל"],
	"orders.next": ["Reminder: {day}", "תזכורת: {day}"],
	"orders.next.none": ["No more reminders", "אין עוד תזכורות"],
	"orders.fresh": ["From now on reminders about these orders come here by themselves.", "מעכשיו התזכורות על ההזמנות האלה יגיעו לכאן לבד."],
	"orders.unread": ["The orders cannot be read right now, so reminders may be missing. Please tell Claude if this stays.", "אי אפשר לקרוא כרגע את ההזמנות, ולכן ייתכן שתזכורות לא יגיעו. אם זה נמשך, כדאי לכתוב ל-Claude."],
	"orders.none": ["No orders are recorded.", "אין הזמנות רשומות."],
	"orders.over": ["Settled, no more reminders", "הסתיים, אין עוד תזכורות"],
	"orders.a.done": ["Allocation confirmed", "ההקצאה אושרה"],
	"orders.a.waits": ["Allocation not confirmed yet", "ההקצאה עוד לא אושרה"],
	"orders.s.done": ["Shipping paid", "המשלוח שולם"],
	"orders.s.waits": ["Shipping not paid yet", "המשלוח עוד לא שולם"],
	"orders.s.later": ["Shipping is paid after the allocation. The reminder starts then", "המשלוח ישולם אחרי ההקצאה, והתזכורת תתחיל אז"],
	"orders.d.until": ["Dispute possible until {day}", "אפשר לפתוח מחלוקת עד {day}"],
	"orders.d.past": ["The time for a dispute ended on {day}", "המועד לפתיחת מחלוקת עבר ב-{day}"],
	"orders.note": ["A purchase noted with \"I bought it\" is not here until the order is recorded: send Claude the order number. Only you see this.", "קנייה שסומנה ב\"קניתי\" לא מופיעה כאן עד שההזמנה נרשמת: צריך לשלוח ל-Claude את מספר ההזמנה. הדף הזה גלוי רק לך."],
	"orders.app": ["🔒 The orders in the app", "🔒 ההזמנות באפליקציה"],
	"button.details": ["📋 All the details", "📋 כל הפרטים"],
	"button.app": ["✨ Open the full view", "✨ פתיחת התצוגה המלאה"],
	"mail.stock": ["{name} wrote about stock", "{name} כתבו על מלאי"],
	"mail.news": ["{name} wrote about Naruto or blisters", "{name} כתבו על נארוטו או בליסטרים"],
	"mail.unread": ["This is what the shop's mail says. We did not check the stock ourselves yet.", "כך כתוב במייל של החנות. את המלאי עוד לא בדקנו בעצמנו."],
	"mail.read": ["Our last reading: {state}, {when}", "הבדיקה האחרונה שלנו: {state}, {when}"],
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
}, ss = {
	...rs,
	...as,
	...ns,
	...ts,
	...is,
	...os
}, j = (e) => e.replace(/[&<>"]/g, (e) => ({
	"&": "&amp;",
	"<": "&lt;",
	">": "&gt;",
	"\"": "&quot;"
})[e]), M = class {
	settings;
	rates;
	now;
	he;
	locale;
	constructor(e, t = {}, n = Date.now()) {
		this.settings = e, this.rates = t, this.now = n, this.he = e.language === "he", this.locale = this.he ? "he-IL" : "en-GB";
	}
	t(e, t = {}) {
		return this.site(e, t);
	}
	site(e, t = {}) {
		return ss[e]?.[+!!this.he].replace(/\{(\w+)\}/g, (e, n) => String(t[n] ?? ""));
	}
	category(e) {
		if (!ne(e)) return {
			icon: "📰",
			name: j(e.replaceAll("_", " "))
		};
		let [t, n, r] = te[e];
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
			return this.keep(`${e} ${j(t)}`);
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
		return Number.isNaN(+t) ? j(e) : new Intl.DateTimeFormat(this.locale, {
			timeZone: "Asia/Jerusalem",
			day: "numeric",
			month: "long",
			year: "numeric"
		}).format(t);
	}
	moment(e) {
		let t = new Date(e);
		return Number.isNaN(+t) ? j(e) : new Intl.DateTimeFormat(this.locale, {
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
	unit = (e) => e ? this.site(`kind.${e}`) ?? j(e.replaceAll("_", " ")) : null;
	edition = (e) => this.site(`lang.${e}`) ?? j(e);
	language = ({ language: e, language_stated: t }) => this.edition(e) + (t === !1 ? ` (${this.site("lang.unstated")})` : "");
	state = (e) => this.site(`state.${e}`) ?? j(e.replaceAll("_", " "));
	stateOf = (e) => u.has(e.purchase.state) && !f(e, this.now) ? this.t("state.was", { when: this.moment(e.verification.verified_at) }) : this.state(e.purchase.state);
	list = (e) => new Intl.ListFormat(this.locale, { type: "conjunction" }).format(e);
}, cs = "radar_track:", ls = 24, us = {
	case: "booster_case",
	box: "booster_box",
	blister: "blister",
	"blister-case": "blister_case"
};
function ds(e) {
	return e === "קייס" || e === "booster_case" ? "case" : e === "בוקס" || e === "booster_box" ? "box" : e === "בליסטר" ? "blister" : e === "blister_case" ? "blister-case" : Object.hasOwn(us, e) ? e : void 0;
}
function fs(e) {
	let t = /^([a-z]{1,5})-?(\d{1,3})$/i.exec(e);
	return t ? `${t[1].toUpperCase()}-${t[2].padStart(2, "0")}` : void 0;
}
var ps = (e) => e.toLowerCase().trim().replace(/\s+/g, "-");
function ms(e) {
	let t = e.toLowerCase().trim().split(/\s+/), n;
	if (t[0] === "shop" ? (n = ps(t.slice(1).join(" ")), t.length = 0) : t.at(-1)?.startsWith("@") && (n = t.pop().slice(1)), n !== void 0 && !/^[a-z0-9][a-z0-9_-]{0,47}$/.test(n)) return null;
	let r = fs(t[0] ?? "");
	r && t.shift();
	let i = ds(t[0] ?? "");
	return i && t.shift(), t.length || !(r || n) ? null : {
		code: r,
		unit: i,
		shop: n
	};
}
var hs = ({ code: e, unit: t, shop: n }) => [
	e,
	t,
	n && `@${n}`
].filter(Boolean).join(" "), gs = (e) => Array.from(e.keys()).filter((e) => e.startsWith(cs)).map((e) => e.slice(12)).sort();
function _s(e, t) {
	let n = gs(t);
	if (!n.length) return !0;
	let { card: r } = e;
	if (!r) return !1;
	let i = fs(r.product.code ?? "") ?? fs(r.product.id.replace(/-(?:en|ja|fr)$/i, "")), a = r.supplier;
	return n.some((e) => {
		let t = ms(e);
		return !t || t.code && i !== t.code || t.unit && r.product.unit !== us[t.unit] ? !1 : !t.shop || !!a && (a.id?.toLowerCase() === t.shop || ps(a.name) === t.shop);
	});
}
async function ec(e, t, n, r) {
	let i = /^\/(track|untrack|tracking)(?:@\w+)?(?:\s+([\s\S]*))?$/i.exec(n.trim());
	if (!i) return null;
	let a = i[1].toLowerCase(), o = (i[2] ?? "").trim(), s = new Set(gs(t)), c = (e, t) => r === "he" ? e : t, l = [];
	if (a === "untrack" && o.toLowerCase() === "all") await Promise.all([...s].map((t) => e.drop(cs + t))), s.clear();
	else if (a !== "tracking") {
		let t = ms(o);
		if (!t) l.push(c("צריך קוד מוצר או מזהה חנות. דוגמאות", "Use a product code or a shop ID. Examples"));
		else {
			let n = hs(t);
			a === "untrack" ? s.delete(n) ? await e.drop(cs + n) : l.push(c("המסנן לא נמצא.", "Filter not found.")) : s.has(n) || (s.size >= ls ? l.push(c("מכסת המסננים מלאה.", "Filter limit reached.")) : (await e.put(cs + n, "1"), s.add(n)));
		}
	}
	l.push(s.size ? c("📡 התראות מלאי שתואמות לפחות אחד מהמסננים", "📡 Stock alerts matching any of these filters") : c("📡 ללא סינון נוסף של התראות מלאי", "📡 All eligible stock alerts"));
	for (let e of s) l.push(`• <code>${j(e)}</code>`);
	return l.push("", "<code>/track NT-01</code>", "<code>/track OP-19 case @oupi</code>", "<code>/track shop oupi</code>", "<code>/untrack NT-01</code> · <code>/untrack all</code>", c("אריזות", "Units") + " · box, case, blister, blister-case", c("המסננים חלים רק על מוצרים שהמערכת כבר מנטרת. המנויים הרגילים נשמרים.", "Filters apply only to monitored products. Regular subscriptions stay unchanged.")), t.has("radar_since") || l.push(c("להפעלת התראות המלאי", "Enable stock alerts") + " <code>/radar on</code>"), {
		text: l.join("\n"),
		photo: null,
		buttons: []
	};
}
// telegram/pictures.ts
var tc = /* @__PURE__ */ "anniversary-4-en.anniversary-4-ja.dp-01-en.dp-01-en-display.dp-01-en-double_case.eb-01-en-booster_box.eb-01-en-booster_case.eb-01-ja-booster_box.eb-01-ja-booster_case.eb-02-blister-fr.eb-02-blister-fr-blister_case.eb-02-en-booster_box.eb-02-en-booster_case.eb-02-ja-booster_box.eb-02-ja-booster_case.eb-03-blister-en.eb-03-blister-en-blister_case.eb-03-blister-fr.eb-03-blister-fr-blister_case.eb-03-en-booster_box.eb-03-en-booster_case.eb-03-ja-booster_box.eb-03-ja-booster_case.eb-04-ja-booster_box.eb-04-ja-booster_case.eb-05-blister-en.eb-05-blister-en-blister_case.eb-05-blister-fr.eb-05-blister-fr-blister_case.eb-05-en-booster_box.eb-05-en-booster_case.eb-05-ja-booster_box.eb-05-ja-booster_case.eb-06-en-booster_box.eb-06-en-booster_case.eb-06-ja-booster_box.eb-06-ja-booster_case.eb-07-en-booster_box.eb-07-en-booster_case.limited-set-en.limited-set-ja.nt-01-en.nt-01-en-blister.nt-01-en-blister_case.nt-01-en-booster_box.nt-01-en-booster_case.nt-01-ja.nt-01-ja-blister.nt-01-ja-blister_case.nt-01-ja-booster_box.nt-01-ja-booster_case.op-01-en-booster_box.op-01-en-booster_case.op-01-ja-booster_box.op-01-ja-booster_case.op-02-en-booster_box.op-02-en-booster_case.op-02-ja-booster_box.op-02-ja-booster_case.op-03-en-booster_box.op-03-en-booster_case.op-03-ja-booster_box.op-03-ja-booster_case.op-04-en-booster_box.op-04-en-booster_case.op-04-ja-booster_box.op-04-ja-booster_case.op-05-en-booster_box.op-05-en-booster_case.op-05-ja-booster_box.op-05-ja-booster_case.op-06-en-booster_box.op-06-en-booster_case.op-06-ja-booster_box.op-06-ja-booster_case.op-07-en-booster_box.op-07-en-booster_case.op-07-ja-booster_box.op-07-ja-booster_case.op-08-en-booster_box.op-08-en-booster_case.op-08-ja-booster_box.op-08-ja-booster_case.op-09-blister-en.op-09-blister-en-blister_case.op-09-blister-fr.op-09-blister-fr-blister_case.op-09-en-booster_box.op-09-en-booster_case.op-09-ja-booster_box.op-09-ja-booster_case.op-10-blister-fr.op-10-blister-fr-blister_case.op-10-en-booster_box.op-10-en-booster_case.op-10-ja-booster_box.op-10-ja-booster_case.op-11-blister-fr.op-11-blister-fr-blister_case.op-11-en-booster_box.op-11-en-booster_case.op-11-ja-booster_box.op-11-ja-booster_case.op-12-blister-fr.op-12-blister-fr-blister_case.op-12-en-booster_box.op-12-en-booster_case.op-12-ja-booster_box.op-12-ja-booster_case.op-13-blister-en.op-13-blister-en-blister_case.op-13-blister-fr.op-13-blister-fr-blister_case.op-13-en-booster_box.op-13-en-booster_case.op-13-ja-booster_box.op-13-ja-booster_case.op-14-blister-en.op-14-blister-en-blister_case.op-14-blister-fr.op-14-blister-fr-blister_case.op-14-en-booster_box.op-14-en-booster_case.op-14-ja-booster_box.op-14-ja-booster_case.op-15-blister-en.op-15-blister-en-blister_case.op-15-blister-fr.op-15-blister-fr-blister_case.op-15-en-booster_box.op-15-en-booster_case.op-15-ja-booster_box.op-15-ja-booster_case.op-16-blister-en.op-16-blister-en-blister_case.op-16-blister-fr.op-16-blister-fr-blister_case.op-16-en-booster_box.op-16-en-booster_case.op-16-ja-booster_box.op-16-ja-booster_case.op-17-blister-en.op-17-blister-en-blister_case.op-17-blister-fr.op-17-blister-fr-blister_case.op-17-en-booster_box.op-17-en-booster_case.op-17-ja-booster_box.op-17-ja-booster_case.op-18-blister-en.op-18-blister-en-blister_case.op-18-blister-fr.op-18-blister-fr-blister_case.op-18-en-booster_box.op-18-en-booster_case.op-18-ja-booster_box.op-18-ja-booster_case.op-19-en-booster_box.op-19-en-booster_case.op-19-ja-booster_box.op-19-ja-booster_case.op-20-en-booster_box.op-20-en-booster_case.op-21-en-booster_box.op-21-en-booster_case.pcc-00-en.pcc-00-ja.peb-01-en-booster_box.peb-01-en-booster_case.peb-01-ja-booster_box.peb-01-ja-booster_case.playmat-001-en.playmat-001-ja.playmat-arriving-en.playmat-arriving-ja.prb-01-blister-fr.prb-01-blister-fr-blister_case.prb-01-en-booster_box.prb-01-en-booster_case.prb-01-ja-booster_box.prb-01-ja-booster_case.prb-02-blister-en.prb-02-blister-en-blister_case.prb-02-blister-fr.prb-02-blister-fr-blister_case.prb-02-en-booster_box.prb-02-en-booster_case.prb-02-ja-booster_box.prb-02-ja-booster_case.st-01-en.st-01-en-starter_case.st-01-en-starter_display.st-01-ja.st-01-ja-starter_case.st-01-ja-starter_display.st-02-en.st-02-en-starter_case.st-02-en-starter_display.st-02-ja.st-02-ja-starter_case.st-02-ja-starter_display.st-03-en.st-03-en-starter_case.st-03-en-starter_display.st-03-ja.st-03-ja-starter_case.st-03-ja-starter_display".split("."), nc = [
	"critical",
	"exceptional",
	"strong",
	"interesting",
	"standard",
	"insufficient_evidence",
	"high_risk"
], N = "https://almogma.github.io/NT/", rc = (e, t, n) => `${N}${n === "one-piece" ? "one-piece/" : ""}#/${e}?${new URLSearchParams(t)}`, P = {
	evidence: (e, t) => rc("opportunities", {
		id: e,
		open: "evidence"
	}, t),
	product: (e, t) => rc("products", { id: e }, t),
	shop: (e, t) => rc("suppliers", { id: e }, t),
	shipping: (e, t) => rc("suppliers", {
		id: e,
		tab: "shipping"
	}, t),
	reviews: (e, t) => rc("suppliers", { report: e }, t),
	prices: (e, t) => rc("prices", { product: e }, t),
	report: (e) => rc("reports", { date: e }),
	health: `${N}#/agents`,
	changes: (e) => `${N}${e === "one-piece" ? "one-piece/" : ""}#/changes`,
	app: (e, t, n) => `${N}tg/?${new URLSearchParams({
		list: t,
		lang: e.language,
		cur: e.currency,
		...n && { offer: n }
	})}`
}, F = (e) => e && /^https:\/\/[^\s"<>]+$/.test(e) ? e : null;
function I(e) {
	let t = 0xdeadbeef, n = 0x41c6ce57;
	for (let r = 0; r < e.length; r++) {
		let i = e.charCodeAt(r);
		t = Math.imul(t ^ i, 0x9e3779b1), n = Math.imul(n ^ i, 0x5f356495);
	}
	return t = Math.imul(t ^ t >>> 16, 0x85ebca6b) ^ Math.imul(n ^ n >>> 13, 0xc2b2ae35), n = Math.imul(n ^ n >>> 16, 0x85ebca6b) ^ Math.imul(t ^ t >>> 13, 0xc2b2ae35), (4294967296 * (2097151 & n) + (t >>> 0)).toString(36);
}
function ic(e, t) {
	let n = [`${e}-${t}`, e].find((e) => tc.includes(e));
	return n ? `${N}bot/${n}.jpg?v=3` : null;
}
var L = (e) => `<b>${e}</b>`, R = (e) => e.filter(Boolean).join(" · "), ac = {
	super_hot: "success",
	hot_deal: "success",
	good_price: "success",
	shipmycards_deal: "success"
}, z = (e, t) => e.keep(j(t));
function oc(e, { product: t }) {
	return [L(e.keep(j(e.he && t.name_he || t.name))), R([
		t.code && e.keep(j(t.code)),
		e.unit(t.unit),
		e.language(t)
	])];
}
function sc(e, { price: t }) {
	if (t.premium === null || !t.reference) return null;
	let n = t.reference.kind === "estimate" ? "estimate" : "official", r = Math.round(t.premium);
	return e.t(`${r > 0 ? "above" : r < 0 ? "below" : "at"}.${n}`, { n: Math.abs(r) });
}
var cc = ({ price: e }) => e.premium !== null && Math.round(e.premium) >= 50, lc = (e, t) => {
	let n = sc(e, t);
	return n && `${cc(t) ? "🔴" : "🎯"} ${n}`;
}, uc = (e, t) => {
	let n = sc(e, t);
	return n && (cc(t) ? `🔴 ${n}` : n);
};
function dc(e, t, n, r = !1) {
	let { price: i } = t;
	if (i.minor === null || !i.currency) return [`💰 ${e.t("price.none")}`];
	let a = {
		minor: i.minor,
		currency: i.currency
	}, o = !r && i.previous_minor && i.previous_minor !== i.minor ? {
		minor: i.previous_minor,
		currency: i.currency
	} : null;
	return [
		`💰 ${e.price(a, i.ils)}${i.kind === "deposit" ? ` · ${e.t("price.deposit")}` : ""}`,
		o && `${i.minor < o.minor ? "📉" : "📈"} ${fc(e, e.money(o), e.money(a))}${i.change === null ? "" : ` (${e.keep(`${i.change > 0 ? "+" : "−"}${e.number(Math.abs(i.change), 1)}%`)})`}`,
		lc(e, t),
		n && i.reference ? `🏷 ${e.t(`reference.${i.reference.kind}`, { price: e.both(i.reference) })}` : null
	];
}
var fc = (e, t, n) => `${t} ${e.he ? "←" : "→"} ${n}`;
function pc(e, t) {
	if (!t) return [];
	let n = R([e.country(t.country), t.city && e.keep(j(t.city))]);
	return [
		`🏪 ${L(z(e, t.name))}${n ? ` · ${n}` : ""}`,
		R([t.credibility === null ? e.t("credibility.none") : `🛡 ${uu(t.credibility)} ${e.keep(`${t.credibility}/100`)}`, t.rating !== null && t.reviews ? e.t("reviews", {
			rating: e.number(t.rating, 1),
			n: e.number(t.reviews)
		}) : null]),
		t.ships_from?.length ? `📍 ${e.t("ships.from", { place: e.list(t.ships_from.map((t) => e.country(t) ?? e.keep(j(t)))) })}` : null
	];
}
var mc = {
	true: "✅",
	false: "❌",
	null: "❔"
}, hc = (e) => mc[`${k(e)}`];
function gc(e, t) {
	let n = e.about(t.cost_ils);
	return `🚚 ${[
		"israel",
		"usa",
		"shipmycards"
	].map((n) => `${e.t(`to.${n}`)} ${hc(t[n])}`).join(" · ")}${n ? ` · ${e.t("shipping.cost", { price: n })}` : ""}`;
}
var _c = ({ title: e, ways: t, none: n }) => [
	`🏠 ${L(e)}`,
	...t.map((e) => `• ${e.name}: ${L(e.sum)}${e.without ? ` (${e.without})` : ""}`),
	...n ? [n] : []
], el = ({ made: e, notes: t }) => [...e ? [L(e.title), ...e.parts.map((e) => `• ${e.name}: ${e.price}`)] : [], ...t.map((e) => `ℹ️ ${e}`)];
function tl(e, t, n) {
	let { purchase: r } = t;
	return [
		`📦 ${R([
			e.stateOf(t),
			r.quantity && e.t("quantity", { n: e.number(r.quantity) }),
			r.max_per_customer && e.t("limit", { n: r.max_per_customer })
		])}`,
		r.deadline ? `⏰ ${e.t("deadline", { date: e.day(r.deadline) })}` : null,
		r.deposit_minor && r.deposit_currency ? `💳 ${e.t("deposit", { price: e.both({
			minor: r.deposit_minor,
			currency: r.deposit_currency
		}) })}` : null,
		n && r.allocation ? `📊 ${e.t("allocation", { level: e.site(`allocation.level.${r.allocation.level}`) ?? j(r.allocation.level) })}` : null,
		n && r.paypal ? `🅿️ ${e.t("paypal.yes")}` : null
	];
}
function nl(e, t, n, r) {
	let i = [];
	for (let { id: a, value: o } of n) {
		let n = typeof o == "number" ? e.number(o, +(a === "good_reviews")) : o ? e.day(String(o)) : "", s = e.site(`opp.${t}.${a}`, { n });
		if (s && i.push(s), i.length === r) break;
	}
	return i;
}
var rl = "\0";
function B(e, t) {
	return t.map((e) => e.filter((e) => !!e)).filter((e) => e.length).map((t) => t[0] === rl ? `<blockquote expandable>${e.lines(t.slice(1))}</blockquote>` : e.lines(t)).join("\n\n");
}
var il = {
	true: "ship.confirmed",
	false: "ship.no",
	null: "ship.unknown"
}, al = /* @__PURE__ */ new Set([
	"israel",
	"usa",
	"shipmycards",
	"arizona"
]);
function ol(e, t, n) {
	let r = (t, r) => {
		if (al.has(t)) return e.t(il[`${k(r === null ? null : String(r))}`]);
		if (r === null || r === "") return e.t("none");
		if (typeof r == "object") return e.money(r);
		let i = String(r), [, a, o] = /^([A-Z]{3}) ([\d,]+(?:\.\d+)?)$/.exec(i) ?? [];
		return a ? e.money({
			minor: Math.round(Number(o.replaceAll(",", "")) * (a === "JPY" || a === "KRW" ? 1 : 100)),
			currency: a
		}) : t === "price" && n && /^\d+$/.test(i) ? e.money({
			minor: Number(i),
			currency: n
		}) : t === "state" ? e.state(i) : t === "tier" ? e.site(`opp.tier.${i}`) ?? j(i) : t === "deadline" ? e.day(i) : t === "credibility" ? e.keep(`${j(i)}/100`) : /^true$/i.test(i) ? e.t("ship.confirmed") : /^false$/i.test(i) ? e.t("ship.no") : e.keep(j(i.length > 120 ? `${i.slice(0, 120)}…` : i));
	};
	return t.map((t) => `${e.site(`field.${t.field}`) ?? j(t.field.replaceAll("_", " "))}: ${fc(e, r(t.field, t.before), L(r(t.field, t.after)))}`);
}
function sl(e, t, n, r = !1) {
	let i = n.detail === "full", { verification: a } = t, o = nl(e, "reason", a.why ?? [], i ? 6 : 3).map((e) => `✔️ ${e}`), s = nl(e, "limit", a.but ?? [], i ? 8 : 4).map((e) => `• ${e}`), c = nc.find((e) => e === a.grade), l = (a.sources ?? []).map(F).filter((e) => e !== null).slice(0, 4), u = R([`🕐 ${e.t("checked", { when: e.moment(a.verified_at) })}`, a.score !== null && e.t("score", { n: a.score })]);
	if (n.detail === "short") return [
		oc(e, t),
		[...dc(e, t, !1, r).slice(0, 3), r ? null : hi(e, t)],
		[
			pc(e, t.supplier)[0] ?? null,
			pc(e, t.supplier)[1] ?? null,
			gc(e, t.shipping)
		],
		[u]
	];
	let d = gi(e, t), f = [
		...d ? el(d) : [],
		...i ? [] : dc(e, t, !0).slice(3),
		...i ? [] : tl(e, t, !0).slice(3),
		c ? `🏷 ${e.t("grade.title")}: ${e.t(`grade.${c}`)}` : null,
		s.length ? L(e.t("watch")) : null,
		...s,
		l.length ? `${e.t("sources")}: ${l.map((e, t) => `<a href="${j(e)}">${t + 1}. ${j(new URL(e).hostname.replace(/^www\./, ""))}</a>`).join(", ")}` : null
	];
	return [
		oc(e, t),
		dc(e, t, i, r),
		[...pc(e, t.supplier), gc(e, t.shipping)],
		d ? _c(d) : [],
		tl(e, t, i),
		o.length ? [L(e.t("why")), ...o] : [],
		f.some(Boolean) ? [rl, ...f] : [],
		[u]
	];
}
function cl(e, t, n) {
	let r = t.supplier?.id, i = (t, n, r, i) => e.t(r?.has(i) ? n : t);
	return [[{
		text: i("button.save", "button.saved", n?.saved, t.id),
		callback_data: `sv:${I(t.id)}`
	}, {
		text: i("button.follow", "button.followed", n?.followed, t.product.id),
		callback_data: `fo:${t.product.id}`
	}], r ? [{
		text: i("button.mute", "button.muted", n?.muted, r),
		callback_data: `mu:${r}`
	}] : []];
}
function ll(e, t, n, r = "") {
	let i = ac[r] ?? "primary";
	if (n.example) return [[{
		text: e.t("button.compare"),
		url: P.prices(t.product.id, t.game)
	}, {
		text: e.t("button.product"),
		url: P.product(t.product.id, t.game)
	}]];
	let a = F(t.url), o = t.supplier;
	return [
		a ? [{
			text: e.t("button.buy"),
			url: a,
			style: i
		}] : [],
		[{
			text: e.t("button.evidence"),
			url: P.evidence(t.id, t.game)
		}, {
			text: e.t("button.compare"),
			url: P.prices(t.product.id, t.game)
		}],
		o?.id ? [
			{
				text: e.t("button.shop"),
				url: P.shop(o.id, t.game)
			},
			{
				text: e.t("button.reviews"),
				url: P.reviews(o.id, t.game)
			},
			{
				text: e.t("button.shipping"),
				url: P.shipping(o.id, t.game)
			}
		] : [],
		...cl(e, t, n.marks)
	];
}
var ul = (e, t, { plan: n, rates: r = {}, example: i }) => i ? null : to(t, n, r, e.now), dl = (e, t) => [...e, ...t.under ?? []].filter((e) => e.length);
function fl(e, t, n = {}) {
	let r = new M(t, n.rates, n.now);
	return {
		text: B(r, [
			[`${{
				super_hot: "🔥",
				hot: "⚡",
				hot_forwarding: "📮",
				needs_verification: "🔎"
			}[e.tier] ?? "🃏"} ${L(r.site(`opp.tier.${e.tier}`) ?? j(String(e.tier)))}`, e.game === "one-piece" ? "🏴‍☠️ One Piece" : null],
			[e.held ? `⚠️ ${r.site(`opp.gate.${e.held}`) ?? ""}` : null],
			du(r, e),
			[ao(r, ul(r, e, n))],
			...sl(r, e, t)
		]),
		photo: t.images ? ic(e.product.id, e.product.unit) : null,
		buttons: dl(ll(r, e, n), n)
	};
}
var pl = {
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
}, ml = /* @__PURE__ */ new Set(["sold_out"]), hl = {
	restock: "in_stock",
	new_preorder: "preorder"
}, gl = /* @__PURE__ */ new Set([
	"new_preorder",
	"sealed_case",
	"wholesale"
]), _l = (e) => e.changes?.some((e) => e.field === "state" && e.before === "sold_out" && e.after === "preorder") ?? !1;
function eu(e, { purchase: t, verification: n }, r, i) {
	let a = r && t.state !== "in_stock" && t.allocation?.level !== "unknown" ? t.allocation?.level : null;
	return R([
		r && `💳 PayPal ${mc[`${t.paypal ?? null}`] ?? "❔"}`,
		a && `📊 ${e.t("allocation.short", { level: e.site(`allocation.level.${a}`) ?? j(a) })}`,
		`${i ? "📡" : "🕐"} ${e.moment(n.verified_at)}`
	]);
}
function tu(e, t, n, r, i) {
	let { product: a, supplier: o, price: s, purchase: c, shipping: l } = n, d = !i && u.has(c.state) && f(n, e.now), p = i || ml.has(c.state), m = gl.has(t.category) && _l(t), h = e.t(m ? "now.again" : pl[t.category] ?? "now.update"), g = i ? e.t("ended") : (m ? "preorder" : hl[t.category]) === c.state ? h : `${h} / ${e.stateOf(n)}`, _ = e.he && a.name_he || a.name, v = R([
		n.game === "one-piece" && e.keep("One Piece"),
		e.unit(a.unit),
		e.keep(j(a.unit ? _.replace(/^(?:Booster Pack|Blister) /i, "") : _))
	]), y = F(n.url), b = s.minor !== null && s.currency ? {
		minor: s.minor,
		currency: s.currency
	} : null, x = t.changes?.some((e) => e.field === "price") ? ol(e, t.changes.filter((e) => e.field === "price"), s.currency)[0] : null, S = b ? R([e.price(b, s.ils), s.kind === "deposit" && e.t("price.deposit")]) : e.t("price.none");
	return [
		R([o && `${e.flag(o.country) || "🏪"} ${L(z(e, o.name))}`, `${d ? "🟢" : p ? "🔴" : "🟡"} ${L(g)}`]),
		y ? `<a href="${j(y)}">${v}</a>` : v,
		R([`💰 ${S}`, [a.code && `<code>${j(a.code)}</code>`, e.language(a)].filter(Boolean).join(" ")]),
		r.detail !== "short" && x ? `${t.category === "price_rise" ? "📈" : "📉"} ${x}` : null,
		lc(e, n),
		p ? null : hi(e, n),
		c.deadline && d ? `⏳ ${e.t("deadline", { date: e.day(c.deadline) })}` : null,
		`🛡 ${o?.credibility == null ? e.t("credibility.none") : `${o.credibility}/100`} · 🚚 ${["israel", "usa"].map((t) => `${e.t(`to.${t}`)} ${hc(l[t])}`).join(" ")}`,
		eu(e, n, d, t.tags?.includes("radar") ?? !1)
	];
}
function nu(e, t, n, r) {
	let { category: i } = r;
	if (n.example) return ll(e, t, n, i);
	let a = F(t.url);
	return r.tags?.includes("radar-only") ? ll(e, t, n, i).slice(0, 2) : [[...a ? [{
		text: e.t("button.to_shop"),
		url: a,
		style: ac[i] ?? "primary"
	}] : [], {
		text: e.t("button.more"),
		callback_data: `c:${I(t.id)}`
	}]];
}
var ru = 8, iu = 15, au = 2400;
function ou(e, { also: t, key: n, game: r }) {
	if (!t?.length) return [];
	let i = n === "rest", a = [], o = 0;
	for (let { title: n, url: r } of t.slice(0, i ? iu : ru)) {
		let t = F(r), i = j(e.pick(n)), s = `• ${t ? `<a href="${j(t)}">${i}</a>` : i}`;
		if (a.length && (o += s.length) > au) break;
		a.push(s);
	}
	let s = t.length - a.length;
	return [
		...i ? [] : [L(e.t("also"))],
		...a,
		...s ? [`<a href="${P.changes(r)}">${e.t("also.more", { n: s })}</a>`] : []
	];
}
var su = (e) => e.replace(/<[^>]*>/g, "").replace(/&\w+;/g, "&").length, cu = 1024;
function lu(e, t, n = {}, r = !1) {
	let i = new M(t, n.rates, Date.parse(e.at)), { icon: a, name: o } = i.category(ae(e).includes("news") ? "news" : e.category), { card: s, supplier: c } = e, l = [e.tags?.includes("test") && `🧪 <i>${i.t("test")}</i>`, n.example && `🧪 <i>${i.t("example")}</i>`].filter((e) => !!e), u = [
		...l,
		`${a} ${L(o)}`,
		...e.game === "one-piece" ? ["🏴‍☠️ One Piece"] : []
	], d = ou(i, e), f = e.changes?.length ? [L(i.t("changed")), ...ol(i, e.changes, s?.price.currency ?? null)] : [];
	if (s) {
		let a = r ? null : ul(i, s, n), o = t.detail === "full" ? sl(i, s, t, !0).slice(1).flat().filter((e) => !!e && e !== rl) : [], c = B(i, [
			l,
			r || n.example ? [] : du(i, s),
			[ao(i, a)],
			tu(i, e, s, t, r),
			o.length ? [rl, ...o] : [],
			d
		]), u = t.images ? ic(s.product.id, s.product.unit) : null;
		return {
			text: c,
			photo: u,
			large: u !== null && su(c) <= cu,
			buttons: dl([...nu(i, s, n, e), function(e, t, n) {
				return n?.is === "fits" || n?.is === "maybe" ? [{
					text: e.t("plan.button.bought"),
					callback_data: `pb:${pa(t)}:${n.count}:${Math.round(n.way.total / n.count)}`
				}] : [];
			}(i, s, a)], n)
		};
	}
	let p = c ? [...pc(i, c), gc(i, c)] : [], m = F(e.url), h = [];
	return n.example || (m && h.push([{
		text: i.t(m.startsWith("https://almogma.github.io/NT/") ? "button.site" : "button.source"),
		url: m,
		style: e.category === "risk" ? "danger" : "primary"
	}]), e.category === "health" && h.push([{
		text: i.t("button.health"),
		url: P.health
	}]), c && (h.push([
		{
			text: i.t("button.shop"),
			url: P.shop(c.id, e.game)
		},
		{
			text: i.t("button.reviews"),
			url: P.reviews(c.id, e.game)
		},
		{
			text: i.t("button.shipping"),
			url: P.shipping(c.id, e.game)
		}
	]), h.push([{
		text: i.t(n.marks?.muted.has(c.id) ? "button.muted" : "button.mute"),
		callback_data: `mu:${c.id}`
	}]))), {
		text: B(i, [
			u,
			[L(j(i.pick(e.title)))],
			f,
			p,
			d,
			[`🕐 ${i.moment(e.at)}`]
		]),
		photo: null,
		buttons: dl(h, n)
	};
}
var uu = (e) => "▰".repeat(Math.round(e / 10)) + "▱".repeat(10 - Math.round(e / 10));
function du(e, t) {
	let n = t.supplier?.credibility ?? null;
	return l(t) ? [] : [`⚠️ ${L(e.t(n === null ? "warn.unscored" : n < 70 ? "warn.low" : "warn.open"))}`];
}
function fu(e, t, n, r) {
	let i = new M(t, n.rates, n.now), { price: a, product: o, supplier: s, purchase: c } = e, l = a.minor !== null && a.currency ? {
		minor: a.minor,
		currency: a.currency
	} : null, u = s?.credibility ?? null;
	return {
		text: B(i, [
			[r],
			du(i, e),
			[`${L(R([
				o.code && i.keep(j(o.code)),
				i.unit(o.unit),
				i.language(o)
			]) || i.keep(j(o.name)))}`],
			[
				l ? `💰 ${i.price(l, a.ils)}${a.kind === "deposit" ? ` · ${i.t("price.deposit")}` : ""}` : `💰 ${i.t("price.none")}`,
				l && lc(i, e),
				hi(i, e),
				ao(i, ul(i, e, n))
			],
			s ? [`🏪 ${L(z(i, s.name))}${s.country ? ` · ${i.country(s.country) ?? ""}` : ""}`, u === null ? null : `🛡 ${uu(u)} ${i.keep(`${u}/100`)}`] : [],
			[
				gc(i, e.shipping),
				`📦 ${i.stateOf(e)}`,
				c.deadline ? `⏰ ${i.t("deadline", { date: i.day(c.deadline) })}` : null
			],
			[`🕐 ${i.t("checked", { when: i.moment(e.verification.verified_at) })}`]
		]),
		photo: t.images ? ic(o.id, o.unit) : null,
		buttons: dl([], n)
	};
}
function pu(e, t, n = {}) {
	let r = new M(t, n.rates, n.now), i = e.toSorted((e, t) => e.priority - t.priority || v(e.card, t.card)).slice(0, 10), a = i.map((e, t) => {
		let { icon: i } = r.category(e.category);
		return e.card ? `${t + 1}. ${i} ${mu(r, e.card)}${[function(e, t) {
			let n = si(t, e.rates)?.ways[0];
			return n ? `🏠 ${fi(e, n)}` : null;
		}(r, e.card), oo(r, ul(r, e.card, n))].filter(Boolean).map((e) => ` · ${e}`).join("")}` : `${t + 1}. ${i} ${hu(r, e)}`;
	}), o = i.flatMap((e, t) => e.card && e.tags?.includes("radar-only") && F(e.card.url) ? [{
		text: `${t + 1}`,
		url: e.card.url
	}] : e.card ? [{
		text: `${t + 1}`,
		callback_data: `c:${I(e.card.id)}`
	}] : F(e.url) ? [{
		text: `${t + 1} 🔗`,
		url: F(e.url)
	}] : []);
	return {
		text: B(r, [[`📬 ${L(r.t("many", { n: e.length }))}`], ...a.map((e) => [e])]),
		photo: null,
		buttons: dl(gu(o, 5), n)
	};
}
function mu(e, t) {
	let { price: n, product: r, supplier: i } = t, a = R([
		r.code && e.keep(j(r.code)),
		e.unit(r.unit),
		e.language(r)
	]) || e.keep(j(r.name)), o = n.minor !== null && n.currency ? L(e.both({
		minor: n.minor,
		currency: n.currency
	}, n.ils)) : e.t("price.none"), s = i ? `${z(e, i.name)}${i.credibility === null ? "" : ` (${i.credibility}/100)`}` : null;
	return `${L(a)}
${e.he ? "‏" : ""}${R([
		o,
		n.minor !== null && n.kind === "deposit" && e.t("price.deposit"),
		uc(e, t)
	])}
${e.he ? "‏" : ""}${R([s, e.stateOf(t)])}`;
}
var hu = (e, { title: t, card: n }) => R([j(e.pick(t)), n && e.language(n.product)]), gu = (e, t) => Array.from({ length: Math.ceil(e.length / t) }, (n, r) => e.slice(r * t, (r + 1) * t)), V = {
	about: "Rules for reading what a listing sells. backend/ntintel/identity.py and frontend/src/identity.ts both read them. Patterns run on lower-case, NFKC text, and must mean the same in Python and JavaScript.",
	game: "naruto|ナルト|火影|漩渦鳴人|나루토|נארוטו",
	own_code: "NT",
	game_name: "st-01",
	other_games: "mythos|kayou|卡游|little ?dino|ninja council|doujin|boruto card game|collectible card game",
	other_brands: "one ?piece|ワンピース|pok[eé]mon|ポケモン|yu-?gi-?oh|magic:? the gathering|(?<![a-z])mtg(?![a-z])|lorcana|digimon|dragon ?ball|gundam|union arena|weiss schwarz|flesh and blood|star wars|riftbound|sorcery|grand archive|hololive|battle spirits|cardfight|vanguard",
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
		["accessory", "play ?mats?|プレイマット|protectors?(?![a-z])|acrylic|storage (box|case)|(card )?(?<!paper )sleeves?(?![a-z])|スリーブ|משטח משחק"],
		["double_pack", "double ?packs?|ダブルパック|חבילה כפולה"],
		["blister", "blisters?(?![a-z])|sleeved boosters?(?![a-z])|paper sleeves?(?![a-z])|ブリスター|בליסטר"],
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
		case: "(?<!card )(?<!deck )(?<!acrylic )(?<!storage )(?<!per )(?<!of a )(?<!from a )(?<!1/12 )(?<!1/6 )(?<![a-z])cases?(?! ?-?fresh)(?![a-z])|(?<!per )cart[oó]n(s|e|i|es)?(?![a-z])|kart[oö]ng?s?(?![a-z])|カートン|原箱|一箱|קרטון|קייס",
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
		deposit: "(?<!no )(?<!without )(down ?payment|part(ial)? payment|pre-?order fee|reservation fee|booking fee)|(?<![a-z])se[ñn]al(?![a-z])|(?<![a-z])reserva (de )?\\d+ ?(€|eur)|zaliczk|zadatek|z[aá]loha|aanbetaling|handpenning|(?<!no )(?<!without )(?<![a-z])deposit(?! refund)|anzahlung|acompte|acconto|dep[oó]sito|訂金|定金|按金|内金|內金|מקדמה|פיקדון",
		interest: "wait(ing)? ?list|interest (list|check)|(register|registration|expression) (of |your )?interest|notify me|invitation (request|only)|lista de espera|lista d.attesa|warteliste|liste d.attente|登記|רשימת המתנה|הרשמה להתעניינות"
	},
	whole_price: "full (price|payment)|全款|全數|總價",
	suspicious: [
		["not_genuine", "(?<![a-z])prox(y|ies)(?![a-z])|fan ?made|orica(?![a-z])|replica|custom (card|made|art)|unofficial"],
		["not_sealed", "(?<!un)(?<!not )opened(?![a-z])|unsealed|not sealed|no (shrink|seal)|without (shrink|seal)|resealed|loose packs?"],
		["empty_box", "empty (booster )?(box|display|case)|(box|display) only|no packs"],
		["mystery", "mystery|repack(?![a-z])|random (box|pack|card)"],
		["digital", "digital (card|code)|(?<![a-z])code cards?(?![a-z])"]
	]
}, _u = {
	do_not_pay: ["Do not pay", "לא לשלם"],
	ask_first: ["Ask first, pay nothing yet", "קודם לשאול, עוד לא לשלם"],
	reasonable: ["Looks reasonable. Order only on the shop's own site", "נראה סביר. להזמין רק באתר של החנות עצמה"]
}, ed = {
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
}, td = {
	product: ["which product exactly", "איזה מוצר בדיוק"],
	unit: ["pack, box or case", "חבילה, בוקס או קייס"],
	language: ["English or Japanese", "אנגלית או יפנית"],
	price: ["one clear price with its currency", "מחיר אחד ברור עם מטבע"],
	shop: ["a link to the site of a shop we know", "קישור לאתר של חנות שאנחנו מכירים"],
	payment: ["payment with buyer protection", "תשלום עם הגנת קונה"],
	refund: ["a written refund if the allocation is cut", "התחייבות בכתב להחזר אם ההקצאה תקוצץ"],
	shipping: ["where it ships to and the cost", "לאן שולחים וכמה זה עולה"]
}, nd = 4e3, rd = -40, id = /* @__PURE__ */ new Map(), H = (e) => `(?<![a-z])(?:${e})(?![a-z])`;
function ad(e, t) {
	let n = id.get(e);
	return n || id.set(e, n = new RegExp(e, "iu")), n.exec(t);
}
var U = (e, t) => ad(e, t) !== null, od = [
	"friends_and_family",
	"crypto",
	"gift_card"
], sd = {
	friends_and_family: H("friends? ?(?:and|&|n|\\+|/) ?family|f ?& ?f|paypal (?:ff|friends)|חברים ומשפחה|חברים ובני משפחה"),
	crypto: H("crypto|cryptocurrency|bitcoin|btc|usdt|ethereum") + "|ביטקוין|קריפטו",
	gift_card: H("gift ?cards?|steam cards?") + "|גיפט ?קארד|כרטיסי? מתנה",
	bank_transfer: H("bank transfer|wire transfer|western union|zelle|cash ?app|venmo|wise|revolut|virement|überweisung|bonifico") + "|銀行振込|匯款|העברה בנקאית",
	short_link: "(?<![a-z.])(?:bit\\.ly|tinyurl\\.com|t\\.ly|cutt\\.ly|is\\.gd|rb\\.gy)/",
	pressure: H("last (?:one|few|chance)|only \\d{1,3} left|hurry|act (?:fast|now)|today only") + "|אחרונים במלאי|רק היום|מהרו",
	private_chat: H("whats ?app|telegram|wechat|dm me|pm me|dm to order|pm to order") + "|וואטסאפ|ווטסאפ|בפרטי"
}, cd = H("goods ?(?:and|&) ?services|g ?& ?s|credit cards?|visa|mastercard") + "|כרטיס אשראי", ld = H("refund(?:s|ed|able)?|money back|erstattung|remboursement|reembolso") + "|返金|退款|החזר", ud = H("ships?|shipping|delivery|versand|livraison|envío") + "|送料|運費|משלוח";
function dd(e, t, n = /* @__PURE__ */ new Date()) {
	let r = e.slice(0, nd).normalize("NFKC").replace(/[\u2010-\u2015]/g, "-").replace(/[^\S\n]+/g, " "), i = r.toLowerCase(), a = {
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
	}, o = [...new Set([...i.matchAll(new RegExp(V.codes, "giu"))].map((e) => `${e[1]}-${e[2]}`.toUpperCase()))];
	if (!(U(V.game, i) || o.some((e) => e.startsWith(`${V.own_code}-`))) || U(V.other_games, i)) return a;
	a.about = !0;
	let s = Object.entries(V.language).filter(([, e]) => U(e, i)).map(([e]) => e);
	a.language = s.length === 1 ? s[0] : null, Object.assign(a, _d(i)), a.product = ef(i, o, a.language, t.products), a.price = cf(r), a.deadline = mf(i, n), Object.assign(a, tf(i, t.shops));
	let c = (e, t) => void (t && a.warnings.push(e));
	for (let [e, t] of Object.entries(sd)) c(e, U(t, i));
	for (let [e, t] of V.suspicious) c(e, U(t, i));
	c("deposit", U(V.price_kinds.deposit, i)), c("interest_only", U(V.price_kinds.interest, i));
	let l = {
		product: a.product !== null || o.length === 1,
		unit: a.unit !== null,
		language: a.language !== null,
		price: a.price !== null,
		shop: a.shop !== null,
		payment: U(cd, i),
		refund: U(ld, i),
		shipping: U(ud, i)
	};
	return a.missing = Object.keys(td).filter((e) => !l[e]), a.verdict = pd(a), a;
}
function fd(e, t) {
	if (t === null || t > rd || e.warnings.includes("price_low")) return e;
	let n = {
		...e,
		warnings: [...e.warnings, "price_low"]
	};
	return {
		...n,
		verdict: pd(n)
	};
}
function pd(e) {
	return od.some((t) => e.warnings.includes(t)) || !e.shop && e.warnings.includes("bank_transfer") ? "do_not_pay" : e.missing.some((e) => ![
		"payment",
		"refund",
		"shipping"
	].includes(e)) || e.warnings.length ? "ask_first" : "reasonable";
}
var md = "(\\d{1,3}) ?[x×]? ?(?:sealed |booster |starter )*", hd = "(?:box(?:es)?|displays?|בוקסים|盒)", gd = "(?:cases?|cartons?|קייסים|箱)";
function _d(e) {
	let { levels: t } = V, n = U(t.case, e), r = e.replace(RegExp(`${md}${hd}`, "giu"), " ").replace(/box(?:es)? (?=case|carton)/g, " "), i = U(t.box, n ? r : e);
	if (n && i || U(V.mixed_levels, e)) return {
		unit: null,
		quantity: null
	};
	let a = V.kinds.find(([, t]) => U(t, e))?.[0], o = a === "starter_deck" ? [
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
	let s = n ? 0 : i ? 1 : U(t.single, e) ? 2 : null;
	if (s === null) return {
		unit: null,
		quantity: null
	};
	let c = s < 2 ? ad(md + (s ? hd : gd), e) : null;
	return {
		unit: o[s],
		quantity: c ? Number(c[1]) : null
	};
}
function ef(e, t, n, r) {
	let i = r.filter((e) => e.code && t.includes(e.code.toUpperCase()));
	if (!t.length) {
		let t = (e, t) => e.replace(RegExp(`-${t}$`), ""), n = V.names.filter(([, t]) => U(t, e)).map(([e]) => e), a = n.length > 1 ? n.filter((e) => e !== V.game_name) : n;
		a.length === 1 && (i = r.filter((e) => t(e.id, e.language) === a[0]));
	}
	return new Set(i.map((e) => e.code ?? e.id)).size > 1 ? null : (n && (i = i.filter((e) => e.language === n)), i.length === 1 ? i[0].id : null);
}
function tf(e, t) {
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
var nf = {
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
}, rf = /* @__PURE__ */ new Set(["JPY", "KRW"]), af = `${Object.keys(nf).toSorted((e, t) => t.length - e.length).map((e) => e.replace("$", "\\$")).join("|")}|USD|EUR|GBP|ILS|NIS|JPY|SGD|HKD|TWD|CAD|AUD|MYR|THB|KRW|PHP|IDR|CHF|PLN|RON|SEK`, of = "\\d{1,3}(?:[,.]\\d{3}){1,2}(?:[.,]\\d{2})?(?!\\d)|\\d{1,8}(?:[.,]\\d{1,2})?(?!\\d)", sf = RegExp(`(?<![A-Za-z])(${af}) ?(${of})|(?<![\\d.,-])(${of}) ?(${af})(?![A-Za-z])`, "gi");
function cf(e) {
	let t = /* @__PURE__ */ new Map();
	for (let [, n, r, i, a] of e.matchAll(sf)) {
		let e = (n ?? a).toUpperCase(), o = nf[e] ?? (e === "NIS" ? "ILS" : e), s = lf(r ?? i, o);
		s && t.set(`${s} ${o}`, {
			minor: s,
			currency: o
		});
	}
	return t.size === 1 ? [...t.values()][0] : null;
}
function lf(e, t) {
	let [, n, r] = /^(.*?)(?:[.,](\d{1,2}))?$/.exec(e), i = Number(n.replace(/[.,]/g, ""));
	return rf.has(t) ? i : i * 100 + Number((r ?? "").padEnd(2, "0"));
}
var uf = [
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
], df = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]{0,6}", ff = `(20\\d\\d)[-/.年](\\d{1,2})[-/.月](\\d{1,2})|(\\d{1,2})(?:st|nd|rd|th)? (${df})(?:,? (20\\d\\d))?|(${df}) (\\d{1,2})(?!\\d)(?:st|nd|rd|th)?(?:,? (20\\d\\d))?`, pf = [RegExp(`(?:(?<![a-z])(?:deadline|clos(?:es?|ing)|ends?|until|before|by)(?![a-z])|締切|〆切|截止|עד)[^\\n\\d]{0,25}?(?:${ff})`, "i"), RegExp(`(?:${ff})[^\\n\\d]{0,8}?(?:締切|〆切|まで|截止)`, "i")];
function mf(e, t) {
	let n = t.toISOString().slice(0, 10);
	for (let t of pf) {
		let r = t.exec(e);
		if (!r) continue;
		let i = r[5] ?? r[7], a = i ? uf.indexOf(i.slice(0, 3)) + 1 : Number(r[2]), o = Number(r[3] ?? r[4] ?? r[8]), s = r[1] ?? r[6] ?? r[9], c = (e) => new Date(Date.UTC(e, a - 1, o)).toISOString().slice(0, 10);
		if (a < 1 || a > 12 || new Date(Date.UTC(2028, a - 1, o)).getUTCDate() !== o) continue;
		let l = c(Number(s ?? n.slice(0, 4)));
		return !s && l < n ? c(Number(n.slice(0, 4)) + 1) : l;
	}
	return null;
}
// telegram/settings.ts
var hf = ["he", "en"], gf = [
	"ILS",
	"USD",
	"EUR",
	"JPY"
], _f = [
	"short",
	"normal",
	"full"
], ep = [
	"instant",
	"hourly",
	"daily"
], tp = [
	"any",
	"reach",
	"direct"
], np = {
	language: "he",
	currency: "ILS",
	detail: "normal",
	images: !0,
	categories: C.filter((e) => se.deals.includes(e)),
	frequency: "instant",
	quiet: null,
	urgent: !1,
	minScore: null,
	maxPremium: null,
	destinations: "any",
	digest: null
};
function rp(e) {
	let t = new Set(e.categories);
	return Object.keys(se).find((e) => se[e].length === t.size && se[e].every((e) => t.has(e))) ?? null;
}
var ip = 1, ap = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_", op = 24, sp = (e) => e === null ? 0 : e + 1, cp = (e) => e === 0 ? null : e - 1;
function lp(e) {
	let t = [], n = (e, n) => {
		for (let r = n - 1; r >= 0; r--) t.push(e >> r & 1);
	};
	n(ip, 4), n(hf.indexOf(e.language), 2), n(gf.indexOf(e.currency), 3), n(_f.indexOf(e.detail), 2), n(Number(e.images), 1), n(ep.indexOf(e.frequency), 2), n(sp(e.quiet ? e.quiet.from : null), 5), n(e.quiet?.to ?? 0, 5), n(Number(e.urgent), 1), n(sp(e.minScore), 7), n(sp(e.maxPremium), 9), n(tp.indexOf(e.destinations), 2), n(sp(e.digest), 5);
	for (let t of C) n(Number(e.categories.includes(t)), 1);
	for (; t.length % 6;) t.push(0);
	let r = "";
	for (let e = 0; e < t.length; e += 6) r += ap[parseInt(t.slice(e, e + 6).join(""), 2)];
	return r;
}
function up(e) {
	if (!/^[\w-]{8,40}$/.test(e)) return null;
	let t = [...e].map((e) => ap.indexOf(e).toString(2).padStart(6, "0")).join(""), n = 0, r = (e) => parseInt(t.slice(n, n += e).padEnd(e, "0") || "0", 2);
	if (r(4) !== ip) return null;
	let i = hf[r(2)], a = gf[r(3)], o = _f[r(2)], s = r(1) === 1, c = ep[r(2)], l = cp(r(5)), u = r(5), d = r(1) === 1, f = cp(r(7)), p = cp(r(9)), m = tp[r(2)], h = cp(r(5)), g = C.filter(() => r(1) === 1);
	return !i || !a || !o || !c || !m || (l ?? 0) >= op || u >= op || (h ?? 0) >= op || (f ?? 0) > 100 ? null : {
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
var dp = (e, { categories: t }) => (e.game ?? e.card?.game) === "one-piece" && !t.includes("one_piece");
function fp(e, t, n, r, i = !1, a = !1) {
	let o = (e) => ({
		send: "no",
		because: e
	}), { card: c } = e, l = c?.supplier?.id ?? e.supplier?.id;
	if (l && n.muted.has(l) && e.category !== "risk") return o("muted");
	if (!s(e) && e.category !== "risk") return o("credibility");
	if (!h(e)) return o("stock");
	if (!(c && (n.followed.has(c.product.id) || n.saved.has(c.id)))) {
		if (dp(e, t) || !a && !ae(e).some((e) => ne(e) && t.categories.includes(e))) return o("category");
		if (c && oe.has(e.category)) {
			if (t.minScore !== null && (c.verification.score ?? -1) < t.minScore) return o("score");
			if (t.maxPremium !== null && (c.price.premium ?? 1e400) > t.maxPremium) return o("premium");
			let e = k(c.shipping.israel) === !0;
			if (t.destinations === "direct" && !e || t.destinations === "reach" && !e && k(c.shipping.shipmycards) !== !0) return o("destination");
		}
	}
	let u = e.critical === !0;
	return t.quiet && pp(t.quiet, gp(r)) && !(t.urgent && u) ? {
		send: "later",
		at: _p(r, t.quiet.to)
	} : u || i || t.frequency === "instant" ? { send: "now" } : {
		send: "later",
		at: t.frequency === "hourly" ? _p(r, (gp(r) + 1) % op) : _p(r, t.digest ?? 8)
	};
}
var pp = ({ from: e, to: t }, n) => e <= t ? e <= n && n < t : n >= e || n < t, mp = new Intl.DateTimeFormat("en-CA", {
	timeZone: "Asia/Jerusalem",
	year: "numeric",
	month: "2-digit",
	day: "2-digit",
	hour: "2-digit",
	hourCycle: "h23"
}), hp = (e, t) => mp.formatToParts(e).find((e) => e.type === t).value, gp = (e) => Number(hp(e, "hour")), W = (e) => `${hp(e, "year")}-${hp(e, "month")}-${hp(e, "day")}`;
function _p(e, t) {
	let n = Math.floor(e / 36e5) * 36e5;
	do
		n += 36e5;
	while (gp(n) !== t && n - e < 936e5);
	return n;
}
// telegram/screens.ts
var em = {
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
	"round.unread": ["{n} were open but not read for a day", "{n} היו פתוחות ולא נקראו כבר יממה"],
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
	plan: ["📐 My buying plan", "📐 תוכנית הקנייה שלי"],
	orders: ["📦 My orders and reminders", "📦 ההזמנות שלי ותזכורות"],
	check: ["🔎 Check a shop by its link", "🔎 בדיקת חנות לפי קישור"],
	mail: ["📬 Shops' mails", "📬 מיילים מחנויות"],
	"mail.none": ["Not connected yet. The script in your Google account needs this address, and gives a /mail command to send here.", "עוד לא מחובר. התוכנית שבחשבון Google שלך צריכה את הכתובת הזאת, והיא נותנת פקודת /mail לשלוח לכאן."],
	"mail.ready": ["Connected. Last mail: {when}.", "מחובר. מייל אחרון: {when}."],
	"mail.passed": ["Last mail that was not passed on: from {name}. The shop is unknown, muted or scored below 70, or the mail is about another game or something you switched off.", "המייל האחרון שלא הועבר: מ-{name}. החנות לא מוכרת, מושתקת או עם ציון מתחת ל-70, או שהמייל על משחק אחר או על משהו שכיבית."],
	"mail.never": ["none yet", "עוד לא הגיע"],
	"mail.address": ["Address", "כתובת"],
	unknown: ["I don't know this command.", "אני לא מכיר את הפקודה הזאת."],
	"toast.saved": ["Saved", "נשמר"],
	"toast.unsaved": ["Removed from the list", "הוסר מהרשימה"],
	"toast.followed": ["You will hear every change of this product", "כל שינוי במוצר יגיע לכאן"],
	"toast.unfollowed": ["No longer followed", "המעקב הופסק"],
	"toast.muted": ["This shop was muted", "החנות הושתקה"],
	"toast.unmuted": ["This shop is heard again", "החנות כבר לא מושתקת"]
}, G = (e, t, n = {}) => em[t][+(e.language === "he")].replace(/\{(\w+)\}/g, (e, t) => String(n[t] ?? "")), K = (e) => new M(e.settings, e.data.rates, e.now), tm = (e, t, n) => ({
	text: G(e.settings, t),
	callback_data: n
}), q = (e) => [{
	text: K(e).t("button.menu"),
	callback_data: "m"
}], J = (e, t) => ({
	text: e,
	photo: null,
	buttons: t.filter((e) => e.length)
}), nm = /* @__PURE__ */ "hot.latest.english.japanese.israel.usa.shipmycards.cases.onepiece.prices.drops.restocks.suppliers.releases.watchlist.status.daily.settings.help.plan.orders.check.mail.invite.friends.stock.urgent.monitorhealth.radar.reminders.ack.track.tracking.untrack".split(".");
function rm(e) {
	let t = K(e), n = [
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
		text: G(e.settings, "plan"),
		callback_data: "pl"
	}, {
		text: G(e.settings, "friends"),
		callback_data: "fr"
	}], [{
		text: G(e.settings, "orders"),
		callback_data: "or"
	}]];
	return J(B(t, [
		[`🍥 ${L(G(e.settings, "menu.title"))}`],
		[G(e.settings, "menu.lead")],
		e.data.generated_at ? [`🕐 ${G(e.settings, "menu.updated", { when: t.moment(e.data.generated_at) })}`] : []
	]), [
		...n.map((t) => t.map((t) => tm(e, t, `l:${t}:0`))),
		...r,
		[{
			text: t.t("button.app"),
			web_app: { url: P.app(e.settings, "cases") },
			style: "primary"
		}],
		[{
			text: G(e.settings, "site"),
			url: N
		}]
	]);
}
var im = /* @__PURE__ */ new Set([
	"plan",
	"orders",
	"mail",
	"invite",
	"friends"
]), am = nm.filter((e) => !im.has(e));
function om(e, t) {
	let n = `https://t.me/share/url?url=${encodeURIComponent(t)}&text=${encodeURIComponent(G(e, "invite.share"))}`;
	return J(B(new M(e), [
		[L(G(e, "invite"))],
		[G(e, "invite.text")],
		[`<code>${j(t)}</code>`]
	]), [[{
		text: G(e, "invite.send"),
		url: n,
		style: "primary"
	}]]);
}
function sm(e, t, n) {
	let r = new M(e), i = t.find((e) => e.chat === n);
	if (i) return J(G(e, "friends.ask", { name: L(r.keep(j(i.name))) }), [[{
		text: G(e, "friends.remove"),
		callback_data: `fr:del:${i.chat}`,
		style: "danger"
	}, {
		text: r.t("button.back"),
		callback_data: "fr"
	}]]);
	let a = t.map((t) => `• ${L(r.keep(j(t.name)))} · ${G(e, "friends.since", { day: r.day(t.since) })}${t.blocked ? ` · ${G(e, "friends.blocked")}` : ""}`);
	return J(B(r, [
		[L(G(e, "friends"))],
		a.length ? [G(e, "friends.lead")] : [G(e, "friends.none")],
		a
	]), [
		...t.map((e) => [{
			text: `✖️ ${e.name}`,
			callback_data: `fr:ask:${e.chat}`
		}]),
		[{
			text: G(e, "invite"),
			callback_data: "fr:new",
			style: "primary"
		}],
		[{
			text: r.t("button.menu"),
			callback_data: "m"
		}]
	]);
}
function cm(e, t) {
	let n = new M(e), r = (e) => `<code>${j(e)}</code>`;
	return J(B(n, [
		[L(G(e, "mail"))],
		t.ready ? [G(e, "mail.ready", { when: t.last ? n.moment(new Date(t.last).toISOString()) : G(e, "mail.never") })] : [G(e, "mail.none"), r(t.address)],
		t.passed ? [G(e, "mail.passed", { name: r(t.passed) })] : []
	]), []);
}
function lm(e) {
	return J(B(K(e), [
		[L(G(e.settings, "help"))],
		(e.friend ? am : nm).map((t) => `/${t} · ${G(e.settings, t).replace(/^\S+ /, "")}`),
		[G(e.settings, "help.text")]
	]), [q(e)]);
}
var um = (e, t) => t.map((t) => e.data.cards.find((e) => e.id === t)).filter((e) => e !== void 0), dm = (e, t) => !dp(t, e.settings) && (e.radar === !0 || !t.tags?.includes("radar-only")), fm = (e, t) => um(e, [...new Set(e.recent.filter((n) => t(n) && n.card && dm(e, n)).map((e) => e.card.id))]);
function pm(e, t) {
	let n = e.data.cards.filter((t) => a(t.supplier) || e.marks.saved.has(t.id));
	if (t === "onepiece") return n.filter((t) => m(t, e.now) && S(t)).toSorted(y);
	let r = n.filter((t) => m(t, e.now) && x(t));
	switch (t) {
		case "hot": return r.filter((e) => _.has(e.tier)).toSorted(y);
		case "latest": return r.filter((e) => e.verification.found_at).toSorted((e, t) => Date.parse(t.verification.found_at) - Date.parse(e.verification.found_at)).slice(0, 30).toSorted(v);
		case "english": return r.filter((e) => e.product.language === "en").toSorted(y);
		case "japanese": return r.filter((e) => e.product.language === "ja").toSorted(y);
		case "cases": return r.filter(ee).toSorted(y);
		case "drops": return r.filter((e) => (e.price.change ?? 0) < 0).toSorted((e, t) => v(e, t) || Number(l(t)) - Number(l(e)) || e.price.change - t.price.change);
		case "restocks": return fm(e, (e) => e.category === "restock" || _l(e)).filter((t) => m(t, e.now)).toSorted(v);
		case "watchlist": return n.filter((t) => e.marks.saved.has(t.id)).toSorted(y);
		default: return null;
	}
}
function mm(e, t, n, r, i) {
	let a = K(e);
	return [...n > 0 ? [{
		text: a.t("button.previous"),
		callback_data: `${t}:${n - 1}`
	}] : [], ...(n + 1) * i < r ? [{
		text: a.t("button.next"),
		callback_data: `${t}:${n + 1}`
	}] : []];
}
function hm(e, t, n) {
	let r = K(e), i = pm(e, t) ?? [], o = [L(G(e.settings, t))];
	if (!i.length) {
		if (o.push(G(e.settings, t === "hot" ? "empty.hot" : t === "watchlist" ? "empty.watchlist" : "empty")), t === "hot" && (i = e.data.cards.filter((t) => m(t, e.now) && t.tier === "interesting" && x(t) && a(t.supplier)).toSorted(y).slice(0, 3)), !i.length) return J(B(r, [o, ...t === "watchlist" ? _m(e) : []]), [[{
			text: r.t("button.app"),
			web_app: { url: P.app(e.settings, "cases") }
		}], q(e)]);
		o.push(L(G(e.settings, "empty.hot.near")));
	}
	let s = Math.min(n, i.length - 1), c = i[s];
	o[0] += ` · ${G(e.settings, "at", {
		i: s + 1,
		n: i.length
	})}`;
	let u = (n, r) => ({
		text: G(e.settings, r),
		callback_data: `l:${t}:${n}`
	}), d = s > 0 ? [u(s - 1, "previous")] : [], f = s + 1 < i.length ? [u(s + 1, "next")] : [], p = F(c.url), h = [
		r.he ? [...f, ...d] : [...d, ...f],
		[...p ? [{
			text: r.t("button.buy"),
			url: p,
			...l(c) && { style: "primary" }
		}] : [], {
			text: r.t("button.details"),
			callback_data: `c:${I(c.id)}:${t}:${s}`
		}],
		[{
			text: r.t("button.app"),
			web_app: { url: P.app(e.settings, gm.has(t) ? t : "all", I(c.id)) }
		}],
		q(e)
	], g = fu(c, e.settings, {
		rates: e.data.rates,
		now: e.now,
		plan: e.plan,
		under: h
	}, r.lines(o)), _ = t === "watchlist" ? _m(e) : [];
	return _.some((e) => e.length) ? {
		...g,
		text: `${g.text}

${B(r, _)}`
	} : g;
}
var gm = /* @__PURE__ */ new Set([
	"cases",
	"hot",
	"onepiece"
]);
function _m(e) {
	let t = K(e), n = e.data.products.filter((t) => e.marks.followed.has(t.id)).map((e) => `🔔 ${t.keep(j(R([e.code, e.name])))} · ${t.edition(e.language)}`), r = e.data.suppliers.filter((t) => e.marks.muted.has(t.id)).map((e) => `🔇 ${z(t, e.name)}`);
	return [n.length ? [L(G(e.settings, "following")), ...n] : [], r.length ? [L(G(e.settings, "muted")), ...r] : []];
}
function eh(e, t, n, r) {
	let i = e.data.cards.find((e) => I(e.id) === t), a = [...n ? [{
		text: K(e).t("button.back"),
		callback_data: `l:${n}:${r ?? 0}`
	}] : [], ...q(e)];
	return i ? fl(i, e.settings, {
		rates: e.data.rates,
		now: e.now,
		marks: e.marks,
		plan: e.plan,
		under: [a]
	}) : J(G(e.settings, "gone"), [a]);
}
function th(e, t) {
	let n = K(e), r = e.data.cards.filter((t) => m(t, e.now) && x(t) && a(t.supplier) && t.price.minor !== null && t.price.kind !== "deposit"), i = /* @__PURE__ */ new Map();
	for (let e of r) {
		let t = `${e.product.id}|${e.product.unit ?? ""}`;
		i.set(t, [...i.get(t) ?? [], e]);
	}
	let o = (e) => R([
		e.product.code ?? e.product.name,
		n.unit(e.product.unit),
		n.edition(e.product.language)
	]), s = (e) => e.toSorted((e, t) => (e.price.ils ?? 1e400) - (t.price.ils ?? 1e400)), c = t ? [...i].find(([e]) => I(e) === t)?.[1] : void 0;
	if (!c) {
		let t = [...i].toSorted((e, t) => v(e[1][0], t[1][0]) || t[1].length - e[1].length).slice(0, 12);
		return J(B(n, [[L(G(e.settings, "prices"))], [G(e.settings, t.length ? "prices.pick" : "empty")]]), [...t.map(([e, t]) => [{
			text: `${o(t[0])} (${t.length})`,
			callback_data: `p:${I(e)}`
		}]), q(e)]);
	}
	let l = s(c).slice(0, 8), u = l.map((e, t) => {
		let r = e.supplier;
		return [
			`${t + 1}. ${L(n.both({
				minor: e.price.minor,
				currency: e.price.currency
			}, e.price.ils))}${uc(n, e) ? ` · ${uc(n, e)}` : ""}`,
			R([
				r && z(n, r.name),
				r && (r.credibility === null ? n.t("credibility.none") : n.t("credibility", { n: r.credibility })),
				e.product.language_stated === !1 && n.site("lang.unstated")
			]),
			gc(n, {
				...e.shipping,
				cost_ils: null
			})
		];
	});
	return J(B(n, [[L(j(o(l[0]))), G(e.settings, "prices.lead")], ...u]), [
		...gu(l.map((e, t) => ({
			text: `${t + 1}`,
			callback_data: `c:${I(e.id)}:prices:0`
		})), 4),
		[{
			text: n.t("button.compare"),
			url: P.prices(l[0].product.id)
		}],
		[{
			text: n.t("button.back"),
			callback_data: "l:prices:0"
		}, ...q(e)]
	]);
}
var nh = 8;
function rh(e, t, n) {
	let r = K(e), i = e.data.suppliers.filter((e) => a(e) && (t === "suppliers" || k(e[t]) === !0)).toSorted((e, t) => (t.credibility ?? -1) - (e.credibility ?? -1) || e.name.localeCompare(t.name)), o = Math.min(n, Math.max(0, Math.ceil(i.length / nh) - 1)), s = i.slice(o * nh, (o + 1) * nh), c = s.map((e, t) => `${o * nh + t + 1}. ${L(z(r, e.name))} ${R([r.country(e.country), e.credibility === null ? r.t("credibility.none") : r.t("credibility", { n: e.credibility })])}`);
	return J(B(r, [[L(G(e.settings, t)), i.length ? G(e.settings, "count", {
		from: o * nh + 1,
		to: o * nh + s.length,
		n: i.length
	}) : G(e.settings, "empty")], c]), [
		...gu(s.map((e, n) => ({
			text: `${o * nh + n + 1}`,
			callback_data: `s:${e.id}:${t}:${o}`
		})), 4),
		mm(e, `l:${t}`, o, i.length, nh),
		q(e)
	]);
}
function ih(e, t, n, r) {
	let i = K(e), a = [...n ? [{
		text: i.t("button.back"),
		callback_data: `l:${n}:${r ?? 0}`
	}] : [], ...q(e)], o = e.data.suppliers.find((e) => e.id === t);
	if (!o) return J(G(e.settings, "gone"), [a]);
	let s = e.data.cards.filter((n) => m(n, e.now) && n.supplier?.id === t).toSorted(y).slice(0, 5), c = F(o.url);
	return J(B(i, [
		pc(i, o),
		[gc(i, o)],
		...s.map((e, t) => [`${t + 1}. ${mu(i, e)}`])
	]), [
		s.map((e, t) => ({
			text: `${t + 1}`,
			callback_data: `c:${I(e.id)}`
		})),
		c ? [{
			text: i.t("button.buy"),
			url: c,
			style: "primary"
		}] : [],
		[
			{
				text: i.t("button.shop"),
				url: P.shop(t)
			},
			{
				text: i.t("button.reviews"),
				url: P.reviews(t)
			},
			{
				text: i.t("button.shipping"),
				url: P.shipping(t)
			}
		],
		[{
			text: i.t(e.marks.muted.has(t) ? "button.muted" : "button.mute"),
			callback_data: `mu:${t}`
		}],
		a
	]);
}
function ah(e, t) {
	let n = K(e).pick(t.title);
	if (e.data.releases.filter((t) => K(e).pick(t.title) === n).length < 2) return j(n);
	let r = /naruto-cardgame\.com\/(jp|en)\//.exec(t.url ?? "")?.[1];
	return j(n) + (r ? ` ${r === "jp" ? "🇯🇵" : "🇬🇧"}` : "");
}
function oh(e) {
	let t = K(e), n = W(e.now), r = e.data.releases.filter((e) => e.date >= n).toSorted((e, t) => e.date.localeCompare(t.date)).slice(0, 12);
	return J(B(t, [[L(G(e.settings, "releases"))], ...r.length ? r.map((n) => [`${L(t.day(n.date))}`, `${F(n.url) ? `<a href="${j(n.url)}">${ah(e, n)}</a>` : ah(e, n)}`]) : [[G(e.settings, "releases.none")]]]), [q(e)]);
}
function sh(e) {
	let t = K(e), n = e.health, r = n?.worker.status ?? null, i = n?.counts;
	return J(B(t, [
		[`${r === "ok" ? "🟢" : r === "late" ? "🟡" : r === "stopped" ? "🔴" : "⚪"} ${L(G(e.settings, r ? `status.${r}` : "status.unknown"))}`],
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
		n?.incidents?.length ? [L(G(e.settings, "status.incidents")), ...n.incidents.slice(0, 3).map((e) => `• ${t.moment(e.at)}: ${j(t.pick(e.what))}`)] : [],
		[`<i>${G(e.settings, "status.polling")}</i>`]
	]), [[{
		text: t.t("button.health"),
		url: P.health
	}], q(e)]);
}
var ch = /* @__PURE__ */ new Set([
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
]), lh = /* @__PURE__ */ new Set([
	"booster_box",
	"booster_case",
	"starter_display",
	"display"
]);
function uh(e, t) {
	let n = K(e), r = new Map(e.data.cards.map((e) => [e.id, e])), i = (t) => !t.card || m(r.get(t.card.id) ?? t.card, e.now) || t.category === "risk", o = [...new Map(e.recent.filter((n) => i(n) && dm(e, n) && s(n) && Date.parse(n.at) >= t && ae(n).some((e) => ch.has(e)) && !e.marks.muted.has(n.card?.supplier?.id ?? n.supplier?.id ?? "") && !n.tags?.some((e) => e === "test" || e === "roundup")).toReversed().map((e) => [e.key, e])).values()].toSorted((e, t) => e.priority - t.priority || t.at.localeCompare(e.at)), c = (e) => k(e.shipping.israel) || k(e.shipping.shipmycards) ? 2 : k(e.shipping.israel) === !1 && k(e.shipping.shipmycards) !== null ? 0 : 1, d = (t, n) => e.data.cards.filter((n) => m(n, e.now) && t(n) && a(n.supplier) && n.price.minor !== null && n.price.kind !== "deposit" && c(n) > 0 && !e.marks.muted.has(n.supplier?.id ?? "")).toSorted((e, t) => v(e, t) || Number(l(t)) - Number(l(e)) || (e.price.premium ?? 999) - (t.price.premium ?? 999) || c(t) - c(e) || (e.price.ils ?? 1e9) - (t.price.ils ?? 1e9)).slice(0, n), f = d((e) => x(e) && lh.has(e.product.unit ?? ""), 3), h = e.settings.categories.includes("one_piece") ? d(S, 2) : [], g = [...f, ...h], _ = (e) => [`${g.indexOf(e) + 1}. ${mu(n, e)}`, gc(n, {
		...e.shipping,
		cost_ils: null
	})], y = e.data.cards.filter((t) => a(t.supplier) && (x(t) || S(t) && e.settings.categories.includes("one_piece"))), b = (e) => y.filter((t) => e(t.active ? t.purchase.state : "sold_out")).length, ee = y.filter((t) => p(t) && !m(t, e.now)).length, te = e.health?.worker.last_ok_at ?? e.data.generated_at, C = o.slice(0, 5), ne = W(e.now), re = e.data.cards.filter((t) => m(t, e.now) && x(t) && a(t.supplier) && t.purchase.deadline && t.purchase.deadline >= ne && t.purchase.deadline <= W(e.now + 2592e5)).toSorted((e, t) => e.purchase.deadline.localeCompare(t.purchase.deadline)).slice(0, 2);
	return {
		...J(B(n, [
			[`🧭 ${L(G(e.settings, "round.title"))} · ${n.moment(new Date(e.now).toISOString())}`],
			o.length ? [
				L(G(e.settings, "round.news")),
				...C.map((e) => `${n.category(e.category).icon} ${hu(n, e)}`),
				o.length > C.length ? G(e.settings, "round.more", { n: o.length - C.length }) : ""
			].filter(Boolean) : [G(e.settings, "round.quiet", { when: n.moment(te) })],
			...f.length ? [] : [[G(e.settings, "round.none")]],
			...f.length ? [[L(G(e.settings, "round.now"))], ...f.map(_)] : [],
			...h.length ? [[L(G(e.settings, "onepiece"))], ...h.map(_)] : [],
			[`👀 ${G(e.settings, "round.watched", {
				open: y.filter((t) => m(t, e.now)).length,
				soon: b((e) => !u.has(e) && e !== "sold_out"),
				out: b((e) => e === "sold_out")
			})}${ee ? `, ${G(e.settings, "round.unread", { n: ee })}` : ""}`],
			re.map((t) => `⏰ ${n.day(t.purchase.deadline)}: ${G(e.settings, "digest.closes", {
				name: R([
					j(t.product.code ?? t.product.name),
					n.unit(t.product.unit),
					n.language(t.product)
				]),
				shop: z(n, t.supplier?.name ?? "")
			})}`)
		]), [
			g.map((e, t) => ({
				text: `${t + 1}`,
				callback_data: `c:${I(e.id)}`
			})),
			[{
				text: n.t("button.app"),
				web_app: { url: P.app(e.settings, "boxes") },
				style: "primary"
			}],
			q(e)
		]),
		photo: e.settings.images && f[0] ? ic(f[0].product.id, f[0].product.unit) : null
	};
}
var dh = 12096e5;
function fh(e, t = !1) {
	let n = K(e), r = e.recent.filter((t) => {
		let n = t.card?.supplier ?? t.supplier;
		return h(t) && dm(e, t) && (!n || a(n));
	}), i = /* @__PURE__ */ new Map();
	for (let e of new Map(r.map((e) => [`${e.category}|${e.key}`, e])).values()) ne(e.category) && i.set(e.category, (i.get(e.category) ?? 0) + 1);
	let o = C.filter((e) => i.has(e)).map((e) => `${n.category(e).icon} ${n.category(e).name}: ${L(String(i.get(e)))}`), s = [...new Map(r.filter((t) => t.card && m(t.card, e.now) && t.category !== "needs_verification").map((e) => [e.card.id, e])).values()].toSorted((e, t) => e.priority - t.priority || y(e.card, t.card)).slice(0, 5), c = r.filter((e) => !e.card && [
		"official",
		"new_product",
		"risk",
		"shipping_update"
	].includes(e.category)).slice(0, 5), l = W(e.now), u = W(e.now + dh), d = [...e.data.releases.filter((e) => e.date >= l && e.date <= u).map((t) => ({
		date: t.date,
		text: ah(e, t)
	})), ...e.data.cards.filter((t) => m(t, e.now) && x(t) && a(t.supplier) && t.purchase.deadline && t.purchase.deadline >= l && t.purchase.deadline <= u).map((t) => ({
		date: t.purchase.deadline,
		text: G(e.settings, "digest.closes", {
			name: R([
				j(t.product.code ?? t.product.name),
				n.unit(t.product.unit),
				n.language(t.product)
			]),
			shop: z(n, t.supplier?.name ?? "")
		})
	}))].toSorted((e, t) => e.date.localeCompare(t.date)).slice(0, 6), f = e.health?.counts?.sources_failing;
	return J(B(n, [
		[t && `🧪 <i>${n.t("example")}</i>`, `📰 ${L(G(e.settings, "digest.title"))} · ${n.day(new Date(e.now).toISOString())}`].filter((e) => !!e),
		o.length ? o : [G(e.settings, "digest.quiet")],
		s.length ? [L(G(e.settings, "digest.best")), ...s.map((e, t) => `${t + 1}. ${mu(n, e.card)}`)] : [],
		c.map((e) => `${n.category(e.category).icon} ${hu(n, e)}`),
		d.length ? [L(G(e.settings, "digest.dates")), ...d.map((e) => `📅 ${n.day(e.date)}: ${e.text}`)] : [],
		f ? [`⚠️ ${G(e.settings, "digest.failed", { n: f })}`] : []
	]), [
		t ? [] : s.map((e, t) => ({
			text: `${t + 1}`,
			callback_data: `c:${I(e.card.id)}`
		})),
		[{
			text: G(e.settings, "digest.report"),
			url: P.report(l)
		}],
		q(e)
	]);
}
var ph = (e) => `${String(e).padStart(2, "0")}:00`, mh = (e, t) => G(e, t ? "on" : "off"), hh = [
	{
		id: "language",
		text: (e) => G(e, "set.language"),
		press: (e) => ({ language: e.language === "he" ? "en" : "he" })
	},
	{
		id: "currency",
		text: (e) => G(e, "set.currency", { x: e.currency }),
		press: (e) => ({ currency: _h(gf, e.currency) })
	},
	{
		id: "detail",
		text: (e) => G(e, "set.detail", { x: G(e, `detail.${e.detail}`) }),
		press: (e) => ({ detail: _h(_f, e.detail) })
	},
	{
		id: "images",
		text: (e) => G(e, "set.images", { x: mh(e, e.images) }),
		press: (e) => ({ images: !e.images })
	},
	{
		id: "frequency",
		text: (e) => G(e, "set.frequency", { x: G(e, `frequency.${e.frequency}`) }),
		press: (e) => ({ frequency: _h(ep, e.frequency) })
	},
	{
		id: "digest",
		text: (e) => G(e, "set.digest", { x: e.digest === null ? G(e, "off") : ph(e.digest) }),
		press: (e) => ({ digest: _h([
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
		text: (e) => G(e, "set.quiet", { x: e.quiet ? `⁦${ph(e.quiet.from)}–${ph(e.quiet.to)}⁩` : G(e, "off") }),
		press: (e) => ({ quiet: gh[(gh.findIndex((t) => t?.from === e.quiet?.from && t?.to === e.quiet?.to) + 1) % gh.length] })
	},
	{
		id: "urgent",
		text: (e) => G(e, "set.urgent", { x: mh(e, e.urgent) }),
		press: (e) => ({ urgent: !e.urgent })
	},
	{
		id: "score",
		text: (e) => G(e, "set.score", { x: e.minScore ?? G(e, "any") }),
		press: (e) => ({ minScore: _h([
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
		press: (e) => ({ maxPremium: _h([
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
		press: (e) => ({ destinations: _h(tp, e.destinations) })
	}
], gh = [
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
function _h(e, t) {
	return e[(e.indexOf(t) + 1) % e.length];
}
function eg(e, t, n = "") {
	if (t === "mode") return Object.hasOwn(se, n) ? {
		...e,
		categories: [...se[n]]
	} : null;
	if (t === "category") return ne(n) ? {
		...e,
		categories: C.filter((t) => t === n !== e.categories.includes(t))
	} : null;
	let r = hh.find((e) => e.id === t);
	return r ? {
		...e,
		...r.press(e)
	} : null;
}
var tg = (e, t) => {
	let n = rp(t);
	return [
		`${G(t, "set.mode")}: ${L(G(t, n ? `mode.${n}` : "mode.own"))}`,
		...n ? [] : [t.categories.map((t) => e.category(t).name).join(", ") || G(t, "off")],
		...hh.map((e) => e.text(t))
	];
};
function ng(e) {
	let t = e.settings, n = rp(t);
	return J(B(K(e), [[`⚙️ ${L(G(t, "set.title"))}`, G(t, "set.lead")], [`${G(t, "set.mode")}: ${L(G(t, n ? `mode.${n}` : "mode.own"))}`]]), [
		Object.keys(se).map((e) => ({
			text: G(t, `mode.${e}`),
			callback_data: `st:mode:${e}`,
			...e === n && { style: "success" }
		})),
		[{
			text: G(t, "set.categories", { n: t.categories.length }),
			callback_data: "sc"
		}],
		...gu(hh.map((e) => ({
			text: e.text(t),
			callback_data: `st:${e.id}`
		})), 1),
		[{
			text: G(t, "set.site"),
			url: `${N}#/alerts?bot=${lp(t)}`
		}],
		q(e)
	]);
}
function rg(e) {
	let t = e.settings, n = K(e), r = C.map((e) => ({
		text: `${t.categories.includes(e) ? "✅" : "▫️"} ${te[e][t.language === "he" ? 2 : 1]}`,
		callback_data: `st:category:${e}`
	}));
	return J(B(n, [[L(G(t, "set.categories", { n: t.categories.length }))], [G(t, "set.lead")]]), [...gu(r, 2), [{
		text: n.t("button.back"),
		callback_data: "l:settings:0"
	}, ...q(e)]]);
}
function ig(e) {
	return J(B(new M(e), [[L(G(e, "set.proposed"))], tg(new M(e), e)]), [[{
		text: G(e, "set.apply"),
		callback_data: `ap:${lp(e)}`,
		style: "success"
	}, {
		text: G(e, "set.cancel"),
		callback_data: "l:settings:0"
	}]]);
}
function ag(e, t, n = "") {
	let r = K(e), i = e.settings, a = dd(t, {
		products: e.data.products,
		shops: e.data.suppliers.map((e) => ({
			id: e.id,
			name: e.name,
			site: e.url
		}))
	}, new Date(e.now));
	if (!a.about) return J(G(i, "post.other"), [q(e)]);
	let o = (e) => e[+!!r.he], s = (t) => z(r, e.data.suppliers.find((e) => e.id === t)?.name ?? t), c = e.data.cards.find((e) => e.product.id === a.product && e.product.unit === a.unit && e.price.reference), l = c?.price.reference ?? null, u = (t) => {
		let n = t.currency === "ILS" ? 1 : e.data.rates[t.currency];
		return n ? t.minor / (t.currency === "JPY" || t.currency === "KRW" ? 1 : 100) * n : null;
	}, d = a.price && (a.quantity ?? 1) === 1 ? u(a.price) : null, f = l && u(l), p = d !== null && f ? (d / f - 1) * 100 : null, m = fd(a, p), h = e.data.products.find((e) => e.id === m.product), g = p === null || !l ? null : {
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
	return J(B(r, [
		[G(i, "post.title"), `${_} ${L(o(_u[m.verdict]))}`],
		[
			R([
				h && r.keep(j(h.code ?? h.name)),
				r.unit(m.unit),
				m.language && r.edition(m.language),
				m.quantity && `×${m.quantity}`
			]) || null,
			m.price && `💰 ${L(r.both(m.price))}${g ? ` · ${uc(r, g)}` : ""}`,
			m.deadline && `⏰ ${r.t("deadline", { date: r.day(m.deadline) })}`,
			m.shop && `🏪 ${G(i, "post.shop", { name: s(m.shop) })}`,
			...m.named.slice(0, 3).map((e) => `🏪 ${G(i, "post.named", { name: s(e) })}`)
		],
		m.warnings.length ? [L(G(i, "post.risks")), ...m.warnings.map((e) => `⚠️ ${o(ed[e])}`)] : [],
		m.missing.length ? [L(G(i, "post.missing")), ...m.missing.map((e) => `• ${o(td[e])}`)] : [],
		[`<i>${G(i, "post.kept")}</i>`]
	]), [
		[...m.product ? [{
			text: r.t("button.compare"),
			url: P.prices(m.product)
		}] : [], ...m.shop ? [{
			text: r.t("button.shop"),
			callback_data: `s:${m.shop}`
		}] : []],
		n && n.length <= 60 ? [{
			text: G(i, "check"),
			callback_data: `ck:${n}`
		}] : [],
		q(e)
	]);
}
function og(e, t, n = 0) {
	switch (t) {
		case "start":
		case "menu": return rm(e);
		case "help": return lm(e);
		case "prices": return th(e, null);
		case "israel":
		case "usa":
		case "shipmycards":
		case "suppliers": return rh(e, t, n);
		case "releases": return oh(e);
		case "status": return sh(e);
		case "daily": return fh(e);
		case "settings": return ng(e);
		default: return pm(e, t) ? hm(e, t, n) : null;
	}
}
// telegram/deliver.ts
var sg = 36e5, cg = 72 * sg, lg = 10, ug = 40, dg = 8, fg = /* @__PURE__ */ new Set([
	"super_hot",
	"hot_deal",
	"good_price",
	"shipmycards_deal"
]), pg = "pause", mg = 6e4;
function hg(t, n, r) {
	let [i = 0, a = 0] = (n.get("pause") ?? "").split(" ").filter(Boolean).map(Number), o = async (n, o) => {
		if (i > r) throw new e(`${n}: Telegram asked to wait`, 429, Math.ceil((i - r) / 1e3));
		try {
			let e = await t.call(n, o);
			return a && await t.store.drop(pg).then(() => a = 0, () => null), e;
		} catch (n) {
			throw n instanceof e && (n.code === 0 || n.code === 429 || n.code >= 500) && (i = r + (n.retryAfter ? n.retryAfter * 1e3 : Math.min(2 ** a, 15) * mg), a++, await t.store.put(pg, `${i} ${a}`).catch(() => null)), n;
		}
	};
	return {
		...t,
		call: o,
		resting: () => i > r
	};
}
var gg = (t) => t instanceof e && t.code !== 0;
async function Y({ call: t, chat: i }, a, o) {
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
async function _g({ call: t, chat: n }, i, a) {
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
var e_ = 12 * sg;
function t_({ at: e, card: t }, n, r) {
	if (!t || !u.has(t.purchase.state)) return null;
	let i = n.find((e) => e.id === t.id && Date.parse(e.verification.verified_at) >= Date.parse(t.verification.verified_at));
	if (i && !u.has(i.purchase.state)) return "closed since";
	let a = Date.parse((i ?? t).verification.verified_at);
	return r - Date.parse(e) > e_ && r - a > e_ ? "not confirmed since" : null;
}
function n_(e, t, n) {
	if (e.card || !e.also?.length) return e;
	let r = n - Date.parse(e.at) > e_, i = e.also.filter(({ url: i }) => {
		let a = /[/]opportunities[?](?:.*&)?id=([^&]+)/.exec(i ?? "")?.[1];
		if (!a) return !0;
		let o = t.find((e) => e.id === decodeURIComponent(a));
		if (!o) return !r;
		let s = Date.parse(o.verification.verified_at);
		return s < Date.parse(e.at) ? !r : m(o, n) && !(r && n - s > e_);
	});
	return i.length === e.also.length ? e : {
		...e,
		also: i
	};
}
var r_ = new e("Telegram asked to wait", 429), i_ = (e) => e instanceof TypeError || e instanceof SyntaxError || e instanceof RangeError, a_ = (e) => e instanceof Error ? e.message.slice(0, 200) : "error", o_ = (e, t, n) => i_(t) ? {
	id: e.id,
	status: "dead",
	note: `cannot be read: ${a_(t)}`
} : u_({ row: e }, t, n);
async function s_(e, t, n = NaN, r = /* @__PURE__ */ new Map()) {
	if (e.resting?.()) return;
	let { store: i } = e, { settings: a, marks: o, now: s } = t, l = {
		rates: t.data.rates,
		marks: o,
		plan: t.plan,
		now: s
	}, u = [], d = [], f = async (e) => {
		let l = (t) => ({
			id: e.id,
			status: "skipped",
			note: t
		}), f = JSON.parse(e.json), p = Date.parse(f.at);
		if (Number.isNaN(p)) return {
			id: e.id,
			status: "dead",
			note: "cannot be read: no time"
		};
		if (s - p > cg) return {
			id: e.id,
			status: "dead",
			note: "too old"
		};
		if (e.attempts >= lg) return {
			id: e.id,
			status: "dead",
			note: "broke off each time"
		};
		if (f.key === "health:monitoring" || f.category === "digest" || f.tags?.includes("roundup")) return l("said by the bot itself");
		if (f.card && !c(f.card)) return {
			id: e.id,
			status: "dead",
			note: "cannot be read: a part of the card is missing"
		};
		let m = Number.isFinite(n) && _s(f, r) && _o(f, n, s), h = f.tags?.includes(po);
		if (m && await i.superseded(f)) return l("superseded");
		if (h && !m) return d.push({
			row: e,
			event: f,
			because: o.muted.has(f.card?.supplier?.id ?? "") ? "muted" : "radar off or stale"
		}), null;
		let g = m ? fp({
			...f,
			category: m
		}, a, o, s, !0, !0) : fp(f, a, o, s, e.status !== "new");
		if (m && g.send === "now" && (fg.has(f.category) || (f.category = m), f.tags = [...f.tags ?? [], "radar"]), !m && !h && g.send === "now" && f.card?.active && await i.superseded(f)) return l("superseded");
		if (g.send === "now") {
			let e = t_(f, t.data.cards, s);
			if (e) return l(e);
			let n = f.also?.length;
			if (f = n_(f, t.data.cards, s), n && !f.also?.length && f.key.startsWith("credible:")) return l("closed since");
		}
		return g.send === "later" ? {
			id: e.id,
			status: e.status === "unsure" ? "unsure" : "later",
			next_at: g.at
		} : h && g.send === "no" ? l(g.because) : (g.send === "no" ? d.push({
			row: e,
			event: f,
			because: g.because
		}) : u.push({
			row: e,
			event: f
		}), null);
	}, p = [];
	for (let e of await i.take(s, ug)) {
		let t = await f(e).catch((t) => o_(e, t, s));
		t && p.push(t);
	}
	await i.settle(p, s), d.sort((e, t) => e.event.at.localeCompare(t.event.at));
	for (let { row: t, event: n, because: r } of d) {
		let o = {
			id: t.id,
			status: "skipped",
			note: r
		};
		try {
			let c = n.card && r !== "muted" ? await i.earlier(n.key) : null;
			if (c?.alone && n.card) {
				let r = JSON.parse(c.json), u = !n.card.active || n.card.purchase.state === "sold_out";
				await i.overtaken(n) ? o.note = "superseded" : e.resting?.() ? o = u_({
					row: t,
					event: n
				}, r_, s, !1) : (await _g(e, c.message_id, lu({
					...n,
					category: r.category
				}, a, l, u)), o = {
					id: t.id,
					status: "edited"
				});
			}
		} catch (e) {
			i_(e) ? o = o_(t, e, s) : l_(e) && (o = u_({
				row: t,
				event: n
			}, e, s, !0, !0));
		}
		await i.settle([o], s);
	}
	if (e.resting?.()) return void await i.settle(u.map((e) => u_(e, r_, s, !1)), s);
	u.sort((e, t) => e.event.priority - t.event.priority || v(e.event.card, t.event.card) || e.event.at.localeCompare(t.event.at));
	let m = ({ card: e, at: n }) => !!e && fo(to(e, t.plan, t.data.rates, Date.parse(n))), h = u.length > dg ? u.filter((e) => e.event.critical || m(e.event)) : u, g = u.filter((e) => !h.includes(e)), _ = (e) => i.settle(e, s).catch(() => i.settle(e, s));
	for (let [t, n] of h.entries()) {
		let o = n.event.tags?.includes("radar") && r.has("reminders_since"), c, u, d;
		try {
			u = await i.earlier(n.event.key), c = lu(n.event, a, l), o && c.buttons.push([{
				text: a.language === "he" ? "✅ ראיתי" : "✅ Seen",
				callback_data: "ack"
			}]);
		} catch (e) {
			await i.settle([o_(n.row, e, s)], s);
			continue;
		}
		try {
			d = await Y(e, c, u?.message_id);
		} catch (e) {
			let r = l_(e) ? [...h.slice(t), ...g] : [n];
			if (await i.settle(r.map((t) => u_(t, e, s, t === n)), s), l_(e)) return;
			continue;
		}
		await _([{
			id: n.row.id,
			status: "sent",
			message_id: d,
			alone: !0,
			note: o ? "pending-ack" : null
		}]), n.event.game === "one-piece" && !r.has("one_piece_told") && await i.put(c_, "1");
	}
	let y = [];
	for (let e of g) try {
		pu([e.event], a, l), y.push(e);
	} catch (t) {
		await i.settle([o_(e.row, t, s)], s);
	}
	for (let t = 0; t < y.length; t += 10) {
		let n = y.slice(t, t + 10), r;
		try {
			r = await Y(e, pu(n.map((e) => e.event), a, l));
		} catch (e) {
			await i.settle(y.slice(t).map((t) => u_(t, e, s, n.includes(t))), s);
			return;
		}
		await _(n.map((e) => ({
			id: e.row.id,
			status: "sent",
			message_id: r
		})));
	}
}
var c_ = "one_piece_told", l_ = (t) => !(t instanceof e) || t.code === 0 || t.code === 429 || t.code >= 500 || t.code === 401 || t.code === 403;
function u_({ row: t, event: n }, r, i, a = !0, o = !1) {
	let s = a_(r), c = r instanceof e && r.retryAfter ? r.retryAfter * 1e3 : Math.min(2 ** t.attempts * 6e4, 6 * sg), l = a && !o && r instanceof e && r.code === 0, u = t.status === "unsure" || t.status === "sending", d = t.attempts + Number(a);
	if (l && u && d >= (n?.critical ? 3 : 2)) return {
		id: t.id,
		status: "perhaps",
		failed: !0,
		note: `perhaps delivered: ${s}`
	};
	let f = a && d >= lg;
	return {
		id: t.id,
		status: f ? "dead" : l || u ? "unsure" : "retry",
		next_at: i + c,
		failed: a,
		note: s
	};
}
async function d_(e, t, n, r, i) {
	if (!e.resting?.() && await e.store.swap(t, n, r)) try {
		await Y(e, i);
	} catch (r) {
		throw gg(r) && await (n === void 0 ? e.store.drop(t) : e.store.put(t, n)), r;
	}
}
function f_({ digest: e }, t, n) {
	if (e === null || t === W(n)) return !1;
	let r = gp(n);
	return r >= e && r <= e + 5;
}
var p_ = (e, t, n) => d_(e, "digest_day", n, W(t.now), fh(t)), m_ = [
	8,
	11,
	14,
	17,
	20,
	23
];
function h_(e, t, n) {
	let r = gp(n);
	if (!e.categories.includes("roundup") || e.quiet && pp(e.quiet, r) || r < m_[0]) return null;
	let i = `${W(n)} ${m_.findLast((e) => e <= r)}`;
	return t?.startsWith(i + " ") ? null : i;
}
async function g_(e, t, n, r) {
	let i = Number(r?.split(" ")[2] ?? 0);
	await d_(e, "round", r, `${n} ${t.now}`, uh(t, Math.max(i, t.now - 24 * sg)));
}
var __ = (e) => (/* @__PURE__ */ new Date(e - cg)).toISOString(), e1 = ma.flatMap((e) => [`fits ${e}`, `maybe ${e}`]), X = (e, t) => e.money({
	minor: Math.round(t) * 100,
	currency: "ILS"
});
function t1(e, t = null, n = !1) {
	let r = new M(e.settings, e.data.rates, e.now), i = e.plan ?? {
		...ra,
		bought: []
	}, o = ua(i), s = fa(i), c = r.t("plan.unset"), l = (e) => {
		let t = i[e], [n, a] = [L(r.unit(_i[e])), la(i, e)];
		return `• ${n}: ${t ? t.great ? `${r.t("plan.range", {
			great: X(r, t.great),
			price: X(r, t.max)
		})}, ${r.t(t.count === null ? "plan.range.end.any" : "plan.range.end", { n: t.count ?? 0 })}` : r.t(t.count === null ? "plan.limit.any" : "plan.limit", {
			price: X(r, t.max),
			n: t.count ?? 0
		}) : c}${a ? ` · ${r.t("plan.have", { n: a })}` : ""}`;
	}, u = e.data.cards.flatMap((t) => {
		let n = a(t.supplier) && !e.marks.muted.has(t.supplier?.id ?? "") ? to(t, i, e.data.rates, e.now) : null;
		return n ? [{
			card: t,
			verdict: n
		}] : [];
	}), d = (e) => e1.indexOf("band" in e.verdict ? `${e.verdict.is} ${e.verdict.band}` : ""), f = u.filter((e) => d(e) >= 0).toSorted((e, t) => d(e) - d(t) || y(e.card, t.card)).slice(0, 5), p = i.bought.at(-1), m = ea.some((e) => i[e]);
	return {
		text: B(r, [
			t ? [`${t === "plan.bad" ? "✋" : "✅"} ${r.t(t)}`] : [],
			[`📐 ${L(G(e.settings, "plan").replace(/^\S+ /, ""))}`],
			[
				...ea.map(l),
				`• ${L(r.t("plan.budget.name"))}: ${i.budget === null ? c : `${X(r, i.budget)} · ${r.t("plan.spent", {
					price: X(r, ca(i)),
					left: X(r, Math.max(0, o))
				})}`}`,
				s ? `• ${r.t("plan.rest", { price: X(r, s) })}${o !== null && s > o ? `. ${r.t("plan.rest.over", { price: X(r, s - o) })}` : ""}` : null,
				`• ${r.t(i.every_language ? "plan.languages.all" : "plan.languages.en")}`
			],
			i.bought.length ? [L(r.t("plan.bought")), ...i.bought.slice(-5).map((e) => `• ${r.day(new Date(e.at).toISOString())}: ${e.count} × ${r.unit(_i[e.unit])}, ${X(r, e.ils)}`)] : [],
			...m ? [[L(r.t("plan.now"))], ...f.length ? f.map(({ card: e, verdict: t }, n) => [`${n + 1}. ${mu(r, e)}`, ao(r, t)]) : [[r.t(u.length ? "plan.now.none" : "plan.now.empty")]]] : [],
			[
				L(r.t("plan.how")),
				...[
					"plan.how.box",
					"plan.how.case",
					"plan.how.budget",
					"plan.how.bought"
				].map((e) => `<code>${r.t(e)}</code>`),
				r.t("plan.how.more")
			]
		]),
		photo: null,
		buttons: [
			...gu(f.map(({ card: e }, t) => ({
				text: `${t + 1}`,
				callback_data: `c:${I(e.id)}`
			})), 5),
			[{
				text: r.t(i.every_language ? "plan.button.en" : "plan.button.all"),
				callback_data: "pl:lang"
			}],
			p ? [{
				text: r.t("plan.button.undo"),
				callback_data: `pl:undo:${p.id}`
			}] : [],
			e.plan ? n ? [{
				text: r.t("plan.button.sure"),
				callback_data: "pl:clear",
				style: "danger"
			}, {
				text: r.t("button.back"),
				callback_data: "pl"
			}] : [{
				text: r.t("plan.button.clear"),
				callback_data: "pl:ask"
			}] : [],
			[{
				text: r.t("button.menu"),
				callback_data: "m"
			}]
		].filter((e) => e.length)
	};
}
var n1 = (e) => {
	let { b: t, c: n, budget: r, every_language: i } = oa(e) ?? ra;
	return {
		b: t,
		c: n,
		budget: r,
		every_language: i
	};
}, r1 = (e, t, { unit: n, count: r, ils: i }, a) => e.put(na + t, JSON.stringify({
	unit: n,
	count: r,
	ils: i,
	at: a
}));
async function i1(e, t, n, r, i) {
	let a = n.replace(/^\S+\s*/, "");
	if (!a) return null;
	let o = n1(t), s = uo(a, o);
	if (!s) return "plan.bad";
	await e.put(ta, JSON.stringify({
		...o,
		...s.plan
	}));
	for (let [t, n] of s.bought.entries()) await r1(e, `m${r}-${t}`, n, i);
	return "plan.saved";
}
async function a1(e, t, n, r = "") {
	if (n === "lang" && await e.put(ta, JSON.stringify({
		...n1(t),
		every_language: !n1(t).every_language
	})), n === "undo" && r && await e.drop(na + r), n === "clear") for (let n of [ta, ...[...t.keys()].filter((e) => e.startsWith(na))]) await e.drop(n);
}
var o1 = ({ unit: e, count: t, each: n }) => `${e}:${t}:${n}`, s1 = (e, t) => ({
	text: e.t("plan.button.bought"),
	callback_data: `pb:${o1(t)}`
}), c1 = (e) => /^p[bnd]:/.test(e.callback_data ?? "");
function l1([e = "", t, n]) {
	let [r, i] = [Number(t), Number(n)];
	return (e === "b" || e === "c") && Number.isInteger(r) && r > 0 && i >= 0 ? {
		unit: e,
		count: r,
		each: i
	} : null;
}
async function u1(e, t, n, r, i, a, o, s) {
	let c = String(a), l = oa(new Map([[ta, "{}"], ...t])).bought.find((e) => e.id === c), u = (e) => o.flatMap((t) => t.some(c1) ? [e] : [t]), d = (e) => [{
		text: n.t("plan.button.kept", { n: e }),
		callback_data: `pd:${o1(i)}`
	}];
	if (r === "pd") return await e.drop(na + c), {
		rows: u([s1(n, i)]),
		toast: n.t("plan.toast.gone")
	};
	if (r === "pn") {
		let t = i.count * i.each;
		return await r1(e, c, {
			unit: i.unit,
			count: i.count,
			ils: t
		}, s), {
			rows: u(d(i.count)),
			toast: n.t("plan.toast.kept", {
				n: i.count,
				price: X(n, t)
			})
		};
	}
	return l ? {
		rows: u(d(l.count)),
		toast: n.t("plan.toast.already")
	} : {
		rows: u(Array.from({ length: Math.min(8, Math.max(4, i.count)) }, (e, t) => ({
			text: String(t + 1),
			callback_data: `pn:${o1({
				...i,
				count: t + 1
			})}`
		}))),
		toast: n.t("plan.toast.how")
	};
}
// telegram/orders.ts
var d1 = 864e5, f1 = (e) => Date.parse(`${e}T00:00:00Z`), p1 = (e, t) => Math.round((f1(t) - f1(e)) / d1), m1 = (e, t) => new Date(f1(e) + t * d1).toISOString().slice(0, 10), h1 = {
	a: "allocation",
	s: "shipping",
	d: "dispute"
}, g1 = (e, t) => `order:${e}:${t}`;
function _1(e, t, n) {
	try {
		return JSON.parse(e.get(g1(t, n)) ?? "{}") ?? {};
	} catch {
		return {};
	}
}
var e0 = /* @__PURE__ */ new Set([
	"physical",
	"distributor_confirmed",
	"retailer_confirmed"
]), t0 = /* @__PURE__ */ new Set(["shipped", "delivered"]), n0 = (e) => /^\d{4}-\d\d-\d\d$/.test(e ?? ""), r0 = (e) => e.filter(n0).toSorted()[0] ?? null, i0 = (e) => e.stage !== "delivered" && (e.paid ?? 0) > (e.refunded ?? 0);
function a0(e, t) {
	return [...Map.groupBy(e, (e) => e.number ? `${e.supplier ?? e.supplierName}:${e.number}` : e.id)].map(([e, n]) => {
		let r = I(e), i = {
			a: _1(t, r, "a"),
			s: _1(t, r, "s"),
			d: _1(t, r, "d")
		}, a = n.filter((e) => !e.cancelled && e.allocated !== 0 && e.stage !== "delivered"), o = a.flatMap((e) => e.shipping && e.shipping.amount > 0 ? [e.shipping] : []);
		return {
			key: r,
			name: n[0].supplierName,
			number: n[0].number ?? "",
			rows: n,
			notes: i,
			firm: i.a.done === !0 || a.every((e) => e.allocated !== null || e0.has(e.allocation ?? "") || t0.has(e.stage)),
			paidShipping: i.s.done === !0 || a.every((e) => e.shippingPaid || t0.has(e.stage)),
			shipping: o.length && o.every((e) => e.currency === o[0].currency) ? {
				amount: o.reduce((e, t) => e + t.amount, 0),
				currency: o[0].currency
			} : null,
			release: r0(a.map((e) => e.release)),
			disputeBy: r0(n.filter(i0).map((e) => e.disputeBy)),
			over: i.d.done === !0 || !(a.length || n.some(i0))
		};
	});
}
var o0 = {
	a: [
		60,
		30,
		14,
		7
	],
	d: [
		30,
		14,
		7,
		3,
		1,
		0
	]
}, s0 = {
	pay: 3,
	ask: 7
}, c0 = (e, t) => e.over ? !1 : t === "a" ? !e.firm : t === "s" ? !e.paidShipping && (e.firm || e.shipping !== null) : e.disputeBy !== null, l0 = (e, t) => t === "a" ? e.release : e.disputeBy;
function u0(e, t, n) {
	if (!c0(e, t)) return null;
	let { last: r } = e.notes[t];
	if (t === "s") {
		let t = r ? m1(r, e.shipping ? s0.pay : s0.ask) : n;
		return t > n ? t : n;
	}
	let i = l0(e, t);
	if (!i || i < n) return null;
	let a = o0[t].map((e) => m1(i, -e)), o = a.findLast((e) => e <= n);
	return o && !(r && r >= o) ? n : a.find((e) => e > n) ?? null;
}
var d0 = (e, t, n) => p1(n, l0(e, t)), f0 = (e) => e.disputeBy !== null && e.release !== null && p1(e.release, e.disputeBy) < 14, p0 = Object.keys(h1), m0 = 10, h0 = 22, g0 = 9e5, _0 = 864e5, ev = "orders_next", tv = "orders_failed";
async function nv(e) {
	let { results: t } = await e.prepare("SELECT json_remove(data, '$.log', '$.payments') AS data FROM orders ORDER BY id").all();
	return t.map((e) => JSON.parse(e.data));
}
var rv = (e, t) => L(e.keep(j(t.name)) + (t.number ? `, ${e.t("orders.number", { n: e.keep(j(t.number)) })}` : "")), iv = (e, t) => t.rows.filter((e) => !e.cancelled).map((t) => `• ${t.quantity ?? "?"} × ${e.unit(t.unit)}, ${e.keep(j(e.pick(t.title)))}${t.allocated === null ? "" : ` (${e.t("orders.allocated", { n: t.allocated })})`}`), av = (e, t) => t === 0 ? e.t("orders.today") : t === 1 ? e.t("orders.tomorrow") : e.t("orders.days", { n: t }), ov = (e, { amount: t, currency: n }) => e.money({
	minor: Math.round(t * (n === "JPY" || n === "KRW" ? 1 : 100)),
	currency: n
}), sv = (e, t, n, r = "") => {
	let i = t.notes[n].done === !0;
	return {
		text: `${i ? "↩️" : "☑️"} ${e.t(`orders.${i ? "undo" : "mark"}.${n}`)}${r && ` · ${t.name}`}`,
		callback_data: `or:${n}:${t.key}${r}`
	};
};
function cv(e, t, n, r) {
	let i = n === "a" ? [`📦 ${e.t("orders.a", {
		day: e.day(t.release),
		left: av(e, d0(t, "a", r))
	})}`, e.t("orders.a.todo")] : n === "s" ? t.shipping ? [`🚚 ${e.t("orders.s", { price: ov(e, t.shipping) })}`, e.t("orders.s.todo")] : [`🚚 ${e.t("orders.s.ask")}`, e.t("orders.s.ask.todo")] : [
		`⏳ ${e.t("orders.d", {
			day: e.day(t.disputeBy),
			left: av(e, d0(t, "d", r))
		})}`,
		e.t("orders.d.todo"),
		...f0(t) ? [e.t("orders.d.release", { day: e.day(t.release) })] : []
	];
	return {
		text: B(e, [
			[`🔔 ${rv(e, t)}`],
			i,
			iv(e, t)
		]),
		photo: null,
		buttons: [[sv(e, t, n)], [{
			text: e.t("orders.all"),
			callback_data: "or"
		}]]
	};
}
function lv(e, t, n, r, i = !1) {
	let a = new M(e, {}, r), o = W(r), s = a0(t ?? [], n), c = (e, t) => {
		let n = u0(e, t, o);
		return n ? a.t("orders.next", { day: n === o ? a.t("orders.today") : a.day(n) }) : a.t("orders.next.none");
	};
	return {
		text: B(a, [
			[L(G(e, "orders"))],
			i ? [a.t("orders.fresh")] : [],
			t === null ? [a.t("orders.unread")] : s.length ? [] : [a.t("orders.none")],
			...s.map((e) => [
				rv(a, e),
				...iv(a, e),
				...e.over ? [`✅ ${a.t("orders.over")}`] : [
					e.firm ? `✅ ${a.t("orders.a.done")}` : `📦 ${a.t("orders.a.waits")}. ${c(e, "a")}`,
					e.paidShipping ? `✅ ${a.t("orders.s.done")}` : c0(e, "s") ? `🚚 ${a.t("orders.s.waits")}. ${c(e, "s")}` : `🚚 ${a.t("orders.s.later")}`,
					...e.disputeBy ? [`⏳ ${a.t(e.disputeBy < o ? "orders.d.past" : "orders.d.until", { day: a.day(e.disputeBy) })}${e.disputeBy < o ? "" : `. ${c(e, "d")}`}`] : []
				]
			]),
			[a.t("orders.note")]
		]),
		photo: null,
		buttons: [
			...s.flatMap((e) => p0.filter((t) => e.notes[t].done || (t === "d" ? !e.over : c0(e, t))).filter((t) => t === "d" || !e.notes.d.done).map((t) => [sv(a, e, t, ":p")])),
			[{
				text: a.t("orders.app"),
				url: `${N}#/orders`
			}],
			[{
				text: a.t("button.menu"),
				callback_data: "m"
			}]
		]
	};
}
async function uv(e, t, n, r, i, a) {
	let o = a0(r, t).find((e) => e.key === a);
	if (!o || !(i in h1)) return null;
	let s = i, c = {
		...o.notes[s],
		done: !o.notes[s].done
	};
	return await e.put(g1(a, s), JSON.stringify(c)), {
		button: sv(n, {
			...o,
			notes: {
				...o.notes,
				[s]: c
			}
		}, s),
		toast: n.t(c.done ? "orders.toast.done" : "orders.toast.undone")
	};
}
async function dv(t, n, { settings: r, meta: i }, a) {
	let o = gp(a);
	if (!n || a < Number(i.get("orders_next") ?? 0) || o < m0 || o >= h0 || r.quiet && pp(r.quiet, o) || t.resting?.()) return;
	let { store: s } = t, c = new M(r, {}, a), l = (e) => Y(t, {
		text: e,
		photo: null,
		buttons: []
	}), u;
	if (!await s.swap("orders_next", i.get("orders_next"), String(a + g0))) return;
	try {
		u = await nv(n);
	} catch (e) {
		let [t, n] = (i.get(tv) ?? "").split(" ");
		throw t ? !n && a - Number(t) > _0 && (await l(`⚠️ ${c.t("orders.unread")}`), await s.put(tv, `${t} told`)) : await s.put(tv, String(a)), e;
	}
	i.has(tv) && await s.drop(tv);
	let d = W(a), f = a0(u, i), p = async (e, n, r) => {
		let a = i.get(e);
		if (await s.swap(e, a, n)) try {
			await Y(t, r);
		} catch (t) {
			throw gg(t) && await (a === void 0 ? s.drop(e) : s.put(e, a)), t;
		}
	}, m = f.filter((e) => !e.over && !i.has(g1(e.key, "seen")));
	if (m.length) {
		await p(g1(m[0].key, "seen"), d, lv(r, u, i, a, !0));
		for (let e of m.slice(1)) await s.put(g1(e.key, "seen"), d);
	}
	let h = [];
	for (let e of f) for (let t of p0) u0(e, t, d) === d && await p(g1(e.key, t), JSON.stringify({
		...e.notes[t],
		last: d
	}), cv(c, e, t, d)).catch((e) => h.push(e));
	if (h.length) throw h.find((t) => t instanceof e) ?? h[0];
	await s.put(ev, String(_p(a, m0)));
}
// telegram/stock.ts
var fv = (e) => [
	"stock",
	"urgent",
	"monitorhealth"
].includes(e), pv = 6e4, mv = (e, t, n) => e <= t && t - e <= n * pv, hv = /* @__PURE__ */ new Set([
	"booster_box",
	"booster_case",
	"blister",
	"blister_case",
	"premium"
]), gv = (e) => Number(e.purchase.state === "in_stock"), _v = (e, t) => e?.supplier === t.supplier?.id && e?.product === t.product.id && e?.unit === t.product.unit;
function ey(e) {
	let t = e;
	return Array.isArray(t?.offers) && Array.isArray(t.sources) ? t : null;
}
function ty(e) {
	let t = e?.cards;
	return Array.isArray(t) ? t : null;
}
function ny(e, t, n, r) {
	if (!e?.active || !e.product?.unit || !e.supplier?.id || !e.price || !e.verification || !u.has(e.purchase?.state) || !l(e) || !F(e.url) || e.verification.conflicts || e.purchase.quantity === 0) return null;
	let i = t.sources.find((t) => t?.url === e.url && _v(t.offer, e));
	if (!i?.status_reliable || i.health !== "ok" || i.failures || !i.last_checked_at) return null;
	let a = t.offers.find((t) => _v(t, e));
	if (!a || a.state !== e.purchase.state || a.price_minor !== e.price.minor || a.currency !== e.price.currency) return null;
	let o = Date.parse(a.checked_at);
	return !mv(o, n, r) || Date.parse(i.last_checked_at) !== o || Math.floor(Date.parse(e.verification.verified_at) / 1e3) !== Math.floor(o / 1e3) ? null : o;
}
function ry(e, t, n, r, i) {
	let a = ey(i), o = ty(r)?.find((t) => t?.id === e.id && (t.game ?? "naruto") === (e.game ?? "naruto"));
	if (!a || !o || o.url !== e.url || o.product?.id !== e.product.id || o.product?.unit !== e.product.unit || o.supplier?.id !== e.supplier?.id || o.purchase?.state !== e.purchase.state) return null;
	let s = ny(o, a, n, 15);
	return s !== null && s > t ? o : null;
}
function iy(e, t, n, r) {
	let i = t.find((t) => _v(t, e))?.points;
	if (!Array.isArray(i) || i.at(-1)?.state !== e.purchase.state) return null;
	for (let e = i.length - 1; e > 0; e--) {
		let t = i[e], a = i[e - 1], o = Date.parse(t.at);
		if (!mv(o, r, 15) || o > n || !(Date.parse(a.at) < o)) return null;
		if (a.state !== t.state) return a.state === "sold_out" || t.state === "preorder" && ["announced", "interest_list"].includes(a.state) ? o : null;
	}
	return null;
}
function ay(e, t, n) {
	let r = e.sources.filter((e) => e?.offer && e.status_reliable);
	if (!r.length) return n ? "ממתין לסבב ניטור עם נתוני דפי מוצר" : "Waiting for a pass with product page metadata";
	let i = 0, a = 0, o = 0, s = 0;
	for (let e of r) e.health === "failing" || e.failures ? o++ : e.health !== "ok" || !e.last_checked_at ? s++ : mv(Date.parse(e.last_checked_at), t, 15) ? i++ : a++;
	return n ? `נבדקו ב־15 דקות: ${i} · ישנים: ${a} · נכשלו: ${o} · ממתינים: ${s}` : `Checked in 15 min: ${i} · Stale: ${a} · Failed: ${o} · Waiting: ${s}`;
}
async function oy(e, t, n, r, i) {
	let a = t === "one-piece" ? "one-piece/" : "", [o, s] = await Promise.all([i(a + "live"), e === "monitorhealth" ? null : i(a + "cards")]), c = ey(o), l = n.he ? "הנתונים אינם זמינים" : "Data unavailable";
	if (!c) return l;
	if (e === "monitorhealth" || !c.sources.some((e) => e?.offer && e.status_reliable)) return ay(c, r, n.he);
	let u = ty(s);
	if (!u) return l;
	let d = e === "urgent", f = u.flatMap((e) => {
		if ((e?.game ?? "naruto") !== t || t === "one-piece" && !hv.has(e.product?.unit ?? "")) return [];
		let n = ny(e, c, r, d ? 15 : 60);
		if (n === null) return [];
		let i = d ? iy(e, c.history ?? [], n, r) : n;
		return i === null ? [] : [{
			c: e,
			at: n,
			order: i
		}];
	}).sort((e, t) => v(e.c, t.c) || (d ? 0 : gv(t.c) - gv(e.c)) || t.order - e.order);
	if (!f.length) return n.he ? "אין תוצאות שאומתו לאחרונה" : "No recently confirmed matches";
	let p = f.slice(0, 4).map(({ c: e, at: t }) => {
		let r = [
			e.product.code ?? e.product.id,
			n.unit(e.product.unit),
			n.language(e.product)
		].join(" "), i = e.price.minor && e.price.currency ? n.money({
			minor: e.price.minor,
			currency: e.price.currency
		}) : "", a = i && e.price.kind === "deposit" ? (n.he ? "מקדמה " : "Deposit ") + i : i, o = j(n.keep(r)), s = [
			n.state(e.purchase.state),
			a,
			n.moment(new Date(t).toISOString())
		].filter(Boolean).join(" · ");
		return `<a href="${j(e.url)}">${o}</a> · ${j(n.keep(e.supplier.name))}
${j(s)}`;
	});
	return f.length > p.length && p.push(n.he ? `ועוד ${f.length - p.length} באתר` : `${f.length - p.length} more on the site`), p.join("\n");
}
async function sy(e, t, n, r) {
	let i = new M(t), a = {
		stock: ["In stock or open for pre-order · checked within 60 minutes", "במלאי או פתוח להזמנה מוקדמת · נבדק בשעה האחרונה"],
		urgent: ["Restocks and preorder openings · 15 min", "חזר למלאי או נפתח להזמנה מוקדמת · 15 דקות"],
		monitorhealth: ["Stock page checks", "מצב בדיקות המלאי"]
	}, o = await Promise.all(["naruto", b].map((t) => oy(e, t, i, n, r).catch(() => i.he ? "הנתונים אינם זמינים" : "Data unavailable"))), s = i.he ? ["נארוטו", "וואן פיס"] : ["Naruto", "One Piece"], c = i.lines([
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
			url: N + l
		}, {
			text: s[1],
			url: N + "one-piece/" + l
		}]]
	};
}
// telegram/reminders.ts
var cy = "reminders_since";
async function ly(e, t, n, r) {
	let i = t.meta.has(cy);
	return n === "on" && t.meta.has("radar_since") && !i ? (await e.put(cy, String(r)), i = !0) : n === "off" && (await e.drop(cy), i = !1), {
		text: t.settings.language === "he" ? `תזכורת מלאי • ${i ? "פעילה" : "כבויה"}
תזכורת אחת אחרי שתי דקות לפחות, רק לאחר בדיקת זמינות חדשה. לחצו ״ראיתי״ או השיבו להודעה עם /ack לביטול.
${i ? "/reminders off" : "/radar on → /reminders on"}` : `Stock reminder • ${i ? "on" : "off"}
One reminder after at least two minutes and a fresh check. Tap Seen or reply with /ack to dismiss.
${i ? "/reminders off" : "/radar on → /reminders on"}`,
		photo: null,
		buttons: []
	};
}
async function uy(e, t, n, r) {
	let i = Number(t.meta.get(cy)), a = Number(t.meta.get(A));
	if (!Number.isFinite(i) || !Number.isFinite(a) || e.resting?.()) return;
	let o = /* @__PURE__ */ new Map(), s = 0;
	for (let c of await e.store.reminders(n)) {
		if (s >= 3) break;
		let l = JSON.parse(c.json), u = _o(l, Math.max(i, a), n);
		if (!u || !l.card || !_s(l, t.meta)) continue;
		let d = (l.game ?? l.card.game) === "one-piece" ? "one-piece/" : "";
		o.has(d) || o.set(d, Promise.all([r(d + "cards"), r(d + "live")]));
		let [f, p] = await o.get(d), m = ry(l.card, c.sent_at, n, f, p);
		if (!m || await e.store.superseded(l)) continue;
		let h = {
			...l,
			category: u,
			card: m
		}, { settings: g, marks: _, meta: v } = await e.store.memory();
		if (!_s(l, v) || fp(h, g, _, n, !0, !0).send !== "now") continue;
		let y = lu(h, {
			...g,
			images: !1
		}, { marks: _ });
		y.text = (g.language === "he" ? "🔔 תזכורת מלאי\n" : "🔔 Stock reminder\n") + y.text, await e.store.claimReminder(c.id, i, e.chat) && (await Y(e, y, c.message_id), s++);
	}
}
// telegram/mail.ts
var dy = "mail_held:";
function fy(e) {
	try {
		let { mail: t, tried: n } = JSON.parse(e), r = hy(JSON.stringify(t));
		return r && {
			mail: r,
			tried: n
		};
	} catch {
		return null;
	}
}
var py = ({ id: e }) => e.startsWith("test-"), my = (e) => {
	let t = [...e.replace(/[\p{C}\p{Z}\s]+/gu, " ").trim()];
	return t.length > 200 ? `${t.slice(0, 199).join("")}…` : t.join("");
};
function hy(e) {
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
var gy = (e) => new URL(e).hostname.replace(/^www\./, "");
function _y(e, t) {
	let n = t.filter((t) => {
		let n = F(t.url);
		return n && /^\/(?:[a-z]{2}(?:[-_][a-z]{2})?\/?)?$/i.test(new URL(n).pathname) && (e === gy(n) || e.endsWith(`.${gy(n)}`));
	});
	return n.length === 1 ? n[0] : null;
}
var e2 = (e) => /@([a-z0-9.-]+\.[a-z0-9-]{2,})>?\s*$/i.exec(e)?.[1]?.toLowerCase() ?? null, t2 = (e) => e.normalize("NFKD").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
function n2(e, t) {
	for (let n of [e.from, e.reply ?? ""]) {
		let e = e2(n), r = e && _y(e, t);
		if (r) return r;
	}
	let n = t2(e.from.replace(/<[^<>]*>\s*$/, "")), r = n ? t.filter((e) => t2(e.name) === n) : [];
	return r.length === 1 ? r[0] : null;
}
var r2 = (e) => my(e2(e.from) ?? "?"), i2 = RegExp(`${V.game}|(?<![a-z])${V.own_code}[\\s-]?\\d{2}(?!\\d)`, "iu"), a2 = RegExp(`(?<![a-z])${V.own_code}[\\s-]?\\d{2}(?!\\d)|bandai`, "iu"), o2 = /one ?piece|ワンピース|(?<![a-z])(?:op|eb|prb|peb)[\s-]?\d{2}(?!\d)/iu, s2 = /bl[ií]ster|sleeved|ann?ivers|周年/iu, c2 = /(?<!\p{L})(?:our|shop(?:'s)?|store(?:'s)?|site|website|company|notre|nos|unser\p{L}*|nuestr\p{L}*|nostr\p{L}*|noss\p{L}*)\W+(?:[\p{L}\d.º°]+\W+)?ann?ivers\p{L}*(?!\W+(?:set|box|collection|edition|premium|card|booster|pack))|ann?ivers\p{L}*\W+(?:(?:sale|promo\p{L}*|discounts?|offers?|deals?|event|week|party|celebration)(?!\p{L})|(?:du|de|del|della|da|de la) (?:magasin|boutique|site|tienda|negozio|loja)(?!\p{L}))|^\W*(?:happy )?ann?ivers\p{L}*\s*[:!]|(?:店|当店|本店|ショップ)[^\s]{0,4}周年/giu, l2 = RegExp(`${V.other_games}`, "iu"), u2 = /pok[eé]mon|yu-?gi-?oh|(?<![a-z])(?:magic|mtg|lorcana|digimon|gundam|riftbound|weiss|union arena|flesh (?:and|&) blood|star wars|warhammer|funko|lego)(?![a-z])|dragon ?ball|ポケモン|遊戯王/iu;
function d2(e) {
	return i2.test(e) && (a2.test(e) || !l2.test(e)) ? "naruto" : l2.test(e) ? null : o2.test(e) ? s2.test(e.replace(c2, "")) ? b : null : u2.test(e) ? null : "unsaid";
}
var f2 = {
	stock: [
		"trusted_offer",
		"new_preorder",
		"restock"
	],
	news: ["news"],
	[b]: ["one_piece"]
};
function p2(e, t, n) {
	let r = d2(e.subject), i = n.filter((e) => e.supplier?.id === t.id && (r !== "one-piece" && x(e) || r !== "naruto" && S(e)) && F(e.url)).toSorted(y), a = t2(e.subject), o = i.filter((e) => e.product.code && a.includes(t2(e.product.code))), s = /\bcase\b|carton/i.test(e.subject) ? "booster_case" : "booster_box";
	return o.find((e) => e.product.unit === s) ?? o[0] ?? (i.length === 1 ? i[0] : null);
}
var m2 = /in stock|re-?stock|available|now live|pre-?orders?\b|disponib|de retour|pr[ée]commande|preordin|prenota|verfügbar|auf lager|vorbestell|i lager|dostępn|op voorraad|på lager|skladem|naskladn|入荷|予約/i;
function h2(e, t, n, r) {
	let i = new M(n, t.rates), o = (e) => `<code>${j(my(e))}</code>`;
	if (py(e)) return {
		text: B(i, [[
			`📬 ${L(i.t("mail.test"))}`,
			o(e.subject),
			`🕐 ${i.moment(e.at)}`
		]]),
		photo: null,
		buttons: []
	};
	let s = n2(e, t.suppliers);
	if (!s || !a(s) || r.has(s.id)) return null;
	let [c, l] = [d2(e.subject), m2.test(e.subject)];
	if (!c || !f2[c === "one-piece" ? c : l ? "stock" : "news"].some((e) => n.categories.includes(e))) return null;
	let u = p2(e, s, t.cards);
	if (u && l && !p(u) && Date.parse(u.verification.verified_at) > Date.parse(e.at)) return null;
	let [d, f] = [F(u?.url), F(s.url)], m = d ?? f;
	return {
		text: B(i, [
			[`📬 ${L(i.t(l ? "mail.stock" : "mail.news", { name: z(i, s.name) }))}`, my(e.subject) && o(e.subject)],
			u ? oc(i, u) : [],
			[
				`🛡 ${s.credibility}/100`,
				gc(i, s),
				`🕐 ${i.moment(e.at)}`
			],
			[i.t("mail.unread"), u && `📦 ${i.t("mail.read", {
				state: i.state(u.purchase.state),
				when: i.moment(u.verification.verified_at)
			})}`]
		]),
		photo: null,
		buttons: [[...m ? [{
			text: i.t(d ? "button.buy" : "button.to_shop"),
			url: m,
			style: "primary"
		}] : [], {
			text: i.t("button.shop"),
			url: P.shop(s.id)
		}]]
	};
}
// telegram/check.ts
var g2 = {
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
}, Z = ({ language: e }, t, n = {}) => g2[t][+(e === "he")].replace(/\{(\w+)\}/g, (e, t) => String(n[t] ?? "")), _2 = /^(?=.{4,100}$)(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+(?:[a-z]{2,}|xn--[a-z0-9-]+)$/;
function e4(e) {
	let t = /^https?:\/\//i.test(e) ? e : `https://${e}`;
	if (!URL.canParse(t)) return null;
	let { hostname: n, pathname: r } = new URL(t), i = n.replace(/^www\./, "").replace(/\.$/, "");
	return _2.test(i) ? {
		host: i,
		path: r.replace(/\/+$/, "")
	} : null;
}
var t4 = /https?:\/\/[^\s<>"]+/gi;
function n4(e, t, n = !1) {
	let r = e.trim(), [i] = [...r.match(t4) ?? [], ...t];
	if (i) return {
		found: e4(i.replace(/[).,;!?'\]]+$/, "")),
		alone: r.replace(t4, "").trim() === ""
	};
	let a = n ? r.split(/\s+/)[0] ?? "" : r, o = /^[^\s@]+\.[^\s@]{2,}$/u.test(a) ? e4(a) : null;
	return {
		found: o,
		alone: o !== null
	};
}
var r4 = /* @__PURE__ */ new Set([
	"ac",
	"co",
	"com",
	"gov",
	"net",
	"or",
	"org"
]), i4 = /* @__PURE__ */ new Set([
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
]), a4 = (e, t) => t.split(" ").map((t) => `${e}.${t}`), o4 = /* @__PURE__ */ new Set([
	...a4("ebay", "com co.uk de fr it es ca com.au ie nl at ch be pl com.hk com.sg com.my ph"),
	...a4("amazon", "com co.uk de fr it es ca co.jp nl se pl com.au sg com.be"),
	...a4("carousell", "com sg com.my com.hk ph"),
	...a4("shopee", "sg com.my ph tw co.th co.id vn"),
	...a4("lazada", "sg com.my com.ph co.th co.id vn"),
	...a4("mercari", "com jp"),
	...a4("vinted", "com fr de it es nl pl co.uk"),
	...a4("allegro", "pl cz"),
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
]), s4 = /* @__PURE__ */ new Set([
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
]), c4 = /* @__PURE__ */ new Set([
	"naruto-cardgame.com",
	"onepiece-cardgame.com",
	"bandai.com",
	"bandai.co.jp",
	"bandai-tcg-plus.com",
	"p-bandai.com",
	"p-bandai.jp"
]);
function l4(e) {
	let t = e.split("."), n = t.length > 2 && t.at(-1).length === 2 && r4.has(t.at(-2)) ? 3 : 2, r = t.slice(-n).join(".");
	return i4.has(r) ? e : r;
}
function u4(e, { host: t, path: n }) {
	let r = l4(t), i = `${t}${n}`.toLowerCase(), a = e.shops.find((e) => e.site.includes("/") && `${i}/`.startsWith(`${e.site.toLowerCase()}/`));
	if (a) return {
		kind: "shop",
		shop: a
	};
	if (s4.has(r)) return { kind: "short" };
	if (c4.has(r)) return { kind: "official" };
	if (o4.has(r)) return { kind: "market" };
	let o = e.left_out.find((e) => l4(e.host) === r);
	if (o) return {
		kind: "left",
		left: o
	};
	let s = e.shops.filter((e) => !e.site.includes("/") && l4(e.site) === r), c = s.find((e) => e.site === t) ?? s[0];
	return c ? {
		kind: "shop",
		shop: c
	} : {
		kind: "new",
		asked: e.asked.find((e) => l4(e.host) === r) ?? null
	};
}
var d4 = (e) => e.kind === "new" || e.kind === "shop" && e.shop.advice === "unknown", f4 = (e) => [{
	text: e.t("button.menu"),
	callback_data: "m"
}], p4 = (e, t) => ({
	text: e,
	photo: null,
	buttons: t
}), m4 = (e, t) => e.keep(`<code>${j(t)}</code>`), h4 = (e, t, { text: n, text_he: r, url: i }) => `${j(e.he ? r : n)}${F(i) ? ` <a href="${j(i)}">${Z(t, "source")}</a>` : ""}`;
function g4(e, t, n, r, i) {
	let a = [...n.advice === "no" && n.score !== null && n.score < 60 ? ["low_score"] : [], ...n.because].filter((e) => Object.hasOwn(g2, e)), o = n.advice === "careful" && !n.because.some((e) => e === "no_protection" || e === "payment_unknown");
	return p4(B(e, [
		[r],
		[`🏪 ${L(z(e, n.name))}${n.country ? ` · ${e.country(n.country)}` : ""}`, R([n.score === null ? e.t("credibility.none") : `🛡 ${uu(n.score)} ${e.keep(`${n.score}/100`)}`, n.rating !== null && n.reviews ? e.t("reviews", {
			rating: e.number(n.rating, 1),
			n: e.number(n.reviews)
		}) : null])],
		[
			L(Z(t, `advice.${n.advice}`)),
			...a.map((e) => `• ${Z(t, e)}`),
			...o ? [`• ${Z(t, "card")}`] : []
		],
		n.warnings.length ? [L(Z(t, "warnings")), ...n.warnings.map((n) => `⚠️ ${h4(e, t, n)}`)] : n.score === null ? [] : [Z(t, "none")],
		i,
		[`🔗 ${Z(t, "address", { site: m4(e, n.site) })}`, n.score !== null && n.checked_at ? `<i>${Z(t, "evidence", { when: e.day(n.checked_at) })}</i>` : ""].filter(Boolean)
	]), [[{
		text: Z(t, "button.shop"),
		callback_data: `s:${n.id}`
	}, {
		text: e.t("button.reviews"),
		url: P.reviews(n.id)
	}], f4(e)]);
}
var _4 = {
	passed: "✅",
	failed: "⚠️",
	unknown: "❔"
};
function e3(e, t, n, r, i, a) {
	let o = r?.checks.some((e) => e.id === "phishing_lists" && e.result === "failed"), s = r?.checked_at ? r.checks : [];
	return p4(B(e, [
		[i, `🔗 ${m4(e, n)}`],
		[L(Z(t, o ? "advice.no" : "advice.unknown")), Z(t, "new")],
		s.length ? [
			L(Z(t, "site")),
			...s.map((n) => `${_4[n.result]} ${h4(e, t, n)}`),
			...o ? [] : [Z(t, "site.clean")]
		] : [],
		a
	]), [f4(e)]);
}
function t3(e, t, n, r, i = {}) {
	let a = new M(e), o = L(Z(e, i.title ?? "title")), s = i.over ? [Z(e, "over")] : r === "full" ? [Z(e, "many", { n: 10 })] : r === "waiting" ? [Z(e, "research")] : [];
	switch (n.kind) {
		case "shop": return g4(a, e, n.shop, o, s);
		case "new": return e3(a, e, t.host, n.asked, o, r === "waiting" && !n.asked?.checked_at ? [Z(e, "site.soon"), ...s] : s);
		case "left": return p4(B(a, [
			[o, `🏪 ${L(z(a, n.left.name))}`],
			[L(Z(e, "advice.no")), Z(e, i.friend ? "left.friend" : "left")],
			[`⚠️ ${h4(a, e, n.left)}`]
		]), [f4(a)]);
		case "market": return p4(B(a, [
			[o],
			[Z(e, "market")],
			[Z(e, "market.pay")]
		]), [f4(a)]);
		default: return p4(B(a, [[o], [Z(e, n.kind)]]), [f4(a)]);
	}
}
var n3 = (e, t) => p4(B(new M(e), [[L(Z(e, "title"))], [Z(e, t)]]), [f4(new M(e))]), r3 = 6e4, i3 = 1440 * r3, a3 = 30 * i3;
async function o3(e, t, n, r, i, a, o) {
	if (!i) return n3(n, "bad");
	if (!r) return n3(n, "nodata");
	let s = u4(r, i), c = "no";
	if (d4(s)) {
		let n = s.kind === "new" && s.asked?.checked_at, r = s.kind === "shop" ? s.shop.site : i.host;
		_2.test(r) && (c = await e.ask({
			host: r,
			chat: t,
			at: o,
			state: n ? "checked" : "new"
		}, 10) ? "waiting" : "full");
	}
	return t3(n, i, s, c, { friend: a });
}
var s3 = (e, t) => [...new Set(e.filter((e) => e.state === "new" && t - e.at < i3).map((e) => e.host))].slice(0, 10), c3 = (e, t, n) => e.length > 0 && n - t >= (e.some((e) => e.state !== "checked" && n - e.at < i3) ? 3 : 30) * r3;
async function l3(t, n, r, i, a) {
	for (let o of n) {
		let n = i.get(o.chat);
		if (!n) continue;
		let s = {
			host: o.host,
			path: ""
		}, c = u4(r, s);
		if (n.to.resting?.()) continue;
		let l = (e, t = !1) => Y(n.to, t3(n.settings, s, c, e, {
			title: "result",
			friend: n.friend,
			over: t
		}));
		try {
			d4(c) ? a - o.at >= a3 ? (await t.forgetAsk(o), await l("no", !0)) : o.state !== "checked" && (c.kind === "new" && c.asked?.checked_at ? (await t.moveAsk(o, "checked"), await l("waiting")) : r.asked.some((e) => l4(e.host) === l4(o.host)) && await t.moveAsk(o, c.kind === "new" ? "listed" : "checked")) : (await t.forgetAsk(o), await l("no"));
		} catch (n) {
			n instanceof e && n.code === 403 ? await t.forgetAsk(o) : gg(n) && await t.keepAsk(o), console.error(n instanceof Error ? n.message : "error");
		}
	}
}
// telegram/examples.ts
var u3 = {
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
function d3(e = /* @__PURE__ */ new Date()) {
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
		supplier: u3,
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
var f3 = (e) => ({
	minor: e,
	currency: "USD"
}), p3 = {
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
			before: f3(13900),
			after: f3(10900)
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
		supplier: u3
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
		supplier: u3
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
			...u3,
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
}, m3 = /* @__PURE__ */ new Set([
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
function h3(e, t = /* @__PURE__ */ new Date()) {
	let n = d3(t), r = p3[e]?.(n);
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
		card: m3.has(e) ? null : {
			...n,
			...r?.card
		}
	};
}
var g3 = (e = /* @__PURE__ */ new Date()) => [
	"price_drop",
	"new_supplier",
	"shipping_update",
	"sealed_case"
].map((t) => h3(t, e)), _3 = "('new', 'later', 'retry', 'unsure', 'sending')", e6 = 6e5, t6 = (e, t = "json") => `CASE WHEN json_valid(${t}) THEN json_extract(${t}, '$.${e}') END`, n6 = (e, t) => `${e}.status = 'sending', COALESCE(${t6("critical", `${t}.json`)}, 0) DESC, ${t}.at`, r6 = (e) => Array.isArray(e) ? e.filter((e) => [
	e?.id,
	e?.key,
	e?.at,
	e?.category
].every((e) => typeof e == "string")) : [], i6 = (e) => !e.tags?.includes("owner-only"), a6 = "status = ?, next_at = ?, message_id = COALESCE(?, message_id), alone = ?, sent_at = CASE WHEN ? THEN ? ELSE sent_at END, attempts = attempts + ?, note = ?", o6 = (e, t) => [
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
function s6(e, t) {
	var n, r;
	let i = new Map(e.map((e) => [e.key, e.value])), a = (e) => new Set(t.filter((t) => t.kind === e).map((e) => e.id)), o = i.get("settings");
	return {
		meta: i,
		settings: (n = o ? JSON.parse(o) : null, r = {
			...np,
			...n && typeof n == "object" ? n : {}
		}, {
			...r,
			categories: r.categories.filter(ne)
		}),
		marks: {
			followed: a("followed"),
			saved: a("saved"),
			muted: a("muted")
		}
	};
}
var c6 = class {
	db;
	constructor(e) {
		this.db = e;
	}
	async memory() {
		let [e, t] = await this.db.batch([this.db.prepare("SELECT key, value FROM meta"), this.db.prepare("SELECT kind, id FROM marks")]);
		return s6(e.results, t.results);
	}
	put = (e, t) => this.db.prepare("INSERT INTO meta VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").bind(e, t).run();
	drop = (e) => this.db.prepare("DELETE FROM meta WHERE key = ?").bind(e).run();
	swap = async (e, t, n) => (await this.db.prepare("INSERT INTO meta VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value WHERE meta.value IS ?").bind(e, n, t ?? null).run()).meta.changes > 0;
	pick = async (e) => (await this.db.prepare("DELETE FROM meta WHERE key = ?").bind(e).run()).meta.changes > 0;
	async toggle(e, t, n) {
		return !(await this.db.prepare("DELETE FROM marks WHERE kind = ? AND id = ?").bind(e, t).run()).meta.changes && (await this.db.prepare("INSERT OR IGNORE INTO marks VALUES (?, ?, ?)").bind(e, t, n).run(), !0);
	}
	async add(e, t) {
		let n = r6(e);
		if (!n.length) return;
		let { results: r } = await this.db.prepare("SELECT value AS id FROM json_each(?) WHERE NOT EXISTS (SELECT 1 FROM events WHERE id = value)").bind(JSON.stringify(n.map((e) => e.id))).all(), i = new Set(r.map((e) => e.id)), a = n.filter((e) => i.has(e.id)).map((e) => ({
			id: e.id,
			key: e.key,
			at: e.at,
			category: e.category,
			json: JSON.stringify(e)
		})), o = new Set(n.filter(i6).map((e) => e.id));
		for (let e = 0; e < a.length; e += 100) {
			let n = a.slice(e, e + 100);
			await this.db.batch([this.db.prepare("INSERT OR IGNORE INTO events (id, key, at, category, json, status)\n            SELECT value->>'id', value->>'key', value->>'at', value->>'category', value->>'json', CASE WHEN value->>'at' < ? THEN 'old' ELSE 'new' END FROM json_each(?)").bind(t, JSON.stringify(n)), this.db.prepare("INSERT OR IGNORE INTO inbox (chat, id, status)\n            SELECT f.chat, e.id, 'new' FROM json_each(?) AS n JOIN events AS e ON e.id = n.value JOIN friends AS f WHERE e.status <> 'old' AND e.at >= f.since AND f.blocked = 0").bind(JSON.stringify(n.map((e) => e.id).filter((e) => o.has(e))))]);
		}
	}
	async take(e, t) {
		let { results: n } = await this.db.prepare(`UPDATE events SET status = 'sending', next_at = ?, note = status, attempts = attempts + (status = 'sending') WHERE id IN (SELECT id FROM events WHERE status IN ${_3} AND next_at <= ? ORDER BY ${n6("events", "events")} LIMIT ?) RETURNING id, key, json, note AS status, attempts`).bind(e + e6, e, t).all();
		return n;
	}
	async superseded(e) {
		return await this.db.prepare(`SELECT 1 FROM events WHERE key = ? AND at > ? AND (${t6("card.active")} = 0 OR ${t6("card.purchase.state")} NOT IN ('in_stock', 'preorder')) LIMIT 1`).bind(e.key, e.at).first() !== null;
	}
	overtaken = async (e) => await this.db.prepare("SELECT 1 FROM events WHERE key = ? AND at > ? AND status IN ('sent', 'edited') LIMIT 1").bind(e.key, e.at).first() !== null;
	async follow(e, t) {
		let n = e.filter((e) => e.card && !e.tags?.includes("push"));
		if (!n.length) return;
		let { results: r } = await this.db.prepare("SELECT DISTINCT e.key FROM events AS e WHERE e.key IN (SELECT value FROM json_each(?)) AND ((e.message_id IS NOT NULL AND e.alone = 1)\n        OR EXISTS (SELECT 1 FROM inbox AS i WHERE i.id = e.id AND i.message_id IS NOT NULL AND i.alone = 1))").bind(JSON.stringify([...new Set(n.map((e) => e.key))])).all(), i = new Set(r.map((e) => e.key));
		await this.add(n.filter((e) => i.has(e.key)), t);
	}
	async cancelOldRadar(e) {
		let t = e.filter((e) => e.card && !e.card.active).map(({ key: e, at: t }) => ({
			key: e,
			at: t
		}));
		t.length && await this.db.prepare("UPDATE events SET status = 'skipped', note = 'superseded'\n      WHERE status IN ('new', 'later', 'retry', 'unsure') AND json_valid(json) AND EXISTS (\n        SELECT 1 FROM json_each(CASE WHEN json_valid(events.json) THEN events.json ELSE '{}' END, '$.tags') WHERE value = 'radar-only'\n      ) AND EXISTS (\n        SELECT 1 FROM json_each(?) WHERE value->>'key' = events.key AND value->>'at' > events.at\n      )").bind(JSON.stringify(t)).run();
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
		return await this.db.prepare(`SELECT 1 AS yes FROM events WHERE status IN ${_3} AND next_at <= ? LIMIT 1`).bind(e).first() !== null;
	}
	async settle(e, t) {
		e.length && await this.db.batch(e.map((e) => this.update(e, t)));
	}
	update = (e, t) => this.db.prepare(`UPDATE events SET ${a6} WHERE id = ?`).bind(...o6(e, t));
	earlier = (e) => this.db.prepare("SELECT id, message_id, alone, json FROM events WHERE key = ? AND message_id IS NOT NULL ORDER BY sent_at DESC LIMIT 1").bind(e).first();
	async since(e) {
		let { results: t } = await this.db.prepare("SELECT json FROM events WHERE at >= ? ORDER BY at DESC LIMIT 200").bind(e).all();
		return t.flatMap((e) => {
			try {
				let t = JSON.parse(e.json);
				return t.card && !c(t.card) ? [] : [t];
			} catch {
				return [];
			}
		});
	}
	async takeMail(e, t) {
		return (await this.db.prepare("INSERT OR IGNORE INTO mails VALUES (?, ?)").bind(e, t).run()).meta.changes > 0;
	}
	returnMail = (e) => this.db.prepare("DELETE FROM mails WHERE id = ?").bind(e).run();
	lastMail = async () => (await this.db.prepare("SELECT MAX(at) AS at FROM mails").first())?.at ?? null;
	async delivery(e) {
		let t = await this.db.prepare(`SELECT SUM(status = 'sent' AND sent_at > ?1) AS sent, SUM(status IN ${_3}) AS waiting, SUM(status = 'dead' AND at > ?2) AS failed FROM events`).bind(e - 864e5, (/* @__PURE__ */ new Date(e - 864e5)).toISOString()).first();
		return {
			sent: t?.sent ?? 0,
			waiting: t?.waiting ?? 0,
			failed: t?.failed ?? 0
		};
	}
	async backlog(e) {
		let [t, n] = await this.db.batch([this.db.prepare("SELECT SUM(CASE WHEN status = 'skipped' AND note = 'category' AND json_valid(events.json) THEN EXISTS (SELECT 1 FROM json_each(events.json, '$.tags') WHERE value = 'push') ELSE 0 END) AS skipped,\n        SUM(status = 'perhaps') AS perhaps FROM events WHERE at > ?").bind((/* @__PURE__ */ new Date(e - 864e5)).toISOString()), this.db.prepare(`SELECT MIN(CASE WHEN status = 'later' THEN next_at WHEN status = 'sending' AND note = 'later' THEN next_at - ${e6} ELSE (julianday(at) - 2440587.5) * 86400000 END) AS since
        FROM events WHERE status IN ${_3} AND NOT (status = 'later' AND next_at > ?)`).bind(e)]), { skipped: r, perhaps: i } = t.results[0], { since: a } = n.results[0];
		return {
			skipped_push: r ?? 0,
			unconfirmed: i ?? 0,
			oldest_waiting_minutes: a === null ? null : Math.max(0, Math.floor((e - a) / 6e4))
		};
	}
	async ask({ host: e, chat: t, at: n, state: r }, i) {
		let [, a] = await this.db.batch([this.db.prepare("INSERT OR IGNORE INTO asks SELECT ?1, ?2, ?3, ?4 WHERE (SELECT COUNT(*) FROM asks WHERE chat = ?2) < ?5").bind(e, t, n, r, i), this.db.prepare("SELECT 1 FROM asks WHERE host = ? AND chat = ?").bind(e, t)]);
		return a.results.length > 0;
	}
	asks = async () => (await this.db.prepare("SELECT host, chat, at, state FROM asks ORDER BY at").all()).results;
	moveAsk = ({ host: e, chat: t }, n) => this.db.prepare("UPDATE asks SET state = ? WHERE host = ? AND chat = ?").bind(n, e, t).run();
	keepAsk = ({ host: e, chat: t, at: n, state: r }) => this.db.prepare("INSERT INTO asks VALUES (?, ?, ?, ?) ON CONFLICT (host, chat) DO UPDATE SET state = excluded.state").bind(e, t, n, r).run();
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
				store: new l6(this.db, e),
				memory: s6(o(t.results), o(n.results))
			};
		});
	}
	friend = async (e) => (await this.friends()).find((t) => t.chat === e) ?? null;
	async waiting(e) {
		return new Set((await this.db.prepare(`SELECT DISTINCT chat FROM inbox WHERE status IN ${_3} AND next_at <= ?`).bind(e).all()).results.map((e) => e.chat));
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
	block = (e) => this.db.batch([this.db.prepare("UPDATE friends SET blocked = 1 WHERE chat = ?").bind(e), this.db.prepare(`UPDATE inbox SET status = 'skipped', note = 'blocked' WHERE chat = ? AND status IN ${_3}`).bind(e)]);
	unblock = (e) => this.db.prepare("UPDATE friends SET blocked = 0 WHERE chat = ?").bind(e).run();
}, l6 = class extends c6 {
	chat;
	constructor(e, t) {
		super(e), this.chat = t;
	}
	async memory() {
		let [e, t] = await this.db.batch([this.db.prepare("SELECT key, value FROM friend_meta WHERE chat = ?").bind(this.chat), this.db.prepare("SELECT kind, id FROM friend_marks WHERE chat = ?").bind(this.chat)]);
		return s6(e.results, t.results);
	}
	put = (e, t) => this.db.prepare("INSERT INTO friend_meta VALUES (?, ?, ?) ON CONFLICT (chat, key) DO UPDATE SET value = excluded.value").bind(this.chat, e, t).run();
	drop = (e) => this.db.prepare("DELETE FROM friend_meta WHERE chat = ? AND key = ?").bind(this.chat, e).run();
	swap = async (e, t, n) => (await this.db.prepare("INSERT INTO friend_meta VALUES (?, ?, ?) ON CONFLICT (chat, key) DO UPDATE SET value = excluded.value WHERE friend_meta.value IS ?").bind(this.chat, e, n, t ?? null).run()).meta.changes > 0;
	overtaken = async (e) => await this.db.prepare("SELECT 1 FROM events AS e JOIN inbox AS i ON i.id = e.id AND i.chat = ? WHERE e.key = ? AND e.at > ? AND i.status IN ('sent', 'edited') LIMIT 1").bind(this.chat, e.key, e.at).first() !== null;
	async toggle(e, t, n) {
		return !(await this.db.prepare("DELETE FROM friend_marks WHERE chat = ? AND kind = ? AND id = ?").bind(this.chat, e, t).run()).meta.changes && (await this.db.prepare("INSERT OR IGNORE INTO friend_marks VALUES (?, ?, ?, ?)").bind(this.chat, e, t, n).run(), !0);
	}
	async take(e, t) {
		let { results: n } = await this.db.prepare(`UPDATE inbox SET status = 'sending', next_at = ?1, note = status, attempts = attempts + (status = 'sending') WHERE chat = ?2 AND id IN (
          SELECT i.id FROM inbox AS i JOIN events AS e ON e.id = i.id WHERE i.chat = ?2 AND i.status IN ${_3} AND i.next_at <= ?3 ORDER BY ${n6("i", "e")} LIMIT ?4)
        RETURNING id, (SELECT key FROM events WHERE events.id = inbox.id) AS key, (SELECT json FROM events WHERE events.id = inbox.id) AS json, note AS status, attempts`).bind(e + e6, this.chat, e, t).all();
		return n;
	}
	since = async (e) => (await super.since(e)).filter(i6);
	async due(e) {
		return await this.db.prepare(`SELECT 1 AS yes FROM inbox WHERE chat = ? AND status IN ${_3} AND next_at <= ? LIMIT 1`).bind(this.chat, e).first() !== null;
	}
	update = (e, t) => this.db.prepare(`UPDATE inbox SET ${a6} WHERE id = ? AND chat = ?`).bind(...o6(e, t), this.chat);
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
		let t = await this.db.prepare(`SELECT SUM(i.status = 'sent' AND i.sent_at > ?1) AS sent, SUM(i.status IN ${_3}) AS waiting, SUM(i.status = 'dead' AND e.at > ?2) AS failed FROM inbox AS i JOIN events AS e ON e.id = i.id WHERE i.chat = ?3`).bind(e - 864e5, (/* @__PURE__ */ new Date(e - 864e5)).toISOString(), this.chat).first();
		return {
			sent: t?.sent ?? 0,
			waiting: t?.waiting ?? 0,
			failed: t?.failed ?? 0
		};
	}
}, u6 = 6e4, d6 = 30 * u6, f6 = 10 * u6, p6 = (e, t) => e === "no key" ? t ? "אין לבוט מפתח של GitHub, ולכן אי אפשר להפעיל מכאן מחדש." : "The bot has no key for GitHub, so it cannot be started again from here." : e >= 200 && e < 300 ? t ? "ביקשתי מ-GitHub להפעיל מחדש." : "I asked GitHub to start it again." : e === 401 || e === 403 ? t ? `GitHub דחה את הבקשה להפעיל מחדש (${e}). ייתכן שהמפתח פג, ואז צריך מפתח חדש ב-Cloudflare בשם GITHUB_TOKEN.` : `GitHub refused to start it again (${e}). The key may have ended, and then a new one is needed in Cloudflare as GITHUB_TOKEN.` : t ? `לא הצלחתי להפעיל מחדש (${e ? `GitHub ענה ${e}` : "GitHub לא ענה"}). אנסה שוב.` : `It could not be started again (${e ? `GitHub answered ${e}` : "GitHub did not answer"}). I will try again.`;
async function m6({ store: e }, t, n, r) {
	let i = {
		stopped: n.has("stopped_since"),
		news: []
	}, a = new Date(r).toISOString(), o = t?.worker?.last_ok_at, s = Number(n.get("unread_since") ?? 0);
	if (!o) {
		if (!s) await e.put("unread_since", String(r));
		else if (r - s > d6 && !n.has("unread_told")) {
			let e = new Date(s).toISOString();
			i.news.push({
				at: e,
				set: [["unread_told", e]],
				title: (t, n, r) => r ? `קובץ המצב של הניטור לא נקרא מאז ${n(e)}. לא ידוע אם הבדיקות ממשיכות.` : `The monitoring's status file could not be read since ${n(e)}. It is not known whether the checks go on.`
			});
		}
		return i;
	}
	n.has("unread_told") ? i.news.push({
		at: a,
		drop: ["unread_since", "unread_told"],
		title: (e, t, n) => n ? "קובץ המצב של הניטור נקרא שוב." : "The monitoring's status file can be read again."
	}) : s && await e.drop("unread_since");
	let c = [o, t.quick_ok_at].filter((e) => e).toSorted((e, t) => Date.parse(t) - Date.parse(e))[0], l = Date.parse(c) - r > f6;
	if (l !== n.has("ahead_since") && i.news.push(l ? {
		at: a,
		set: [["ahead_since", a]],
		title: (e, t, n) => n ? `השעון של הניטור מקדים: הבדיקה האחרונה רשומה ל-${t(c)}. עד שיתוקן, אי אפשר לדעת אם הניטור נעצר.` : `The monitoring's clock is ahead: its last check is dated ${t(c)}. Until that is right, a stop cannot be noticed.`
	} : {
		at: a,
		drop: ["ahead_since"],
		title: (e, t, n) => n ? "השעון של הניטור שוב נכון." : "The monitoring's clock is right again."
	}), l) return i;
	if (i.stopped = r - Date.parse(o) > (t.stopped_after_minutes ?? 90) * u6, i.stopped !== n.has("stopped_since")) return i.news.push(i.stopped ? {
		at: o,
		set: [["stopped_since", o]],
		title: (e, t, n) => (n ? `הניטור נעצר. הבדיקה המלאה האחרונה הסתיימה ב-${t(o)}. הצעות חדשות לא יגיעו עד שיחזור. ` : `The monitoring stopped. The last whole check ended at ${t(o)}. New offers will not arrive until it is back. `) + p6(e, n)
	} : {
		at: a,
		set: [["back_at", String(r)]],
		drop: ["stopped_since"],
		title: (e, t, n) => n ? "הניטור חזר לפעול. מה שהתפספס נבדק עכשיו." : "The monitoring is back. What was missed is being checked now."
	}), i;
	let u = t.quick_ok_at;
	if (i.stopped || !u) return i;
	let d = n.has("quick_since");
	return d && r - Date.parse(u) <= d6 ? i.news.push({
		at: a,
		drop: ["quick_since"],
		title: (e, t, n) => n ? "הבדיקות הקצרות חזרו לפעול." : "The short checks are back."
	}) : !d && r - Math.max(Date.parse(u), Number(n.get("back_at") ?? 0)) > d6 && i.news.push({
		at: u,
		set: [["quick_since", u]],
		title: (e, t, n) => (n ? `הבדיקות הקצרות נעצרו. האחרונה הסתיימה ב-${t(u)}. הבדיקות המלאות ממשיכות, אבל התראות על מלאי יגיעו מאוחר יותר. ` : `The short checks stopped. The last one ended at ${t(u)}. The whole checks go on, but stock alerts will come later. `) + p6(e, n)
	}), i;
}
var h6 = "notice_unsure";
async function g6(e, t, { news: n }, r, i) {
	if (e.resting?.()) return;
	let a = new M(t);
	for (let { title: o, at: s, set: c = [], drop: l = [] } of n) {
		for (let [t, n] of c) await e.store.put(t, n);
		for (let t of l) await e.store.drop(t);
		if (!t.categories.includes("health")) continue;
		let n = {
			en: o(r, (e) => a.moment(e), !1),
			he: o(r, (e) => a.moment(e), !0)
		}, u = [...c.map(([e]) => e), ...l].join();
		try {
			await Y(e, lu({
				id: "watch",
				key: "health:monitor",
				at: s,
				category: "health",
				priority: 1,
				title: n
			}, t)), i.has(h6) && await e.store.drop(h6);
		} catch (t) {
			if (!gg(t) && i.get(h6) === u) await e.store.drop(h6);
			else {
				for (let [t] of c) await (i.has(t) ? e.store.put(t, i.get(t)) : e.store.drop(t));
				for (let t of l) i.has(t) && await e.store.put(t, i.get(t));
				gg(t) || await e.store.put(h6, u);
			}
			throw t;
		}
	}
}
function _6(e, t, n) {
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
var eb = (e) => Array.from(new Uint8Array(e), (e) => e.toString(16).padStart(2, "0")).join(""), tb = (e) => new TextEncoder().encode(e), nb = async (e) => eb(await crypto.subtle.digest("SHA-256", tb(e)));
async function rb(e) {
	let t = await crypto.subtle.importKey("raw", tb(e), {
		name: "HMAC",
		hash: "SHA-256"
	}, !1, ["sign"]);
	return eb(await crypto.subtle.sign("HMAC", t, tb("tcg-ma webhook")));
}
var ib = {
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
async function ab(e) {
	let t = await Q(e, "cards");
	return t && {
		...t,
		cards: (t.cards ?? []).filter(c)
	};
}
async function $(e, t, n, r, i) {
	let [a, o, s, c] = await Promise.all([
		ab(e),
		i.health ? Q(e, "health") : null,
		i.news ? t.since((/* @__PURE__ */ new Date(r - 864e5)).toISOString()) : [],
		i.health ? t.delivery(r) : {
			sent: 0,
			waiting: 0,
			failed: 0
		}
	]);
	return {
		data: a ?? ib,
		found: a !== null,
		health: o,
		recent: s,
		delivery: c,
		settings: n.settings,
		marks: n.marks,
		now: r,
		friend: t instanceof l6,
		plan: t instanceof l6 ? null : oa(n.meta),
		radar: n.meta.has(A)
	};
}
var ob = /* @__PURE__ */ new Set(["restocks", "daily"]), sb = /* @__PURE__ */ new Set(["status", "daily"]), cb = /* @__PURE__ */ new Set([
	"settings",
	"help",
	"status",
	"start",
	"menu"
]), lb = "https://t.me/tcg_ma_bot", ub = 864e5;
async function db(e, t, n) {
	if ((await e.friends()).length >= 10) return {
		text: G(t, "invite.full", { n: 10 }),
		photo: null,
		buttons: []
	};
	let r = eb(crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(16)).buffer);
	return await e.invite(await nb(r), n + ub, n), om(t, `${lb}?start=join_${r}`);
}
var fb = ({ from: e }) => [e?.first_name, e?.last_name].filter(Boolean).join(" ").replace(/[\p{C}\s]+/gu, " ").trim().slice(0, 40) || "Telegram", pb = 5;
async function mb(e, t, n, r) {
	let { settings: i, meta: a } = t;
	if (!a.entries().some(([e, t]) => e.startsWith("invite:") && Number(t) > r)) return !1;
	let { id: o } = n.chat;
	if (a.has(`asked:${o}`)) return a.get(`asked:${o}`) !== "";
	let s = fb(n);
	if (!await e.store.knock(o, s, pb)) return !1;
	let c = new M(i).keep(j(s)) + (n.from?.username ? ` (@${j(n.from.username)})` : "");
	return await Y({
		...e,
		chat: Number(a.get("owner"))
	}, {
		text: G(i, "knock.asks", { name: c }),
		photo: null,
		buttons: [[{
			text: G(i, "knock.yes"),
			callback_data: `fr:yes:${o}`,
			style: "primary"
		}, {
			text: G(i, "knock.no"),
			callback_data: `fr:no:${o}`
		}]]
	}), !0;
}
async function hb(e, t, { chat: n, store: r, memory: i }, a) {
	let o = {
		...t,
		chat: n,
		store: r
	};
	await Y(o, {
		text: G(i.settings, "welcome"),
		photo: null,
		buttons: []
	});
	let s = await $(e, r, i, a, {
		news: !0,
		health: !0
	});
	if (await Y(o, rm(s)), !s.found) return;
	await Y(o, uh(s, a - 864e5));
	let c = h_(i.settings, void 0, a);
	c && await r.put("round", `${c} ${a}`);
}
async function gb(e, t, n, r, i) {
	let { store: a } = e;
	if ((await a.friends()).length >= 10 || !await a.takeInvite(await nb(r), i)) return !1;
	let o = fb(n);
	await a.admit(n.chat.id, o, i);
	let { settings: s, meta: c } = t;
	return await Y({
		...e,
		chat: Number(c.get("owner"))
	}, {
		text: G(s, "friends.joined", { name: new M(s).keep(j(o)) }),
		photo: null,
		buttons: []
	}).catch(() => null), !0;
}
async function _b(t, n, r, i, a, o = !1) {
	if (!i.length) return;
	let s = await r.waiting(a), c, l = !1;
	for (let { chat: u, store: d, memory: f, blocked: p } of i) {
		if (p) continue;
		let { settings: i, marks: m, meta: h } = f, g = l || !o ? null : h_(i, h.get("round"), a), _ = !l && !g && o && f_(i, h.get("digest_day"), a);
		(g || _) && (l = !0);
		let v = !1, y = hg({
			chat: u,
			store: d,
			call: (t, r) => n(t, r).catch((t) => {
				throw v ||= t instanceof e && t.code === 403, t;
			})
		}, h, a);
		try {
			if (s.has(u) || g || _) {
				c ??= $(t, r, f, a, {
					news: o,
					health: o
				});
				let e = await c, n = {
					...e,
					recent: e.recent.filter(i6),
					settings: i,
					marks: m,
					friend: !0,
					plan: null,
					radar: h.has(A)
				};
				s.has(u) && await s_(y, n, Number(h.get(A)), h), _ && await p_(y, n, h.get("digest_day")), g && n.data.generated_at && await g_(y, n, g, h.get("round"));
			}
			o && await uy(y, f, a, (e) => Q(t, e));
		} catch (e) {
			console.error(e instanceof Error ? e.message : "error");
		}
		v && await r.block(u);
	}
}
function e8(e) {
	let t = e.map((e) => Number(e.meta.get(A))).filter(Number.isFinite);
	return t.length ? Math.min(...t) : NaN;
}
var t8 = async (e) => e.ORDERS ? nv(e.ORDERS).catch((e) => (console.error(e instanceof Error ? e.message : "error"), null)) : null;
async function n8(e, t, n, r, i, a) {
	let o = await $(e, t, n, a, {
		news: ob.has(r),
		health: sb.has(r)
	});
	return !o.found && !cb.has(r) ? {
		text: G(n.settings, "nodata"),
		photo: null,
		buttons: [[{
			text: new M(n.settings).t("button.menu"),
			callback_data: "m"
		}]]
	} : og(o, r, i);
}
async function r8(e, t, n, r) {
	let { store: i } = t;
	if (n.chat.type !== "private") return;
	let a = n.chat.id, o = await i.memory(), s = String(a) === o.meta.get("owner"), [, c = "", l = ""] = /^\/([a-z]+)(?:@\w+)?(?:\s+([\w-]+))?/i.exec(n.text ?? "") ?? [], u = (e) => Y({
		...t,
		chat: a
	}, e), d = (e) => ({
		text: G(o.settings, e),
		photo: null,
		buttons: []
	});
	if (!s) {
		let s = JSON.parse(o.meta.get("pair") ?? "null");
		if (c === "start" && l.startsWith("pair_") && s && r < s.until && await nb(l.slice(5)) === s.hash) {
			await i.put("owner", String(a)), await i.drop("pair"), await u(d("paired")), await u(await n8(e, i, o, "menu", 0, r));
			return;
		}
		let f = await i.friend(a);
		if (!f && c === "start" && l.startsWith("join_")) {
			if (!await gb(t, o, n, l.slice(5), r)) return void await u(d(await mb(t, o, n, r) ? "knock.sent" : "invite.bad"));
			f = await i.friend(a);
		}
		if (!f) {
			let e = await mb(t, o, n, r);
			(e || c === "start") && await u(d(e ? "knock.sent" : "private"));
			return;
		}
		if (f.blocked && await i.unblock(a), {store: i, memory: o} = f, c === "start" && l.startsWith("join_")) return void await hb(e, t, f, r);
		if (im.has(c.toLowerCase())) return void await u(d("unknown"));
	}
	if (c === "start" && l.startsWith("join_")) return void await u(d("invite.own"));
	if (c === "start" && l.startsWith("pair_")) return void await u(d("paired"));
	if (c === "start" && l.startsWith("set_")) {
		let e = up(l.slice(4));
		await u(e ? ig(e) : d("set.bad"));
		return;
	}
	if (c === "start" && l.startsWith("test_")) {
		let t = l.slice(5), n = await $(e, i, o, r, {});
		if (t === "daily") return void await u(fh({
			...n,
			recent: g3(new Date(r)),
			health: null
		}, !0));
		await u(lu(h3(ne(t) ? t : C[0], new Date(r)), o.settings, {
			rates: n.data.rates,
			example: !0
		}));
		return;
	}
	let f = c.toLowerCase(), p = await ec(i, o.meta, n.text ?? "", o.settings.language);
	if (p) return void await u(p);
	if (fv(f)) return void await u(await sy(f, o.settings, r, (t) => Q(e, t)));
	if (f === "reminders") return void await u(await ly(i, o, l.toLowerCase(), r));
	if (f === "ack") {
		let e = n.reply_to_message?.message_id, t = e && await i.acknowledge(e), r = o.settings.language === "he";
		await u({
			text: t ? r ? "התזכורת בוטלה" : "Reminder dismissed" : r ? "השיבו להתראה עם תזכורת פעילה באמצעות /ack" : "Reply to a pending stock alert with /ack",
			photo: null,
			buttons: []
		});
		return;
	}
	if (f === "radar" && l.toLowerCase() === "off" && await i.drop(cy), f === "radar" || c === "start" && l === "radar") {
		await u(await go(i, o.meta.has(A), l.toLowerCase(), r, o.settings.language, o.settings.categories.includes("one_piece")));
		return;
	}
	if (f === "plan") {
		let t = await i1(i, o.meta, n.text ?? "", n.message_id, r);
		await u(t1(await $(e, i, t === "plan.saved" ? await i.memory() : o, r, {}), t));
		return;
	}
	if (f === "orders") return void await u(lv(o.settings, await t8(e), o.meta, r));
	if (f === "invite") return void await u(await db(i, o.settings, r));
	if (f === "friends") return void await u(sm(o.settings, await i.friends()));
	if (f === "mail") {
		/^[0-9a-f]{64}$/i.test(l) && await i.put("mail_key", l.toLowerCase()), await u(cm(o.settings, {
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
		if (!t && !m.length) return void await u(n3(o.settings, "ask"));
		await u(await o3(i, a, o.settings, await Q(e, "shops"), n4(t, m, !0).found, !s, r));
	} else if (c) await u(await n8(e, i, o, c.toLowerCase(), 0, r) ?? d("unknown"));
	else {
		let t = n4(h, m);
		if ((t.alone || t.found && !dd(h, {
			products: [],
			shops: []
		}).about) && t.found) return void await u(await o3(i, a, o.settings, await Q(e, "shops"), t.found, !s, r));
		let n = [h, ...m].join("\n").trim();
		await u(n ? ag(await $(e, i, o, r, {}), n, t.found?.host) : d("post.empty"));
	}
}
var i8 = {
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
async function a8(e, t, n, r) {
	let { store: i } = t, { call: a } = t, o = await i.memory(), { message: s } = n, c = (e) => a("answerCallbackQuery", {
		callback_query_id: n.id,
		...e && { text: e }
	}).catch(() => null), l = s?.chat.type === "private" && String(s.chat.id) === o.meta.get("owner"), u = s?.chat.type === "private" && !l ? await i.friend(s.chat.id) : null;
	if (!s || !(l || u)) return void await c(G(o.settings, "private"));
	u && ({store: i, memory: o} = u);
	let d = {
		...t,
		chat: s.chat.id
	}, [f = "", p = "", m, h] = (n.data ?? "").split(":"), g = (e) => Promise.all([c(), e && (s.photo ? Y(d, e, s.message_id) : _g(d, s.message_id, e))]), _ = () => $(e, i, o, r, {});
	if (f === "ack" && n.from.id === s.chat.id) {
		let e = await i.acknowledge(s.message_id), t = o.settings.language === "he";
		await c(e ? t ? "התזכורת בוטלה" : "Reminder dismissed" : t ? "אין תזכורת פעילה" : "No pending reminder");
		return;
	}
	if (f === "fr") {
		if (!l) return void await c();
		if (p === "new") return void await Promise.all([c(), Y(d, await db(i, o.settings, r))]);
		if (p === "yes" || p === "no") {
			let n = Number(m), { settings: a } = o, l = async (e, t = "") => Promise.all([c(), _g(d, s.message_id, {
				text: G(a, e, {
					name: new M(a).keep(j(t)),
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
			f && await hb(e, t, f, r);
			return;
		}
		p === "del" && await i.dismiss(Number(m));
		let n = sm(o.settings, await i.friends(), p === "ask" ? Number(m) : void 0);
		await (p === "del" ? Promise.all([c(G(o.settings, "friends.removed")), _g(d, s.message_id, n)]) : g(n));
		return;
	}
	if (/^p[lbnd]$/.test(f)) {
		if (!l) return void await c();
		if (f === "pl") {
			await a1(i, o.meta, p, m), await g(t1(await $(e, i, await i.memory(), r, {}), null, p === "ask"));
			return;
		}
		let t = l1([
			p,
			m,
			h
		]);
		if (!t) return void await c();
		let { rows: n, toast: u } = await u1(i, o.meta, new M(o.settings), f, t, s.message_id, s.reply_markup?.inline_keyboard ?? [], r);
		await Promise.all([c(u ?? void 0), a("editMessageReplyMarkup", {
			chat_id: s.chat.id,
			message_id: s.message_id,
			reply_markup: { inline_keyboard: n }
		})]);
		return;
	}
	if (f === "or") {
		if (!l) return void await c();
		let t = await t8(e);
		if (!p) return void await g(lv(o.settings, t, o.meta, r));
		let u = t && await uv(i, o.meta, new M(o.settings), t, p, m ?? "");
		if (!u) return void await c(new M(o.settings).t("orders.unread"));
		if (h === "p") return void await Promise.all([c(u.toast), _g(d, s.message_id, lv(o.settings, t, (await i.memory()).meta, r))]);
		let f = (s.reply_markup?.inline_keyboard ?? []).map((e) => e.map((e) => e.callback_data === n.data ? u.button : e));
		await Promise.all([c(u.toast), a("editMessageReplyMarkup", {
			chat_id: s.chat.id,
			message_id: s.message_id,
			reply_markup: { inline_keyboard: f }
		})]);
		return;
	}
	let v = i8[f];
	if (v) {
		let e = p;
		if (f === "sv" && (e = o.marks.saved.values().find((e) => I(e) === p) ?? (await _()).data.cards.find((e) => I(e.id) === p)?.id), !e) return void await c(G(o.settings, "gone"));
		let t = await i.toggle(v.kind, e, r), l = new M(o.settings).t(t ? v.on : v.off), u = (s.reply_markup?.inline_keyboard ?? []).map((e) => e.map((e) => e.callback_data === n.data ? {
			...e,
			text: l
		} : e));
		await Promise.all([c(G(o.settings, v.said[+!t])), a("editMessageReplyMarkup", {
			chat_id: s.chat.id,
			message_id: s.message_id,
			reply_markup: { inline_keyboard: u }
		})]);
		return;
	}
	let y = async (e) => (await i.put("settings", JSON.stringify(e)), {
		...o8(o, r),
		settings: e,
		friend: u !== null
	});
	switch (f) {
		case "m":
			await g(rm(await _()));
			return;
		case "l":
			await g(await n8(e, i, o, p, Number(m) || 0, r));
			return;
		case "c":
			await g(eh(await _(), p, m, h));
			return;
		case "p":
			await g(th(await _(), p));
			return;
		case "s":
			await g(ih(await _(), p, m, h));
			return;
		case "ck":
			await Promise.all([c(), Y(d, await o3(i, d.chat, o.settings, await Q(e, "shops"), n4(p, [], !0).found, !l, r))]);
			return;
		case "sc":
			await g(rg(o8(o, r)));
			return;
		case "st": {
			let e = eg(o.settings, p, m);
			await (e ? y(e).then((e) => g(p === "category" ? rg(e) : ng(e))) : c());
			return;
		}
		case "ap": {
			let e = up(p);
			if (!e) return void await c(G(o.settings, "set.bad"));
			let t = await y(e);
			await Promise.all([c(G(e, "set.applied")), _g(d, s.message_id, ng(t))]);
			return;
		}
		default: await c();
	}
}
var o8 = (e, t) => ({
	data: ib,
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
}), s8 = (e, t) => t.map((t) => ({
	command: t,
	description: G({ language: e }, t)
}));
async function c8(e, t, n, r, i) {
	let a = s8("he", nm), o = r.get("owner"), s = await nb([
		n,
		await nb(t),
		JSON.stringify(a),
		o,
		P.app(np, "cases")
	].join());
	if (r.get("registered") !== s) {
		if (await e("setMyCommands", { commands: s8("he", am) }), await e("setMyCommands", {
			commands: s8("en", am),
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
				commands: s8("en", nm),
				language_code: "en",
				scope: t
			});
		}
		await e("setWebhook", {
			url: n,
			secret_token: await rb(t),
			allowed_updates: ["message", "callback_query"],
			max_connections: 5
		}), await e("setChatMenuButton", { menu_button: {
			type: "web_app",
			text: "TCG MA",
			web_app: { url: P.app(np, "cases") }
		} }), await i.put("registered", s);
	}
}
var l8 = 1e6, u8 = 3e5;
async function d8(e, t, n) {
	let r = {
		name: "HMAC",
		hash: "SHA-256"
	}, i = await crypto.subtle.importKey("raw", tb(e), r, !1, ["sign"]), a = await crypto.subtle.importKey("raw", await crypto.subtle.sign("HMAC", i, tb("tcg-ma event")), r, !1, ["verify"]);
	return /^[0-9a-f]{64}$/.test(n) ? crypto.subtle.verify("HMAC", a, Uint8Array.from(n.match(/../g), (e) => parseInt(e, 16)), tb(t)) : !1;
}
async function f8(e, t, n, r, i) {
	if (Number(r.headers.get("content-length") ?? 0) > l8) return 413;
	let a = await r.text();
	if (!await d8(n, a, r.headers.get("x-signature") ?? "")) return 403;
	let { sent_at: o, ...s } = JSON.parse(a);
	if (!(Math.abs(i - Date.parse(o)) < u8)) return 403;
	let [c, l] = [r6(s.events), r6(s.radar)], { store: u } = t, d = await u.memory(), f = Number(d.meta.get("owner")), p = d.meta.get("from");
	if (!f || !p) return 503;
	let m = p > __(i) ? p : __(i);
	await u.add(c, m);
	let h = await u.friends(), g = e8([d, ...h.map((e) => e.memory)]);
	return Number.isFinite(g) && l.length && (await u.cancelOldRadar(l), await u.add(es(l, g, i), __(i))), await u.follow(l, m), await u.due(i) && await s_(hg(_6({
		...t,
		chat: f
	}, d.meta, i), d.meta, i), await $(e, u, d, i, {}), Number(d.meta.get(A)), d.meta), await _b(e, t.call, u, h, i), 200;
}
var p8 = 18e5, m8 = 18e4;
async function h8(e, t, n, r, i, a, o = []) {
	let s = s3(o, a), [c, l, u, d] = i ? [
		"monitor.yml",
		"started_at",
		p8,
		{ inputs: { planned: "true" } }
	] : [
		"quick.yml",
		"quick_at",
		m8,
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
	return m !== String(g) && await t.store.put(p, String(g)), h?.ok ? (r.has("key_refused") && await t.store.drop("key_refused"), g) : (console.error(`GitHub did not start ${c}: ${g}`), i || ![401, 403].includes(g) || r.has("key_refused") || t.resting?.() || (await t.store.put("key_refused", String(a)), await t.call("sendMessage", {
		chat_id: t.chat,
		text: G(n, "key.refused")
	}).catch(async (e) => {
		throw gg(e) && await t.store.drop("key_refused"), e;
	})), g);
}
async function g8(e, t, n = "") {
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
async function _8(e, t, n, r) {
	let i = new c6(e.DB), a = await i.memory(), o = [];
	await c8(r, e.TELEGRAM_BOT_TOKEN, t, a.meta, i).catch((e) => o.push(e));
	let s = a.meta.get("from") ?? new Date(n).toISOString(), c = s > __(n) ? s : __(n);
	try {
		let t = await g8(e, a.meta.get("outbox_tag"));
		if (t) {
			let { events: e } = await t.json();
			await i.add(e, c), a.meta.has("from") || await i.put("from", s), await i.put("outbox_tag", t.headers.get("etag") ?? "");
		}
	} catch (e) {
		o.push(e);
	}
	let l = Number(a.meta.get("owner"));
	if (!l) return;
	let u = hg(_6({
		call: r,
		chat: l,
		store: i
	}, a.meta, n), a.meta, n), d = await i.friends(), f = Number(a.meta.get(A)), p = e8([a, ...d.map((e) => e.memory)]);
	if (Number.isFinite(p) || [a, ...d.map((e) => e.memory)].some((e) => e.meta.has("one_piece_told"))) try {
		let t = await g8(e, a.meta.get("radar_tag"), "one-piece/");
		if (t) {
			let e = r6((await t.json()).events);
			Number.isFinite(p) && (await i.cancelOldRadar(e), await i.add(es(e, p, n), __(n))), await i.follow(e, c), await i.put("radar_tag", t.headers.get("etag") ?? "");
		}
	} catch {
		console.error("One Piece stock radar unavailable");
	}
	let m = f_(a.settings, a.meta.get("digest_day"), n), h = h_(a.settings, a.meta.get("round"), n), g = m || h || await i.due(n) ? await $(e, i, a, n, {
		news: m || h !== null,
		health: !0
	}) : {
		...o8(a, n),
		health: await Q(e, "health")
	}, _ = await i.asks().catch((e) => (o.push(e), []));
	for (let t of [
		async () => {
			let t = await m6(u, g.health, a.meta, n);
			await g6(u, a.settings, t, await h8(e, u, a.settings, a.meta, t.stopped, n, _), a.meta);
		},
		() => s_(u, g, f, a.meta),
		() => uy(u, a, n, (t) => Q(e, t)),
		() => nx(e, u, a, n),
		async () => {
			!m && !(h && g.data.generated_at) && await dv(u, e.ORDERS, a, n);
		},
		async () => {
			m && await p_(u, g, a.meta.get("digest_day"));
		},
		async () => {
			h && g.data.generated_at && await g_(u, g, h, a.meta.get("round"));
		}
	]) await t().catch((e) => o.push(e));
	if (await i.put("ticked_at", String(n)), await _b(e, r, i, d, n, !0).catch((e) => o.push(e)), c3(_, Number(a.meta.get("asks_at") ?? 0), n)) {
		let t = /* @__PURE__ */ new Map([[l, {
			to: u,
			settings: a.settings,
			friend: !1
		}]]);
		for (let e of await i.friends()) e.blocked || t.set(e.chat, {
			to: hg({
				call: r,
				chat: e.chat,
				store: e.store
			}, e.memory.meta, n),
			settings: e.memory.settings,
			friend: !0
		});
		await i.put("asks_at", String(n));
		let s = await Q(e, "shops");
		s && await l3(i, _, s, t, n).catch((e) => o.push(e));
	}
	for (let e of o) console.error(e instanceof Error ? e.message : "error");
}
var ex = 2592e5, tx = ({ quiet: e }, t) => e !== null && pp(e, gp(t));
async function nx(e, t, { meta: n, settings: r, marks: i }, a) {
	let o = [...n].filter(([e]) => e.startsWith(dy)).slice(0, 5);
	if (!o.length || tx(r, a) || t.resting?.()) return;
	let s = await ab(e);
	if (s) for (let [e, n] of o) {
		let o = fy(n);
		if (!await t.store.pick(e) || !o || a - Date.parse(o.mail.at) > ex) continue;
		let c = h2(o.mail, s, r, i.muted);
		if (c) try {
			await Y(t, c);
		} catch (r) {
			throw gg(r) ? await t.store.put(e, n) : o.tried || await t.store.put(e, JSON.stringify({
				...o,
				tried: !0
			})), r;
		}
	}
}
async function rx(t, n, r, i) {
	let { store: a } = n, o = await a.memory(), s = o.meta.get("mail_key"), c = /^Bearer (\S+)$/.exec(r.headers.get("authorization") ?? "")?.[1];
	if (!s || !c || await nb(c) !== s) return 401;
	let l = Number(o.meta.get("owner"));
	if (!l) return 503;
	let u = hy(await r.text());
	if (!u) return 400;
	if (!await a.takeMail(u.id, i) || i - Date.parse(u.at) > ex) return 200;
	let d = dy + u.id;
	try {
		let e = h2(u, await ab(t) ?? ib, o.settings, o.marks.muted);
		if (!e) await a.put("mail_passed", r2(u));
		else if (tx(o.settings, i) && !py(u)) {
			if ([...o.meta.keys()].filter((e) => e.startsWith("mail_held:")).length >= 20) throw Error("too many mails wait");
			await a.put(d, JSON.stringify({ mail: u }));
		} else await Y(hg({
			...n,
			chat: l
		}, o.meta, i), e);
		return 200;
	} catch (t) {
		return t instanceof e && !gg(t) ? (await a.put(d, JSON.stringify({
			mail: u,
			tried: !0
		})), 200) : (await a.returnMail(u.id), console.error(t instanceof e ? t.message : "a mail was not told of"), 503);
	}
}
var ix = {
	async fetch(e, n) {
		let { pathname: r } = new URL(e.url), i = n.TELEGRAM_BOT_TOKEN?.trim();
		if (r === "/health" && e.method === "GET") {
			let e = new c6(n.DB), { meta: t } = await e.memory(), r = Number(t.get("ticked_at") ?? 0), a = Number(t.get("owner_failed_at") ?? 0), o = {
				connected: !!(i && t.get("owner")),
				last_run_at: r ? new Date(r).toISOString() : null,
				owner_failed_at: a ? new Date(a).toISOString() : null,
				delivery: {
					...await e.delivery(Date.now()),
					...await e.backlog(Date.now())
				}
			};
			return Response.json(o, { headers: {
				"access-control-allow-origin": "https://almogma.github.io",
				"cache-control": "public, max-age=60"
			} });
		}
		if (r === "/mail" && e.method === "POST" && i) return new Response(null, { status: await rx(n, {
			call: t(i),
			store: new c6(n.DB)
		}, e, Date.now()) });
		if (r === "/event" && e.method === "POST" && i) {
			let r = await f8(n, {
				call: t(i),
				store: new c6(n.DB)
			}, i, e, Date.now()).catch((e) => (console.error(e instanceof Error ? e.message : "error"), 500));
			return new Response(null, { status: r });
		}
		if (r !== "/telegram" || e.method !== "POST" || !i) return new Response(null, { status: 404 });
		let [a, o] = await Promise.all([nb(e.headers.get("x-telegram-bot-api-secret-token") ?? ""), rb(i).then(nb)]);
		if (a !== o) return new Response(null, { status: 403 });
		let s = await e.json(), c = {
			call: t(i),
			store: new c6(n.DB)
		};
		try {
			s.message ? await r8(n, c, s.message, Date.now()) : s.callback_query && await a8(n, c, s.callback_query, Date.now());
		} catch (e) {
			console.error(e instanceof Error ? e.message : "error");
		}
		return new Response(null, { status: 200 });
	},
	async scheduled(e, n) {
		let r = n.TELEGRAM_BOT_TOKEN?.trim();
		r && await _8(n, n.ADDRESS, e.scheduledTime, t(r));
	}
};
export { ix as default };
