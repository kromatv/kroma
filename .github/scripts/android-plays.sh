#!/usr/bin/env bash
# Signs the release builds of the two Android apps in on a KROMA server, plays
# a film in each, and fails when one of them does not get there.
#
# Usage: android-plays.sh PHONE_APK TV_APK
#
# It uses the emulated phone that android-opens.sh leaves running. The server is
# the newest release: an app from a store often updates before its server does.
# A film moves the screen, which can then not be read, so it is the server that
# says whether the film plays. The words to press come from the catalog the apps
# are built with, so a change of wording needs none here. The pictures and the logs are left in $OUT.
set -euo pipefail

readonly APP=tv.kroma.app
readonly IMAGE=ghcr.io/kromatv/kroma:latest
readonly SERVER=http://localhost:4040
readonly SERVER_FROM_THE_PHONE=10.0.2.2:4040
readonly FILM_FILE='/media/Films/Test Film (2024)/Test Film (2024).mp4'
OUT="${OUT:-out/android-plays}"
HERE="$(cd "$(dirname "$0")" && pwd)"
WORDS="$HERE/../../packages/core/src/locales/en"
PASSWORD="$(openssl rand -hex 12)"
TOKEN=''
FILM=''
NAME=''
STEP=''

export PATH="$ANDROID_HOME/platform-tools:$PATH"

screen() {
  python3 -I "$HERE/android_screen.py" "$@"
}

word() {
  find "$WORDS" -name '*.json' -exec cat {} + | jq -rs --arg key "$1" 'add[$key]'
}

api() {
  curl -sS --fail-with-body --max-time 20 -H "authorization: Bearer $TOKEN" \
    -H 'content-type: application/json' "$SERVER/api$1" "${@:2}"
}

start_server() {
  local media="$RUNNER_TEMP/media"
  mkdir -p "$media/Films/Test Film (2024)"
  chmod -R 777 "$media"
  docker pull -q "$IMAGE" || docker pull -q "$IMAGE"
  docker run --rm --entrypoint ffmpeg -v "$media:/media" "$IMAGE" -loglevel error \
    -f lavfi -i testsrc2=size=640x360:rate=12 -f lavfi -i sine=frequency=440 -t 1800 \
    -c:v libx264 -preset ultrafast -pix_fmt yuv420p -c:a aac "$FILM_FILE"
  docker run -d --name kroma -p 4040:4040 -v "$media:/media:ro" \
    -e KROMA_MEDIA_DIRS=/media -e KROMA_TMDB_ENRICH=0 -e KROMA_TMDB_API_KEY=none "$IMAGE"
  curl -sSf --retry 60 --retry-delay 1 --retry-all-errors "$SERVER/api/health"
}

create_owner() {
  TOKEN="$(api /auth/register -X POST \
    -d "{\"email\":\"owner@kroma.test\",\"username\":\"Max\",\"password\":\"$PASSWORD\"}" | jq -r .token)"
  api /admin/setup/end -X POST -d '{}'
}

find_film() {
  for _ in $(seq 30); do
    FILM="$(api /movies | jq -r '[.. | objects | select(.title? == "Test Film") | .id] | first // empty')"
    [[ -n "$FILM" ]] && return 0
    sleep 2
  done
  echo "::error::The server did not find its film."
  return 1
}

stop_animations() {
  local scale
  for scale in window_animation_scale transition_animation_scale animator_duration_scale; do
    adb shell settings put global "$scale" 0
  done
}

open_link() {
  timeout 60 adb shell am start -W -a android.intent.action.VIEW -d "'$1'" "$APP"
}

# The sum over every viewer only grows while one of them watches.
watched() {
  api /admin/sessions |
    jq --arg film "$FILM" '[.sessions[] | select(.itemId == $film and .state == "playing") | .positionMs] | add // 0'
}

plays_the_film() {
  local before now moved=0
  STEP='play the film'
  open_link "kroma://item/$FILM"
  screen find "$(word content.rate)"
  screen tap "$(word content.play)"
  before="$(watched)"
  for _ in $(seq 24); do
    sleep 5
    now="$(watched)"
    echo "$NAME: $now ms"
    ((now > before)) && moved=$((moved + 1))
    ((moved == 3)) && return 0
    before="$now"
  done
  return 1
}

phone_signs_in() {
  STEP='open the link to the server'
  open_link "kroma://open?page=http%3A%2F%2F${SERVER_FROM_THE_PHONE/:/%3A}%2F"
  screen tap "$(word flow.continue)"
  STEP='sign in with a password'
  screen tap "$(word auth.emailOrUsername)"
  adb shell input text Max
  screen tap "$(word auth.password)"
  adb shell input text "$PASSWORD"
  adb shell input keyevent KEYCODE_ENTER
  screen find "$(word nav.home)"
}

tv_signs_in() {
  local code
  STEP='add the server by its address'
  timeout 60 adb shell monkey -p "$APP" -c android.intent.category.LEANBACK_LAUNCHER 1 >/dev/null
  screen tap "$(word profiles.addProfile)"
  screen tap "$(word addProfile.addManually)"
  screen type "$SERVER_FROM_THE_PHONE"
  screen tap "$(word connect.connect)"
  STEP='sign in with a code'
  code="$(screen read '[0-9]{4}')"
  api /auth/quickconnect/authorize -X POST -d "{\"code\":\"$code\"}"
  screen find "$(word nav.home)"
}

keep_what_it_shows() {
  timeout 60 adb exec-out screencap -p >"$OUT/$NAME.png"
  timeout 60 adb logcat -d >"$OUT/$NAME.log"
  timeout 60 adb logcat -b crash -d >"$OUT/$NAME.crash.log"
}

at_the_end() {
  local result=$?
  docker logs kroma >"$OUT/server.log" 2>&1
  if ((result != 0)) && [[ -n "$NAME" ]]; then
    keep_what_it_shows
    echo "::error::The $NAME app did not get to: $STEP."
  fi
  docker rm -f kroma >/dev/null
  exit "$result"
}

signs_in_and_plays() {
  NAME="$1"
  STEP='install'
  adb logcat -b all -c
  timeout 240 adb install -g "$2"
  "${NAME}_signs_in"
  plays_the_film
  keep_what_it_shows
  timeout 60 adb uninstall "$APP"
  echo "The $NAME app signs in and plays a film."
}

mkdir -p "$OUT"
trap at_the_end EXIT
start_server
create_owner
find_film
stop_animations
signs_in_and_plays phone "$1"
signs_in_and_plays tv "$2"
