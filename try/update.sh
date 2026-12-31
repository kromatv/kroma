#!/usr/bin/env bash
# update.sh phone|tv OLD_APK NEW_APK
set -uo pipefail
KIND="$1"; OLD="$2"; NEW="$3"; APP=tv.kroma.app
OUT="$PWD/out"; mkdir -p "$OUT"
export ANDROID_AVD_HOME="${RUNNER_TEMP:-/tmp}/avd"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
if [ "$KIND" = tv ]; then
  IMAGE='system-images;android-36;android-tv;x86_64'; DEVICE=tv_1080p; CATEGORY=LEANBACK_LAUNCHER
else
  IMAGE='system-images;android-35;google_apis;x86_64'; DEVICE=pixel_7; CATEGORY=LAUNCHER
fi
sudo chmod 666 /dev/kvm
(yes || true) | sdkmanager emulator platform-tools "$IMAGE" >"$OUT/sdk.log" 2>&1
mkdir -p "$ANDROID_AVD_HOME"
echo no | avdmanager create avd --name lab --package "$IMAGE" --device "$DEVICE"
emulator -avd lab -no-window -no-snapshot -no-audio -no-boot-anim -gpu swiftshader_indirect -memory 4096 >"$OUT/emulator.log" 2>&1 &
answers() {
  for _ in $(seq 60); do
    [ "$(timeout 10 adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] && return 0
    timeout 10 adb devices | tail -n +2; timeout 10 adb reconnect offline >/dev/null 2>&1; sleep 6
  done
  return 1
}
answers || { adb kill-server; answers; } || { echo 'the device never answered'; adb devices; exit 1; }
sleep 25

n=0; bad=0
verdict() { if [ "$1" = 0 ]; then echo "PASS $2"; else echo "FAIL $2"; bad=1; fi; }
shot() { n=$((n + 1)); timeout 60 adb exec-out screencap -p >"$OUT/$(printf '%s-%02d-%s' "$KIND" "$n" "$1").png"; }
key() { for each in "$@"; do timeout 20 adb shell input keyevent "$each"; sleep 1.2; done; }
open_app() { timeout 60 adb shell monkey -p "$APP" -c "android.intent.category.$CATEGORY" 1 >/dev/null 2>&1; sleep "${1:-8}"; }
in_front() { timeout 30 adb shell dumpsys activity activities | grep -E 'topResumedActivity' | grep -q "$APP"; }
entries() {
  echo "--- $1"
  timeout 30 adb shell cmd package query-activities --brief -a android.intent.action.MAIN -c "android.intent.category.$CATEGORY" "$APP"
  timeout 30 adb shell dumpsys package "$APP" | grep -E 'versionCode|versionName' | head -2
}
spot() {
  timeout 60 adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  timeout 30 adb pull /sdcard/ui.xml "$OUT/ui.xml" >/dev/null 2>&1
  python3 - "$OUT/ui.xml" "$1" <<'P'
import re, sys, xml.etree.ElementTree as E
for node in E.parse(sys.argv[1]).iter('node'):
    if sys.argv[2] in (node.get('content-desc'), node.get('text')):
        a, b, c, d = map(int, re.findall(r'\d+', node.get('bounds')))
        print((a + c) // 2, (b + d) // 2)
        break
P
}
# The icon a person put on the Home Screen, not the one the launcher suggests in its last line.
placed() {
  timeout 60 adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  timeout 30 adb pull /sdcard/ui.xml "$OUT/ui.xml" >/dev/null 2>&1
  python3 - "$OUT/ui.xml" <<'P'
import re, sys, xml.etree.ElementTree as E
for node in E.parse(sys.argv[1]).iter('node'):
    if 'KROMA' in (node.get('content-desc'), node.get('text')):
        a, b, c, d = map(int, re.findall(r'\d+', node.get('bounds')))
        if (b + d) // 2 < 1900:
            print((a + c) // 2, (b + d) // 2)
            break
P
}
tap() {
  local at; at=$(spot "$1")
  [ -n "$at" ] || { echo "NOT ON SCREEN: $1"; return 1; }
  # shellcheck disable=SC2086
  adb shell input tap $at; sleep 3
}
install() { timeout 300 adb install -r "$1"; verdict $? "install: $2"; sleep 10; }

home_icon_opens() {
  key KEYCODE_HOME; sleep 3; shot "home-$1"
  local at; at=$(placed)
  [ -n "$at" ]; verdict $? "$1: the icon is on the Home Screen, at ${at:-no place}"
  [ -n "$at" ] || return
  # shellcheck disable=SC2086
  adb shell input tap $at; sleep "${2:-10}"
  in_front; verdict $? "$1: the icon opens the app"
  shot "opened-$1"
}
picks() {
  tap "$1"; verdict $? "the app takes the icon $1"
  sleep 2; in_front; verdict $? "the app stays open after it took $1"
  entries "$1"
}

adb push "$OLD" /data/local/tmp/old.apk >/dev/null
key KEYCODE_HOME; sleep 3
adb shell pm install --install-reason 4 /data/local/tmp/old.apk; verdict $? 'install: the version before the icons'; sleep 10
adb logcat -b all -c
entries 'before the icons'

if [ "$KIND" = phone ]; then
  key KEYCODE_HOME; sleep 2
  if [ -z "$(placed)" ]; then
    echo 'the launcher did not put it there by itself: dragged by hand'
    adb shell input swipe 540 1900 540 500 300; sleep 3; shot all-apps
    at=$(spot KROMA); echo "in the list of apps at $at"
    read -r x y <<<"$at"
    adb shell "input motionevent DOWN $x $y; sleep 1.5; input motionevent MOVE $x $((y + 40)); sleep 0.3; input motionevent MOVE 540 1100; sleep 1; input motionevent MOVE 540 900; sleep 1.5; input motionevent UP 540 900"; sleep 3
  fi
  home_icon_opens before 25
  install "$NEW" 'the version with the icons, over it'
  entries 'after the update'
  home_icon_opens after-the-update 25
  picks 'Full color'
  home_icon_opens full-color
  install "$NEW" 'the same version, over the chosen icon'
  entries 'after an update with an icon chosen'
  home_icon_opens full-color-after-an-update 20
  picks Hello
  home_icon_opens hello
  picks Original
  home_icon_opens original
  adb reboot; sleep 20; answers; sleep 30
  home_icon_opens after-a-restart 25
else
  apps() { adb shell am start -a android.intent.action.ALL_APPS >/dev/null; sleep 6; shot "apps-$1"; }
  opens() { open_app "${2:-14}"; in_front; verdict $? "$1: the launcher's entry opens the app"; shot "opened-$1"; }
  by_name() {
    key KEYCODE_HOME; sleep 2
    timeout 30 adb shell am start -n "$APP/.MainActivity" -a android.intent.action.MAIN -c android.intent.category.LEANBACK_LAUNCHER; sleep 10
    in_front; verdict $? "$1: the name a launcher kept from before opens the app"
  }
  choose() {
    local name=$1; shift
    open_app 14
    key KEYCODE_DPAD_LEFT KEYCODE_DPAD_UP KEYCODE_DPAD_UP KEYCODE_DPAD_UP KEYCODE_DPAD_DOWN KEYCODE_DPAD_DOWN KEYCODE_DPAD_CENTER "$@"; shot "at-$name"
    key KEYCODE_DPAD_CENTER; sleep 3; shot "chosen-$name"; in_front; verdict $? "the app stays open after it took $name"; entries "$name"
  }
  opens before 25; apps before; by_name before
  install "$NEW" 'the version with the icons, over it'
  entries 'after the update'; apps after-the-update; by_name after-the-update; opens after-the-update 25
  choose full KEYCODE_DPAD_RIGHT; apps full
  install "$NEW" 'the same version, over the chosen icon'
  entries 'after an update with an icon chosen'; apps full-after-an-update; opens full-after-an-update 25
  adb reboot; sleep 20; answers; sleep 30
  apps after-a-restart; opens after-a-restart 25
fi
timeout 60 adb logcat -b crash -d >"$OUT/$KIND.crash.log"
timeout 60 adb logcat -d | grep -E 'AppIcon|AndroidRuntime|ReactNativeJS|LauncherIcons' | tail -60 >"$OUT/$KIND.log"
! grep -q "$APP" "$OUT/$KIND.crash.log"; verdict $? 'nothing crashed'
head -40 "$OUT/$KIND.crash.log"; tail -20 "$OUT/$KIND.log"
rm -f "$OUT/sdk.log" "$OUT/emulator.log"
adb emu kill || true
exit $bad
