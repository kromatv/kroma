set -uo pipefail
cd "$(dirname "$0")"
mkdir -p /tmp/lab-shots
(cd media && python3 -m http.server 8123 >/dev/null 2>&1) &
(cd media && node tv.mjs >/tmp/lab-shots/tv-node.log 2>&1) &
xcrun simctl list runtimes | tail -8
DEVICE=$(xcrun simctl list devices available -j | python3 -c '
import json, re, sys
rows = [(tuple(map(int, m.groups())), d) for r, ds in json.load(sys.stdin)["devices"].items() for m in [re.search(r"iOS-(\d+)-(\d+)", r)] if m for d in ds]
newest = max(v for v, _ in rows)
rows = [d for v, d in rows if v == newest]
pick = [d for d in rows if d["name"].endswith("Pro")] or [d for d in rows if d["name"].startswith("iPhone")]
print("on", newest, pick[0]["name"], file=sys.stderr)
print(pick[0]["udid"])')
xcrun simctl boot "$DEVICE" &
command -v xcodegen >/dev/null || HOMEBREW_NO_AUTO_UPDATE=1 brew install xcodegen
xcodegen generate || exit 1
xcodebuild build-for-testing -project Lab.xcodeproj -scheme Lab -destination "id=$DEVICE" -derivedDataPath /tmp/lab-dd \
  COMPILER_INDEX_STORE_ENABLE=NO > /tmp/lab-shots/build.log 2>&1 \
  || { grep -E "error:|warning: .*(App|Shared|Drawn)" /tmp/lab-shots/build.log | sort -u | head -60; exit 1; }
grep -E "warning:" /tmp/lab-shots/build.log | sort -u | head -20
xcrun simctl bootstatus "$DEVICE" -b
xcrun simctl ui "$DEVICE" appearance dark
xcrun simctl install "$DEVICE" "$(ls -d /tmp/lab-dd/Build/Products/*-iphonesimulator/Beside.app)"
xcrun simctl status_bar "$DEVICE" override --time 9:41 --batteryState charged --batteryLevel 100
xcodebuild test-without-building -project Lab.xcodeproj -scheme Lab -destination "id=$DEVICE" -derivedDataPath /tmp/lab-dd \
  > /tmp/lab-shots/test.log 2>&1
grep -E "^LAB|Test Case|error:|\*\*" /tmp/lab-shots/test.log | head -80
xcrun simctl spawn "$DEVICE" log show --last 14m --info --style compact --predicate 'process == "LabWidgets" OR process == "Lab" OR process == "liveactivitiesd" OR (process == "SpringBoard" AND (subsystem CONTAINS[c] "activit" OR category CONTAINS[c] "activit" OR eventMessage CONTAINS "dev.lab"))' 2>/dev/null \
  | gzip > /tmp/lab-shots/app.log.gz || true
kill %1 %2
ls -la /tmp/lab-shots
