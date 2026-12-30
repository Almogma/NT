# Live stock

Use **Live stock** in the Intelligence menu, or open `#/radar` inside either game.
On the public site, a visible radar checks the shared publication every minute.
Other views keep their five-minute interval. The local site follows the API event stream.
Opening this screen never requests a store page.

## Reading the screen

- Each row requires a reviewed public product watch matching shop, product, unit and URL.
  Private, blocked and high-risk listings stay out. The credibility filter is optional.
- The source and offer must agree on the last successful check within 60 minutes.
  Stale, contradictory, failed and price-only readings go to **Check needed**.
  A zero result can mean insufficient recent readings. See **Sold out** for explicit closures.
- **Back in stock** requires a sold-out to in-stock change within 24 hours.
  A reopened preorder stays under **Pre-orders**. The existing bot's `/restocks`
  and the original shelves keep their own reopening labels.
- Recent changes show up to three completed intervals between observing a return and
  observing a sellout. Polling cannot establish the exact sale time or units sold.
- Price caps use the selected display currency. Deposits and missing conversions cannot
  satisfy a cap. Confirm the price and delivery options on the listing before ordering.

## Prioritization

The quick workflow uses `auto`, which gives every eligible reliable store page the head start
described below. The GitHub Actions repository variable `NT_RADAR_PRIORITY` changes it for both
games: comma-separated supplier IDs such as `oupi,rgfk` prefer selected stores, and `off`
restores the order without a priority. Nothing has to be deployed for that.

A reliable preferred page gets one quick interval of priority, plus one if sold out and one
if it reopened in the past week. Waiting time eventually outweighs these bonuses. The order of
importance from the review stays first, so decks take no turn from the boxes and cases of a store.
The monitor still applies its normal eligibility, due times, retry delays and request limits,
so no preference adds a request. A refusal by Shopify is about the machine and not the store,
so its stores are asked again as soon as without a priority.
A longer regular check interval can produce a gap on the radar. A minute of display time
does not guarantee that a particular store was checked during that minute.
Game Nerdz remains search-only under the existing project rules.

## Learned hours

`rhythm.py` learns at what hours each store puts goods up. It makes no request of its own. It keeps
three kinds of evidence apart in `openings.json`, from the last 180 days:

- `page`: when a product's page went up, where the page itself says so (`published_at`, at some
  Shopify stores). Orders may open later, and a store that hides a page and shows it again moves it.
- `reading`: closed at one reading and open at the next, at pages whose stock is reliable. When more
  than two hours passed between the two, it is kept and not counted, because the hour is not known.
- `discord`: when a followed store announced that something can be ordered. Only the time is kept.

The first of each day counts, on the store's own clock. Hours are told only from five different days,
when a window of 4 or 8 hours holds more of them than chance would explain (5%, after counting every
window that was tried). On 30 December 2026 no store had that yet.

In its hours a store's page counts as having waited 15 minutes longer, and in its other hours a little
less, so that a day adds up to the same. Only the order inside a rank changes, in short passes, whole
passes and the sitemaps. Overdue pages and pages that a list called for stay ahead, a page that fails
gets nothing, and every limit stays. Without learned hours the order is exactly what it was. Deleting
`openings.json` from `live-data` starts the learning again.

## Private alerts

See [Telegram activation and rollback](RADAR_TELEGRAM.md). The paired owner opts in separately.
Screen filters are local to the URL. Bot filters remain in the existing private database.
