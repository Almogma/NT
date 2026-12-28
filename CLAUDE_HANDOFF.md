# Claude handoff · Live Stock Radar

> Reviewed and merged by Claude on 28 December 2026. This page is kept as a record. How the radar
> works now is in [Live stock](LIVE_STOCK.md) and [Telegram alerts](RADAR_TELEGRAM.md).

Claude owns the merge. The feature is on `feature/live-stock-radar`. The default branch at handoff was `claude/project-thread-d43y0l` at `a407ed8`. This branch already includes that revision and its preorder reopening changes. The previous inventory branch needs no separate merge.

## Before merging

1. Fetch both branches and confirm the current default branch. Review the PR from `feature/live-stock-radar` into that branch. Leave `live-data` to the publisher.
2. If the base advanced, check for conflicts again. Preserve both groups of tests in `frontend/telegram/bot.test.ts`. The existing shelves and bot can list reopened preorders. The new radar reserves physical restocks for sold out → in stock and shows preorders separately.
3. Check the PR's **Check and deploy** workflow. For local verification, use a disposable PostgreSQL database with `test` in its name for DATABASE_URL. Pytest resets its schema. Run the following from the repository root with Chromium installed for Playwright.

```sh
(cd backend && uv sync --locked && uv run ruff check . && uv run python -m ntintel.dataset && uv run pytest)
(cd frontend && npm ci && npm test && npm run build && npm run build:bot && npm run e2e -- radar.spec.ts live.spec.ts bot.spec.ts)
```

4. Merge through the normal PR process once checks pass. Confirm the site deployment and check `#/radar` and `one-piece/#/radar` on mobile and desktop. Verify the product links, Hebrew layout and filters. Failed or stale checks belong under **Check needed**.

## Rollout and rollback

- Follow [Live stock](LIVE_STOCK.md) for optional scheduling. Leave the Actions variable `NT_RADAR_PRIORITY` unset for the existing order. To enable prioritization, use `auto` or selected supplier IDs. Verify the next quick run for both games. Removing the variable restores the original order. Keep Game Nerdz search-only.
- Follow [Telegram deployment](RADAR_TELEGRAM.md) with authorized Cloudflare access. Deploy the existing Worker with its current D1 binding and secrets. No migration is required. The paired owner can check `/radar`, enable with `/radar on` and disable with `/radar off`. Verify delivery on the next qualifying event and check for duplicates.
- Report merge SHA, site and Worker deployment status, priority setting and owner activation separately. A one-minute refresh reads the published feed. Individual shop checks have their own schedules.

## Evidence at handoff

740 backend tests passed before integrating the latest default branch. After integration, 122 targeted backend checks, 539 frontend and bot tests, and 26 browser checks passed. The site and Worker built. Telegram delivery used mocks. Production deployment, owner activation and a real Telegram delivery remain unverified.
