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
cat > /tmp/marks.swift <<'SWIFT'
import Foundation
let root = URL(fileURLWithPath: CommandLine.arguments[1]).standardizedFileURL
for case let url as URL in FileManager.default.enumerator(at: root, includingPropertiesForKeys: nil)! {
  let values = try url.resourceValues(forKeys: [.isExcludedFromBackupKey, .isDirectoryKey])
  if values.isDirectory == true { continue }
  print(values.isExcludedFromBackup == true ? "LEFT OUT " : "backed up", url.path.dropFirst(root.path.count + 1))
}
SWIFT
xcrun swiftc -o /tmp/marks /tmp/marks.swift
tree() {
  echo "=== $1"
  DATA=$(xcrun simctl get_app_container "$DEVICE" "$ID" data)
  /tmp/marks "$DATA/Documents" | sort -k3
  xattr "$DATA/Documents/kroma-downloads/i-heat.mp4"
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
