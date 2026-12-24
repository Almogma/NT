/** Letters to a supplier, in the supplier's language. They are only written here. The user reads, changes and sends them. */
import { productById, type Language } from "./data";
import { game } from "./game";

export const LETTERS = ["inquiry", "more", "negotiate", "plan", "refund", "followup", "partner"] as const;
export type Letter = (typeof LETTERS)[number];
export const LETTER_LANGS = ["en", "ja", "de", "fr", "es", "it"] as const;
export type LetterLang = (typeof LETTER_LANGS)[number];
export const TONES = ["friendly", "formal"] as const;
export type Tone = (typeof TONES)[number];
export const TOPICS = ["price", "case", "allocation", "deposit", "shipping", "payment", "wholesale"] as const;
export type Topic = (typeof TOPICS)[number];

export interface Inquiry {
  kind: Letter;
  tone: Tone;
  language: LetterLang;
  store: string | null;
  product: string;
  unit: string;
  quantity: number;
  topics: Topic[];
}

/** The language most stores in a country read, where a letter in it exists. */
export const languageFor = (country: string | null): LetterLang =>
  ({ JP: "ja", DE: "de", AT: "de", FR: "fr", ES: "es", MX: "es", IT: "it" } as Record<string, LetterLang>)[country ?? ""] ?? "en";

interface Words {
  name: string;
  hello: Record<Tone, (store: string | null) => string>;
  bye: Record<Tone, string>;
  /** Who writes, for a first letter. */
  me: string;
  item: string;
  quantity: string;
  edition: Record<Language, string>;
  subject: Record<Letter, string>;
  /** What the letter asks. The product and the quantity stand between the two parts. */
  before: Record<Letter, string>;
  after: Record<Letter, string>;
  topics: Record<Topic, string>;
  units: Record<string, string>;
}

const EN: Words = {
  name: "[Your name]", item: "Product", quantity: "Quantity", edition: { en: "English edition", ja: "Japanese edition", fr: "French edition" },
  hello: { friendly: (s) => `Hello${s ? ` ${s} team` : ""},`, formal: (s) => (s ? `Dear ${s} team,` : "Dear Sir or Madam,") },
  bye: { friendly: "Thank you, and I look forward to your reply.", formal: "Thank you for your time. I look forward to your reply.\n\nKind regards," },
  me: "I am a buyer in Israel.",
  subject: { inquiry: "Pre-order inquiry", more: "Request for a larger allocation", negotiate: "Price for a larger quantity", plan: "Deposit and payment plan", refund: "Refund request", followup: "Following up on my message", partner: "Long-term cooperation" },
  before: {
    inquiry: "I would like to order:", more: "Thank you for the allocation so far. I would like to ask for more of:", negotiate: "I would like to order this quantity:",
    plan: "I would like to secure this order and agree on how it is paid:", refund: "I am writing about this order, which I paid for:", followup: "I wrote to you recently about:", partner: "I am looking for a supplier I can order from at every release, starting with:",
  },
  after: {
    inquiry: "Could you please tell me:", more: "Is there any quantity left, or a list I can join if another buyer cancels? I can pay a deposit as soon as you confirm.",
    negotiate: "What is your best price for this quantity? If there is a better price from a certain quantity, please tell me where it starts.",
    plan: "Could I pay a deposit now and the balance in parts, with the last part before shipping? Please tell me the amounts and dates that work for you, and what happens to the deposit if the release is delayed or the allocation is cut.",
    refund: "I would like to ask for a refund to the original payment method.\nOrder number: [order number]\nDate and amount paid: [date, amount]\nReason: [reason]\n\nPlease confirm that you received this, and tell me when the refund will be made.",
    followup: "I have not seen a reply, so I wanted to check that my message arrived. Is this still available, and is there a date by which I should decide?",
    partner: "I can order regularly, pay on time and commit to quantities in advance. Could we agree on a fixed allocation for each release, and what would you need from me to begin?",
  },
  topics: {
    price: "The price per unit, and whether you still have stock or pre-order slots", case: "How many boxes come in a sealed case, and whether cases ship unopened",
    allocation: "Whether my quantity would be a guaranteed allocation, or could be reduced", deposit: "The deposit you need, when the balance is due, and your refund terms if the release is delayed or cut",
    shipping: "Whether you ship to Israel, with which carrier, and what it costs. If not, whether you ship to a forwarding address in your country",
    payment: "Whether you accept PayPal (Goods and Services) or a credit card", wholesale: "Whether you offer wholesale terms, and what you need to open an account",
  },
  units: { booster_pack: "booster pack(s)", booster_box: "booster box(es)", booster_case: "sealed case(s)", starter_deck: "starter deck(s)", starter_display: "starter deck display(s)", starter_case: "starter deck case(s)", double_case: "double pack case(s)", blister: "blister(s)", blister_case: "case(s) of blisters", starter_set: "set(s)", double_pack: "double pack(s)", display: "display(s)", premium: "set(s)", accessory: "piece(s)" },
};

