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

