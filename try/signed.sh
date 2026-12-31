#!/usr/bin/env bash
# signed.sh FOLDER_OF_THE_OLD_APKS FOLDER_OF_THE_NEW_APKS
set -uo pipefail
OLD="$1"; NEW="$2"
SCRIPTS="$PWD/.github/scripts"
export OUT="$PWD/out"; mkdir -p "$OUT"
# shellcheck disable=SC1090
source <(sed -e '/^mkdir -p "\$OUT"$/,$d' "$SCRIPTS/android-opens.sh")
start_phone
# shellcheck disable=SC1090
source <(sed -e '/^mkdir -p "\$OUT"$/,$d' -e '/^readonly APP=/d' -e '/^readonly IMAGE=/s/^readonly //' -e '/^IMAGE=/d' "$SCRIPTS/android-plays.sh" | sed 's/\$IMAGE/ghcr.io\/kromatv\/kroma:latest/g')
set +e
HERE="$SCRIPTS"; WORDS="$PWD/packages/core/src/locales/en"
trap 'docker logs kroma >"$OUT/server.log" 2>&1; docker rm -f kroma >/dev/null 2>&1' EXIT

n=0; bad=0
verdict() { if [ "$1" = 0 ]; then echo "PASS $2"; else echo "FAIL $2"; bad=1; fi; }
shot() { n=$((n + 1)); timeout 60 adb exec-out screencap -p >"$OUT/$(printf '%02d-%s-%s' "$n" "$NAME" "$1").png"; }
in_front() { timeout 30 adb shell dumpsys activity activities | grep -E 'topResumedActivity' | grep -q "$APP"; }
home() { timeout 20 adb shell input keyevent KEYCODE_HOME; sleep 3; }
install() { timeout 300 adb install -r -g "$1"; verdict $? "$NAME: install $2"; sleep 10; }
entries() {
  timeout 30 adb shell cmd package query-activities --brief -a android.intent.action.MAIN -c "android.intent.category.$CATEGORY" "$APP"
  timeout 30 adb shell dumpsys package "$APP" | grep -E 'versionCode|versionName' | head -2
}
signed_in() { screen find "$(word nav.home)" >/dev/null; verdict $? "$NAME: $1: still signed in"; }
bounds_of() {
  python3 -I -c 'import re,sys,xml.etree.ElementTree as E
t=sys.stdin.read()
for x in E.fromstring(t[t.index("<"):]).iter("node"):
    if "KROMA" in (x.get("text"),x.get("content-desc")):
        a,b,c,d=map(int,re.findall(r"\d+",x.get("bounds")))
        if (b+d)//2 < int(sys.argv[1]): print((a+c)//2,(b+d)//2); break' "${1:-1900}" < <(adb shell uiautomator dump /sdcard/h.xml >/dev/null 2>&1; adb shell cat /sdcard/h.xml)
}
on_home() {
  local at; home; shot "home-$1"; at=$(bounds_of)
  [ -n "$at" ]; verdict $? "$NAME: $1: the icon is on the Home Screen, at ${at:-no place}"
  [ -n "$at" ] || return
  # shellcheck disable=SC2086
  adb shell input tap $at; sleep "${2:-12}"; in_front; verdict $? "$NAME: $1: the icon opens the app"; shot "opened-$1"
}
picks() {
  open_link 'kroma://settings/app-icon' >/dev/null; sleep 4; shot "page-$1"
  screen tap "$1" >/dev/null; verdict $? "$NAME: the app takes the icon $1"
  sleep 4; in_front; verdict $? "$NAME: the app stays open after it took $1"; shot "took-$1"; entries
}

start_server; create_owner; stop_animations

NAME=phone; CATEGORY=LAUNCHER
install "$OLD"/KROMA-mobile-*.apk 'the last version without the icons'; entries
phone_signs_in; verdict $? "$NAME: signs in"
home; adb shell input swipe 540 1900 540 500 300; sleep 3; at=$(bounds_of 9999)
# shellcheck disable=SC2086
[ -n "$at" ] && { adb shell input draganddrop $at 540 1000 2500; sleep 3; }
on_home before
install "$NEW"/KROMA-mobile-*.apk 'the version with the icons, over it'; entries
on_home after-the-update 25; signed_in after-the-update
picks 'Full color'; on_home full-color
install "$NEW"/KROMA-mobile-*.apk 'the same version, over the chosen icon'; entries
on_home full-color-after-an-update 25; signed_in full-color-after-an-update
picks Hello; on_home hello
picks Original; on_home original
timeout 60 adb logcat -b crash -d >"$OUT/phone.crash.log"; ! grep -q "$APP" "$OUT/phone.crash.log"; verdict $? 'phone: nothing crashed'
timeout 60 adb uninstall "$APP"; adb logcat -b all -c

NAME=tv; CATEGORY=LEANBACK_LAUNCHER
by_name() {
  home; timeout 60 adb shell am start -W -n "$APP/.MainActivity" -a android.intent.action.MAIN -c android.intent.category.LEANBACK_LAUNCHER; sleep "${2:-12}"
  in_front; verdict $? "$NAME: $1: the name a launcher kept opens the app"; shot "opened-$1"
}
by_launcher() {
  home; timeout 60 adb shell monkey -p "$APP" -c android.intent.category.LEANBACK_LAUNCHER 1 >/dev/null 2>&1; sleep "${2:-12}"
  in_front; verdict $? "$NAME: $1: the launcher's entry opens the app"; shot "launched-$1"
}
install "$OLD"/KROMA-androidtv-*.apk 'the last version without the icons'; entries
tv_signs_in; verdict $? "$NAME: signs in"
by_name before
install "$NEW"/KROMA-androidtv-*.apk 'the version with the icons, over it'; entries
by_name after-the-update 30; signed_in after-the-update; by_launcher after-the-update
timeout 30 adb shell pm clear "$APP"; by_launcher cleared 25
screen tap "$(word nav.settings)" >/dev/null; sleep 3; shot settings
screen tap "$(word appIcon.title)" >/dev/null; sleep 3; shot icons
screen tap 'Full color' >/dev/null; verdict $? "$NAME: the app takes the icon Full color"; sleep 4; shot took; entries
in_front; verdict $? "$NAME: the app stays open after it took Full color"
by_launcher full-color
install "$NEW"/KROMA-androidtv-*.apk 'the same version, over the chosen icon'; entries
by_launcher full-color-after-an-update 30
timeout 60 adb logcat -b crash -d >"$OUT/tv.crash.log"; ! grep -q "$APP" "$OUT/tv.crash.log"; verdict $? 'tv: nothing crashed'
timeout 60 adb logcat -d | grep -E 'AppIcon|AndroidRuntime|ReactNativeJS' | tail -60 >"$OUT/tv.log"
rm -f "$OUT/sdk.log" "$OUT/emulator.log"
exit $bad
