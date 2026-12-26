set -uo pipefail
OUT=/tmp/tv-out

start() {
  if pkill -f qemu-system 2> /dev/null; then sleep 25; fi
  nohup emulator -avd tv -no-window -gpu "$1" ${2:-} -noaudio -no-boot-anim -no-snapshot -wipe-data > "$OUT/emulator-$1.log" 2>&1 &
  for _ in $(seq 80); do
    sleep 3
    [ "$(timeout 5 adb shell getprop sys.boot_completed 2> /dev/null | tr -d '\r')" = 1 ] && sleep 25 && return 0
  done
  return 1
}

alive() { timeout 10 adb shell true > /dev/null 2>&1; }

walk() {
  timeout 320 bash .github/tv-back/walk.sh "$1" "/tmp/tv-apk/$1.apk"
  if alive; then return 0; fi
  echo "the television died during $1"
  tail -5 "$OUT/emulator-$MODE.log"
  sudo dmesg | tail -15 | grep -iE 'oom|killed|segfault|qemu'
  return 1
}

for MODE in swangle_indirect swiftshader_indirect lavapipe guest; do
  echo "== $MODE"
  free -m | sed -n 2p
  start "$MODE" || { echo "$MODE did not start"; tail -5 "$OUT/emulator-$MODE.log"; continue; }
  if walk after; then
    walk before
    break
  fi
  mv "$OUT/after" "$OUT/after-$MODE"
done
