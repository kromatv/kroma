#!/bin/bash
# lab-mac.sh OUT : photographs the phone's top bar on simulators of its own, then deletes them
set -uo pipefail
OUT=$1
WORK=$(mktemp -d /tmp/bar-lab.XXXX)
APP=$WORK/app/KROMA.app
mkdir -p "$OUT" "$WORK/page" "$WORK/app"
ZIP=${LAB_APP:-/private/tmp/glass-lab-app}
[ -f "$ZIP/KROMA.app.zip" ] || gh run download 51513562146 --repo kromatv/kroma -n simulator-app-macos-26 -D "$ZIP" || exit 1
ditto -x -k "$ZIP/KROMA.app.zip" "$WORK/app"
(
  cd clients/mobile
  ENTRY=$(node -e "require('expo/scripts/resolveAppEntry')" "$PWD" ios absolute)
  npx expo export:embed --platform ios --entry-file "$ENTRY" --dev false --minify false \
    --bundle-output "$APP/main.jsbundle" --assets-dest "$APP" > "$OUT/bundle.txt" 2>&1
) || { tail -30 "$OUT/bundle.txt"; exit 1; }
xcrun simctl list runtimes available > "$OUT/where.txt"
DEVICE= PAGE_PID=
clean() {
  [ -n "$PAGE_PID" ] && kill "$PAGE_PID"
  [ -n "$DEVICE" ] && { xcrun simctl shutdown "$DEVICE"; xcrun simctl delete "$DEVICE"; }
  rm -rf "$WORK"
}
trap clean EXIT
echo "0 idle" > "$WORK/page/page"
( cd "$WORK/page" && exec python3 -m http.server 9191 >/dev/null 2>&1 ) &
PAGE_PID=$!
N=0
say() { N=$((N + 1)); echo "$N $1" > "$WORK/page/page"; sleep "${2:-2.5}"; }
shot() { xcrun simctl io "$DEVICE" screenshot --type jpeg "$OUT/$V-$1.jpg" >/dev/null 2>&1; }
for RUNTIME in $(for M in 26 27; do xcrun simctl list runtimes available | grep -oE "com.apple.CoreSimulator.SimRuntime.iOS-$M-[0-9-]+" | sort -t- -k3,3n | tail -1; done); do
  V=$(echo "$RUNTIME" | grep -oE 'iOS-[0-9]+')
  DEVICE=$(xcrun simctl create bar-lab com.apple.CoreSimulator.SimDeviceType.iPhone-17-Pro "$RUNTIME") || continue
  xcrun simctl boot "$DEVICE"
  xcrun simctl bootstatus "$DEVICE" -b > /dev/null
  xcrun simctl ui "$DEVICE" appearance dark
  xcrun simctl status_bar "$DEVICE" override --time 9:41 --batteryState charged --batteryLevel 100 --wifiBars 3 --cellularBars 4
  xcrun simctl install "$DEVICE" "$APP"
  echo "0 idle" > "$WORK/page/page"
  xcrun simctl launch "$DEVICE" tv.kroma.app -AppleLanguages "(fr)" -AppleLocale fr_FR
  sleep ${LAB_BOOT:-25}
  shot start
  . "${LAB_SCENES:-.github/lab-scenes.sh}"
  xcrun simctl shutdown "$DEVICE"
  xcrun simctl delete "$DEVICE"
  DEVICE=
done
ls -la "$OUT"
