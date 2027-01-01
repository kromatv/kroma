#!/usr/bin/env bash
# Starts an emulated Android phone or Android television, and waits until it answers.
#
# Usage: start-android.sh phone|tv
set -euo pipefail

readonly KIND="$1"
case "$KIND" in
  tv) readonly IMAGE='system-images;android-36;android-tv;x86_64' DEVICE=tv_1080p ;;
  *) readonly IMAGE='system-images;android-35;google_apis;x86_64' DEVICE=pixel_7 ;;
esac
LOG="${RUNNER_TEMP:-/tmp}/android"; mkdir -p "$LOG"

export ANDROID_AVD_HOME="${RUNNER_TEMP:-/tmp}/avd"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"

is_up() {
  [[ "$(timeout 10 adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" == 1 ]]
}

[[ -w /dev/kvm ]] || sudo chmod 666 /dev/kvm
download() { (yes || true) | sdkmanager emulator platform-tools "$IMAGE" >>"$LOG/sdk.log" 2>&1; }
download || download || download || { tail -20 "$LOG/sdk.log"; exit 1; }
mkdir -p "$ANDROID_AVD_HOME"
mkdir -p ~/.android
[[ -f ~/.android/adbkey ]] || adb keygen ~/.android/adbkey
echo no | avdmanager create avd --name "$KIND" --package "$IMAGE" --device "$DEVICE"
emulator -avd "$KIND" -no-window -no-snapshot -no-audio -no-boot-anim \
  -gpu "${GPU:-swangle_indirect}" -memory 4096 >"$LOG/emulator.log" 2>&1 &
answers() {
  for _ in $(seq 40); do
    is_up && return 0
    timeout 10 adb reconnect offline >/dev/null 2>&1 || true
    sleep 5
  done
  return 1
}

answers || { adb kill-server; answers; } || { echo 'the device never answered'; adb devices; exit 1; }
sleep 15