const JA: Words = {
  name: "[お名前]", item: "商品", quantity: "希望数量", edition: { en: "英語版", ja: "日本語版", fr: "フランス語版" },
  hello: { friendly: (s) => (s ? `${s} ご担当者様\n\nこんにちは。` : "ご担当者様\n\nこんにちは。"), formal: (s) => (s ? `${s} ご担当者様\n\nお世話になっております。` : "ご担当者様\n\nお世話になっております。") },
  bye: { friendly: "ご返信をお待ちしております。\nよろしくお願いいたします。", formal: "お忙しいところ恐縮ですが、ご返信をお待ちしております。\n何卒よろしくお願い申し上げます。" },
  me: "イスラエル在住の[お名前]と申します。",
  subject: { inquiry: "ご予約について", more: "追加数量のお願い", negotiate: "数量に応じた価格のご相談", plan: "前金と分割払いのご相談", refund: "返金のお願い", followup: "先日のお問い合わせについて", partner: "継続的なお取引のご相談" },
  before: {
    inquiry: "下記商品の購入を検討しております。", more: "これまでの割り当てをいただき、ありがとうございます。下記商品を追加で購入したいと考えております。", negotiate: "下記の数量での購入を検討しております。",
    plan: "下記の注文を確定し、お支払い方法についてご相談したく存じます。", refund: "お支払い済みの下記の注文について、ご連絡いたします。", followup: "先日、下記商品についてお問い合わせいたしました。", partner: "発売ごとに継続して購入できるお取引先を探しております。まずは下記商品から始めたいと考えております。",
  },
  after: {
    inquiry: "恐れ入りますが、以下の点についてお教えいただけますでしょうか。", more: "追加の在庫、またはキャンセル待ちのリストはございますでしょうか。確定次第、すぐに前金をお支払いいたします。",
    negotiate: "この数量の場合の価格をお教えいただけますでしょうか。数量による割引がある場合は、何個から適用されるかもお知らせください。",
    plan: "先に前金をお支払いし、残金を発送前までに分割でお支払いすることは可能でしょうか。ご都合のよい金額と期日、および発売延期や減数の場合の前金の扱いについてお知らせください。",
    refund: "元のお支払い方法への返金をお願いいたします。\n注文番号：[注文番号]\nお支払い日と金額：[日付、金額]\n理由：[理由]\n\n本メールを受け取られましたら、返金の時期とあわせてお知らせください。",
    followup: "まだご返信を確認できておりませんので、届いているか確認のためご連絡いたしました。現在も購入は可能でしょうか。また、回答の期限はございますでしょうか。",
    partner: "定期的な注文、期日どおりのお支払い、事前の数量のお約束が可能です。発売ごとに一定の数量を割り当てていただくことは可能でしょうか。お取引開始に必要なことをお知らせください。",
  },
  topics: {
    price: "単価と、在庫または予約枠の有無", case: "1カートンあたりのBOX数と、未開封カートンでの発送が可能かどうか", allocation: "希望数量が確約となるか、減数の可能性があるか",
    deposit: "前金の有無、残金のお支払い時期、および発売延期や減数の場合の返金条件", shipping: "イスラエルへの発送の可否、配送業者と送料。不可の場合は、日本国内の転送業者の住所への発送の可否",
    payment: "PayPal（商品・サービスの支払い）またはクレジットカードでのお支払いの可否", wholesale: "卸売でのお取引の可否と、口座開設に必要な書類",
  },
  units: { booster_pack: "パック", booster_box: "BOX", booster_case: "カートン", starter_deck: "個", starter_display: "BOX", starter_case: "スターターデッキのカートン", double_case: "ダブルパックのカートン", blister: "ブリスターパック", blister_case: "ブリスターパックのカートン", starter_set: "セット", double_pack: "個", display: "BOX", premium: "個", accessory: "個" },
};

