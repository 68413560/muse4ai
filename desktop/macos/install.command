#!/bin/bash
# Muse4AI for macOS (experimental): installs the Muse4AI.app that sits beside this file.
#   1. asks this user's running Muse4AI to quit (the app asks first when jobs are still running)
#   2. copies the new app next to the installed one and clears the download quarantine. A build signed with an Apple
#      developer ID keeps that signature; any other build is signed ad hoc on this Mac (macOS refuses to start an
#      app whose signature no longer matches)
#   3. only when that worked, puts it in place of the installed copy   4. opens it
# It installs to /Applications, or to ~/Applications when this account may not write there.
# Your data (~/Library/Application Support/MuseStudio) is not touched.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
src="$here/Muse4AI.app"
if [ ! -d "$src" ]; then
  echo "Muse4AI.app is not in this folder: $here" >&2
  exit 1
fi
# The package has to be whole before anything on this Mac is touched: macOS signs an empty shell without complaint.
whole() { [ -x "$1/Contents/MacOS/Muse4AI" ] && [ -s "$1/Contents/Resources/app.asar" ] && [ -s "$1/Contents/Info.plist" ]; }
if ! whole "$src"; then
  echo "This copy of Muse4AI.app is incomplete. Download the zip again and unzip it with Finder." >&2
  exit 1
fi

# MUSE4AI_APPS_DIR installs into another folder and MUSE4AI_NO_OPEN=1 skips opening: the CI smoke test uses both.
apps="${MUSE4AI_APPS_DIR:-/Applications}"
if [ -z "${MUSE4AI_APPS_DIR:-}" ] && [ ! -w "$apps" ]; then
  apps="$HOME/Applications"
  echo "This account may not change /Applications: installing to $apps instead."
fi
mkdir -p "$apps"
dst="$apps/Muse4AI.app"
new="$apps/.Muse4AI.installing.$$.app"
old="$apps/.Muse4AI.previous.$$.app"

# Only this user's copy: another person signed in on this Mac keeps theirs.
running() { pgrep -xu "$(id -u)" Muse4AI >/dev/null 2>&1; }
if running; then
  echo "Asking the running Muse4AI to quit ..."
  for app in "$dst" "/Applications/Muse4AI.app" "$HOME/Applications/Muse4AI.app" "$src"; do
    bin="$app/Contents/MacOS/Muse4AI"
    if [ -x "$bin" ]; then
      "$bin" --quit >/dev/null 2>&1 || true
      break
    fi
  done
  for _ in $(seq 1 30); do
    running || break
    sleep 1
  done
fi
if running; then
  echo "Muse4AI is still running. Quit it (menu bar icon > Quit) and run this again." >&2
  exit 1
fi

# What an interrupted earlier run left behind: a half-made copy is removed, a set-aside app with nothing in its place goes back.
for stale in "$apps"/.Muse4AI.previous.*.app; do
  [ -e "$stale" ] || continue
  if [ -e "$dst" ]; then rm -rf "$stale"; else mv "$stale" "$dst"; fi
done
rm -rf "$apps"/.Muse4AI.installing.*.app

echo "Installing Muse4AI to $apps ..."
trap 'rm -rf "$new"' EXIT
ditto "$src" "$new"
xattr -cr "$new"
# Apple's signature and notarization ticket must stay as they are: signing again here would throw them away.
team="$(codesign -dv --verbose=2 "$new" 2>&1 | sed -n 's/^TeamIdentifier=//p' || true)"
if [ -n "$team" ] && [ "$team" != "not set" ]; then
  echo "Signed with an Apple developer ID (team $team): keeping that signature."
else
  codesign --force --deep --sign - "$new"
fi
codesign --verify --deep --strict "$new"
whole "$new"
# Only now is the installed copy replaced, so a full disk or a failed signature leaves it as it was.
if [ -e "$dst" ]; then mv "$dst" "$old"; fi
if ! mv "$new" "$dst"; then
  if [ -e "$old" ]; then mv "$old" "$dst"; fi
  echo "The new app could not be put in place. The copy you had is still there." >&2
  exit 1
fi
rm -rf "$old"
trap - EXIT
if [ -n "${MUSE4AI_NO_OPEN:-}" ]; then
  echo "Done: $dst"
else
  echo "Done. Opening Muse4AI."
  open "$dst"
fi
