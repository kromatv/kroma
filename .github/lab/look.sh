#!/usr/bin/env bash
# look.sh NAME BEFORE AFTER SERVER   does the player show, in the light look and in the dark one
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
down() { grep -iE "attempt|hierarchy|presentation|already presenting|unbalanced" "$OUT/$1.console" | cut -c1-320 | sort | uniq -c | head -6; close_app; wait "$CONSOLE" 2>/dev/null; }
at_once() { echo "=== $1"; up "$1"; go /downloads; sleep 9; go "/player/$ID_OF"; look "$1" 7; down "$1"; }
dress() { xcrun simctl ui "$DEVICE" appearance "$1"; sleep 1; }

serve
curl -s -XPOST http://127.0.0.1:4040/api/auth/register -H 'content-type: application/json' \
  -d '{"email":"lab@kroma.lan","username":"Lab","password":"lab-password-1"}' | cut -c1-20; echo
xcrun simctl install "$DEVICE" "$BEFORE" || exit 1
open_app; until_state "s['status'] == 'signedOut'" 60
ask '{"act":"signIn"}'; until_state "s['status'] == 'signedIn'" 40
ask '{"act":"download"}'; until_state "len(s['entries']) == 4" 150; sleep 12; said; close_app; where
ID_OF=$(python3 -c "import json; print(next(e['id'] for e in json.load(open('$WORK/state.json'))['entries'] if e['title'] == 'Heat'))")

dress light; at_once before-light-1; at_once before-light-2
dress dark; at_once before-dark-1; at_once before-dark-2
dress light
echo "=== before, by hand, in the light look"
up before-hand; go /downloads; sleep 5; hand before-hand testAgainAndAgain; down before-hand

xcrun simctl install "$DEVICE" "$AFTER" || exit 1; where
at_once after-light-1; at_once after-light-2
unserve; at_once after-light-away; serve
echo "=== after, by hand, in the light look"
up after-hand; go /downloads; sleep 5; hand after-hand testAgainAndAgain; down after-hand
dress dark; at_once after-dark-1; dress light

echo "=== posters"
hand posters testPosters
echo "=== Files"
xcrun simctl openurl "$DEVICE" "shareddocuments://$(python3 -c 'import sys,urllib.parse; print(urllib.parse.quote(sys.argv[1]))' "$DATA/Documents/Heat (1995).kmov")"; sleep 8; shot files-0
hand files testFilesHoldsThem; echo "  route $(at 2>/dev/null)"; shot files-9; close_app
find ~/Library/Logs/DiagnosticReports \( -name 'KROMA*' -o -name 'KromaFilm*' \) -exec cp {} "$OUT/" \; 2>/dev/null
ls "$OUT"
