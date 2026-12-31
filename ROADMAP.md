# Roadmap

| Phase | Contents | State |
|---|---|---|
| **1. Foundation** | Market research, verified dataset, database schema, design system, website, checks and deployment | Done, 23 December 2026 |
| **2. Intelligence** | API and worker, monitoring of Bandai pages and shops, live feed, source health, sign-in | Monitoring, feed and source health built. Runs on GitHub and locally |
| **3. Integrations** | Discord, Telegram, push and email alerts, notification rules, marketplace APIs | Scheduled monitoring, alerts and rules built. Reading channels and marketplaces needs accounts and tokens |
| **4. Management** | Supplier CRM, pre-orders, allocations, orders, deposits, watchlists | Built, kept in the browser with a backup file. Planning, quotes and payments are on a [private page](PRIVATE.md) that opens on every device of the owner |
| **5. Advanced** | AI extraction and translation, ranking, chat, supplier map, analytics, inventory | Ranking, map, analytics, collection and answers from the records built. Extraction and translation are done by the scheduled research |
| **6. Production quality** | Security review, performance, accessibility, final visual review | First round done, 24 December 2026. Every page is tested against the WCAG 2.2 AA rules a machine can check |
| **7. TCG MA 2.0** | Grades, supplier scores, command center, allocation center, budget plans, health of the whole | Built on `feature/tcg-ma-2.0-intelligence-platform`, waiting for the owner's look. Open: deals on every device, a lasting history of readings ([what it takes](PLATFORM.md#security-as-checked-on-31-december-2026)), completed sales, social connections |

## Phase 2, in order

1. ~~Watch Bandai's product, news and retailer pages.~~ Built.
2. ~~Watch the shops already in the dataset, after checking each one's terms.~~ Built for five; six rule it out.
3. ~~Show the live feed and the health of each source.~~ Built.
4. Supplier discovery through marketplace APIs. Needs the keys listed in [TODO.md](TODO.md).
5. ~~Monitoring around the clock.~~ Runs on GitHub, about every 30 minutes. No server is needed: private purchasing data lives on a private page ([how](PRIVATE.md)).

**Timing:** the Limited Starter Set is due on 9 April 2027 and the full launch on 25 June 2027. Phase 2 matters most before April.
