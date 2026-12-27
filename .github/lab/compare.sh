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
for d in "$archive"/dSYMs/*.framework.dSYM; do
  n=$(basename "$d" .framework.dSYM)
  dwarf="$d/Contents/Resources/DWARF/$n"
  [ -f "$dwarf" ] || { echo "$n: no $dwarf"; ls -R "$d" | head; continue; }
  nm "$dwarf" > /tmp/names 2>/dev/null || true
  echo "$n dSYM: $(wc -l < /tmp/names) names, binary: $(nm "$app/Frameworks/$n.framework/$n" 2>/dev/null | wc -l)"
  echo "  $(dwarfdump --uuid "$dwarf" | cut -d' ' -f1-3) / $(dwarfdump --uuid "$app/Frameworks/$n.framework/$n" | cut -d' ' -f1-3)"
  address=$(awk '$2 == "t" { print $1 }' /tmp/names | sed -n '200p')
  [ -z "$address" ] || {
    echo "  0x$address dSYM:   $(atos -arch arm64 -o "$dwarf" "0x$address" 2>&1 | head -1)"
    echo "  0x$address binary: $(atos -arch arm64 -o "$app/Frameworks/$n.framework/$n" "0x$address" 2>&1 | head -1)"
  }
done
ls -la "$out/symbols"
cd "$out" && (cd "$archive/Products/Applications" && mkdir -p "$out/p/Payload" && cp -R KROMA.app "$out/p/Payload/")
(cd p && zip -qr ../stripped.ipa Payload) && rm -r p && ls -la stripped.ipa
gzip -9 symbols/main.jsbundle.map
