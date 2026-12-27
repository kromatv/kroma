#!/usr/bin/env bash
set -uo pipefail
APP=$1; OUT=/tmp/lab-out; ID=tv.kroma.app; HERE=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$OUT"
read -r RUNTIME DEVICE_TYPE < <(xcrun simctl list -j | python3 -c '
import json, re, sys
all = json.load(sys.stdin)
runtimes = [r for r in all["runtimes"] if r["isAvailable"] and r["platform"] == "iOS"]
kinds = lambda r: [d for d in r["supportedDeviceTypes"] if re.fullmatch(r"iPhone \d+ Pro", d["name"])]
newest = max(filter(kinds, runtimes), key=lambda r: [int(n) for n in r["version"].split(".")])
print(newest["identifier"], kinds(newest)[-1]["identifier"])')
echo "$RUNTIME $DEVICE_TYPE"
DEVICE=$(xcrun simctl create "KROMA storage lab" "$DEVICE_TYPE" "$RUNTIME")
(cd "$HERE" && exec python3 -m http.server 9191 > "$OUT/http.log" 2>&1 < /dev/null) &
HTTP=$!
trap 'kill -9 $HTTP; xcrun simctl shutdown "$DEVICE"; xcrun simctl delete "$DEVICE"' EXIT
xcrun simctl boot "$DEVICE"
xcrun simctl bootstatus "$DEVICE" -b > /dev/null
sleep 8
shot() { xcrun simctl io "$DEVICE" screenshot "$OUT/$1.png" > /dev/null 2>&1; }
tree() {
  echo "=== $1"
  DATA=$(xcrun simctl get_app_container "$DEVICE" "$ID" data)
  (cd "$DATA" && find Documents "Library/Application Support" -type f -exec stat -f '%z %N' {} \; | grep -v "/expo-\|RCT" | sort -k2)
  echo "index:"; python3 - "$DATA/Library/Application Support/kroma-downloads/index.json" <<'PY'
import json, sys
try:
    for e in json.load(open(sys.argv[1])):
        print("  ", e["itemId"], e["fileUri"].split("/Application/")[-1].split("/", 1)[-1])
except Exception as error:
    print("  ", error)
PY
}
xcrun simctl install "$DEVICE" "$APP" || exit 1
DATA=$(xcrun simctl get_app_container "$DEVICE" "$ID" data)
OLD="$DATA/Documents/kroma-downloads"
mkdir -p "$OLD" "$DATA/Documents/mmkv" "$DATA/Documents/kroma-art" "$DATA/Documents/kroma-progress"
for id in i-heat i-mission i-severance; do cp "$HERE/film.mp4" "$OLD/$id.mp4"; done
printf 'WEBVTT\n' > "$OLD/i-heat.e0.vtt"
cp "$HERE/index.json" "$OLD/index.json"
echo '[]' > "$DATA/Documents/kroma-progress/pending.json"
echo art > "$DATA/Documents/kroma-art/old.jpg"
echo old > "$DATA/Documents/mmkv/from-an-older-build"
tree "an earlier build's folders"
since=$(date '+%Y-%m-%d %H:%M:%S')
xcrun simctl launch "$DEVICE" "$ID"
sleep 12; tree "12 s after the first launch"; shot launch
sleep 25; tree "after a download"
xcrun simctl openurl "$DEVICE" "shareddocuments://$DATA/Documents"; sleep 12; shot files
xcrun simctl openurl "$DEVICE" "shareddocuments://$DATA/Documents/"; sleep 8; shot folder
xcrun simctl openurl "$DEVICE" "shareddocuments://$DATA/Documents/Severance%20S01E02%20Half%20Loop.mp4"; sleep 8; shot film
rm "$DATA/Documents/Heat (1995).mp4"
tree "Heat deleted outside the app"
xcrun simctl launch "$DEVICE" "$ID"; sleep 6
tree "back in the app"
xcrun simctl terminate "$DEVICE" "$ID"
xcrun simctl install "$DEVICE" "$APP"
xcrun simctl launch "$DEVICE" "$ID"; sleep 10
tree "installed again and opened"
echo "running: $(pgrep -f 'KROMA.app/KROMA' || echo GONE)"
xcrun simctl spawn "$DEVICE" log show --start "$since" --predicate 'process == "KROMA"' --style compact > "$OUT/all.log" 2>/dev/null
grep -iE "fatal|unhandled|exception|downloads\]" "$OUT/all.log" | cut -c1-260 | head -40
cat "$OUT/http.log"
find ~/Library/Logs/DiagnosticReports -name 'KROMA*' -exec cp {} "$OUT/" \;
ls "$OUT"
