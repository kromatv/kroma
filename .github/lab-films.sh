set -uo pipefail
APP=/tmp/lab-app/KROMA.app
OUT=/tmp/lab-films
mkdir -p "$OUT" /tmp/page
(
  brew install facebook/fb/idb-companion
  PY=$(command -v python3.12 || command -v python3.11 || command -v python3)
  "$PY" -m venv /tmp/idbenv && /tmp/idbenv/bin/pip install fb-idb
) > /tmp/idb.log 2>&1 &
IDB_PID=$!
(
  cd clients/mobile
  ENTRY=$(node -e "require('expo/scripts/resolveAppEntry')" "$PWD" ios absolute)
  npx expo export:embed --platform ios --entry-file "$ENTRY" --dev false --minify false --reset-cache \
    --bundle-output "$APP/main.jsbundle" --assets-dest "$APP"
) &
BUNDLE_PID=$!
DEVICE=$(xcrun simctl list devices available -j | python3 -c '
import json, re, sys
def version(name):
    found = re.search(r"iOS-(\d+)-(\d+)$", name)
    return [int(n) for n in found.groups()] if found else None
rows = [(r, d) for r, ds in json.load(sys.stdin)["devices"].items() if version(r) for d in ds]
rows.sort(key=lambda row: version(row[0]))
newest = rows[-1][0]
rows = [d for r, d in rows if r == newest]
print("on", newest, [d["name"] for d in rows], file=sys.stderr)
pick = [d for d in rows if d["name"].endswith("Pro")] or [d for d in rows if d["name"].startswith("iPhone")]
print("chose", pick[0]["name"], file=sys.stderr)
print(pick[0]["udid"])')
defaults write com.apple.iphonesimulator ConnectHardwareKeyboard -bool false
xcrun simctl boot "$DEVICE"
xcrun simctl bootstatus "$DEVICE" -b
xcrun simctl ui "$DEVICE" appearance dark
xcrun simctl spawn "$DEVICE" defaults write com.apple.Preferences DidShowContinuousPathIntroduction -bool true
xcrun simctl spawn "$DEVICE" defaults write com.apple.keyboard.preferences DidShowContinuousPathIntroduction -bool true
wait "$BUNDLE_PID" || exit 1
echo dark:raw > /tmp/page/page
(cd /tmp/page && python3 -m http.server 9191 >/dev/null 2>&1 &)
xcrun simctl install "$DEVICE" "$APP"
xcrun simctl launch "$DEVICE" tv.kroma.app
sleep 20
xcrun simctl io "$DEVICE" screenshot "$OUT/start.png"
slow() {
  xcrun simctl spawn "$DEVICE" notifyutil -s com.apple.UIKit.SimulatorSlowMotionAnimationState "$1"
  xcrun simctl spawn "$DEVICE" notifyutil -p com.apple.UIKit.SimulatorSlowMotionAnimationState
}
film() {
  xcrun simctl io "$DEVICE" recordVideo --codec h264 --force "$OUT/$1.mov" >/dev/null 2>&1 &
  local recorder=$!
  sleep 1.5
  echo "$2" > /tmp/page/page
  sleep "${3:-7}"
  kill -INT "$recorder"
  ( sleep 10; kill -9 "$recorder" ) >/dev/null 2>&1 &
  wait "$recorder"
  xcrun simctl io "$DEVICE" screenshot "$OUT/$1-end.png" >/dev/null 2>&1
}
quiet() {
  echo "$1" > /tmp/page/page
  sleep "${2:-3}"
}
source .github/lab-scenes.sh
xcrun simctl spawn "$DEVICE" log show --last 6m --predicate 'process == "KROMA"' --style compact 2>/dev/null | grep -iE "error|exception|warn" | tail -80 > "$OUT/log.txt" || true
ls -la "$OUT"
