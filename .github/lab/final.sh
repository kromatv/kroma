#!/usr/bin/env bash
# final.sh NAME BEFORE AFTER SERVER LISTED   the code that merges: an update, the player out of reach, new downloads
LISTED=$5; set -- "$1" "$2" "$3" "$4"
source "$(dirname "$0")/ground.sh"
TAP="$HERE/files-tap"
xcrun simctl boot "$DEVICE"; xcrun simctl bootstatus "$DEVICE" -b > /dev/null; sleep 6
(cd "$TAP" && xcodegen generate > /tmp/xcodegen.log 2>&1 || tail -5 /tmp/xcodegen.log
 xcodebuild build-for-testing -project FilesTap.xcodeproj -scheme FilesTap -destination "id=$DEVICE" \
   -derivedDataPath /tmp/files-dd CODE_SIGNING_ALLOWED=NO > /tmp/files-build.log 2>&1 || grep -E "error:" /tmp/files-build.log | head)
hand() {
  (cd "$TAP" && TEST_RUNNER_LAB_OUT="$OUT" TEST_RUNNER_LAB_STEP="$1" TEST_RUNNER_LAB_DOCS="$DATA/Documents" xcodebuild test-without-building \
    -project FilesTap.xcodeproj -scheme FilesTap -destination "id=$DEVICE" -derivedDataPath /tmp/files-dd \
    -only-testing:"FilesTap/FilesTap/$2" > "$OUT/hand-$1.log" 2>&1)
  grep -E "error:|LAB" "$OUT/hand-$1.log" | cut -c1-200 | uniq | head -30
}
up() {
  rm -f "$WORK/state.json"
  SIMCTL_CHILD_OS_ACTIVITY_DT_MODE=YES xcrun simctl launch --console "$DEVICE" "$ID" > "$OUT/$1.console" 2>&1 & CONSOLE=$!
  until_state "s['loaded'] and s['status'] == 'signedIn'" 40
}
at() { python3 -c "import json; print(json.load(open('$WORK/state.json'))['at'])"; }
look() { sleep "$2"; shot "$1"; echo "  $1: route $(at)"; }
url() { xcrun simctl openurl "$DEVICE" "file://$(python3 -c 'import sys,urllib.parse; print(urllib.parse.quote(sys.argv[1]))' "$1")"; }
go() { ask "{\"act\":\"go\",\"to\":\"$1\"}"; }
down() { grep -iE "attempt|hierarchy|presentation|unbalanced|topDismissed" "$OUT/$1.console" | cut -c1-260 | sort | uniq -c | head -6; close_app; wait "$CONSOLE" 2>/dev/null; }
dress() { xcrun simctl ui "$DEVICE" appearance "$1"; sleep 1; }
take_four() {
  open_app; until_state "s['status'] == 'signedOut'" 60
  ask '{"act":"signIn"}'; until_state "s['status'] == 'signedIn'" 40
  ask '{"act":"download"}'; until_state "len(s['entries']) == 4" 150; sleep 12; said; close_app; where
}
away() {
  echo "=== $1"; up "$1"; go /downloads
  if [ "${2:-}" = row ]; then sleep 9; hand "$1" testTapsHeat; else sleep 14; url "$FILM"; look "$1" 7; fi
  [ "${2:-}" = tree ] && hand "$1" testTree
  down "$1"
}

serve
curl -s -XPOST http://127.0.0.1:4040/api/auth/register -H 'content-type: application/json' \
  -d '{"email":"lab@kroma.lan","username":"Lab","password":"lab-password-1"}' | cut -c1-20; echo
echo "=== the build of #2174 downloads four titles"
xcrun simctl install "$DEVICE" "$LISTED" || exit 1
take_four; films note "$WORK/films.json"

echo "=== the update, out of reach"
unserve
xcrun simctl install "$DEVICE" "$BEFORE" || exit 1
where; open_app; until_state "s['loaded'] and s['status'] == 'signedIn' and len(s['entries']) == 4" 40; said
for _ in $(seq 20); do films check "$WORK/films.json" quiet > /dev/null && break; sleep 2; done
films check "$WORK/films.json"; close_app
echo "=== the update, in reach"
serve; open_app; until_state "s['loaded'] and sum(e['previews'] for e in s['entries']) >= 4" 90; sleep 3; said
films check "$WORK/films.json"; close_app; unserve

FILM="$DATA/Documents/Heat (1995).kmov"
dress light; away before-light-1; away before-light-2; away before-light-3 tree; away before-light-row row
dress dark; away before-dark-1
xcrun simctl install "$DEVICE" "$AFTER" || exit 1; where; FILM="$DATA/Documents/Heat (1995).kmov"
dress light; away after-light-1; away after-light-2; away after-light-3 tree; away after-light-4; away after-light-row row
dress dark; away after-dark-1; dress light

echo "=== a new phone downloads four titles"
xcrun simctl uninstall "$DEVICE" "$ID"; serve
xcrun simctl install "$DEVICE" "$AFTER" || exit 1
take_four; films note "$WORK/new.json"; films check "$WORK/new.json"
hand posters testPosters
FILM="$DATA/Documents/Heat (1995).kmov"
up new-heat; go /downloads; sleep 6; url "$FILM"; look new-heat 7; down new-heat; unserve
find ~/Library/Logs/DiagnosticReports \( -name 'KROMA*' -o -name 'KromaFilm*' \) -exec cp {} "$OUT/" \; 2>/dev/null
ls "$OUT" | wc -l
