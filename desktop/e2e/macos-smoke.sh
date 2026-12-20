#!/bin/bash
# Smoke test for the experimental macOS zip (issue #29), run on a macOS runner by .github/workflows/windows-release.yml:
#   A. unpack the zip the way Finder does, check the ad hoc signature and the bundle id, run the bundled command line,
#      start the app once, see its window load, quit it the way `Muse4AI --quit` does;
#   B. run "Install Muse4AI.command" into a folder of its own (never /Applications here): a first install, the same
#      again over a running copy (it has to ask that copy to quit and replace it), then an incomplete package and
#      one whose signature cannot be made, which both must leave the installed app as it was. The data folder has
#      to survive all of it.
# CI only: it starts the app on this account's real data folder and sends --quit to a running copy.
# Usage: bash e2e/macos-smoke.sh release/Muse4AI-<version>-mac-arm64.zip <version> [adhoc|developer-id]
# With developer-id the app must also be accepted by Gatekeeper as notarized, and the install script must keep
# Apple's signature instead of signing again.
set -euo pipefail
if [ -z "${CI:-}" ]; then
  echo "macos-smoke.sh runs on a CI runner only: it uses this account's real Muse4AI data and quits a running copy." >&2
  exit 2
fi
zip=$1
version=$2
signing=${3:-adhoc}
port=9333
work=$(mktemp -d)
data="$HOME/Library/Application Support/MuseStudio"
pid=""
fail() {
  echo "FAIL: $*" >&2
  find "$data" -name '*.log' -print -exec tail -n 40 {} \; 2>/dev/null || true
  [ -n "$pid" ] && kill "$pid" 2>/dev/null || true
  exit 1
}
# start <app> <log>: starts the app in the background (its pid in $pid) and waits until its window has loaded.
start() {
  "$1/Contents/MacOS/Muse4AI" --remote-debugging-port=$port >"$2" 2>&1 &
  pid=$!
  for _ in $(seq 1 90); do
    kill -0 "$pid" 2>/dev/null || { cat "$2" >&2; fail "the app exited on start"; }
    if curl -s --max-time 2 "http://127.0.0.1:$port/json/list" | grep -q 'index.html'; then return 0; fi
    sleep 1
  done
  cat "$2" >&2
  fail "the window did not load index.html within 90 s"
}
# gone <seconds>: waits until the app started last has ended.
gone() {
  for _ in $(seq 1 "$1"); do
    kill -0 "$pid" 2>/dev/null || { pid=""; return 0; }
    sleep 1
  done
  return 1
}

# ---------------------------------------------------------------- A. the zip as it is
ditto -x -k "$zip" "$work"
top=$(find "$work" -mindepth 1 -maxdepth 1 -type d -name 'Muse4AI-*-mac-*')
app="$top/Muse4AI.app"
[ -d "$app" ] || fail "no Muse4AI.app in the zip"
[ -x "$top/Install Muse4AI.command" ] || fail "Install Muse4AI.command is missing or not executable"
[ -f "$top/README.txt" ] || fail "README.txt is missing"
codesign --verify --deep --strict "$app" || fail "the app's signature does not verify"
id=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$app/Contents/Info.plist")
[ "$id" = "vn.musestudio.app" ] || fail "bundle id is $id"
short=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$app/Contents/Info.plist")
[ "$short" = "$version" ] || fail "the app says version $short, want $version"
build=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleVersion' "$app/Contents/Info.plist")
echo "$build" | grep -Eq '^[0-9]+(\.[0-9]+){0,2}$' || fail "CFBundleVersion is '$build', want numbers only"
team() { codesign -dv --verbose=2 "$1" 2>&1 | sed -n 's/^TeamIdentifier=//p'; }
want_team=$(team "$app")
if [ "$signing" = "developer-id" ]; then
  [ -n "$want_team" ] && [ "$want_team" != "not set" ] || fail "the app has no developer team in its signature"
  codesign -dv --verbose=2 "$app" 2>&1 | grep -q 'flags=.*runtime' || fail "the app is not signed with the hardened runtime"
  spctl --assess --type execute -vv "$app" 2>&1 | tee "$work/spctl.log"
  grep -q 'source=Notarized Developer ID' "$work/spctl.log" || fail "Gatekeeper does not see a notarized Developer ID app"
  xcrun stapler validate "$app" || fail "no notarization ticket is stapled to the app"
  echo "PASS signed by team $want_team, hardened runtime, notarized, ticket stapled"
