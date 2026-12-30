#!/usr/bin/env bash
# Package KROMA.app into the styled disk image and print the image's path.
#
#   package-dmg.sh <KROMA.app> <out.dmg>
#
# Needs Python 3.10+; nothing else is installed outside a throwaway venv.
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
APP="${1:?usage: package-dmg.sh <KROMA.app> <out.dmg>}"
DMG="${2:?usage: package-dmg.sh <KROMA.app> <out.dmg>}"
[[ -d "$APP" ]] || { echo "package-dmg: no app at $APP." >&2; exit 1; }

info() { /usr/libexec/PlistBuddy -c "Print :$1" "$APP/Contents/Info.plist"; }

WORK="$(mktemp -d)"
MNT=""
cleanup() {
  if [[ -n "$MNT" ]]; then hdiutil detach "$MNT" -quiet -force || true; fi
  rm -rf "$WORK"
}
trap cleanup EXIT

if ! python3 -c 'import sys; sys.exit(sys.version_info < (3, 10))'; then
  echo "package-dmg: dmgbuild needs Python 3.10+, found $(python3 --version 2>&1)." >&2
  exit 1
fi
python3 -m venv "$WORK/venv"
"$WORK/venv/bin/pip" install --quiet --disable-pip-version-check \
  --only-binary :all: --no-deps --require-hashes \
  -r "$HERE/dmg/requirements.txt" >&2

mkdir -p "$(dirname "$DMG")"
"$WORK/venv/bin/dmgbuild" \
  -s "$HERE/dmg/settings.py" \
  -D app="$APP" \
  -D background="$HERE/dmg/background.jpg" \
  -D icon="$APP/Contents/Resources/$(info CFBundleIconFile)" \
  "KROMA $(info CFBundleShortVersionString)" "$DMG" >&2

mkdir "$WORK/mnt"
hdiutil attach -readonly -nobrowse -noautoopen -mountpoint "$WORK/mnt" "$DMG" >/dev/null
MNT="$WORK/mnt"
for entry in "$(basename "$APP")" .background.tiff .DS_Store .VolumeIcon.icns; do
  [[ -e "$MNT/$entry" ]] || { echo "package-dmg: $DMG has no $entry." >&2; exit 1; }
done
[[ "$(readlink "$MNT/Applications")" == /Applications ]] || {
  echo "package-dmg: $DMG has no Applications link." >&2
  exit 1
}
hdiutil detach "$MNT" -quiet
MNT=""

echo "$DMG"
