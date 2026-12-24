set -uo pipefail
APP=/tmp/lab-app/KROMA.app
OUT=/tmp/lab-out
mkdir -p "$OUT/pages" "$OUT/flow"
(
  curl -fsSL -o /tmp/maestro.zip https://github.com/mobile-dev-inc/maestro/releases/download/cli-2.14.0/maestro.zip
  mkdir -p /tmp/maestro && unzip -q /tmp/maestro.zip -d /tmp/maestro
) &
FETCH=$!
(
  cd clients/mobile
  ENTRY=$(node -e "require('expo/scripts/resolveAppEntry')" "$PWD" ios absolute)
  npx expo export:embed --platform ios --entry-file "$ENTRY" --dev false --minify false --reset-cache \
    --bundle-output "$APP/main.jsbundle" --assets-dest "$APP"
) || exit 1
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
xcrun simctl boot "$DEVICE"
xcrun simctl bootstatus "$DEVICE" -b >/dev/null
xcrun simctl ui "$DEVICE" appearance dark
xcrun simctl status_bar "$DEVICE" override --time 9:41 --batteryState charged --batteryLevel 100 --wifiBars 3 --cellularBars 4
(python3 .github/lab-server.py >/dev/null 2>&1 &)
xcrun simctl install "$DEVICE" "$APP"
xcrun simctl launch "$DEVICE" tv.kroma.app -AppleLanguages "(fr)" -AppleLocale fr_FR
sleep 25
xcrun simctl io "$DEVICE" screenshot "$OUT/start.png"
page() {
  curl -s "http://localhost:9191/set?$2" >/dev/null
  sleep 5
  xcrun simctl io "$DEVICE" screenshot "$OUT/pages/$1.png" >/dev/null 2>&1
}
page home "tab%20/"


wait "$FETCH"
export MAESTRO_CLI_NO_ANALYTICS=1 MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED=true MAESTRO_DRIVER_STARTUP_TIMEOUT=240000
python3 .github/lab-flow.py > /tmp/flow.yaml
cp /tmp/flow.yaml "$OUT/flow.yaml"
MAESTRO=$(find /tmp/maestro -name maestro -path '*bin*' | head -1)
[ -n "${JAVA_HOME:-}" ] || export JAVA_HOME="${JAVA_HOME_21_arm64:-${JAVA_HOME_17_arm64:-}}"
cd "$OUT/flow"
"$MAESTRO" --device "$DEVICE" test /tmp/flow.yaml --debug-output "$OUT/maestro" 2>&1 | tail -80 | tee "$OUT/maestro.txt"
find "$HOME/.maestro" /tmp/maestro "$OUT/maestro" -name '*-top.png' -o -name '*-moving.png' -o -name '*-scrolled.png' -o -name '*-held.png' 2>/dev/null | while read -r shot; do cp -n "$shot" "$OUT/flow/"; done
xcrun simctl spawn "$DEVICE" log show --last 8m --predicate 'process == "KROMA"' --style compact 2>/dev/null | grep -iE "error|exception" | tail -60 > "$OUT/log.txt" || true
find "$OUT" -name '*.png' | wc -l
exit 0
