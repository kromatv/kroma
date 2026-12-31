#!/usr/bin/env bash
# android.sh phone|tv APK
set -uo pipefail
KIND="$1"; APK="$2"; APP=tv.kroma.app
OUT="$PWD/out"; mkdir -p "$OUT"
export ANDROID_AVD_HOME="${RUNNER_TEMP:-/tmp}/avd"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
if [ "$KIND" = google-tv ] || [ "$KIND" = tv ]; then
  FLAVOUR=android-tv; [ "$KIND" = google-tv ] && FLAVOUR=google-tv
  IMAGE="system-images;android-36;$FLAVOUR;x86_64"; DEVICE=tv_1080p; CATEGORY=LEANBACK_LAUNCHER
else
  IMAGE='system-images;android-35;google_apis;x86_64'; DEVICE=pixel_7; CATEGORY=LAUNCHER
fi
sudo chmod 666 /dev/kvm
(yes || true) | sdkmanager emulator platform-tools "$IMAGE" >"$OUT/sdk.log" 2>&1
mkdir -p "$ANDROID_AVD_HOME"
echo no | avdmanager create avd --name lab --package "$IMAGE" --device "$DEVICE"
emulator -avd lab -no-window -no-snapshot -no-audio -no-boot-anim -gpu swiftshader_indirect -memory 4096 >"$OUT/emulator.log" 2>&1 &
# shellcheck disable=SC2016
answers() {
  for _ in $(seq 60); do
    [ "$(timeout 10 adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] && return 0
    timeout 10 adb devices | tail -n +2; timeout 10 adb reconnect offline >/dev/null 2>&1; sleep 6
  done
  return 1
}
answers || { adb kill-server; answers; } || { echo 'the device never answered'; adb devices; exit 1; }
sleep 25

n=0
shot() { n=$((n + 1)); timeout 60 adb exec-out screencap -p >"$OUT/$(printf '%s-%02d-%s' "$KIND" "$n" "$1").png"; }
key() { for each in "$@"; do timeout 20 adb shell input keyevent "$each"; sleep 1.2; done; }
open_app() { timeout 60 adb shell monkey -p "$APP" -c "android.intent.category.$CATEGORY" 1 >/dev/null 2>&1; sleep "${1:-8}"; }
entries() {
  echo "--- $1: what a launcher finds, and what is on or off"
  timeout 30 adb shell cmd package query-activities --brief -a android.intent.action.MAIN -c "android.intent.category.$CATEGORY" "$APP"
  timeout 30 adb shell dumpsys package "$APP" | grep -A 20 -E 'enabledComponents|disabledComponents' | grep -E 'Components|tv.kroma' | head -8
  echo "process: $(adb shell pidof "$APP" || echo none)"
  timeout 30 adb shell dumpsys activity activities | grep -E 'topResumedActivity|ResumedActivity:|intent=\{.*tv.kroma|Intent \{.*tv.kroma.app' | sort -u | head -6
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
tap() {
  local at; at=$(spot "$1")
  [ -n "$at" ] || { echo "NOT ON SCREEN: $1"; return 1; }
  # shellcheck disable=SC2086
  adb shell input tap $at; sleep 3
}

hold() {
  local at; at=$(spot KROMA)
  # shellcheck disable=SC2086
  [ -n "$at" ] && { adb shell input swipe $at $at 1500; sleep 2; shot "held-$1"; key KEYCODE_HOME; }
  timeout 30 adb shell dumpsys shortcut -p "$APP" 2>/dev/null | grep -E 'ShortcutInfo|activity=' | cut -c1-200 | head -8
}

timeout 300 adb install "$APK"
adb logcat -b all -c
entries installed
open_app 45
shot page

if [ "$KIND" = phone ]; then
  key KEYCODE_HOME; sleep 2; shot home-before
  adb shell input swipe 540 1900 540 500 300; sleep 3; shot all-apps
  at=$(spot KROMA)
  # shellcheck disable=SC2086
  [ -n "$at" ] && { adb shell input draganddrop $at 540 1000 2500; sleep 3; }
  key KEYCODE_HOME; sleep 2; shot home-with-icon
  hold before-changes
  for icon in 'Full color' Hello; do
    open_app 6; tap "$icon"; shot "page-$icon"; entries "$icon"
    key KEYCODE_APP_SWITCH; sleep 3; shot "recents-$icon"
    key KEYCODE_HOME; sleep 5; shot "home-$icon"
    adb shell input swipe 540 1900 540 500 300; sleep 3; shot "all-apps-$icon"; key KEYCODE_HOME
  done
  hold after-changes
  echo "--- the same app installed again over itself"
  timeout 300 adb install -r "$APK"; sleep 8; entries "after an update"
  adb shell am force-stop "$APP"; open_app 12; shot opened-again
  tap Original; shot page-original; entries Original
  key KEYCODE_HOME; sleep 5; shot home-original
  timeout 30 adb shell am start -a android.intent.action.VIEW -d 'kroma://connect' "$APP"; sleep 5; shot link
else
  LAUNCHER=$(adb shell cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.HOME | tail -1 | cut -d/ -f1)
  echo "launcher: $LAUNCHER"
  mkdir -p "$OUT/launcher"
  for each in $(adb shell pm path "$LAUNCHER" | cut -d: -f2 | tr -d '\r'); do adb pull "$each" "$OUT/launcher/" >/dev/null 2>&1; done
  apps() {
    if [ "$KIND" = tv ]; then
      adb shell am start -a android.intent.action.ALL_APPS >/dev/null; sleep 6; shot "apps-$1"
    else
      key KEYCODE_HOME; sleep 6
      shot "home-$1"; key KEYCODE_DPAD_DOWN; sleep 2; shot "home-$1-below"; key KEYCODE_DPAD_DOWN; sleep 2; shot "home-$1-further"
    fi
  }
  choose() {
    local name=$1; shift
    open_app 14
    key KEYCODE_DPAD_LEFT KEYCODE_DPAD_UP KEYCODE_DPAD_UP KEYCODE_DPAD_UP KEYCODE_DPAD_DOWN KEYCODE_DPAD_DOWN KEYCODE_DPAD_CENTER "$@"; shot "at-$name"
    key KEYCODE_DPAD_CENTER; sleep 3; shot "chosen-$name"; entries "$name"
  }
  restart() {
    adb reboot; sleep 20
    # shellcheck disable=SC2016
    answers || adb devices
    sleep 25; adb devices
  }
  apps before
  choose full KEYCODE_DPAD_RIGHT; apps full
  restart; apps full-restarted
  choose kromie KEYCODE_DPAD_DOWN KEYCODE_DPAD_DOWN KEYCODE_DPAD_DOWN; apps kromie
  echo "--- the same app installed again over itself"
  timeout 300 adb install -r "$APK"; sleep 8; entries "after an update"; apps kromie-updated
  choose beside KEYCODE_DPAD_RIGHT; apps beside
  restart; apps beside-restarted
fi
timeout 60 adb logcat -b crash -d >"$OUT/$KIND.crash.log"
timeout 60 adb logcat -d | grep -E 'AppIcon|AndroidRuntime|ReactNativeJS|LauncherIcons' | tail -60 >"$OUT/$KIND.log"
head -40 "$OUT/$KIND.crash.log"; tail -20 "$OUT/$KIND.log"
[ "$n" -gt 3 ] && rm -f "$OUT/emulator.log" "$OUT/sdk.log"
adb emu kill || true
