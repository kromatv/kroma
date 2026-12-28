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

launch() { adb shell monkey -p "$APP" -c "android.intent.category.$LAUNCHER" 1 > /dev/null 2>&1; }
press() { if [ "$KIND" = tv ]; then adb shell input keyevent 23; else adb shell input tap 540 1200; fi; }

begin() {
  NAME=$1 FOLDER="$OUT/$1" STUB=0 RECORDER=0
  mkdir -p "$FOLDER"
  adb shell setprop debug.kroma.film "$2"
  adb logcat -b all -c
  if [ "$3" = server ]; then
    bun .github/intro/stub.ts > "$FOLDER/stub.log" 2>&1 &
    STUB=$!
    sleep 1
  fi
  if [ "$4" = film ]; then
    adb shell screenrecord --bit-rate 12000000 --time-limit 30 /sdcard/film.mp4 &
    RECORDER=$!
    sleep 1
  fi
  launch
}

finish() {
  adb exec-out screencap -p > "$FOLDER/after.png"
  if [ "$RECORDER" != 0 ]; then wait "$RECORDER"; sleep 2; adb pull -q /sdcard/film.mp4 "$FOLDER/film.mp4"; fi
  adb logcat -d > "$FOLDER/all.log"
  adb logcat -b crash -d > "$FOLDER/crash.log"
  echo "== $KIND $NAME: $(adb shell pidof $APP || echo GONE)"
  grep -E "IntroLab|Displayed $APP|FATAL|Fatal signal|ANR in|CheckJNI|Skipped [0-9]+ frames" "$FOLDER/all.log" | cut -c1-200
  adb shell am force-stop "$APP"
  [ "$STUB" != 0 ] && kill "$STUB"
  sleep 2
}

plays() { begin "$1" none "$2" "$3"; wait_for 'IntroLab done' 60; sleep 4; finish; }
ends_the_app() { begin "$1" abort server "$2"; sleep 12; finish; }

walk() {
  adb shell settings put global hide_error_dialogs 1
  plays 01-first-start server film
  alive || return 1
  ends_the_app 02-abort-once still
  ends_the_app 03-abort-twice still
  ends_the_app 04-abort-is-left-out film
  ends_the_app 05-abort-stays-left-out still
  timeout 240 "$ADB" install -r -g "$APK" | tail -1
  plays 06-updated server film

  begin 07-abort-after-update abort server still; sleep 12; finish
  plays 08-one-lost-start-is-forgiven server still

  begin 09-left-half-way none server still
  wait_for 'IntroLab begun' 60; sleep 1
  adb shell input keyevent 3; sleep 6; finish

  begin 10-back-half-way none server film
  wait_for 'IntroLab begun' 60; sleep 1
  adb shell input keyevent 3; sleep 2; launch
  wait_for 'IntroLab done' 60; sleep 4; finish

  begin 11-sleeps-and-is-left sleep server film
  wait_for 'opens asked=sleep' 60; sleep 1; press; sleep 3
  adb exec-out screencap -p > "$FOLDER/while-it-sleeps.png"
  sleep 8; finish

  begin 12-sleeps-then-plays sleep server still
  wait_for 'IntroLab done' 70; sleep 4; finish

  begin 13-throws throw server film
  wait_for 'IntroLab done' 60; sleep 4; finish

  begin 14-skip none server film
  wait_for 'IntroLab begun' 60; sleep 1; press
  wait_for 'IntroLab done' 60; sleep 4; finish

  plays 15-no-server alone still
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
