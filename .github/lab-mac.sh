#!/bin/bash
# lab-mac.sh OUT : photographs and films the glass lab app on a simulator of its own, then deletes that simulator
set -uo pipefail
OUT=$1
WORK=$(mktemp -d /tmp/glass-lab.XXXX)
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
RUNTIME=$(xcrun simctl list runtimes available | grep -oE 'com.apple.CoreSimulator.SimRuntime.iOS-[0-9-]+' | sort -t- -k2,2n -k3,3n | tail -1)
TYPE=com.apple.CoreSimulator.SimDeviceType.iPhone-17-Pro
echo "runtime $RUNTIME" | tee "$OUT/where.txt"
DEVICE=$(xcrun simctl create glass-lab "$TYPE" "$RUNTIME") || exit 1
PAGE_PID=
clean() {
  [ -n "$PAGE_PID" ] && kill "$PAGE_PID"
  xcrun simctl shutdown "$DEVICE"
  xcrun simctl delete "$DEVICE"
  rm -rf "$WORK"
}
trap clean EXIT
xcrun simctl boot "$DEVICE"
xcrun simctl bootstatus "$DEVICE" -b > /dev/null
xcrun simctl ui "$DEVICE" appearance dark
echo dark:kit > "$WORK/page/page"
( cd "$WORK/page" && exec python3 -m http.server 9191 >/dev/null 2>&1 ) &
PAGE_PID=$!
xcrun simctl install "$DEVICE" "$APP"
xcrun simctl launch "$DEVICE" tv.kroma.app
sleep 15
show() { echo "$1" > "$WORK/page/page"; sleep "${2:-3}"; }
shot() { xcrun simctl io "$DEVICE" screenshot "$OUT/$1.png" >/dev/null 2>&1; }
for scene in ${LAB_SHOTS:-dark:tune picture:tune white:tune light-picture:tune light:tune}; do
  show "$scene"; shot "${scene/:/-}"
done
film() {
  local ground=$1
  show "$ground:kit:home:B"
  xcrun simctl io "$DEVICE" recordVideo --codec h264 --force "$OUT/film-$ground.mov" >/dev/null 2>&1 &
  local recorder=$!
  sleep 2
  show "$ground:kit:user-circle:Y" 1.5
  show "$ground:kit:search:F" 1.5
  show "$ground:kit:movie:M" 1.5
  kill -INT "$recorder"
  ( sleep 10; kill -9 "$recorder" ) >/dev/null 2>&1 &
  wait "$recorder"
}
for ground in ${LAB_FILMS:-}; do film "$ground"; done
ls -la "$OUT"
