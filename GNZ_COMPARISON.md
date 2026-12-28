# GnzBot comparison and handoff for Claude

Reviewed GnzBot acfcfe3 statically against NT b109974. No legacy code was run.
This branch adds an offline diagnostic only. No scheduling, worker or deployment changes.

## What created the sense of immediacy

- GnzBot main.py lines 119–166 reads a new releases page, matches link text and sends a Telegram message as soon as a keyword matches. A link alone cannot prove inventory.
- The normal loop sleeps 300 seconds after the check returns. The 20-second loop repeats a captured list without refreshing availability. An acknowledgement skips that product in memory. The handler at lines 189–203 does not exit the alert loop, so even acknowledging every item can leave the main scan blocked.
- NT runs quick dispatch on a three-minute target when configured. Individual watches take turns. A successful check, publication and bot delivery each have a separate clock. NT already has product and unit matching, confidence checks, cooldowns, a persistent delivery queue and an owner-only opt-in radar.

## Snapshot at 2026-12-28 16:00:42 UTC

Measured live-data 90a719b at commit time. Each row counts distinct quick watch IDs. Shared URLs can cover multiple units. Counts measure age of successful readings, independent of whether the full or quick pass performed the check. A failed latest attempt takes precedence.

| Game | Total | Up to 5 min | Over 5 through 15 min | Over 15 min | Failed | Waiting |
|---|---:|---:|---:|---:|---:|---:|
| Naruto | 34 | 16 | 5 | 5 | 8 | 0 |
| One Piece | 24 | 14 | 3 | 5 | 0 | 2 |

A single snapshot cannot measure average scan frequency, sellout time or Telegram delivery latency.
To repeat from the repository root with the latest published snapshot, use a single revision for both games.

```bash
set -e
git fetch origin live-data
rev=$(git rev-parse FETCH_HEAD)
at=$(git show -s --format=%cI "$rev")
folder=$(mktemp -d)
cd backend
for file in state.json one-piece/state.json; do
  echo "$file"
  git show "$rev:$file" > "$folder/state.json"
  uv run --locked python -m ntintel.quick_audit "$folder/state.json" --at "$at"
done
uv run --locked pytest -q tests/test_quick_audit.py tests/test_radar_priority.py
```

Omit --at to include publication lag in the age. Keep the raw state local.

## Recommended integration

1. Sample several passes. Investigate repeatedly failed watches before adjusting priority. Track the elapsed time from check to publication and from publication to confirmed Telegram delivery separately.
2. Reuse the owner's existing radar queue. If requested, add an opt-in acknowledgement for one opening event, with one reminder after two minutes only if a newer successful reading still confirms the same unit is open. Cancel on closure, conflict, expiry, quiet hours or opt-out. Persist the acknowledgement by event ID so a future restock can alert again. A reminder should never block scanning.
3. Keep keyword matches as discovery leads. Preserve Game Nerdz search-only rules in research/places.json. Use approved notification sources for independent evidence. Keep credentials in the existing Worker secret store.

No separate always-on bot is needed for this diagnostic. Merge independently of any future reminder implementation.
