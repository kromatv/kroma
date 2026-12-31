set -x
O=out; mkdir -p $O
A=$(ls apk/*.apk | head -1)
adb install -g "$A"
adb logcat -c
adb shell monkey -p tv.kroma.app -c android.intent.category.LEANBACK_LAUNCHER 1
sleep 25
state() {
  adb exec-out screencap -p > "$O/$1.png"
  { adb shell dumpsys window | grep -iE 'mCurrentFocus|mFocusedApp|touchmode|mInTouchMode'; adb shell dumpsys input | grep -iE 'focusedWindow|FocusedApplication|touchmode|focused' | head -20; } > "$O/$1.txt"
  adb shell dumpsys activity top | grep -nE '\.F|F\.\.\.|focused' | head -20 >> "$O/$1.txt"
}
state 0-first
adb shell input keyevent KEYCODE_DPAD_CENTER; sleep 3; state 1-center
adb shell input keyevent KEYCODE_DPAD_DOWN; sleep 3; state 2-down
adb shell input keyevent KEYCODE_DPAD_CENTER; sleep 3; state 3-center
adb shell input keyevent KEYCODE_BACK; sleep 3; state 4-back
adb shell am force-stop tv.kroma.app; adb shell am start -a android.intent.action.MAIN -c android.intent.category.LEANBACK_LAUNCHER tv.kroma.app/.MainActivity || true
sleep 20; state 5-again
adb shell input keyevent KEYCODE_ENTER; sleep 3; state 6-enter
adb shell input keyevent --longpress KEYCODE_DPAD_CENTER; sleep 3; state 7-long
adb logcat -d > $O/log.txt