const DE: Words = {
  name: "[Ihr Name]", item: "Produkt", quantity: "Menge", edition: { en: "englische Ausgabe", ja: "japanische Ausgabe", fr: "französische Ausgabe" },
  hello: { friendly: (s) => `Hallo${s ? ` ${s}-Team` : ""},`, formal: () => "Sehr geehrte Damen und Herren," },
  bye: { friendly: "Vielen Dank, ich freue mich auf Ihre Antwort.", formal: "Vielen Dank für Ihre Mühe. Ich freue mich auf Ihre Antwort.\n\nMit freundlichen Grüßen" },
  me: "ich kaufe von Israel aus ein.",
  subject: { inquiry: "Anfrage zur Vorbestellung", more: "Anfrage nach einer größeren Menge", negotiate: "Preis für eine größere Menge", plan: "Anzahlung und Ratenzahlung", refund: "Bitte um Rückerstattung", followup: "Nachfrage zu meiner Nachricht", partner: "Langfristige Zusammenarbeit" },
  before: {
    inquiry: "Ich möchte gern bestellen:", more: "Vielen Dank für die bisherige Zuteilung. Ich hätte gern mehr von:", negotiate: "Ich möchte diese Menge bestellen:", plan: "Ich möchte diese Bestellung sichern und die Zahlung vereinbaren:",
    refund: "Es geht um diese bereits bezahlte Bestellung:", followup: "Ich habe Ihnen vor Kurzem geschrieben, und zwar zu:", partner: "Ich suche einen Händler, bei dem ich zu jeder Veröffentlichung bestellen kann, beginnend mit:",
  },
  after: {
    inquiry: "Können Sie mir bitte sagen:", more: "Ist noch eine Menge frei, oder gibt es eine Warteliste, falls jemand absagt? Eine Anzahlung kann ich sofort nach Ihrer Bestätigung leisten.",
    negotiate: "Was ist Ihr bester Preis für diese Menge? Falls es einen Mengenrabatt gibt, ab welcher Menge gilt er?",
    plan: "Kann ich jetzt eine Anzahlung leisten und den Rest in Raten zahlen, die letzte vor dem Versand? Bitte nennen Sie mir passende Beträge und Termine und was mit der Anzahlung geschieht, wenn sich die Veröffentlichung verschiebt oder die Menge gekürzt wird.",
    refund: "Ich bitte um Rückerstattung auf dem ursprünglichen Zahlungsweg.\nBestellnummer: [Bestellnummer]\nDatum und Betrag: [Datum, Betrag]\nGrund: [Grund]\n\nBitte bestätigen Sie den Eingang und teilen Sie mir mit, wann die Rückerstattung erfolgt.",
    followup: "Ich habe noch keine Antwort gesehen und wollte fragen, ob meine Nachricht angekommen ist. Ist das Produkt noch verfügbar, und bis wann sollte ich mich entscheiden?",
    partner: "Ich kann regelmäßig bestellen, pünktlich zahlen und Mengen im Voraus zusagen. Können wir eine feste Menge für jede Veröffentlichung vereinbaren, und was brauchen Sie dafür von mir?",
  },
  topics: {
    price: "den Stückpreis und ob es noch Ware oder Vorbestellplätze gibt", case: "wie viele Displays in einem versiegelten Karton sind und ob Kartons ungeöffnet verschickt werden", allocation: "ob meine Menge garantiert ist oder gekürzt werden kann",
    deposit: "welche Anzahlung Sie brauchen, wann der Rest fällig ist und wie Sie bei Verschiebung oder Kürzung erstatten", shipping: "ob Sie nach Israel liefern, mit wem und zu welchem Preis, oder sonst an eine Weiterleitungsadresse in Ihrem Land",
    payment: "ob Sie PayPal (Waren und Dienstleistungen) oder Kreditkarte annehmen", wholesale: "ob Sie an Wiederverkäufer liefern und was Sie für ein Konto brauchen",
  },
  units: { booster_pack: "Booster", booster_box: "Booster-Display(s)", booster_case: "versiegelte(r) Karton(s)", starter_deck: "Starter-Deck(s)", starter_display: "Starter-Deck-Display(s)", starter_case: "Karton(s) Starter-Decks", double_case: "Karton(s) Doppelpacks", blister: "Blister", blister_case: "Karton(s) Blister", starter_set: "Set(s)", double_pack: "Doppelpack(s)", display: "Display(s)", premium: "Set(s)", accessory: "Stück" },
};

