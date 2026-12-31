#!/usr/bin/env bash
# apple.sh phone|tv APP_BUNDLE
set -uo pipefail
KIND="$1"; APP="$2"; HERE="$(cd "$(dirname "$0")" && pwd)"
OUT="$PWD/out"; mkdir -p "$OUT" /tmp/shots
echo "--- icons in the Info.plist"
for key in CFBundleIcons 'CFBundleIcons~ipad'; do echo "$key"; plutil -extract "$key" json -o - "$APP/Info.plist" 2>/dev/null | python3 -m json.tool; done | tee "$OUT/$KIND-plist.txt"
ls -la "$APP/Assets.car"; du -sh "$APP"
xcrun assetutil --info "$APP/Assets.car" >"$OUT/$KIND-assets.json" 2>/dev/null
python3 - "$OUT/$KIND-assets.json" <<'P'
import collections, json, sys
seen = collections.Counter((each.get('AssetType'), each.get('Name')) for each in json.load(open(sys.argv[1])) if each.get('Name'))
for (kind, name), count in sorted(seen.items(), key=str): print(kind, name, count)
P
if [ "$KIND" = phone ]; then
  TOOL="$(xcode-select -p)/../Applications/Icon Composer.app/Contents/Executables/ictool"
  ls "$(xcode-select -p)/../Applications/" "$(dirname "$TOOL")"
  echo "--- ictool: $TOOL"; "$TOOL" --help 2>&1 | head -40
  for folder in packages/app-icons/art/*/*.icon; do
    name=$(basename "$folder" .icon)
    for look in Default Dark TintedLight TintedDark ClearLight ClearDark; do
      "$TOOL" "$folder" --export-image --output-file "$OUT/icon-$name-$look.png" --platform iOS --rendition "$look" --width 256 --height 256 --scale 1 >"$OUT/ictool.log" 2>&1 || { echo "ictool refused $name $look: $(tail -2 "$OUT/ictool.log")"; }
    done
  done
fi
brew list xcodegen >/dev/null 2>&1 || HOMEBREW_NO_AUTO_UPDATE=1 brew install xcodegen >/dev/null 2>&1
(cd "$HERE/apple" && xcodegen generate)
if [ "$KIND" = phone ]; then WANT='iPhone'; SCHEME=Phone; SYSTEM=iOS; else WANT='Apple TV'; SCHEME=Tv; SYSTEM=tvOS; fi
xcrun simctl list devices available | tail -60
ID=$(xcrun simctl list devices available -j | python3 -c "
import json, sys
import re
found = [(tuple(map(int, version[1].split('-'))), 'Pro' in device['name'], device['name'], device['udid']) for runtime, devices in json.load(sys.stdin)['devices'].items() for version in [re.search(r'[.]$SYSTEM-(\d+(?:-\d+)*)$', runtime)] if version for device in devices if device['name'].startswith('$WANT')]
found.sort()
print(found[-1][3])
print(found[-1], file=sys.stderr)
")
xcrun simctl boot "$ID"; xcrun simctl bootstatus "$ID" -b | tail -2
xcrun simctl install "$ID" "$APP"
xcodebuild test -project "$HERE/apple/Try.xcodeproj" -scheme "$SCHEME" -destination "id=$ID" -derivedDataPath /tmp/try-build >"$OUT/$KIND-test.log" 2>&1
grep -E 'NOTE |SHOT |error:|Test Case|\*\* ' "$OUT/$KIND-test.log" | head -60
xcrun simctl spawn "$ID" log show --last 15m --predicate 'process == "KROMA"' --style compact 2>/dev/null | grep -iE 'icon|error' | head -40 >"$OUT/$KIND-app.log"
cp /tmp/shots/*.png "$OUT/" 2>/dev/null
ls "$OUT" | wc -l
