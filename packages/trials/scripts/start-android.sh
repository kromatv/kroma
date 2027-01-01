#!/usr/bin/env bash
# Starts an emulated Android phone, tablet or television, and waits until it answers.
#
# Usage: start-android.sh phone|tablet|tv [API level]
#
# Google's images of televisions before Android 16 are for 32-bit processors, which the app is not
# built for. An older television is the plain image of its Android, told that it is a television.
set -euo pipefail

readonly KIND="$1"
case "$KIND" in
  tv) readonly LEVEL="${2:-36}" DEVICE=tv_1080p ;;
  tablet) readonly LEVEL="${2:-36}" DEVICE=pixel_tablet ;;
  *) readonly LEVEL="${2:-35}" DEVICE=pixel_7 ;;
esac
flavor=google_apis
told=()
if [[ "$KIND" == tv && "$LEVEL" == 36 ]]; then
  flavor=android-tv
elif [[ "$KIND" == tv ]]; then
  flavor=default
  told=(-writable-system)
fi
readonly IMAGE="system-images;android-$LEVEL;$flavor;x86_64"
# The system of Android 7 never starts with more.
memory=4096
[[ "$LEVEL" -gt 25 ]] || memory=2048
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
emulator -avd "$KIND" "${told[@]}" -no-window -no-snapshot -no-audio -no-boot-anim \
  -gpu "${GPU:-swangle_indirect}" -memory "$memory" >"$LOG/emulator.log" 2>&1 &
answers() {
  for _ in $(seq 40); do
    is_up && return 0
    timeout 10 adb reconnect offline >/dev/null 2>&1 || true
    sleep 5
  done
  return 1
}

must_answer() {
  answers || { adb kill-server; answers; } || { echo 'the device never answered'; adb devices; exit 1; }
}

become_tv() {
  local features
  features="$(mktemp)"
  printf '<permissions>%s%s</permissions>\n' \
    '<feature name="android.hardware.type.television"/>' \
    '<feature name="android.software.leanback"/>' >"$features"
  chmod 644 "$features"
  adb root
  adb wait-for-device
  adb remount
  adb push "$features" /system/etc/permissions/tv.xml
  adb shell chmod 644 /system/etc/permissions/tv.xml
  adb reboot
  sleep 10
  must_answer
  adb shell pm list features | grep leanback
}

must_answer
if [[ "${#told[@]}" -gt 0 ]]; then
  become_tv
fi
sleep 15