const FR: Words = {
  name: "[Votre nom]", item: "Produit", quantity: "Quantité", edition: { en: "édition anglaise", ja: "édition japonaise", fr: "édition française" },
  hello: { friendly: (s) => `Bonjour${s ? ` à l'équipe ${s}` : ""},`, formal: () => "Madame, Monsieur," },
  bye: { friendly: "Merci, et dans l'attente de votre réponse.", formal: "Je vous remercie de votre attention et reste dans l'attente de votre réponse.\n\nCordialement," },
  me: "J'achète depuis Israël.",
  subject: { inquiry: "Demande de précommande", more: "Demande d'une quantité supplémentaire", negotiate: "Prix pour une plus grande quantité", plan: "Acompte et paiement échelonné", refund: "Demande de remboursement", followup: "Suite à mon message", partner: "Collaboration à long terme" },
  before: {
    inquiry: "Je souhaite commander :", more: "Merci pour la quantité déjà accordée. J'aimerais en commander davantage :", negotiate: "Je souhaite commander cette quantité :", plan: "Je souhaite confirmer cette commande et convenir du paiement :",
    refund: "Je vous écris au sujet de cette commande déjà payée :", followup: "Je vous ai écrit récemment au sujet de :", partner: "Je cherche un fournisseur auprès duquel commander à chaque sortie, en commençant par :",
  },
  after: {
    inquiry: "Pourriez-vous m'indiquer :", more: "Vous reste-t-il des exemplaires, ou une liste d'attente en cas d'annulation ? Je peux verser un acompte dès votre confirmation.",
    negotiate: "Quel est votre meilleur prix pour cette quantité ? S'il existe un tarif dégressif, à partir de quelle quantité s'applique-t-il ?",
    plan: "Puis-je verser un acompte maintenant et le solde en plusieurs fois, la dernière avant l'expédition ? Merci de m'indiquer les montants et les dates qui vous conviennent, et ce que devient l'acompte si la sortie est repoussée ou la quantité réduite.",
    refund: "Je demande un remboursement par le moyen de paiement d'origine.\nNuméro de commande : [numéro]\nDate et montant : [date, montant]\nMotif : [motif]\n\nMerci de confirmer la réception de ce message et de m'indiquer la date du remboursement.",
    followup: "Je n'ai pas vu de réponse et je voulais vérifier que mon message vous est bien parvenu. Le produit est-il toujours disponible, et y a-t-il une date limite pour me décider ?",
    partner: "Je peux commander régulièrement, payer à temps et m'engager à l'avance sur les quantités. Pourrions-nous convenir d'une quantité fixe à chaque sortie, et de quoi avez-vous besoin pour commencer ?",
  },
  topics: {
    price: "le prix unitaire et s'il reste du stock ou des places en précommande", case: "le nombre de boîtes par carton scellé et si les cartons sont expédiés non ouverts", allocation: "si ma quantité serait garantie ou pourrait être réduite",
    deposit: "l'acompte demandé, la date du solde et vos conditions de remboursement en cas de retard ou de réduction", shipping: "si vous livrez en Israël, avec quel transporteur et à quel prix, ou sinon à une adresse de réexpédition dans votre pays",
    payment: "si vous acceptez PayPal (biens et services) ou la carte bancaire", wholesale: "si vous proposez des conditions de gros et ce qu'il faut pour ouvrir un compte",
  },
  units: { booster_pack: "booster(s)", booster_box: "boîte(s) de boosters", booster_case: "carton(s) scellé(s)", starter_deck: "deck(s) de démarrage", starter_display: "présentoir(s) de decks", starter_case: "carton(s) de decks de démarrage", double_case: "carton(s) de double packs", blister: "blister(s)", blister_case: "carton(s) de blisters", starter_set: "coffret(s)", double_pack: "double pack(s)", display: "présentoir(s)", premium: "coffret(s)", accessory: "pièce(s)" },
};

const ES: Words = {
  name: "[Su nombre]", item: "Producto", quantity: "Cantidad", edition: { en: "edición en inglés", ja: "edición en japonés", fr: "edición en francés" },
  hello: { friendly: (s) => `Hola${s ? `, equipo de ${s}` : ""}:`, formal: () => "Estimados señores:" },
  bye: { friendly: "Gracias, quedo a la espera de su respuesta.", formal: "Les agradezco su atención y quedo a la espera de su respuesta.\n\nAtentamente," },
  me: "Compro desde Israel.",
  subject: { inquiry: "Consulta sobre reserva", more: "Solicitud de más cantidad", negotiate: "Precio para una cantidad mayor", plan: "Señal y pago a plazos", refund: "Solicitud de reembolso", followup: "Sobre mi mensaje anterior", partner: "Colaboración a largo plazo" },
  before: {
    inquiry: "Me gustaría pedir:", more: "Gracias por la cantidad asignada hasta ahora. Me gustaría pedir más de:", negotiate: "Me gustaría pedir esta cantidad:", plan: "Me gustaría asegurar este pedido y acordar el pago:",
    refund: "Les escribo por este pedido, que ya pagué:", followup: "Les escribí hace poco sobre:", partner: "Busco un proveedor al que pedir en cada lanzamiento, empezando por:",
  },
  after: {
    inquiry: "Les agradecería que me indicaran:", more: "¿Queda alguna cantidad, o una lista de espera por si alguien cancela? Puedo pagar una señal en cuanto lo confirmen.",
    negotiate: "¿Cuál es su mejor precio para esta cantidad? Si hay descuento por volumen, ¿a partir de qué cantidad se aplica?",
    plan: "¿Podría pagar una señal ahora y el resto a plazos, el último antes del envío? Indíquenme, por favor, los importes y las fechas que les convienen, y qué ocurre con la señal si el lanzamiento se retrasa o la cantidad se reduce.",
    refund: "Solicito el reembolso por el mismo medio de pago.\nNúmero de pedido: [número]\nFecha e importe: [fecha, importe]\nMotivo: [motivo]\n\nPor favor, confirmen que han recibido este mensaje e indíquenme cuándo se hará el reembolso.",
    followup: "No he visto respuesta y quería comprobar que mi mensaje llegó. ¿Sigue disponible, y hay una fecha límite para decidirme?",
    partner: "Puedo pedir con regularidad, pagar a tiempo y comprometer cantidades por adelantado. ¿Podríamos acordar una cantidad fija para cada lanzamiento, y qué necesitan de mí para empezar?",
  },
  topics: {
    price: "el precio por unidad y si quedan existencias o plazas de reserva", case: "cuántas cajas trae un cartón precintado y si se envía sin abrir", allocation: "si mi cantidad estaría garantizada o podría reducirse",
    deposit: "la señal que piden, cuándo se paga el resto y las condiciones de reembolso si hay retraso o recorte", shipping: "si envían a Israel, con qué transportista y a qué precio, o si no, a una dirección de reenvío en su país",
    payment: "si aceptan PayPal (bienes y servicios) o tarjeta", wholesale: "si ofrecen condiciones de mayorista y qué hace falta para abrir una cuenta",
  },
  units: { booster_pack: "sobre(s)", booster_box: "caja(s) de sobres", booster_case: "cartón(es) precintado(s)", starter_deck: "mazo(s) de inicio", starter_display: "expositor(es) de mazos", starter_case: "cartón(es) de mazos de inicio", double_case: "cartón(es) de packs dobles", blister: "blíster(es)", blister_case: "cartón(es) de blísteres", starter_set: "set(s)", double_pack: "pack(s) doble(s)", display: "expositor(es)", premium: "set(s)", accessory: "unidad(es)" },
};

const IT: Words = {
  name: "[Il suo nome]", item: "Prodotto", quantity: "Quantità", edition: { en: "edizione inglese", ja: "edizione giapponese", fr: "edizione francese" },
  hello: { friendly: (s) => `Buongiorno${s ? ` al team di ${s}` : ""},`, formal: (s) => (s ? `Spettabile ${s},` : "Gentili Signori,") },
  bye: { friendly: "Grazie, resto in attesa di una vostra risposta.", formal: "Vi ringrazio per l'attenzione e resto in attesa di un vostro riscontro.\n\nCordiali saluti," },
  me: "acquisto da Israele.",
  subject: { inquiry: "Richiesta di preordine", more: "Richiesta di una quantità maggiore", negotiate: "Prezzo per una quantità maggiore", plan: "Acconto e pagamento a rate", refund: "Richiesta di rimborso", followup: "In merito al mio messaggio", partner: "Collaborazione a lungo termine" },
  before: {
    inquiry: "Vorrei ordinare:", more: "Grazie per la quantità assegnata finora. Vorrei ordinarne ancora:", negotiate: "Vorrei ordinare questa quantità:", plan: "Vorrei confermare questo ordine e concordare il pagamento:",
    refund: "Vi scrivo per questo ordine, già pagato:", followup: "Vi ho scritto di recente a proposito di:", partner: "Cerco un fornitore da cui ordinare a ogni uscita, a partire da:",
  },
  after: {
    inquiry: "Potreste indicarmi:", more: "È rimasta disponibilità, o esiste una lista d'attesa in caso di annullamenti? Posso versare un acconto appena confermate.",
    negotiate: "Qual è il vostro prezzo migliore per questa quantità? Se c'è uno sconto per volume, da quale quantità si applica?",
    plan: "Potrei versare un acconto ora e il saldo a rate, l'ultima prima della spedizione? Vi chiedo di indicarmi importi e date per voi adatti, e che cosa succede all'acconto se l'uscita slitta o la quantità viene ridotta.",
    refund: "Chiedo il rimborso sul metodo di pagamento originale.\nNumero d'ordine: [numero]\nData e importo: [data, importo]\nMotivo: [motivo]\n\nVi chiedo di confermare la ricezione e di indicarmi quando avverrà il rimborso.",
    followup: "Non ho visto una risposta e volevo verificare che il mio messaggio sia arrivato. Il prodotto è ancora disponibile, e c'è una data entro cui decidere?",
    partner: "Posso ordinare con regolarità, pagare puntualmente e impegnarmi in anticipo sulle quantità. Potremmo concordare una quantità fissa per ogni uscita, e che cosa vi serve per iniziare?",
  },
  topics: {
    price: "il prezzo per unità e se ci sono ancora scorte o posti in preordine", case: "quanti box contiene un case sigillato e se viene spedito chiuso", allocation: "se la mia quantità sarebbe garantita o potrebbe essere ridotta",
    deposit: "l'acconto richiesto, la scadenza del saldo e le condizioni di rimborso in caso di ritardo o riduzione", shipping: "se spedite in Israele, con quale corriere e a quale costo, o altrimenti a un indirizzo di inoltro nel vostro paese",
    payment: "se accettate PayPal (beni e servizi) o carta di credito", wholesale: "se offrite condizioni all'ingrosso e che cosa serve per aprire un account",
  },
  units: { booster_pack: "busta/e", booster_box: "box di buste", booster_case: "case sigillato/i", starter_deck: "starter deck", starter_display: "display di starter deck", starter_case: "case di starter deck", double_case: "case di double pack", blister: "blister", blister_case: "case di blister", starter_set: "set", double_pack: "double pack", display: "display", premium: "set", accessory: "pezzo/i" },
};
const WORDS: Record<LetterLang, Words> = { en: EN, ja: JA, de: DE, fr: FR, es: ES, it: IT };

/** Letters that open a relationship say who writes. The others go on from an earlier one. */
const FIRST: Letter[] = ["inquiry", "negotiate", "partner"];

export function compose(q: Inquiry): { subject: string; body: string } {
  const product = productById.get(q.product)!;
  const w = WORDS[q.language];
  const ja = q.language === "ja";
  const title = [game.official_name.toUpperCase(), product.code, ja ? (product.name_ja ?? product.name) : product.name].filter(Boolean).join(" ");
  const colon = ja ? "：" : q.language === "fr" ? " : " : ": ";
  const lines = [
    `${w.item}${colon}${title}${ja ? `（${w.edition[product.language]}）` : ` (${w.edition[product.language]})`}`,
    `${w.quantity}${colon}${q.quantity}${ja ? "" : " "}${w.units[q.unit] ?? ""}`.trimEnd(),
  ];
  const asked = q.kind === "inquiry" ? `\n${q.topics.map((topic) => `${ja ? "・" : "- "}${w.topics[topic]}`).join("\n")}` : "";
  const open = [FIRST.includes(q.kind) && w.me, w.before[q.kind]].filter(Boolean).join(ja ? "\n" : " ");
  return {
    subject: `${ja ? "" : `${w.subject[q.kind]}${colon}`}${[game.official_name.toUpperCase(), product.code ?? product.name].join(" ")}${ja ? ` ${w.subject[q.kind]}` : ""}`,
    body: [w.hello[q.tone](q.store), open, lines.join("\n"), `${w.after[q.kind]}${asked}`, w.bye[q.tone], w.name].join("\n\n"),
  };
}
