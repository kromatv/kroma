set -u
O=out; mkdir -p $O
A=$(ls apk/*.apk | head -1)
APP=tv.kroma.app
adb install -g "$A"
adb logcat -c
who() {
  adb shell dumpsys window | grep -m1 mCurrentFocus
  adb shell dumpsys activity top | grep -E '\{[0-9a-f]+ [VIG][F.][E.].{6} .F' | sed 's/^ *//' | cut -c1-140
}
shot() { adb exec-out screencap -p > "$O/$1.png"; }
round=0
for wait in 3 4 5 6 8 10 14 20 3 5; do
  round=$((round + 1))
  adb shell am force-stop $APP; adb shell pm clear $APP >/dev/null
  adb shell monkey -p $APP -c android.intent.category.LEANBACK_LAUNCHER 1 >/dev/null 2>&1
  sleep $wait
  echo "== round $round, OK after $wait s"; who | sed 's/^/before: /'
  shot "$round-a-before-$wait"
  adb shell input keyevent KEYCODE_DPAD_CENTER; sleep 4
  who | sed 's/^/after:  /'
  shot "$round-b-ok"
  sleep 6
  adb shell input keyevent KEYCODE_DPAD_CENTER; sleep 3
  who | sed 's/^/second: /'
  shot "$round-c-ok-again"
  adb shell input keyevent KEYCODE_DPAD_DOWN; sleep 1; adb shell input keyevent KEYCODE_DPAD_CENTER; sleep 3
  who | sed 's/^/moved:  /'
  shot "$round-d-moved"
done 2>&1 | tee $O/said.txt
adb logcat -d > $O/log.txt
