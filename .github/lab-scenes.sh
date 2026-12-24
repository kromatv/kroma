for scene in raw rail; do
  for ground in dark picture white; do
    quiet "$ground:$scene" 4
    xcrun simctl io "$DEVICE" screenshot "$OUT/$scene-$ground.png"
  done
done
quiet "picture:touch" 4
xcrun simctl io "$DEVICE" screenshot "$OUT/touch-rest.png"
wait "$IDB_PID"
cat /tmp/idb.log | tail -20 > "$OUT/idb.txt"
IDB=/tmp/idbenv/bin/idb
( $IDB ui swipe --udid "$DEVICE" --duration 4 100 390 330 390 >> "$OUT/idb.txt" 2>&1 ) &
sleep 2.5; xcrun simctl io "$DEVICE" screenshot "$OUT/touch-swipe-glass.png"; sleep 4
xcrun simctl io "$DEVICE" screenshot "$OUT/touch-after-glass.png"
( $IDB ui swipe --udid "$DEVICE" --duration 4 100 228 330 228 >> "$OUT/idb.txt" 2>&1 ) &
sleep 2.5; xcrun simctl io "$DEVICE" screenshot "$OUT/touch-swipe.png"; sleep 4
xcrun simctl io "$DEVICE" screenshot "$OUT/touch-after.png"
