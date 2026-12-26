set -euo pipefail
OUT=$1
mkdir -p "$OUT"
export ANDROID_AVD_HOME=/tmp/avd
mkdir -p "$ANDROID_AVD_HOME"
IMAGE='system-images;android-35;google_apis;x86_64'
echo no | avdmanager create avd -f -n lab -k "$IMAGE" -d pixel_7 > /dev/null
emulator -avd lab -no-window -gpu swiftshader_indirect -no-snapshot -no-audio -no-boot-anim -memory 4096 > "$OUT/emulator.log" 2>&1 &
timeout 300 adb wait-for-device shell 'while [ -z "$(getprop sys.boot_completed)" ]; do sleep 1; done'
sleep 15
adb shell settings put global window_animation_scale 0
adb shell settings put secure show_ime_with_hard_keyboard 0
