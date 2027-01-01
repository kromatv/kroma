set -u
O=out; mkdir -p $O
A=$(ls apk/*.apk | head -1)
APP=tv.kroma.app
adb install -g "$A"
adb shell dumpsys package $APP | grep -m1 versionName
adb logcat -c
held() { adb shell dumpsys activity top | grep -E '#[0-9a-f]+( |})' | grep -oE '\{[0-9a-f]+ [VIG][F.][E.].{6} .F[^}]*' | grep -v app:id | tail -1 | grep -oE '#[0-9a-f]+'; }
shot() { adb exec-out screencap -p > "$O/$1.png"; }
round=0
for try in 10:quick 12:quick 15:quick 20:quick 12:quick 15:quick 12:slow 15:slow 20:slow 4:quick; do
  round=$((round + 1)); wait=${try%:*}; how=${try#*:}
  adb shell am force-stop $APP; adb shell pm clear $APP >/dev/null
  adb shell monkey -p $APP -c android.intent.category.LEANBACK_LAUNCHER 1 >/dev/null 2>&1
  sleep "$wait"
  was=$(held); shot "$round-a-before"
  ok() { if [ "$how" = slow ]; then adb shell input keyevent --duration 120 KEYCODE_DPAD_CENTER; else adb shell input keyevent KEYCODE_DPAD_CENTER; fi; }
  ok; sleep 4; first=$(held)
  ok; sleep 4; second=$(held); shot "$round-b-after"
  adb shell input keyevent KEYCODE_DPAD_DOWN; sleep 2; shot "$round-c-down"
  echo "round $round, $how OK after $wait s: held $was, after one OK $first, after two $second"
done 2>&1 | tee $O/said.txt
adb logcat -d > $O/log.txt
