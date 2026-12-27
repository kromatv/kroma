#!/usr/bin/env bash
# Opens the release builds of the two Android apps on an emulated phone, and
# fails when one of them closes by itself or draws nothing.
#
# Usage: android-opens.sh PHONE_APK TV_APK
#
# A release build is not the one developers run: R8 takes out what it believes
# nobody uses, and what it should have kept is only missed once the app starts
# (docs/reference/android-release-shrinking.md).
#
# The TV app is opened on a phone too: the images of Android TV do not run the
# arm code it is made of. The screen and the log of each app are left in $OUT.
set -euo pipefail

readonly APP=tv.kroma.app
readonly IMAGE='system-images;android-35;google_apis;x86_64'
readonly OPEN_FOR_SECONDS=60
readonly FEWEST_DRAWN=5
OUT="${OUT:-out/android-opens}"

export ANDROID_AVD_HOME="${RUNNER_TEMP:-/tmp}/avd"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"

start_phone() {
  sudo chmod 666 /dev/kvm
  (yes || true) | sdkmanager emulator platform-tools "$IMAGE" >"$OUT/sdk.log" 2>&1
  mkdir -p "$ANDROID_AVD_HOME"
  echo no | avdmanager create avd --name phone --package "$IMAGE" --device pixel_7
  emulator -avd phone -no-window -no-snapshot -no-audio -no-boot-anim \
    -gpu swiftshader_indirect -memory 4096 >"$OUT/emulator.log" 2>&1 &
  # shellcheck disable=SC2016 # expanded by the phone's shell
  timeout 300 adb wait-for-device shell \
    'while [ -z "$(getprop sys.boot_completed)" ]; do sleep 1; done'
  sleep 15
}

# Counts the views that draw: R8 takes their names, and uiautomator reads no
# screen on which something moves.
draws_its_screen() {
  local views="$1"
  for _ in 1 2 3; do
    timeout 60 adb shell dumpsys activity "$APP" | sed -n '/View Hierarchy:/,/Looper/p' >"$views"
    (($(grep -cE '\{[0-9a-f]+ V..D' "$views") >= FEWEST_DRAWN)) && return 0
    sleep 10
  done
  return 1
}

stays_open() {
  local name="$1" apk="$2" launcher="$3"
  timeout 240 adb install "$apk"
  adb logcat -b all -c
  timeout 60 adb shell monkey -p "$APP" -c "android.intent.category.$launcher" 1 >/dev/null
  for at in $(seq 1 20); do echo "$name at $at: $(timeout 20 adb shell dumpsys activity "$APP" | sed -n '/View Hierarchy:/,/Looper/p' | grep -cE '\{[0-9a-f]+ V..D')"; sleep 1; done
  sleep "$OPEN_FOR_SECONDS"
  timeout 60 adb exec-out screencap -p >"$OUT/$name.png"
  timeout 60 adb logcat -d >"$OUT/$name.log"
  timeout 60 adb logcat -b crash -d >"$OUT/$name.crash.log"
  if [[ -z "$(adb shell pidof "$APP")" ]] || grep -q "$APP" "$OUT/$name.crash.log"; then
    echo "::error::The $name app closed by itself after it was opened."
    head -60 "$OUT/$name.crash.log"
    return 1
  fi
  if ! draws_its_screen "$OUT/$name.views.txt"; then
    echo "::error::The $name app is open and draws next to nothing."
    return 1
  fi
  timeout 60 adb uninstall "$APP"
  echo "The $name app stays open and draws its first screen."
}

mkdir -p "$OUT"
start_phone
stays_open phone "$1" LAUNCHER
stays_open tv "$2" LEANBACK_LAUNCHER
