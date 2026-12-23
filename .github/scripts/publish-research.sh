#!/usr/bin/env bash
# Puts a research branch's data on the default branch, if the rules allow it.
# Needs SHA, CHECKS and DEFAULT. Leaves OUTCOME and REASON in the environment of the next steps.
set -euo pipefail

finish() {
  # One line only: a line break would let the text set other variables.
  printf 'OUTCOME=%s\nREASON=%s\n' "$1" "$(tr '\r\n' '  ' <<< "${2:-}" | cut -c1-280)" >> "$GITHUB_ENV"
  echo "$1 ${2:-}"
  exit 0
}
research() { (cd backend && uv run --no-sync python -m ntintel.research "$@" 2> "$RUNNER_TEMP/refusals"); }
reasons() { grep -v '^warning' "$RUNNER_TEMP/refusals" | head -3; }

git show "$SHA:research/run.json" > "$RUNNER_TEMP/run.json"
[ "$CHECKS" = success ] || finish refused "The checks of the research branch ended with: $CHECKS"

base=$(git rev-parse HEAD)
# Before anything from the branch is checked out: afterwards its code could be the one to judge.
research files "$base" "$SHA" || finish refused "$(reasons)"
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git merge --squash "$SHA" > /dev/null 2>&1 || {
  git reset --quiet --hard "$base"
  finish refused "The data changed in the meantime and could not be merged"
}
# The record goes to the run log, not into the history.
git rm --quiet --force --ignore-unmatch research/run.json
[ -n "$(git diff --cached --name-only "$base")" ] || finish unchanged

if ! summary=$(research check "$base"); then
  git reset --quiet --hard "$base"
  finish refused "$(reasons)"
fi
git commit --quiet --message "Daily research: $summary"
git push --quiet origin "HEAD:refs/heads/$DEFAULT" || finish refused "The default branch moved while publishing"
finish published
