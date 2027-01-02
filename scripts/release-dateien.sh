#!/usr/bin/env bash
# Hängt die Vermittler-Programme an ein Release: scripts/release-dateien.sh vX.Y.Z <Ordner mit gebauten Dateien>
# Vision verlinkt immer das neueste Release. Ist ein Programm diesmal nicht gebaut worden, kommt es deshalb aus dem letzten Release, das es hat.
set -euo pipefail
tag="$1"; dir="$2"; mkdir -p "$dir"
for f in mac-apple.zip mac-intel.zip windows.exe linux-x64.tar.gz linux-arm64.tar.gz; do
  f="Vision-Vermittler-$f"
  if [ ! -f "$dir/$f" ]; then
    echo "::warning::$f wurde nicht gebaut, nehme das vorige."
    old="$(gh api "repos/$GITHUB_REPOSITORY/releases?per_page=100" --jq "[.[] | select(.tag_name != \"$tag\" and any(.assets[]; .name == \"$f\"))][0].tag_name // empty")"
    [ -n "$old" ] || { echo "::warning::$f gibt es noch in keinem Release."; continue; }
    gh release download "$old" --repo "$GITHUB_REPOSITORY" --pattern "$f" --dir "$dir"
  fi
  gh release upload "$tag" "$dir/$f" --repo "$GITHUB_REPOSITORY" --clobber
done
