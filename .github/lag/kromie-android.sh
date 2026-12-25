set -uo pipefail
APK=$1
OUT=/tmp/kromie-out
mkdir -p "$OUT/android"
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
LAG_ADB=1 LAG_OUT="$OUT/android" bun .github/lag/stub.ts > "$OUT/android/stub.log" 2>&1 &
sleep 1
adb logcat -c
timeout 60 adb shell monkey -p tv.kroma.app -c android.intent.category.LAUNCHER 1
waited=0
while [ ! -f "$OUT/android/done.jsonl" ] && [ "$waited" -lt 180 ]; do
  sleep 5
  waited=$((waited + 5))
  timeout 20 adb shell dumpsys meminfo tv.kroma.app | grep -E "TOTAL PSS" | sed "s/^/$waited s /" >> "$OUT/android/process.txt"
done
timeout 30 adb exec-out screencap -p > "$OUT/android/9-end.png"
timeout 60 adb logcat -d | grep -iE "ReactNativeJS|EXGL|expo\.modules\.gl|AndroidRuntime|FATAL|libc  " | tail -120 > "$OUT/log.txt"
cat "$OUT/android/kromie.jsonl" "$OUT/android/process.txt" "$OUT/log.txt" | cut -c1-1500
adb emu kill
kill %1 %2 2>/dev/null
exit 0
