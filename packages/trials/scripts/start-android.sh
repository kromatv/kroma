#!/usr/bin/env bash
# Starts an emulated Android phone, lying on its side when it stands in for a television.
#
# Usage: start-android.sh phone|tv
set -euo pipefail

readonly KIND="$1"
readonly IMAGE='system-images;android-35;google_apis;x86_64'
LOG="${RUNNER_TEMP:-/tmp}/android"; mkdir -p "$LOG"

export ANDROID_AVD_HOME="${RUNNER_TEMP:-/tmp}/avd"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"

[[ -w /dev/kvm ]] || sudo chmod 666 /dev/kvm
(yes || true) | sdkmanager emulator platform-tools "$IMAGE" >"$LOG/sdk.log" 2>&1
mkdir -p "$ANDROID_AVD_HOME"
echo no | avdmanager create avd --name "$KIND" --package "$IMAGE" --device pixel_7
emulator -avd "$KIND" -no-window -no-snapshot -no-audio -no-boot-anim \
  -gpu "${GPU:-swiftshader_indirect}" -memory 4096 >"$LOG/emulator.log" 2>&1 &
# shellcheck disable=SC2016 # expanded by the phone's shell
timeout 300 adb wait-for-device shell \
  'while [ -z "$(getprop sys.boot_completed)" ]; do sleep 1; done'
sleep 15
if [[ "$KIND" == tv ]]; then
  adb shell wm size 1920x1080
  adb shell wm density 320
  adb shell settings put system accelerometer_rotation 0
fi
