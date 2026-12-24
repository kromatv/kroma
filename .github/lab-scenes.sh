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

record() {
  xcrun simctl io "$DEVICE" recordVideo --codec h264 --force "$OUT/$1.mov" >/dev/null 2>&1 &
  local recorder=$!
  sleep 2
  shift
  for step in "$@"; do $IDB ui $step --udid "$DEVICE" >> "$OUT/idb.txt" 2>&1; sleep 1.5; done
  kill -INT "$recorder"
  ( sleep 10; kill -9 "$recorder" ) >/dev/null 2>&1 &
  wait "$recorder"
}
quiet "dark:kit" 4
record film-dark "tap 230 804" "tap 50 804" "swipe --duration 2 50 804 300 804" "swipe --duration 2 376 200 376 420"
quiet "picture:kit" 4
record film-picture "tap 230 804" "tap 50 804" "swipe --duration 2 50 804 300 804" "swipe --duration 2 376 200 376 420"
