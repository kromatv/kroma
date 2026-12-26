set -uo pipefail
APK=$1
OUT=/tmp/kromie-out
mkdir -p "$OUT"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
export ANDROID_AVD_HOME=/tmp/avd
mkdir -p "$ANDROID_AVD_HOME"
echo no | avdmanager create avd -n lab -k 'system-images;android-35;google_apis;x86_64' -d pixel_7
emulator -avd lab -no-window -gpu swiftshader_indirect -no-snapshot -noaudio -no-boot-anim -memory 4096 > "$OUT/emulator.log" 2>&1 &
timeout 300 adb wait-for-device shell 'while [ -z "$(getprop sys.boot_completed)" ]; do sleep 1; done' || { cat "$OUT/emulator.log"; exit 1; }
sleep 15
adb reverse tcp:4040 tcp:4040
timeout 240 adb install -r "$APK"
adb shell pm grant tv.kroma.app android.permission.POST_NOTIFICATIONS
adb logcat -c
for n in $(seq 1 16); do
  folder="$OUT/$n"
  mkdir -p "$folder"
  adb logcat -b all -c
  LAG_PATIENT=1 LAG_ADB=1 LAG_OUT="$folder" bun .github/lag/stub.ts > "$folder/stub.log" 2>&1 &
  stub=$!
  sleep 1
  timeout 60 adb shell monkey -p tv.kroma.app -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1
  waited=0
  while [ ! -f "$folder/downloads-4-greets.png" ] && [ "$waited" -lt 50 ]; do
    sleep 2
    waited=$((waited + 2))
    [ "$waited" -gt 12 ] && [ -z "$(adb shell pidof tv.kroma.app)" ] && break
  done
  alive=$(adb shell pidof tv.kroma.app || echo GONE)
  echo "$n after $waited s: $alive" >> "$OUT/result.txt"
  if [ "$alive" = GONE ]; then
    timeout 60 adb logcat -b all -d > "$folder/all.log"
    timeout 60 adb logcat -b crash -d > "$folder/crash.log"
  fi
  adb shell am force-stop tv.kroma.app
  kill "$stub"
done
cat "$OUT/result.txt"
adb emu kill
exit 0
