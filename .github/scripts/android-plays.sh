#!/usr/bin/env bash
# First try, on a runner: signs each app in on a server of this machine and plays a film.
set -uo pipefail
readonly APP=tv.kroma.app
readonly IMAGE='system-images;android-35;google_apis;x86_64'
OUT="${OUT:-out/android-plays}"; HERE="$(cd "$(dirname "$0")" && pwd)"
export ANDROID_AVD_HOME="${RUNNER_TEMP:-/tmp}/avd"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
mkdir -p "$OUT"
screen() { python3 -I "$HERE/android_screen.py" "$@"; }
step=0
picture() { step=$((step + 1)); adb exec-out screencap -p >"$OUT/$(printf %02d $step)-$1.png"; { echo "== $1"; screen dump; } >"$OUT/$(printf %02d $step)-$1.txt" 2>&1; }

api() { curl -sS --max-time 20 -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' "http://localhost:4040/api$1" "${@:2}"; }

start_server() {
  mkdir -p media/Films/"Zqxj Test Film (2024)"
  chmod 777 media/Films/*
  docker run --rm --entrypoint ffmpeg -v "$PWD/media:/media" ghcr.io/kromatv/kroma:latest -loglevel error -y -f lavfi -i testsrc2=size=1280x720:rate=24 -f lavfi -i sine=frequency=440 -t 600 \
    -c:v libx264 -preset ultrafast -pix_fmt yuv420p -c:a aac "/media/Films/Zqxj Test Film (2024)/Zqxj Test Film (2024).mp4"
  ls -la media/Films/*
  docker run -d --name kroma -p 4040:4040 -v "$PWD/media:/media:ro" -e KROMA_MEDIA_DIRS=/media -e KROMA_TMDB_ENRICH=0 -e KROMA_TMDB_API_KEY=none ghcr.io/kromatv/kroma:latest
  for _ in $(seq 60); do curl -sf http://localhost:4040/api/health && break; sleep 1; done; echo
  TOKEN=$(curl -sS -X POST -H 'content-type: application/json' http://localhost:4040/api/auth/register \
    -d '{"email":"owner@kroma.test","username":"Max","password":"kroma-owner-pass"}' | jq -r .token)
  api /admin/setup/end -X POST -d '{}'; echo
  for _ in $(seq 30); do FILM=$(api /movies | jq -r '[.. | objects | select(.title? != null and .id? != null) | .id] | first // empty'); [[ -n "$FILM" ]] && break; sleep 2; done; api /movies | head -c 900; echo
  echo "film: $FILM"
}

start_phone() {
  sudo chmod 666 /dev/kvm
  (yes || true) | sdkmanager emulator platform-tools "$IMAGE" >"$OUT/sdk.log" 2>&1
  mkdir -p "$ANDROID_AVD_HOME"
  echo no | avdmanager create avd --name phone --package "$IMAGE" --device pixel_7
  emulator -avd phone -no-window -no-snapshot -no-audio -no-boot-anim -gpu swiftshader_indirect -memory 4096 >"$OUT/emulator.log" 2>&1 &
  timeout 300 adb wait-for-device shell 'while [ -z "$(getprop sys.boot_completed)" ]; do sleep 1; done'
  sleep 15
  for scale in window_animation_scale transition_animation_scale animator_duration_scale; do adb shell settings put global $scale 0; done
}

playing() { api /admin/sessions | jq -c '[.sessions[]? | {itemId, positionMs, state, device: (.device // .deviceName // .client)}]'; }

phone() {
  adb install -g "$1"
  adb shell am start -W -a android.intent.action.VIEW -d "'kroma://open?page=http%3A%2F%2F10.0.2.2%3A4040%2F'" "$APP"
  sleep 20; picture phone-link
  screen tap Continue; sleep 6; picture phone-signin
  screen tap 'Email or username'; adb shell input text Max; screen tap Password; adb shell input text kroma-owner-pass; picture phone-typed
  adb shell input keyevent 66; sleep 10; picture phone-home
  adb shell am start -W -a android.intent.action.VIEW -d "kroma://item/$FILM" "$APP"; sleep 8; picture phone-title; screen dump | head -60
  screen tap 'Play|Resume|Watch' 10; sleep 15; picture phone-player; playing; sleep 10; playing
  adb logcat -d >"$OUT/phone.log"; adb logcat -b crash -d >"$OUT/phone.crash.log"; adb uninstall "$APP"
}

tv() {
  adb logcat -b all -c
  adb install -g "$1"
  adb shell monkey -p "$APP" -c android.intent.category.LEANBACK_LAUNCHER 1 >/dev/null
  sleep 30; picture tv-first
  screen tap 'Add profile'; sleep 4; picture tv-add
  screen tap 'Add manually|Enter an address.*|Add a server.*' 20; sleep 4; picture tv-address
  for key in 1 0 . 0 . 2 . 2 : 4 0 4 0; do screen tap "$(sed 's/[.]/[.]/' <<<"$key")" 10; done; sleep 3; picture tv-typed
  screen tap Connect 10; sleep 10; picture tv-code
  code=$(screen wait '\d ?\d ?\d ?\d' 10 | tr -cd 0-9); echo "code $code"
  api /auth/quickconnect/authorize -X POST -d "{\"code\":\"$code\"}"; echo; sleep 12; picture tv-home; screen dump | head -40
  adb shell am start -W -a android.intent.action.VIEW -d "kroma://item/$FILM" "$APP"; sleep 10; picture tv-title
  adb shell input keyevent 23; sleep 15; picture tv-player; playing; sleep 10; playing
  adb logcat -d >"$OUT/tv.log"; adb logcat -b crash -d >"$OUT/tv.crash.log"; adb uninstall "$APP"
}

start_server 2>&1 | tee "$OUT/server.txt"
TOKEN=$(curl -sS -X POST -H 'content-type: application/json' http://localhost:4040/api/auth/login -d '{"email":"owner@kroma.test","password":"kroma-owner-pass"}' | jq -r .token)
FILM=$(sed -n 's/^film: //p' "$OUT/server.txt")
start_phone
tv "$2"
phone "$1"
docker logs kroma >"$OUT/server.log" 2>&1
