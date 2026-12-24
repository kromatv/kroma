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
for t in 5 10 20 35; do sleep 8; shot "00-start-$t"; done; sleep 12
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
key $DOWN 3 1; key $RIGHT 2 1; sleep 1; shot 01-home-before
key $OK 1 5; shot 02-home-title
echo "$NAME on a title: $(front)"
key $BACK 1 0.4; shot 03-home-back-early; sleep 2; shot 04-home-back
key $RIGHT 1 1.5; shot 05-home-right
key $UP 6 1; shot 05b-top; key $RIGHT 1 1; key $OK 1 8; shot 06-films
key $DOWN 6; key $RIGHT 2; sleep 2; shot 07-films-before
adb shell screenrecord --time-limit 9 /sdcard/back.mp4 & sleep 1.5
key $OK 1 4; shot 08-films-title
key $BACK 1 3; shot 09-films-back
wait; adb pull -q /sdcard/back.mp4 "$OUT/back.mp4" > /dev/null
key $DOWN 1 1.5; shot 10-films-down
key $LEFT 1 1.5; shot 11-films-left
key $BACK 1 3; shot 12-back-again
echo "$NAME after second back: $(front)"
key $BACK 1 3; shot 13-root-back
echo "$NAME after root back: $(front)"
adb logcat -d -t 4000 > "$OUT/logcat.txt"
grep -E "ReactNativeJS|FATAL|AndroidRuntime" "$OUT/logcat.txt" | tail -20
