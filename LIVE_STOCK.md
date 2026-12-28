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

## Optional prioritization

Leave the GitHub Actions repository variable `NT_RADAR_PRIORITY` unset for the existing order.
Use comma-separated supplier IDs such as `oupi,rgfk` to prioritize selected stores, or
`auto` for all eligible stores. Remove the variable to restore the previous order.
Apply it on the default branch after merge. The quick workflow passes it to both games.

A reliable preferred page gets one quick interval of priority, plus one if sold out and one
if it reopened in the past week. Waiting time eventually outweighs these bonuses.
The monitor still applies its normal eligibility, due times, retry delays and request limits.
A longer regular check interval can produce a gap on the radar. A minute of display time
does not guarantee that a particular store was checked during that minute.
Game Nerdz remains search-only under the existing project rules.

## Private alerts

See [Telegram activation and rollback](RADAR_TELEGRAM.md). The paired owner opts in separately.
Screen filters are local to the URL. Bot filters remain in the existing private database.
