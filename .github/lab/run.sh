#!/usr/bin/env bash
set -uo pipefail
NAME=$1 BEFORE=$2 AFTER=$3 SERVER=$4 BULK=${5:-24}
HERE=$(cd "$(dirname "$0")" && pwd) OUT=/tmp/lab-out/$1 ID=tv.kroma.app
WORK=/tmp/lab-work/$NAME; mkdir -p "$OUT" "$WORK/data"
echo; echo "################ $NAME"
read -r RUNTIME DEVICE_TYPE < <(xcrun simctl list -j | python3 -c '
import json, re, sys
all = json.load(sys.stdin)
runtimes = [r for r in all["runtimes"] if r["isAvailable"] and r["platform"] == "iOS"]
kinds = lambda r: [d for d in r["supportedDeviceTypes"] if re.fullmatch(r"iPhone \d+ Pro", d["name"])]
newest = max(filter(kinds, runtimes), key=lambda r: [int(n) for n in r["version"].split(".")])
print(newest["identifier"], kinds(newest)[-1]["identifier"])')
DEVICE=$(xcrun simctl create "KROMA film lab $NAME" "$DEVICE_TYPE" "$RUNTIME")
python3 "$HERE/hub.py" "$WORK" & HUB=$!
SERVED=
serve() {
  env KROMA_HOST=127.0.0.1 KROMA_PORT=4040 KROMA_HTTPS=off KROMA_TMDB_ENRICH=0 KROMA_DEMO_MEDIA=0 \
    KROMA_MOVIES_DIRS=/tmp/lab-media/Movies KROMA_SERIES_DIRS=/tmp/lab-media/Series KROMA_DATA_DIR="$WORK/data" \
    "$SERVER" >> "$OUT/server.log" 2>&1 < /dev/null & SERVED=$!
  for _ in $(seq 60); do curl -sf http://127.0.0.1:4040/api/health > /dev/null && break; sleep 0.5; done
}
unserve() { [ -n "$SERVED" ] && kill "$SERVED" 2>/dev/null && wait "$SERVED" 2>/dev/null; SERVED=; }
trap 'unserve; kill $HUB; xcrun simctl shutdown "$DEVICE"; xcrun simctl delete "$DEVICE"' EXIT
shot() { xcrun simctl io "$DEVICE" screenshot "$OUT/$1.png" > /dev/null 2>&1; }
open_app() { rm -f "$WORK/state.json"; PID=$(xcrun simctl launch "$DEVICE" "$ID" | awk '{print $2}'); }
close_app() { xcrun simctl terminate "$DEVICE" "$ID" > /dev/null 2>&1; sleep 1; }
until_state() {
  for _ in $(seq "$2"); do
    python3 -c "import json,sys; s=json.load(open('$WORK/state.json')); sys.exit(0 if ($1) else 1)" 2>/dev/null && return 0
    sleep 1
  done
  echo "  TIMED OUT waiting for: $1"; cut -c1-900 "$WORK/state.json"; echo; return 1
}
ask() { printf '%s' "$1" > "$WORK/command.new"; mv "$WORK/command.new" "$WORK/command.json"; for _ in $(seq 20); do [ -e "$WORK/command.json" ] || return 0; sleep 0.5; done; echo "  nobody took $1"; }
said() { python3 -c "import json; s=json.load(open('$WORK/state.json')); print('  app:', s['status'], 'at', s['at'], '| said', s['said'], '|', len(s['entries']), 'downloads,', sum(e['previews'] for e in s['entries']), 'with previews,', sum(e['poster'] for e in s['entries']), 'with poster')"; }
films() { python3 "$HERE/films.py" "$1" "$DATA" "${@:2}"; }
where() { DATA=$(xcrun simctl get_app_container "$DEVICE" "$ID" data); }

xcrun simctl boot "$DEVICE"; xcrun simctl bootstatus "$DEVICE" -b > /dev/null; sleep 6
since=$(date '+%Y-%m-%d %H:%M:%S')
serve
curl -s -XPOST http://127.0.0.1:4040/api/auth/register -H 'content-type: application/json' \
  -d '{"email":"lab@kroma.lan","username":"Lab","password":"lab-password-1"}' | cut -c1-30; echo

echo "=== the build before downloads four titles"
xcrun simctl install "$DEVICE" "$BEFORE" || exit 1
open_app; until_state "s['status'] == 'signedOut'" 60
ask '{"act":"signIn"}'; until_state "s['status'] == 'signedIn'" 40
ask '{"act":"download"}'; until_state "len(s['entries']) == 4" 150
ask '{"act":"go","to":"/downloads"}'; sleep 4; shot 1-before; said
sleep 2; close_app
open_app; until_state "s['loaded'] and s['status'] == 'signedIn' and len(s['entries']) == 4" 40; echo "  opened again:"; said; close_app; where
films note "$WORK/films.json"
films bulk "$BULK"
films note "$WORK/films.json" | tail -2

echo "=== the update, out of the server's reach, the app stopped again and again"
unserve
xcrun simctl install "$DEVICE" "$AFTER" || exit 1
where
for n in $(seq 40); do
  printf 'stop %02d' "$n"
  open_app; python3 "$HERE/stop.py" "$DATA" "$PID" "$n"; sleep 0.4
  films check "$WORK/films.json" quiet; DONE=$?
  [ $DONE -eq 0 ] && break
  [ $DONE -eq 1 ] && { echo "  A FILM IS LOST"; find "$DATA/Documents" "$DATA/Library/Application Support/kroma-downloads" -type f | head -80; }
done

echo "=== left alone until it is finished, still out of reach"
open_app; until_state "s['loaded'] and s['status'] == 'signedIn' and len(s['entries']) == $((BULK + 4))" 40; said
for _ in $(seq 30); do films check "$WORK/films.json" quiet > /dev/null && break; sleep 2; done
films check "$WORK/films.json" | grep -v Bulk; films check "$WORK/films.json" | grep "Bulk 0[01]"
ask '{"act":"go","to":"/downloads"}'; sleep 3; shot 2-after-offline
for film in "$DATA"/Documents/*.kmov; do
  case "$film" in *Bulk*) continue ;; esac
  name=$(basename "$film" .kmov); echo "  opening $name.kmov"
  xcrun simctl openurl "$DEVICE" "file://$(python3 -c 'import sys,urllib.parse; print(urllib.parse.quote(sys.argv[1]))' "$film")" 2>&1 | head -3
  sleep 7; said; ls -li "$DATA/tmp/film-file" "$film" | sed 's/^/    /' | cut -c1-200; shot "3-$(echo "$name" | tr ' ()' '___')-a"; sleep 3; shot "3-$(echo "$name" | tr ' ()' '___')-b"
done
close_app

echo "=== a film whose last part was cut short"
HEAT="$DATA/Documents/Heat (1995).kmov"
python3 - "$HEAT" <<'PY'
import os, sys
size = os.path.getsize(sys.argv[1]); os.truncate(sys.argv[1], size - 40)
PY
films check "$WORK/films.json" | grep Heat
rm -f /tmp/torn.mp4; ln "$HEAT" /tmp/torn.mp4; [ -x /tmp/probe ] && /tmp/probe /tmp/torn.mp4; rm -f /tmp/torn.mp4
xcrun simctl openurl "$DEVICE" "file://$(python3 -c 'import sys,urllib.parse; print(urllib.parse.quote(sys.argv[1]))' "$HEAT")"
sleep 14; said; shot 4-torn-cold-a; sleep 3; shot 4-torn-cold-b
films check "$WORK/films.json" | grep Heat
close_app

echo "=== back in reach of the server"
serve
open_app; until_state "s['loaded'] and sum(e['previews'] for e in s['entries']) >= 4" 90; sleep 3; said
films check "$WORK/films.json" | grep -v Bulk
ask '{"act":"go","to":"/downloads"}'; sleep 3; shot 5-after-online
close_app; unserve

if [ -d "$HERE/files-tap" ]; then
  echo "=== Files"
  rm -f "$DATA"/Documents/Bulk*
  (cd "$HERE/files-tap" && xcodegen generate > /tmp/xcodegen.log 2>&1 || tail -5 /tmp/xcodegen.log
   LAB_OUT="$OUT" xcodebuild test -project FilesTap.xcodeproj -scheme FilesTap -destination "id=$DEVICE" \
     -derivedDataPath /tmp/files-dd CODE_SIGNING_ALLOWED=NO > "$OUT/files-tap.log" 2>&1)
  grep -E "error:|Test Case|LAB" "$OUT/files-tap.log" | cut -c1-240 | head -40
  said; shot 7-after-files
fi

echo "=== installed again and opened"
xcrun simctl install "$DEVICE" "$AFTER"; open_app; until_state "s['loaded']" 40; said; where
films check "$WORK/films.json" | grep -v Bulk
echo "running: $(pgrep -f 'KROMA.app/KROMA' || echo GONE)"
xcrun simctl spawn "$DEVICE" log show --start "$since" --predicate 'process == "KROMA" OR process == "KromaFilmPosters"' --style compact > "$OUT/all.log" 2>/dev/null
grep -iE "fatal|unhandled|exception|downloads\]" "$OUT/all.log" | cut -c1-240 | sort -u -k4 | head -20
gzip -f "$OUT/all.log"
find ~/Library/Logs/DiagnosticReports \( -name 'KROMA*' -o -name 'KromaFilm*' \) -exec cp {} "$OUT/" \; 2>/dev/null
ls "$OUT"
