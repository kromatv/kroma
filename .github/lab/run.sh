#!/bin/bash
set -uo pipefail
OUT=/tmp/lab-shots
APP=/tmp/lab-app/KROMA.app
mkdir -p "$OUT" /tmp/lab-app
gh run download 51513562146 --repo kromatv/kroma -n simulator-app-macos-26 -D /tmp/lab-zip || exit 1
ditto -x -k /tmp/lab-zip/KROMA.app.zip /tmp/lab-app
rm -f "$APP/main.jsbundle"
cp -R /tmp/lab-js/. "$APP/"
DEVICE=$(xcrun simctl list devices available -j | python3 -c '
import json, re, sys
rows = [(tuple(map(int, m.groups())), d) for r, ds in json.load(sys.stdin)["devices"].items() for m in [re.search(r"iOS-(\d+)-(\d+)", r)] if m for d in ds]
newest = max(v for v, _ in rows)
rows = [d for v, d in rows if v == newest]
pick = [d for d in rows if d["name"].endswith("Pro Max")] or [d for d in rows if d["name"].startswith("iPhone")]
print("on", newest, pick[0]["name"], file=sys.stderr)
print(pick[0]["udid"])')
xcrun simctl boot "$DEVICE" &
cd "$(dirname "$0")"
command -v xcodegen >/dev/null || HOMEBREW_NO_AUTO_UPDATE=1 brew install xcodegen
xcodegen generate || exit 1
xcodebuild build-for-testing -project Lab.xcodeproj -scheme Lab -destination "id=$DEVICE" -derivedDataPath /tmp/lab-dd \
  COMPILER_INDEX_STORE_ENABLE=NO > "$OUT/build.log" 2>&1 || { grep "error:" "$OUT/build.log" | sort -u; exit 1; }
xcrun simctl bootstatus "$DEVICE" -b
xcrun simctl ui "$DEVICE" appearance dark
xcrun simctl status_bar "$DEVICE" override --time 9:41 --batteryState charged --batteryLevel 100
xcrun simctl install "$DEVICE" "$APP"
mkdir -p "$OUT/film"
( while :; do xcrun simctl io "$DEVICE" screenshot --type jpeg "$OUT/film/$(python3 -c 'import time; print(f"{time.time():.2f}")').jpg" >/dev/null 2>&1; done ) &
FILM=$!
xcodebuild test-without-building -project Lab.xcodeproj -scheme Lab -destination "id=$DEVICE" -derivedDataPath /tmp/lab-dd \
  > "$OUT/test.log" 2>&1
kill $FILM
grep -E "^LAB|Test Case|error:|\*\*" "$OUT/test.log" | head -80
ls -la "$OUT"