else
  [ "$want_team" = "not set" ] || fail "an ad hoc build carries a developer team: $want_team"
fi
echo "PASS unpacked, signature verifies, bundle id $id, version $short (build $build)"

cli="$app/Contents/Resources/cli/muse4ai"
out=$(env -u ELECTRON_RUN_AS_NODE PATH=/usr/bin:/bin "$cli" --version) || fail "the bundled muse4ai did not run"
[ "$out" = "$version" ] || fail "muse4ai --version printed '$out', want '$version'"
echo "PASS bundled muse4ai runs with the app's runtime (no Node.js on PATH): $out"

start "$app" "$work/app.log"
[ -d "$data" ] || fail "no data folder at $data"
echo "PASS the app started, its window loaded, data folder is $data"
"$app/Contents/MacOS/Muse4AI" --quit || fail "Muse4AI --quit returned an error"
gone 30 || fail "the app was still running 30 s after --quit"
echo "PASS Muse4AI --quit ended the running copy"

# ---------------------------------------------------------------- B. the install script
apps="$work/Applications"
inst="$apps/Muse4AI.app"
marker="$data/smoke-marker.txt"
echo "kept" >"$marker"
install() { MUSE4AI_APPS_DIR="$apps" MUSE4AI_NO_OPEN=1 bash "$1/Install Muse4AI.command"; }
only_the_app() { [ "$(ls -A "$apps")" = "Muse4AI.app" ]; }

install "$top" || fail "the install script failed on a first install"
codesign --verify --deep --strict "$inst" || fail "the installed app's signature does not verify"
only_the_app || fail "the install left something else in $apps: $(ls -A "$apps")"
[ "$(team "$inst")" = "$want_team" ] || fail "the install changed who signed the app: $(team "$inst"), was $want_team"
if [ "$signing" = "developer-id" ]; then xcrun stapler validate "$inst" || fail "the installed app lost its notarization ticket"; fi
echo "PASS first install: signed app in place, nothing left behind"

start "$inst" "$work/app2.log"
install "$top" || fail "the install script failed over a running copy"
gone 5 || fail "the install replaced the app while the old copy was still running"
codesign --verify --deep --strict "$inst" || fail "the app's signature does not verify after installing over it"
only_the_app || fail "installing over a copy left something else in $apps: $(ls -A "$apps")"
start "$inst" "$work/app3.log"
"$inst/Contents/MacOS/Muse4AI" --quit || fail "Muse4AI --quit returned an error after the second install"
gone 30 || fail "the reinstalled app was still running 30 s after --quit"
echo "PASS install over a running copy: it was asked to quit, replaced, and the new copy starts and quits"

# Two packages that must not be installed; after each the installed app has to be the one from before, still valid.
before=$(stat -f '%i' "$inst")
unchanged() {
  [ "$(stat -f '%i' "$inst")" = "$before" ] || fail "$1: the installed app was replaced"
  codesign --verify --deep --strict "$inst" || fail "$1: the installed app was damaged"
  only_the_app || fail "$1: something else was left in $apps: $(ls -A "$apps")"
}
# 1. incomplete: an app folder with no program in it (a download that was cut, or unzipped by a tool that drops files)
broken="$work/incomplete"
mkdir -p "$broken/Muse4AI.app/Contents"
cp "$top/Install Muse4AI.command" "$broken/"
cp "$app/Contents/Info.plist" "$broken/Muse4AI.app/Contents/Info.plist"
if install "$broken" >"$work/incomplete.log" 2>&1; then cat "$work/incomplete.log" >&2; fail "an incomplete package was installed"; fi
unchanged "incomplete package"
# 2. whole, but with a stray file in the bundle root, which macOS refuses to sign: the failure comes after the copy
broken="$work/unsignable"
mkdir -p "$broken"
cp "$top/Install Muse4AI.command" "$broken/"
ditto "$app" "$broken/Muse4AI.app"
echo "stray" >"$broken/Muse4AI.app/stray.txt"
if install "$broken" >"$work/unsignable.log" 2>&1; then cat "$work/unsignable.log" >&2; fail "a package that cannot be signed was installed"; fi
unchanged "unsignable package"
[ "$(cat "$marker")" = "kept" ] || fail "the data folder was touched"
rm -f "$marker"
echo "PASS an incomplete package and an unsignable one are both refused; the installed app and the data folder stay as they were"
