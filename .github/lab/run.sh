set -uo pipefail
APP=/tmp/lab-app/KROMA.app
mkdir -p /tmp/lab-shots
if [ "${CACHED:-}" = "true" ]; then
  (
    cd clients/mobile
    ENTRY=$(node -e "require('expo/scripts/resolveAppEntry')" "$PWD" ios absolute)
    npx expo export:embed --platform ios --entry-file "$ENTRY" --dev false --minify false --reset-cache \
      --bundle-output "$APP/main.jsbundle" --assets-dest "$APP"
  ) || exit 1
fi
DEVICE=$(xcrun simctl list devices available -j | python3 -c '
import json, re, sys
rows = [(tuple(map(int, m.groups())), d) for r, ds in json.load(sys.stdin)["devices"].items() for m in [re.search(r"iOS-(\d+)-(\d+)", r)] if m for d in ds]
newest = max(v for v, _ in rows)
rows = [d for v, d in rows if v == newest]
pick = [d for d in rows if d["name"].endswith("Pro")] or [d for d in rows if d["name"].startswith("iPhone")]
print("on", newest, pick[0]["name"], file=sys.stderr)
print(pick[0]["udid"])')
xcrun simctl boot "$DEVICE"
xcrun simctl bootstatus "$DEVICE" -b
xcrun simctl ui "$DEVICE" appearance dark
xcrun simctl install "$DEVICE" "$APP"
brew list xcodegen >/dev/null 2>&1 || HOMEBREW_NO_AUTO_UPDATE=1 brew install xcodegen
(cd .github/lab && xcodegen generate)
xcodebuild test -project .github/lab/Lab.xcodeproj -scheme Lab -destination "id=$DEVICE" \
  -derivedDataPath /tmp/lab-tests -resultBundlePath /tmp/lab-shots/run.xcresult > /tmp/lab-shots/test.log 2>&1
grep -E "^LAB|Test Case|error:|\*\*" /tmp/lab-shots/test.log | head -80
xcrun simctl spawn "$DEVICE" log show --last 10m --predicate 'process == "KROMA"' --style compact 2>/dev/null \
  | grep -iE "exception|fatal|shortcut" | tail -60 > /tmp/lab-shots/app.log || true
ls -la /tmp/lab-shots
