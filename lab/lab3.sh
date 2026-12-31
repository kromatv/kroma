#!/usr/bin/env bash
set -uo pipefail
ART=packages/app-icons/art; OUT="$PWD/out"; mkdir -p "$OUT/glass"
TOOL="$(xcode-select -p)/../Applications/Icon Composer.app/Contents/Executables/ictool"
for n in beams stage daylight; do for look in Default Dark; do
  "$TOOL" "$ART/$n/$n.icon" --export-image --output-file "$OUT/glass/icon-$n-$look.png" --platform iOS --rendition "$look" --width 1024 --height 1024 --scale 1
done; done
w=/tmp/lab3; mkdir -p $w/in/Images.xcassets; echo '{"info":{"author":"xcode","version":1}}' >$w/in/Images.xcassets/Contents.json
cp -R lab/set/*/*.appiconset $w/in/Images.xcassets/; cp -R $ART/original/original.icon $w/in/AppIcon.icon
alternates=(); for f in lab/set/*; do alternates+=(--alternate-app-icon "$(basename "$f")"); done
for platform in iphoneos iphonesimulator; do
  mkdir -p $w/$platform
  xcrun actool $w/in/Images.xcassets $w/in/AppIcon.icon --compile $w/$platform --app-icon AppIcon "${alternates[@]}" --target-device iphone --target-device ipad \
    --minimum-deployment-target 16.4 --platform $platform --output-partial-info-plist $w/$platform.plist --warnings --errors --notices >"$OUT/$platform.log" 2>&1
  grep -A1 -E '<key>(description|message)' "$OUT/$platform.log" | grep string | sort -u | head; ls -l $w/$platform
done
for cut in 'phone 3' 'phone 2' 'pad 2'; do set -- $cut; xcrun assetutil -i "$1" -s "$2" -o "$w/$1-$2.car" $w/iphoneos/Assets.car; echo "one $1 at $2x: $(stat -f %z "$w/$1-$2.car")"; xcrun assetutil --info "$w/$1-$2.car" >"$OUT/$1-$2.json"; done
ditto -x -k app/KROMA.app.zip /tmp/app; APP=$(find /tmp/app -maxdepth 2 -name KROMA.app | head -1)
ls -l "$APP/Assets.car"; cp $w/iphonesimulator/Assets.car "$APP/Assets.car"; ls -l "$APP/Assets.car"
bash try/apple.sh phone "$APP"
