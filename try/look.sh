#!/usr/bin/env bash
# Opens the app of a disk image as a person does who did not drag it anywhere: waits for the window
# that installs it, takes its picture, installs with Return, opens the app with Return and quits it.
# Fails when a window does not open, when the app is not in Applications after it, or when what opens
# is another copy.
#
#   check-macos-installer.sh <image.dmg> <app id> <directory of the pictures>
set -euo pipefail

if [[ $# -ne 3 ]]; then
  sed -n '2,7s/^# \{0,1\}//p' "$0" >&2
  exit 2
fi
readonly IMAGE="$1" APP_ID="$2" PICTURES="$3"
readonly LOG="$HOME/Library/Application Support/$APP_ID/logs/log.txt"

VOLUME="$(mktemp -d)"
hdiutil attach -readonly -nobrowse -noautoopen -mountpoint "$VOLUME" "$IMAGE" > /dev/null
VOLUME="$(cd "$VOLUME" && pwd -P)"
DOWNLOADED="$(find "$VOLUME" -maxdepth 1 -name '*.app')"
INSTALLED="/Applications/$(basename "$DOWNLOADED")"
readonly VOLUME DOWNLOADED INSTALLED
if [[ -e "$INSTALLED" ]]; then
  hdiutil detach "$VOLUME" -quiet
  echo "$INSTALLED is there already." >&2
  exit 2
fi

leave() {
  pkill -f "$INSTALLED/Contents/MacOS/" || true
  rm -rf "$INSTALLED"
  hdiutil detach "$VOLUME" -quiet -force || true
}
trap leave EXIT

wait_until() {
  local problem="$1" seconds="$2"
  shift 2
  for ((i = 0; i < seconds * 2; i++)); do
    if "$@"; then return; fi
    sleep 0.5
  done
  screencapture -x -t png "$PICTURES/problem.png"
  cat "$LOG" >&2 || true
  echo "$problem" >&2
  exit 1
}

runs_from() {
  local bundle="$1"
  pgrep -f "$bundle/Contents/MacOS/" > /dev/null
}

is_over() {
  ! runs_from "$DOWNLOADED"
}

press_return() {
  osascript -e 'tell application "System Events" to key code 36'
}

take_picture() {
  local name="$1"
  sleep 5
  screencapture -x -t png "$PICTURES/$name.png"
}

open "$DOWNLOADED"
wait_until 'The app of the disk image did not open.' 20 runs_from "$DOWNLOADED"
take_picture installer-window
press_return
sleep 1; screencapture -x -t png "$PICTURES/installer-installing.png"
wait_until 'The app is not in Applications.' 60 test -d "$INSTALLED"
take_picture installer-done
press_return
wait_until 'The window did not close.' 20 is_over
wait_until 'The installed app did not open.' 20 runs_from "$INSTALLED"
take_picture installer-app
echo "The app installs itself from its disk image into $INSTALLED."
