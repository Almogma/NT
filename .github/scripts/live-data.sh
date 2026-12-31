#!/usr/bin/env bash
# Keeps the monitoring's files on their own branch:
#   live-data.sh load DIRECTORY            fetches them, and mends from the backup what is damaged
#   live-data.sh save DIRECTORY            checks and publishes them
#   live-data.sh backup                    once a day, copies what is published to the backup branch
#   live-data.sh restore DIRECTORY [DAY]   fetches a day's copy, such as 2026-12-31, or the newest
# live-data always holds a single commit, because the files carry their own history. The backup
# branch does too: a folder for each of the last 14 days. ARCHITECTURE.md says how to go back.
set -euo pipefail

action=$1 directory=${2:-} day=${3:-}
branch=live-data backup=live-data-backup days=14
remote=${LIVE_DATA_REMOTE:-$GITHUB_SERVER_URL/$GITHUB_REPOSITORY.git}
backend=$(cd "$(dirname "${BASH_SOURCE[0]}")/../../backend" && pwd)
bot=(-c user.name="github-actions[bot]"
  -c user.email="41898282+github-actions[bot]@users.noreply.github.com")
if [ -n "$directory" ]; then
  mkdir -p "$directory"
  directory=$(cd "$directory" && pwd)
fi

keep() { (cd "$backend" && uv run --no-sync python -m ntintel.keep "$@"); }

exists() {
  # Exit code 2 means there is no such branch. Any other failure must stop the run: starting over
  # would replace the history with an empty one.
  local code=0
  git ls-remote --exit-code --heads "$remote" "refs/heads/$1" > /dev/null || code=$?
  [ "$code" = 0 ] || [ "$code" = 2 ] || exit "$code"
  [ "$code" = 0 ]
}

sign_in() {
  [ -n "${GITHUB_TOKEN:-}" ] || return 0
  # In the environment, not in the command line or the address, where logs could show it.
  export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0="http.$remote.extraheader"
  GIT_CONFIG_VALUE_0="AUTHORIZATION: basic $(printf 'x-access-token:%s' "$GITHUB_TOKEN" | base64 -w0)"
  export GIT_CONFIG_VALUE_0
}

copies() {  # Puts the backup branch into a new folder and prints where.
  local place
  place=$(mktemp -d)
  git clone --quiet --depth 1 --branch "$backup" "$remote" "$place"
  echo "$place"
}

mend() {  # From the newest copy that helps.
  local place name
  place=$(copies)
  while read -r name; do
    if keep mend "$directory" "$place/$name"; then return 0; fi
  done < <(ls "$place" | sort -r)
  return 1
}

case $action in
  load)
    if ! exists "$branch"; then
      if exists "$backup"; then
        echo "::warning::The branch $branch is gone. Going on from the newest copy."
        place=$(copies)
        cp -R "$place/$(ls "$place" | sort | tail -1)/." "$directory/"
        keep look "$directory" || mend
        exit 0
      fi
      if [ "${FIRST_PASS:-}" != true ]; then
        echo "::error::There is no $branch branch. In a new repository set the variable NT_FIRST_PASS to true for one pass."
        exit 1
      fi
      echo "First pass: no $branch branch yet"
      exit 0
    fi
    copy=$(mktemp -d)
    git clone --quiet --depth 1 --branch "$branch" "$remote" "$copy"
    rm -rf "$copy/.git"
    cp -R "$copy/." "$directory/"
    code=0
    keep look "$directory" || code=$?
    if [ "$code" = 3 ]; then
      if exists "$backup"; then mend; else keep mend "$directory"; fi
    elif [ "$code" != 0 ]; then
      exit "$code"
    fi
    ;;
  save)
    keep check "$directory"
    cd "$directory"
    rm -rf .git  # A pass may save twice.
    git init --quiet --initial-branch "$branch"
    # Naruto's files are at the top, and every other game has a folder with files of the same names.
    for game in . */; do
      compgen -G "$game/*.json" > /dev/null || continue
      git add -- "$game"/*.json
      for folder in reports archive; do
        if compgen -G "$game/$folder/*.json" > /dev/null; then git add -- "$game/$folder"/*.json; fi
      done
      if [ -d "$game/evidence" ]; then git add -- "$game/evidence"; fi
    done
    git "${bot[@]}" commit --quiet --message "Monitoring pass, $(date -u +%FT%RZ)"
    sign_in
    git push --quiet --force "$remote" "HEAD:refs/heads/$branch"
    ;;
  backup)
    today=$(date -u +%F)
    cd "$(mktemp -d)"
    git init --quiet --bare
    : > folders
    if exists "$backup"; then
      # Only the commit: most passes find that today's copy is there.
      git fetch --quiet --depth 1 --filter=tree:0 "$remote" "refs/heads/$backup"
      if [ "$(git log -1 --format=%s FETCH_HEAD)" = "Copies until $today" ]; then exit 0; fi
      cd "$(mktemp -d)"
      git init --quiet --bare
      git fetch --quiet --depth 1 "$remote" "refs/heads/$backup:refs/heads/before"
      git ls-tree before | grep -v "	$today\$" | sort -t "	" -k 2 | tail -n $((days - 1)) > folders || true
    fi
    git fetch --quiet --depth 1 "$remote" "refs/heads/$branch:refs/heads/now"
    printf '040000 tree %s\t%s\n' "$(git rev-parse 'now^{tree}')" "$today" >> folders
    commit=$(git "${bot[@]}" commit-tree "$(git mktree < folders)" -m "Copies until $today")
    sign_in
    git push --quiet --force "$remote" "$commit:refs/heads/$backup"
    echo "Copied. The backup holds $(wc -l < folders) days."
    ;;
  restore)
    if [ -n "$(ls -A "$directory")" ]; then
      echo "::error::Restore into an empty folder"
      exit 1
    fi
    place=$(copies)
    [ -n "$day" ] || day=$(ls "$place" | sort | tail -1)
    if ! [[ $day =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ && -d "$place/$day" ]]; then
      echo "::error::There is no copy of that day. There are: $(ls "$place" | tr '\n' ' ')"
      exit 1
    fi
    cp -R "$place/$day/." "$directory/"
    keep check "$directory"
    echo "::notice::Restored the copy of $day"
    ;;
  *)
    echo "Unknown action: $action" >&2
    exit 2
    ;;
esac
