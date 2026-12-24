quiet after:idle 5
slow 1
for sheet in fit share; do
  film "$sheet" "after:$sheet" 7
  film "$sheet-close" after:idle 7
done
slow 0
quiet after:typed 5
xcrun simctl io "$DEVICE" screenshot "$OUT/typed.png"
quiet after:typed-end 3
xcrun simctl io "$DEVICE" screenshot "$OUT/typed-last.png"
quiet after:idle 4
quiet after:glass 4
xcrun simctl io "$DEVICE" screenshot "$OUT/bare-glass.png"
quiet after:idle 4
quiet after-light:idle 5
for sheet in fit share typed typed-end; do
  quiet "after-light:$sheet" 5
  xcrun simctl io "$DEVICE" screenshot "$OUT/light-$sheet.png"
  [ "$sheet" = typed ] || quiet after-light:idle 4
done
quiet after-light:go-two 5
slow 1
film after-light-pop after-light:back
