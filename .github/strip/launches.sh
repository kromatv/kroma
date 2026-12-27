#!/usr/bin/env bash
# launches.sh APK BOOTS LAUNCHES: fresh starts of a build after each boot of one emulator, strips counted.
set -uo pipefail
OUT=/tmp/strip-out APP=tv.kroma.app
IMAGE='system-images;android-35;google_apis;x86_64'
mkdir -p "$OUT" /tmp/avd
cp "$1" "$OUT/app.apk"
export ANDROID_AVD_HOME=/tmp/avd
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
sudo chmod 666 /dev/kvm
(yes || true) | sdkmanager emulator platform-tools "$IMAGE" > "$OUT/sdk.log" 2>&1
echo no | avdmanager create avd --name phone --package "$IMAGE" --device pixel_7 > /dev/null
emulator -avd phone -no-window -no-snapshot -no-audio -no-boot-anim -gpu swiftshader_indirect -memory 4096 > "$OUT/emulator.log" 2>&1 &
booted() {
  timeout 300 adb wait-for-device shell 'while [ -z "$(getprop sys.boot_completed)" ]; do sleep 1; done'
  sleep 15
}
booted

top_of() {
  python3 - "$1" <<'P'
import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGB')
y = 0
while y < im.height and all(im.getpixel((x, y)) == (0, 0, 0) for x in (400, 540, 640)):
    y += 1
print(y)
P
}

# Seconds in which a thread other than the app's own renderer put pictures on the screen.
plays_for() {
  local pid own
  pid=$(grep -oE "Start proc [0-9]+:$APP" "$1" | grep -oE '[0-9]+' | head -1)
  own=$(awk -v p="$pid" '$3 == p && /Opening libGLESv2_emulation/ {print $4; exit}' "$1")
  awk -v p="$pid" -v o="$own" '$3 == p && $4 != o && /app_time_stats/ {n++} END {print n + 0}' "$1"
}

open_once() {
  local build=$1 apk=$2 name=$3 top=0
  adb uninstall "$APP" > /dev/null 2>&1
  timeout 240 adb install -g "$apk" > /dev/null
  adb logcat -b all -c
  adb shell monkey -p "$APP" -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1
  sleep 30
  for _ in 1 2 3 4 5 6; do
    timeout 60 adb exec-out screencap -p > "$OUT/$name.png"
    top=$(top_of "$OUT/$name.png")
    [ "$top" -lt 400 ] && break
    sleep 5
  done
  timeout 60 adb logcat -d > "$OUT/$name.log"
  local late=no strip=no
  grep -q 'transferring splash screen timeout' "$OUT/$name.log" && late=yes
  [ "$top" -gt 0 ] && strip=yes
  echo "$build $name top=$top strip=$strip handover_late=$late film=$(plays_for "$OUT/$name.log")s $(grep -E "START u0.*$APP|Displayed $APP|Building from parcel|remove starting view|transferring splash" "$OUT/$name.log" | awk '{print $2}' | cut -c4-12 | tr '\n' ' ')" | tee -a "$OUT/table.txt"
  gzip -f "$OUT/$name.log"
}

for boot in $(seq "$2"); do
  [ "$boot" -gt 1 ] && { adb reboot; sleep 10; booted; }
  for launch in $(seq "$3"); do open_once after "$1" "after-$boot-$launch"; done
done
adb uninstall "$APP" > /dev/null 2>&1
timeout 240 adb install -g "$1" > /dev/null
adb shell screenrecord --bit-rate 12000000 --time-limit 25 /sdcard/after.mp4 &
sleep 1
adb shell monkey -p "$APP" -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1
wait $!
sleep 1
adb pull -q /sdcard/after.mp4 "$OUT/after.mp4"
echo "$(grep -c 'strip=yes' "$OUT/table.txt") strips, $(grep -c 'handover_late=yes' "$OUT/table.txt") late, of $(grep -c '^after ' "$OUT/table.txt")" | tee -a "$OUT/table.txt"
timeout 20 adb emu kill
exit 0
