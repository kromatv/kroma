set -uo pipefail
KIND=$1
APK=$2
OUT=/tmp/intro-out
APP=tv.kroma.app
mkdir -p "$OUT"
export ANDROID_AVD_HOME=/tmp/avd
mkdir -p "$ANDROID_AVD_HOME"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
if [ "$KIND" = tv ]; then
  IMAGE='system-images;android-36;android-tv;x86_64' DEVICE=tv_1080p LAUNCHER=LEANBACK_LAUNCHER
else
  IMAGE='system-images;android-35;google_apis;x86_64' DEVICE=pixel_7 LAUNCHER=LAUNCHER
fi
echo no | avdmanager create avd -f -n lab -k "$IMAGE" -d "$DEVICE" > /dev/null
if [ "$KIND" = tv ]; then
  printf 'hw.ramSize=4096\nhw.cpu.ncore=4\ndisk.dataPartition.size=6G\nhw.lcd.width=1920\nhw.lcd.height=1080\nhw.lcd.density=320\n' >> "$ANDROID_AVD_HOME/lab.avd/config.ini"
fi
ADB=$(command -v adb)
adb() { timeout 60 "$ADB" "$@"; }

start() {
  if pkill -f qemu-system 2> /dev/null; then sleep 20; fi
  emulator -avd lab -no-window -gpu "$1" -no-snapshot -no-audio -no-boot-anim -wipe-data -memory 4096 > "$OUT/emulator-$1.log" 2>&1 &
  for _ in $(seq 80); do
    sleep 3
    [ "$(timeout 5 "$ADB" shell getprop sys.boot_completed 2> /dev/null | tr -d '\r')" = 1 ] && break
  done
  sleep 25
  timeout 240 "$ADB" install -r -g "$APK" | tail -1
  adb reverse tcp:4040 tcp:4040
  alive
}
alive() { [ "$(timeout 10 "$ADB" shell echo here 2> /dev/null | tr -d '\r')" = here ]; }

told() { timeout 20 "$ADB" logcat -d -s IntroLab:I ReactNativeJS:V | grep -c "$1"; }
wait_for() {
  local waited=0
  while [ "$(told "$1")" = 0 ] && [ "$waited" -lt "$2" ]; do sleep 1; waited=$((waited + 1)); done
}

run() {
  local name=$1 server=$2 skip=$3 film=$4
  local folder="$OUT/$name" stub=0 recorder=0
  mkdir -p "$folder"
  adb logcat -b all -c
  if [ "$server" = server ]; then
    bun .github/intro/stub.ts > "$folder/stub.log" 2>&1 &
    stub=$!
    sleep 1
  fi
  if [ "$film" = film ]; then
    adb shell screenrecord --bit-rate 12000000 --time-limit 30 /sdcard/film.mp4 &
    recorder=$!
    sleep 1
  fi
  adb shell monkey -p "$APP" -c "android.intent.category.$LAUNCHER" 1 > /dev/null 2>&1
  if [ "$skip" = skip ]; then
    wait_for 'IntroLab begun' 40
    sleep 1
    if [ "$KIND" = tv ]; then adb shell input keyevent 23; else adb shell input tap 540 1200; fi
  fi
  wait_for 'IntroLab done' 50
  sleep 3
  adb exec-out screencap -p > "$folder/after.png"
  if [ "$film" = film ]; then wait "$recorder"; sleep 2; adb pull -q /sdcard/film.mp4 "$folder/film.mp4"; fi
  adb logcat -d > "$folder/all.log"
  adb logcat -b crash -d > "$folder/crash.log"
  echo "== $KIND $name: $(adb shell pidof $APP || echo GONE)"
  grep -E "IntroLab|Displayed $APP|FATAL|GlFilm|gl-film" "$folder/all.log" | cut -c1-220
  grep -m5 -A12 "$APP" "$folder/crash.log"
  adb shell am force-stop "$APP"
  [ "$stub" != 0 ] && kill "$stub"
  sleep 2
}

answer() {
  bun .github/intro/stub.ts > /dev/null 2>&1 &
  local stub=$!
  adb shell monkey -p "$APP" -c "android.intent.category.$LAUNCHER" 1 > /dev/null 2>&1
  sleep 30
  adb shell input keyevent 23
  sleep 5
  adb shell am force-stop "$APP"
  kill "$stub"
}

walk() {
  [ "$KIND" = tv ] && answer
  run 1-first-start server watch film
  run 2-again server watch film
  alive || return 1
  run 3-skip server skip film
  run 4-no-server alone watch still
  run 5-skip-no-server alone skip still
  alive
}
MODES=swiftshader_indirect
[ "$KIND" = tv ] && MODES='swangle_indirect swiftshader_indirect lavapipe'
for MODE in $MODES; do
  echo "#### $MODE"
  if start "$MODE" && walk; then break; fi
  echo "the device died with $MODE"
  tail -5 "$OUT/emulator-$MODE.log"
done
timeout 20 "$ADB" emu kill
exit 0
