#!/usr/bin/env bash
# What only the history can show about a branch: check-branch.sh authors|data
# Needs DEFAULT, the default branch. There it only tells. Every other branch is judged by the same
# rules, whatever files it holds: a branch cannot say of itself that it is to be spared.
set -euo pipefail

if [ "$(git rev-parse HEAD)" = "$(git rev-parse "origin/$DEFAULT")" ]; then
  strict=false
  base=$(git rev-parse --verify --quiet HEAD^1 || true)
else
  strict=true
  base=$(git merge-base "origin/$DEFAULT" HEAD || true)
fi
if [ -z "$base" ]; then
  echo "::notice::There is nothing to compare with"
  exit 0
fi

case $1 in
  authors)
    # The repository is public, and so is every address in it for good. Never print one.
    found=0
    while read -r commit author committer; do
      for address in "$author" "$committer"; do
        case $address in
          *@users.noreply.github.com | noreply@github.com | noreply@anthropic.com) ;;
          *)
            level=warning
            [ "$strict" = false ] || level=error
            echo "::$level::Commit ${commit:0:10} carries a mail address that is not a noreply one. See SECURITY.md"
            found=1
            break
            ;;
        esac
      done
    done < <(git log --format='%H %ae %ce' "$base..HEAD")
    [ "$strict" = false ] || exit "$found"
    ;;
  data)
    if git diff --quiet "$base" HEAD -- data games research/also_at.json; then
      echo "No data changed"
      exit 0
    fi
    REVIEWED=$(git log --format='%(trailers:key=Reviewed-Data,valueonly,separator=%x20)' "$base..HEAD" | grep . | head -3 | tr '\n' ' ' || true)
    export REVIEWED
    code=0
    cd backend
    for game in naruto one-piece; do
      echo "== $game"
      NT_GAME=$game uv run --no-sync python -m ntintel.research review "$base" || code=1
    done
    [ "$strict" = false ] || exit "$code"
    ;;
esac
