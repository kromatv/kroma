#!/usr/bin/env bash
set -euo pipefail
archive=$1
app=$archive/Products/Applications/KROMA.app
out=/tmp/lab-out
mkdir -p "$out/before" "$out/after"
bytes() { find "$app" -type f -print0 | xargs -0 stat -f %z | awk '{ s += $1 } END { printf "%.1f MB\n", s / 1e6 }'; }
for f in "$app"/PlugIns/*.appex "$app"/Frameworks/*.framework "$app"; do codesign --force --sign - "$f" 2>/dev/null; done
exports() {
  for f in "$app"/Frameworks/*.framework; do
    n=$(basename "$f" .framework)
    xcrun dyld_info -exports "$f/$n" > "$1/$n.exports"
    xcrun dyld_info -uuid "$f/$n" >> "$1/$n.exports"
    stat -f "%z $n" "$f/$n" >> "$1/sizes"
  done
}
echo "before: $(bytes)"; stat -f "%z main.jsbundle" "$app/main.jsbundle"; stat -f "%z KROMA" "$app/KROMA"
exports "$out/before"
echo "dSYMs before"; ls "$archive/dSYMs"
bash .github/scripts/ios-strip-frameworks.sh "$archive" 2>&1 | tee "$out/strip.log" | grep -v "invalidate the code signature" | tail -60
echo "after: $(bytes)"
exports "$out/after"
for f in "$out"/before/*.exports; do
  n=$(basename "$f")
  if cmp -s "$f" "$out/after/$n"; then echo "same exports and uuid: $n"; else echo "DIFFERENT: $n"; diff "$f" "$out/after/$n" | head -5; fi
done
paste "$out/before/sizes" "$out/after/sizes"
echo "dSYMs after"; ls "$archive/dSYMs"; du -sh "$archive/dSYMs"
for n in React hermesvm ExpoImage; do
  d="$archive/dSYMs/$n.framework.dSYM/Contents/Resources/DWARF/$n"
  echo "$n dSYM: $(nm "$d" 2>/dev/null | wc -l) names"; dwarfdump --uuid "$d"
  xcrun symbols -arch arm64 "$d" 2>/dev/null | head -12 || true
  nm "$d" 2>/dev/null | grep -i ' t ' | sed -n '2000,2003p' || true
done
ls -la "$out/symbols"
cd "$out" && (cd "$archive/Products/Applications" && mkdir -p "$out/p/Payload" && cp -R KROMA.app "$out/p/Payload/")
(cd p && zip -qr ../stripped.ipa Payload) && rm -r p && ls -la stripped.ipa
gzip -9 symbols/main.jsbundle.map
