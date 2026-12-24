for look in after after-light; do
  quiet "$look:idle" 5
  for sheet in drawer fit share typed typed-end; do
    quiet "$look:$sheet" 5
    xcrun simctl io "$DEVICE" screenshot "$OUT/$look-$sheet.png"
    [ "$sheet" = typed ] || quiet "$look:idle" 4
  done
done
