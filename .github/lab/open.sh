#!/usr/bin/env bash
set -uo pipefail
APP=$1; OUT=/tmp/lab-out; ID=tv.kroma.app
read -r RUNTIME DEVICE_TYPE < <(xcrun simctl list -j | python3 -c '
import json, re, sys
all = json.load(sys.stdin)
runtimes = [r for r in all["runtimes"] if r["isAvailable"] and r["platform"] == "iOS"]
kinds = lambda r: [d for d in r["supportedDeviceTypes"] if re.fullmatch(r"iPhone \d+ Pro", d["name"])]
newest = max(filter(kinds, runtimes), key=lambda r: [int(n) for n in r["version"].split(".")])
print(newest["identifier"], kinds(newest)[-1]["identifier"])')
DEVICE=$(xcrun simctl create "KROMA size lab" "$DEVICE_TYPE" "$RUNTIME")
trap 'xcrun simctl shutdown "$DEVICE"; xcrun simctl delete "$DEVICE"' EXIT
xcrun simctl boot "$DEVICE"
xcrun simctl bootstatus "$DEVICE" -b > /dev/null
sleep 10
xcrun simctl install "$DEVICE" "$APP" || exit 1
since=$(date '+%Y-%m-%d %H:%M:%S')
xcrun simctl launch "$DEVICE" "$ID"
for at in 6 30; do
  sleep $((at == 6 ? 6 : 24))
  xcrun simctl io "$DEVICE" screenshot "$OUT/open-$at.png" > /dev/null 2>&1
done
echo "after 30 s: $(pgrep -f 'KROMA.app/KROMA' || echo GONE)"
xcrun simctl openurl "$DEVICE" "kroma://sign-in" ; sleep 6
xcrun simctl io "$DEVICE" screenshot "$OUT/open-link.png" > /dev/null 2>&1
echo "after a link: $(pgrep -f 'KROMA.app/KROMA' || echo GONE)"
xcrun simctl spawn "$DEVICE" log show --start "$since" --predicate 'process == "KROMA"' --style compact > "$OUT/all.log" 2>/dev/null
grep -iE "fatal|unhandled|exception|dyld" "$OUT/all.log" | cut -c1-240 | head -20
find ~/Library/Logs/DiagnosticReports -name 'KROMA*' -exec cp {} "$OUT/" \;
ls "$OUT"
pgrep -f 'KROMA.app/KROMA' > /dev/null
