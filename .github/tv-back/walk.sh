set -uo pipefail
NAME=$1
APK=$2
OUT=/tmp/tv-out/$NAME
mkdir -p "$OUT"
APP=tv.kroma.app
ADB=$(command -v adb)
adb() { timeout 60 "$ADB" "$@"; }
shot() { adb exec-out screencap -p > "$OUT/$1.png"; }
key() { local code=$1 times=${2:-1} pause=${3:-0.7}; for _ in $(seq "$times"); do adb shell input keyevent "$code"; sleep "$pause"; done; }
UP=19 DOWN=20 LEFT=21 RIGHT=22 OK=23 BACK=4
front() { adb shell dumpsys activity activities | grep -m1 -E "topResumedActivity|mResumedActivity" | tr -s ' '; }
adb uninstall $APP > /dev/null 2>&1
adb install -r -g "$APK" | tail -1
adb reverse tcp:4040 tcp:4040
adb logcat -c
adb shell monkey -p $APP -c android.intent.category.LEANBACK_LAUNCHER 1 > /dev/null 2>&1
for t in 10 20 35; do sleep 9; shot "00-start-$t"; done; sleep 12
adb shell true || exit 1
for _ in 1 2 3 4 5; do
  front | grep -q tv.kroma.app && break
  echo "$NAME covered by: $(front)"
  key $DOWN 1 1; key $OK 1 4
done
sleep 3
shot 00-start
echo "$NAME start: $(front)"
if python3 .github/tv-back/picker.py "$OUT/00-start.png"; then key $OK 1 12; shot 00b-profile-picked; fi
key $DOWN 3 1; key $RIGHT 7 0.6; sleep 1; shot 01-home-row
key $OK 1 6; shot 02-title
for i in 1 2 3; do key $DOWN 1 1.2; shot "03-title-down-$i"; done
adb shell screenrecord --bit-rate 20000000 --time-limit 12 /sdcard/row.mp4 & sleep 1.5
key $RIGHT 8 0.6
wait; adb pull -q /sdcard/row.mp4 "$OUT/row.mp4" > /dev/null
shot 04-row-middle
adb shell dumpsys gfxinfo $APP reset > /dev/null
key $LEFT 3 0.5; key $RIGHT 3 0.5; key $LEFT 3 0.5
adb shell dumpsys gfxinfo $APP | grep -E "Total frames|Janky frames:|percentile" > "$OUT/frames.txt"; cat "$OUT/frames.txt"
shot 05-row-moved
key $RIGHT 12 0.4; sleep 1; shot 06-row-end
adb logcat -d -t 4000 > "$OUT/logcat.txt"
grep -E "ReactNativeJS|FATAL|AndroidRuntime|FadedEnds" "$OUT/logcat.txt" | tail -20
