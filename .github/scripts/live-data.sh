#!/usr/bin/env bash
# Keeps the monitoring's files on their own branch: live-data.sh load|save DIRECTORY
# The branch always holds a single commit, because the files carry their own history.
set -euo pipefail

action=$1 directory=$2 branch=live-data
remote=${LIVE_DATA_REMOTE:-$GITHUB_SERVER_URL/$GITHUB_REPOSITORY.git}
mkdir -p "$directory"

case $action in
  load)
    # Exit code 2 means there is no such branch yet. Any other failure must stop the run:
    # starting over would replace the history with an empty one.
    code=0
    git ls-remote --exit-code --heads "$remote" "$branch" > /dev/null || code=$?
    if [ "$code" = 2 ]; then
      echo "First pass: no $branch branch yet"
      exit 0
    fi
    [ "$code" = 0 ] || exit "$code"
    copy=$(mktemp -d)
    git clone --quiet --depth 1 --branch "$branch" "$remote" "$copy"
    rm -rf "$copy/.git"
    cp -R "$copy/." "$directory/"
    ;;
  save)
    cd "$directory"
    rm -rf .git  # A pass may save twice.
    git init --quiet --initial-branch "$branch"
    # Naruto's files are at the top, and every other game has a folder with files of the same names.
    for game in . */; do
      compgen -G "$game/*.json" > /dev/null || continue
      git add -- "$game"/*.json
      if [ -d "$game/reports" ]; then git add -- "$game"/reports/*.json; fi
      if [ -d "$game/evidence" ]; then git add -- "$game/evidence"; fi
    done
    git -c user.name="github-actions[bot]" \
      -c user.email="41898282+github-actions[bot]@users.noreply.github.com" \
      commit --quiet --message "Monitoring pass, $(date -u +%FT%RZ)"
    if [ -n "${GITHUB_TOKEN:-}" ]; then
      # In the environment, not in the command line or the address, where logs could show it.
      export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0="http.$remote.extraheader"
      GIT_CONFIG_VALUE_0="AUTHORIZATION: basic $(printf 'x-access-token:%s' "$GITHUB_TOKEN" | base64 -w0)"
      export GIT_CONFIG_VALUE_0
    fi
    git push --quiet --force "$remote" "HEAD:refs/heads/$branch"
    ;;
esac
