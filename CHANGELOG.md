# Changelog

## Unreleased

- Simpler orders and stores pages, in every game. Orders open on what can be ordered now, from the highest reliability score down, one line for each offer with the rest behind it. Stores say at the top how many stand in Israel, ship to Israel or can be reached through ShipMyCards, and one press shows them. All other filters, numbers and layouts are still there, behind one button
- The home page of each game now answers five questions: how the market of boxes and cases stands today and which way it moved, what reliable stores ask against the reference price, which sets come next, which reliable stores sell them, and what is new. Everything that stood there before can be added again under "Customise this page", and has its own page
- Prices in zloty, crowns, francs and Mexican pesos are converted too, so those stores are compared like the others
- A price in Mexican pesos, New Taiwan dollars or Scandinavian crowns names its currency, so "$4,500" is not read as US dollars
- What the market looks like today, for each game: listings that can be ordered, prices against the reference, real rises and falls, orders that opened or closed, and the cheapest boxes and cases. A price read by a program after one read by a person no longer counts as a change, because shops may show each a different price
- The site can hold more than one card game, with a button in the top bar that switches between them. One Piece is the second: its sets and official prices, pre-orders, release dates and news, each with its source. Naruto's addresses, stored data and backups stay as they were ([how](GAMES.md))
- One Piece: 132 listings of 19 stores, each page read again on its own, and the allocation and refund rules of 22 stores
- One Piece: blisters are a kind of product of their own, never compared with a box or a single pack. 15 French blisters, with 33 listings of 7 stores in France and Belgium
- Every released One Piece set shows its official picture, chosen by the owner, and a short text about what it focuses on, when it came out and how many cards and Leaders it has
- One press shows only stores in Israel, among the stores and among the pre-orders. One Piece has 24 booster boxes of five Israeli stores, priced in shekels
- One Piece: the owner's logo in the header and as the app icon
- Letters to suppliers name the game they are about
- The platform is called TCG MA. In Hebrew a case is "קייס"
- Every store card and store page says before any price whether the set can be ordered: open now, was open and has to be checked again, not open yet, sold out or not known, with the time each listing was read. A set can be chosen, stores stand in groups by their stock, and one press keeps only the credible ones. A sold out price is no longer compared or shown as a price to pay
- A pass reads at most 20 shop pages, a few seconds apart, and leaves the rest of Shopify's shops for the next one when three of them answer "too many requests". Shops with servers of their own are still read, and a page that was refused waits behind those that were not
- Stock is read automatically on 42 product pages of 23 stores, about every hour and a half, instead of 5 pages every 3 hours. Stores whose terms bar this keep the date of their last reading. When a page's data says "in stock" but whoever read the page saw it closed, the first automatic reading is not believed
- Shipping is checked again every day at 21 stores whose terms allow it: whether the checkout accepts Israel and the USA, and whether the shipping rules changed. A new answer counts after two readings. A look that fails changes nothing and asks for another. Messages of their own for new, cheaper, moved and lost shipping, also shown on the store's offers
- Supplier explorer: one press shows the stores that ship to Israel, the USA or ShipMyCards; twelve numbers that filter; filters with several answers each and a count beside every one; search in Hebrew, English and Japanese; fifteen orders with a printed rule for the default; cards, a table and a map of where businesses sit or where parcels leave from
- Every store says where the business is, where its parcels leave from and which destinations it reaches, as three separate facts. Each destination opens its evidence and the day it was last checked
- A store that ships to the USA counts as shipping to ShipMyCards, by the owner's rule, and the page says that the answer follows from it. A store that refuses forwarding companies stays a no
- Up to four stores side by side, with only the differences on request; the owner's own collections of stores; and a store's page in ten parts
- Stores are arranged by reliability. Each one shows its verdict and score, whether it ships to Israel and to the USA (yes, no or not known), and opens the pages behind every answer. All four can be filtered and sorted by; the earlier order is still there under "Trust status"
- The owner's logo in the header and as the app icon, with the name NT. The footer says on every page that the site is unofficial. `frontend/src/logo.ts` says how to swap it
- A connector for eBay's official API, switched off until the owner adds two keys, with the steps for getting them ([how](EBAY.md)). Its listings stand apart, expire after six hours and hold nothing about sellers
- Launch center: one page for each release with its opening hours in Israel and at the seller, stores, limits, a checklist kept in the browser, and calendar reminders
- Screens for all of this: a check of any listing's title or barcode, shipping routes side by side in the calculator, an evidence vault, and buying checks and allocation confidence on offers, stores, comparisons and the launch center
- Evidence for every fact about a supplier, offer, product, official price and event: link, time, method, run, confidence, short excerpt and fingerprint, with the earlier readings beside it
- Pages are read more often around a verified sale or release date
- A private page for buying: targets, orders, deposits, a quote inbox that reads mail, PDF, pictures and Excel, scenarios, money at risk by supplier, history and backups. Its records are never part of this repository or the site ([how](PRIVATE.md))
- Whether an offer can really be bought: levels from a listing that exists to a shipping step that was seen, each with its source, time and method, and the reason where something could not be checked. Carts are checked by a person and recorded on the private page ([how](ACCOUNTS.md#checking-a-cart-by-hand))
- How sure each store's allocation is, apart from its credibility, with what it says about refunds, cancelling, deposits and cut orders ([method](CREDIBILITY.md#allocation-confidence))
- Product identity: barcodes, other names, countries of sale and case sizes for each product, with sources. One reader (`identity.py`, `identity.ts`) tells the product, edition, package and kind of price from a title, and warns about descriptions that do not fit. Deposits and waiting lists are never measured against MSRP. The Japanese box and case, and every English starter deck display, now have an estimate.
- Published fees of parcel forwarders and Israeli import charges, each with its source, and a calculation that compares direct shipping, a warehouse and one combined shipment. What is not published stays missing
- Store accounts: where an account is needed, what it opens, who may register and what the terms say about automated reading. The owner's own accounts are kept on a private page outside this repository ([how](ACCOUNTS.md))
- 50 more stores, with evidence for shipping to Israel, payment and wholesale terms; parcel forwarders; and a list of stores still to check
- Shops found through what buyers of other card shops looked at and who exhibits beside them, among them two unrelated shops both called Mythic Vault
- Shops in Greece, Cyprus and Croatia, with official Bandai tournament organisers among them, and a warning about cancelled pre-orders at one of them
- Hong Kong shops taking pre-orders for the Japanese edition, with their deposits, and box and case sizes for it; shipping answers for more European shops
- New design for every page, dark and light, with original illustrations and a layout for phones
- The whole site in English and Hebrew, right to left where needed
- Command Center shows the next step and what changed since the last visit
- New pages: Pre-order Hunter, world map, deals and allocations, watchlist, notifications, settings
- Letters to suppliers for a first inquiry, a larger allocation, the price, a payment plan, a refund, a follow-up and long-term cooperation, in English, Japanese, German, French, Spanish and Italian, friendly or formal, with the user's own templates. Nothing is sent by the site
- Browser tests run on a fixed copy of the data, so a new price or a sold-out product can no longer hold back an update. Every page is still opened with the real data before it is published
- Every page is tested for accessibility, in both languages. Buttons, headings, wide tables and the small calendar marks on a phone were corrected. Long store lists draw faster and the page no longer jumps while it loads
- A store can be blocked: its offers, news and opportunities are left out of every page in this browser
- The map narrows by country, product, status, type of store and credibility
- Named lists: any filtered page saved under a name, with a count and what is new since it was last opened, eight ready-made ones, and an alert rule from each
- Posts found in closed groups can be added by hand or shared from a phone. Price, product and link are read from the text, and the item is marked as added by the user
- Payment plans and expected delivery dates for deals, shown in the calendar and the Command Center
- More filters in the feed (platform, country, product, reliability, date, still open), the map (eight layers) and the Pre-order Hunter (highest price, only what is followed)
- Store pages show the user's own deals with the store and its price history
- Blocks of the Command Center can be switched off
- New pages: ranked opportunities with a score, its reasons and a separate place for what still needs verification; daily reports with an archive; the agents, their runs, their failures and their settings
- A collection of sealed products, singles and graded cards: what each cost, what it may be worth and why, sales and gains, value over time, export
- The poster the owner chose opens the Command Center, whole, with its copyright line beside it. `frontend/src/cover.ts` says how to swap it
- Ask the data: a question in Hebrew or English is answered from the records, each with its source and time. When the records do not cover it, it says so. No model writes the answers
- The estimated reference price and the One Piece launch price behind it are shown on the product page and beside Bandai's prices, in a table of their own
- Verified stores: only shops that sell to regular customers and pass every condition, among them a phishing and fraud check of the site, with what was checked on each card and what the ones that came close still need
- Analytics that open with a sentence: stores by country and credibility, English against Japanese, asking prices by country, daily finds, restocks and price changes, coverage of the research, and the user's own answers, allocations and payments
- Calculator compares shipping offers, plans a deposit and saves scenarios
- Backup and restore of everything kept in the browser
- Official price records for every product and region, with Bandai's page as evidence, and the premium of each asking price over them
- Added the "Arriving in 2027" playmat, sold at events
- Scheduled monitoring on GitHub, independent of any computer: Bandai's pages in four regions, prices, and new products in four shops
- Alerts by Telegram, Discord, email and browser push, in Hebrew or English, with rules, quiet hours, retries and a test
- Alerts when Bandai publishes or changes an official price, and rules for the gap between an asking price and the official one
- Reminders before deadlines, sales and releases, and news when research adds a shop or confirms shipping to Israel
- A list of records that need a second look: old prices, prices that changed, missing pages, passed dates
- Hot opportunities have to earn it: eleven checks with their proof, seven weighted parts, a reason and the limitations of every offer, and a message when an offer is hot no longer
- A Hot Opportunities section at the top of the Command Center, a page for each offer with its proof, whole cost and price history, personal rules, target prices and saved offers. When nothing passes, it says so and shows what comes closest
- An estimated price from One Piece launch prices plus 15%, until Bandai publishes one, always shown as an estimate
- Alert rules by class, seller credibility, reviews, quantity, PayPal and confirmed shipping to Israel
- Websites that bar automated reading are listed with the reason, and neither agent opens them ([list](research/closed.json))
- The web research runs every six hours, day and night, and rotates between marketplaces, regions and languages
- Opportunity score, with what is unknown shown as unknown, and a separate group for what still needs verification
- Daily report with an archive, a public change history, and a log of every run of both agents, failures included
- An agent counts as running on schedule only after a planned run, not after one started by hand
- Full history of every change, with source, evidence and importance; freshness and next check of every record; a daily count of what was checked, failed and is waiting
- Opportunities have a life cycle, are never deleted, and come back when a listing opens again. Disagreeing sources are shown side by side
- Weekly report on both markets, countries, price moves, launches and coverage
- Pages that matter now are read more often, and unchanged pages are not downloaded again where the site supports it
- Monitoring passes can start one another, so they no longer depend on GitHub's schedule
- Daily research on the web by Claude, published to the site only after every check passes
- History of each supplier's score with the reason for every change, earlier review readings, and prompts to look closer when reviews turn
- A credibility score with its evidence coverage for every supplier, and a verification report with review summaries, background facts, risks and questions to ask. Method in [CREDIBILITY.md](CREDIBILITY.md)
- Gameology is no longer followed publicly, because its terms bar publishing
- A strict rule for verified stores: score, business register, reviews, risks, and seven safety checks of the website that are repeated daily, including phishing lists, certificate, age and imitation. A check that could not be made never counts as passed
- Eleven more companies looked up in public registers

## 0.2.0, 23 December 2026

- Worker that reads Bandai pages and shops whose terms allow it, with robots.txt, pacing and back-off
- Live feed of price changes, restocks and Bandai page updates, with source health
- Read-only local API; the site shows live prices when served by it
- The whole platform starts with one Docker Compose command
- Terms of eleven shops reviewed and recorded in `data/watch.json`

## 0.1.0, 23 December 2026

First version: Phase 1.

- Dataset of 15 products, 44 suppliers, 26 listings, 11 events and 14 candidate monitoring sources, each with its source and check time
- Website with Command Center, suppliers, prices, calculator, products, calendar and monitoring sources
- Search, keyboard shortcuts, dark and light themes, phone layout, offline use
- PostgreSQL schema with evidence rules, dataset checks and a repeatable loader
- Automatic checks and deployment to GitHub Pages
- Card-based design: products, stores, offers, opportunities and posts as cards with drawings, credibility rings and price moves, or as tables; menu in four groups that folds away; filters as chips that can be removed one by one
- Command Center with what happened in the last 24 hours, stores found lately, and what changed by period
- Price charts show every official price as a step, and say when a price is older than the first one
- What changed: every change with the value before and after, its importance and who noticed it, by period since the last visit, and for each store, product and offer
- How current each record is: first found, last attempt, last confirmed, last change, next check, and why a record is not confirmed
- Offers whose sources disagree show both values
- Choose which kinds of news to hear about for each followed store; the bell counts them
- Agents page: the fourteen specialised checkers, and coverage of the checks with every record that is waiting
- Weekly reports
