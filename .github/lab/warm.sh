#!/usr/bin/env bash
# warm.sh NAME APP APP SERVER   where a download opens when the app is already up
source "$(dirname "$0")/ground.sh"
TAP="$HERE/files-tap"
xcrun simctl boot "$DEVICE"; xcrun simctl bootstatus "$DEVICE" -b > /dev/null; sleep 6
(cd "$TAP" && xcodegen generate > /tmp/xcodegen.log 2>&1 || tail -5 /tmp/xcodegen.log
 xcodebuild build-for-testing -project FilesTap.xcodeproj -scheme FilesTap -destination "id=$DEVICE" \
   -derivedDataPath /tmp/files-dd CODE_SIGNING_ALLOWED=NO > /tmp/files-build.log 2>&1 || grep -E "error:" /tmp/files-build.log | head)
hand() {
  (cd "$TAP" && TEST_RUNNER_LAB_OUT="$OUT" TEST_RUNNER_LAB_STEP="$1" xcodebuild test-without-building -project FilesTap.xcodeproj \
    -scheme FilesTap -destination "id=$DEVICE" -derivedDataPath /tmp/files-dd -only-testing:"FilesTap/FilesTap/$2" > "$OUT/hand-$1.log" 2>&1)
  grep -E "error:|LAB|Executed" "$OUT/hand-$1.log" | cut -c1-200 | sort -u | head -20
}
up() {
  rm -f "$WORK/state.json"
  PID=$(SIMCTL_CHILD_OS_ACTIVITY_DT_MODE=YES xcrun simctl launch --stderr="$OUT/$1.err" --stdout="$OUT/$1.out" "$DEVICE" "$ID" | awk '{print $2}')
  until_state "s['loaded'] and s['status'] == 'signedIn'" 40
}
at() { python3 -c "import json; print(json.load(open('$WORK/state.json'))['at'])"; }
look() { sleep "${2:-5}"; shot "$1"; echo "  $1: route $(at)"; }
url() { xcrun simctl openurl "$DEVICE" "file://$(python3 -c 'import sys,urllib.parse; print(urllib.parse.quote(sys.argv[1]))' "$1")"; }
go() { ask "{\"act\":\"go\",\"to\":\"$1\"}"; }
down() { grep -iE "present|hierarchy|window|RNSScreen|Modal" "$OUT/$1.err" | cut -c1-300 | sort | uniq -c | head -8; close_app; }

serve
curl -s -XPOST http://127.0.0.1:4040/api/auth/register -H 'content-type: application/json' \
  -d '{"email":"lab@kroma.lan","username":"Lab","password":"lab-password-1"}' | cut -c1-20; echo
xcrun simctl install "$DEVICE" "$AFTER" || exit 1
open_app; until_state "s['status'] == 'signedOut'" 60
ask '{"act":"signIn"}'; until_state "s['status'] == 'signedIn'" 40
ask '{"act":"download"}'; until_state "len(s['entries']) == 4" 150; sleep 12; said; close_app; where
ls "$DATA/Documents"
FILM="$DATA/Documents/Heat (1995).kmov"; OTHER="$DATA/Documents/Mission Impossible (1996).kmov"
ID_OF=$(python3 -c "import json; print(next(e['id'] for e in json.load(open('$WORK/state.json'))['entries'] if e['title'] == 'Heat'))")

echo "=== in reach: from Downloads, by the router alone"
up a; sleep 9; go /downloads; look a-1 3; go "/player/$ID_OF"; look a-2 6; down a
echo "=== in reach: the address, the app in front"
up b; sleep 9; go /downloads; sleep 3; url "$FILM"; look b-1 6; url "$OTHER"; look b-2 7; down b
echo "=== in reach: the address, Files in front"
up c; sleep 9; xcrun simctl launch "$DEVICE" com.apple.DocumentsApp > /dev/null; sleep 5; url "$FILM"; look c-1 7
xcrun simctl launch "$DEVICE" com.apple.DocumentsApp > /dev/null; sleep 5; url "$OTHER"; look c-2 7; down c
unserve
echo "=== out of reach: the notice, then the router"
up d; look d-1 12; go /downloads; look d-2 3; go "/player/$ID_OF"; look d-3 6; down d
echo "=== out of reach: the notice, then the address"
up e; look e-1 12; url "$FILM"; look e-2 7; down e
echo "=== out of reach: Downloads before the notice, then the address"
up f; go /downloads; sleep 14; url "$FILM"; look f-1 7; down f
echo "=== out of reach: by hand, the notice, its button, a film"
up g; sleep 9; hand g testByHand; echo "  route $(at)"; down g
serve
echo "=== Files"
xcrun simctl openurl "$DEVICE" "shareddocuments://$(python3 -c 'import sys,urllib.parse; print(urllib.parse.quote(sys.argv[1]))' "$DATA/Documents")"; sleep 6; shot h-0
hand h testFilesHoldsThem; echo "  route $(at 2>/dev/null)"; shot h-9; close_app
xcrun simctl spawn "$DEVICE" log show --last 6m --predicate 'process == "KromaFilmPosters"' --style compact 2>/dev/null | tail -15 | cut -c1-200
find ~/Library/Logs/DiagnosticReports \( -name 'KROMA*' -o -name 'KromaFilm*' \) -exec cp {} "$OUT/" \; 2>/dev/null
ls "$OUT"
