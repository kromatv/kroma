shot() { xcrun simctl io "$DEVICE" screenshot "$OUT/$1.png"; }
for ground in dark picture white light-picture; do
  quiet "$ground:kit" 4
  shot "kit-$ground"
done
for scene in raw rail; do
  for ground in dark picture white; do
    quiet "$ground:$scene" 4
    shot "$scene-$ground"
  done
done
wait "$IDB_PID"
tail -20 /tmp/idb.log > "$OUT/idb.txt"
IDB=/tmp/idbenv/bin/idb
swipe() {
  ( $IDB ui swipe --udid "$DEVICE" --duration 4 $2 >> "$OUT/idb.txt" 2>&1 ) &
  local finger=$!
  sleep 2.5; shot "$1-held"
  wait "$finger"; sleep 1; shot "$1-after"
}
quiet "picture:kit" 4
swipe bar "110 804 330 804"
swipe rail "376 200 376 420"
swipe side "44 230 44 380"
