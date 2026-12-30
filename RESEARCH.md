# Research

Read on 23 December 2026. Each figure links to where it was read. "Not verified" marks what could not be confirmed.

## Releases

Bandai revealed the game on 18 June 2026.

| Product | English | Japanese |
|---|---|---|
| Limited Starter Set | 9 April 2027 | 10 April 2027 |
| Booster NT-01 and starter decks ST-01, ST-02, ST-03 | 25 June 2027 | 26 June 2027 |

Source: the [English](https://www.naruto-cardgame.com/en/) and Japanese product pages. Bandai still lists prices for these as "coming soon", so every price in the dataset is a shop's own.

The Premium Card Collection vol.00 CHAKRA set is $20 / ¥1,650 and the playmat $40 / ¥3,850. Japan sells them in [timed windows](https://www.bandaicardgames-fest.com/26-27/jp/tokyo/news/sales.html) through Premium Bandai; the general one runs 8 to 17 January 2027.

## Packaging

A box holds 24 packs of 12 cards, and a case holds 12 boxes, according to [Gametrade](https://www.gametrade.it/Product/149355/Box_Naruto_Card_Game_ENTERNaruto_Uzumaki_NT-01_ENG_(TCG_Only)), an Italian distributor. Bandai has not confirmed this. Gametrade sells to TCG+ stores only and gives an order deadline of "1/5/2027", read here as 5 January.

## Official prices

Checked on 23 December 2026, on each product page of Bandai's English, Japanese and two Asian sites. `data/msrp.json` holds every reading.

| Product | English site | Japanese site | Asian sites |
|---|---|---|---|
| NT-01, ST-01, ST-02, ST-03, Limited Starter Set | "Coming soon" | "Coming soon" | No price line |
| Premium Card Collection vol.00 | 20 USD, tax not stated | ¥1,650 with tax | No price line |
| Playmat, Naruto vs Sasuke | 40 USD, tax not stated | ¥3,850 with tax | No price line |
| Playmat, Arriving in 2027 (events) | $35 plus tax | ¥3,850 with tax | Not listed |

Bandai has published no packaging for NT-01. A box price can be worked out from a pack price for the English edition only, because two sources state its box and case sizes. The Double Pack is not on Bandai's site. The Simplified Chinese site is a separate edition and is not tracked.

## Supply

Bandai [names 16 distributors](https://www.naruto-cardgame.com/en/retailers/) for North America, Europe, Oceania, Latin America and the Middle East. None is named for Israel or Asia. How to become a TCG+ store for this game is still to be announced.

For comparison, Bandai's [One Piece store requirements](https://en.onepiece-cardgame.com/forstore/) include play space for eight, TCG+ membership and ordering about six months ahead. Naruto may differ.

In Asia, Bandai [sells the Japanese edition](https://www.naruto-cardgame.com/asia-en/news/regarding-languages.php) in Taiwan, Hong Kong and Korea, and the English one in Singapore, Thailand, Malaysia, Indonesia and the Philippines.

## Importing to Israel

- **Personal import** is [exempt from VAT up to $75](https://www.vtaxlaw.co.il/en/insights/tax-regulation-news/personal-import-vat-exemption); above that, 18% VAT applies.
- **Goods for resale** are a commercial import at any value, so the exemption does not apply.
- **Duty:** a personal order of up to $500 is [exempt](https://www.vtaxlaw.co.il/en/insights/tax-regulation-news/personal-import-vat-exemption). Above that, the rate for trading cards is not verified. Ask a customs broker. Above $1,000 [commercial rules apply](https://www.im-ex-port.co.il/%D7%9E%D7%9B%D7%A1-%D7%95%D7%9E%D7%A2%D7%9E-%D7%A2%D7%9C-%D7%99%D7%91%D7%95%D7%90-%D7%90%D7%99%D7%A9%D7%99/).
- **Clearance:** [DHL's fees](https://mydhl.express.dhl/content/dam/downloads/il/en/rate-guide/service_and_rate_guide_for_personal_goods_shippers_il_en.pdf.coredownload.pdf) are in `data/import_rules.json`. The current fees of FedEx and Israel Post could not be read.

## Reaching Israel

- **Carriers from Japan** stopped serving Israel in March 2026 and have since resumed: [DHL and FedEx in April, Japan Post in September](https://www.cdjapan.co.jp/info/20200401). Japan Post parcels were still expected to [take 1.5 to 2 months](https://help.japanrabbit.com/en/articles/11091329) in December, so DHL or FedEx is the safer choice.
- **Shops** can lag behind the carriers. HobbyLink Japan's suspension notice from March gives no date for resuming.
- **Forwarders** with an address abroad that name Israel are in `data/forwarders.json`. ShipMyCards accepts sealed boxes and cases but does not say whether it serves Israel. The fees each one publishes are under `tariff`; postage to Israel, and the weight of a Naruto box, are not published.
- **How a shop is confirmed:** Israel appears in its policy or in its checkout country list. "Worldwide" alone does not count. No shop has been asked directly.
- **Shipping to the USA** is recorded the same way, under `shipping.usa`: the page or the checkout list names the United States, or limits delivery to other countries. Where nothing was found the field is left out.
- **Shipping to Europe** is `shipping.europe`. "Yes" means EU countries beyond the shop's own, or the Netherlands. "No" means a page or the checkout list shows otherwise. "Worldwide" alone, or the shop's own country, is no answer, and neither are the UK or Switzerland alone. `netherlands` is filled only when the page or the list settles it, and a claim then names the country.
- **ShipMyCards:** by the owner's rule of 24 December 2026, a shop that ships to the USA counts as shipping to ShipMyCards, unless it refuses forwarding companies. Blue Mist Collectibles [does](https://bluemistcollectibles.com/policies/shipping-policy). Refusals are under `shipping.shipmycards`.
- **Hong Kong shops** take pre-orders for the Japanese edition at about HK$400 to HK$500 a box (23 December 2026). Up Next has Israel in its checkout list and a flat international rate, but is sold out. ACardTCG charges overseas orders without naming countries. Shumiya and Dream Trading Card do not reach Israel, and PochaCards takes only a local payment method.

## Paying early

[PayPal's buyer protection](https://www.paypal.com/il/legalhub/paypal/buyer-protection) gives 180 days from payment to report a missing item. Paying on 23 December 2026 ends that window on 21 June 2027, before the launch. Items bought for resale are not covered. The calculator warns about both.

## What this means

1. Distributor allocation is the way to case quantities, and it depends on store status. That conversation is worth starting now.
2. A shop pre-order paid today may have no PayPal cover by release day. A deposit or a card with its own protection is safer.
3. No source gives reliable stock for this game yet. Listed quantities are the shops' claims.
