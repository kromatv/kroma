#!/usr/bin/env bash
set -uo pipefail
ART=packages/app-icons/art; OUT="$PWD/out"; mkdir -p "$OUT"; NAMES='hello'
DEV=$(xcode-select -p)
xcrun actool --help 2>&1 | head -60 >"$OUT/help.txt"
try() { # NAME TARGET CATALOG(0|1) ICONS(full|half|none) [FLAGS...]
  local name=$1 target=$2 catalog=$3 icons=$4; shift 4
  local w="/tmp/lab-$name"; rm -rf "$w"; mkdir -p "$w/in/Images.xcassets" "$w/out"
  echo '{"info":{"author":"xcode","version":1}}' >"$w/in/Images.xcassets/Contents.json"
  cp -R "$ART/original/original.icon" "$w/in/AppIcon.icon"
  local files=("$w/in/Images.xcassets" "$w/in/AppIcon.icon") alternates=()
  for n in $NAMES; do
    alternates+=(--alternate-app-icon "$n")
    [ "$catalog" = 1 ] && cp -R "lab/v/$name/$n.appiconset" "$w/in/Images.xcassets/"
    [ "$icons" = full ] && cp -R "$ART/$n/$n.icon" "$w/in/" && files+=("$w/in/$n.icon")
    [ "$icons" = half ] && cp -R "lab/half/$n.icon" "$w/in/" && files+=("$w/in/$n.icon")
  done
  echo "=== $name: target $target catalog $catalog icons $icons $*"
  xcrun actool "${files[@]}" --compile "$w/out" --app-icon AppIcon "${alternates[@]}" --target-device iphone --target-device ipad \
    --minimum-deployment-target "$target" --platform iphoneos --output-partial-info-plist "$w/out/info.plist" --warnings --errors --notices "$@" >"$OUT/$name.log" 2>&1
  grep -A1 -E '<key>(description|message)' "$OUT/$name.log" | grep string | sort -u | head -8
  ls -l "$w/out" | awk '{print $5,$9}'
  plutil -convert json -o - "$w/out/info.plist" >"$OUT/$name-info.json" 2>/dev/null; cat "$OUT/$name-info.json"; echo
  xcrun assetutil --info "$w/out/Assets.car" >"$OUT/$name.json" 2>/dev/null
  python3 - "$OUT/$name.json" <<'P'
import json, sys
for x in json.load(open(sys.argv[1])):
    n = x.get('Name') or ''
    if (n.startswith('hello') or n.startswith('ZZZZ')) and (x.get('SizeOnDisk', 0) > 200): print('  ', x.get('AssetType'), n, x.get('Idiom'), x.get('Appearance', 'any'), x.get('PixelWidth'), x.get('Scale'), x['SizeOnDisk'], x.get('Sizes', ''))
P
}
for v in lab/v/*/; do try "$(basename "$v")" 16.4 1 none; done
