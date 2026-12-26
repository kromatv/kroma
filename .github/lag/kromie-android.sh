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
run() {
  local folder="$OUT/$1"
  mkdir -p "$folder"
  LAG_PATIENT="$2" LAG_ADB=1 LAG_OUT="$folder" bun .github/lag/stub.ts > "$folder/stub.log" 2>&1 &
  local stub=$!
  sleep 1
  timeout 60 adb shell monkey -p tv.kroma.app -c android.intent.category.LAUNCHER 1 > /dev/null
  local waited=0
  while [ ! -f "$folder/done.jsonl" ] && [ "$waited" -lt "$3" ]; do
    sleep 5
    waited=$((waited + 5))
    timeout 20 adb shell dumpsys meminfo tv.kroma.app | grep -E "TOTAL PSS" | sed "s/^/$waited s /" >> "$folder/process.txt"
    [ $((waited % 10)) = 0 ] && timeout 20 adb exec-out screencap -p > "$folder/t-$waited.png"
  done
  echo "$1 process: $(adb shell pidof tv.kroma.app || echo none)" >> "$OUT/result.txt"
  adb shell am force-stop tv.kroma.app
  kill "$stub"
}
run patient 1 150
run again 1 150
cat "$OUT/result.txt"
timeout 60 adb logcat -d > "$OUT/all.log"
timeout 60 adb logcat -b crash -d > "$OUT/crash.log"
grep -iE "ReactNativeJS|EXGL|expo\.modules\.gl|AndroidRuntime|FATAL|libc  " "$OUT/all.log" | tail -120 > "$OUT/log.txt"
cat "$OUT"/*/kromie.jsonl "$OUT"/*/process.txt "$OUT/log.txt" | cut -c1-1500
adb emu kill
exit 0
