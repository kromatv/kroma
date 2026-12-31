set -x
O=out; mkdir -p $O
adb shell pm list packages | grep kroma || true
adb install -g old/*.apk
adb logcat -b all -c
adb shell monkey -p tv.kroma.app -c android.intent.category.LAUNCHER 1
sleep 30
adb exec-out screencap -p > $O/old.png
adb logcat -b crash -d > $O/old-crash.txt
adb logcat -d > $O/old-log.txt
adb logcat -b all -c
adb install -r -g apk/*.apk
adb shell monkey -p tv.kroma.app -c android.intent.category.LAUNCHER 1
sleep 30
adb exec-out screencap -p > $O/new.png
adb logcat -b crash -d > $O/new-crash.txt
adb logcat -d > $O/new-log.txt
