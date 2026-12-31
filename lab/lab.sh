#!/usr/bin/env bash
set -uo pipefail
ART=packages/app-icons/art; OUT="$PWD/out"; mkdir -p "$OUT"; NAMES='hello plush stage'
DEV=$(xcode-select -p)
grep -rlaE 'icon-stack-fallback' "$DEV/usr/bin" "$DEV/../SharedFrameworks" "$DEV/../Frameworks" "$DEV/../PlugIns" 2>/dev/null | while read -r f; do echo "== $f"; strings -a "$f" | grep -iE 'fallback|icon-stack|standalone-icon|lightweight' | sort -u | head -40; done | tee "$OUT/flags.txt"
xcrun actool --help 2>&1 | head -60 >"$OUT/help.txt"
try() { # NAME TARGET CATALOG(0|1) ICONS(full|half|none) [FLAGS...]
  local name=$1 target=$2 catalog=$3 icons=$4; shift 4
  local w="/tmp/lab-$name"; rm -rf "$w"; mkdir -p "$w/in/Images.xcassets" "$w/out"
  echo '{"info":{"author":"xcode","version":1}}' >"$w/in/Images.xcassets/Contents.json"
  cp -R "$ART/original/original.icon" "$w/in/AppIcon.icon"
  local files=("$w/in/Images.xcassets" "$w/in/AppIcon.icon") alternates=()
  for n in $NAMES; do
    alternates+=(--alternate-app-icon "$n")
    [ "$catalog" = 1 ] && cp -R "lab/flat/$n.appiconset" "$w/in/Images.xcassets/"
    [ "$icons" = full ] && cp -R "$ART/$n/$n.icon" "$w/in/" && files+=("$w/in/$n.icon")
    [ "$icons" = half ] && cp -R "lab/half/$n.icon" "$w/in/" && files+=("$w/in/$n.icon")
  done
  echo "=== $name: target $target catalog $catalog icons $icons $*"
  xcrun actool "${files[@]}" --compile "$w/out" --app-icon AppIcon "${alternates[@]}" --target-device iphone --target-device ipad \
    --minimum-deployment-target "$target" --platform iphoneos --output-partial-info-plist "$w/out/info.plist" --warnings --errors --notices "$@" >"$OUT/$name.log" 2>&1
  grep -iE 'error|warning' "$OUT/$name.log" | sort -u | head -8
  ls -l "$w/out" | awk '{print $5,$9}'
  plutil -convert json -o - "$w/out/info.plist" >"$OUT/$name-info.json" 2>/dev/null; cat "$OUT/$name-info.json"; echo
  xcrun assetutil --info "$w/out/Assets.car" >"$OUT/$name.json" 2>/dev/null
  python3 - "$OUT/$name.json" <<'P'
import json, sys
for x in json.load(open(sys.argv[1])):
    n = x.get('Name') or ''
    if n.startswith('hello') and x.get('SizeOnDisk', 0) > 5000: print('  ', x.get('AssetType'), n, x.get('Idiom'), x.get('Appearance', 'any'), x.get('PixelWidth'), x.get('Compression'), x['SizeOnDisk'])
P
}
try base 16.4 0 full
try min26 26.0 0 full
try flag 16.4 0 full --enable-icon-stack-fallback-generation=disabled
try same 16.4 1 full
try same-flag 16.4 1 full --enable-icon-stack-fallback-generation=disabled
try same-min26 26.0 1 full
try half 16.4 0 half
try half-min26 26.0 0 half
try half-same-flag 16.4 1 half --enable-icon-stack-fallback-generation=disabled
try flat 16.4 1 none
TOOL="$DEV/../Applications/Icon Composer.app/Contents/Executables/ictool"
for n in $NAMES; do for w in full half; do
  f="lab/half/$n.icon"; [ "$w" = full ] && f="$ART/$n/$n.icon"
  "$TOOL" "$f" --export-image --output-file "$OUT/$n-$w.png" --platform iOS --rendition Default --width 180 --height 180 --scale 1
done; done
