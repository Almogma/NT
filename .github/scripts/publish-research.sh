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

refuse() {
  git reset --quiet --hard "$base"
  finish refused "$1"
}

git show "$SHA:research/run.json" > "$RUNNER_TEMP/run.json"
if [ "$CHECKS" != success ]; then
  # The rules often know why, because the checks hold a branch to the same ones.
  base=$(git rev-parse HEAD)
  { research files "$base" "$SHA" && research merge "$SHA" && research check "$base"; } > /dev/null || true
  refuse "The checks of the research branch ended with: $CHECKS. $(reasons)"
fi
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"

# The second time is for when someone else published meanwhile.
for try in 1 2; do
  base=$(git rev-parse HEAD)
  # Nothing of the branch is ever checked out: afterwards its code could be the one to judge.
  research files "$base" "$SHA" || refuse "$(reasons)"
  # Record by record, for two runs that each add one do so at the same place of the file.
  research merge "$SHA" || refuse "The data changed in the meantime and could not be merged: $(reasons)"
  [ -n "$(git status --porcelain -- data games)" ] || finish unchanged
  summary=$(research check "$base") || refuse "$(reasons)"
  git add -- data games
  git commit --quiet --message "Daily research: $summary"
  if git push --quiet origin "HEAD:refs/heads/$DEFAULT"; then finish published; fi
  [ "$try" = 1 ] || break
  echo "The default branch moved. Joining with what is there now."
  git fetch --quiet origin "$DEFAULT"
  git reset --quiet --hard FETCH_HEAD
done
refuse "The default branch moved while publishing"
