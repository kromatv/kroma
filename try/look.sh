#!/usr/bin/env bash
# look.sh FOLDER large|small|others, FOLDER holds kroma-server, KROMA.app.zip and before.jsbundle
set -uo pipefail
GIVEN="$(cd "$1" && pwd)"; HERE="$(cd "$(dirname "$0")" && pwd)"; OUT="$PWD/out"
mkdir -p "$OUT" /tmp/shots /tmp/slides /tmp/app
export HOMEBREW_NO_AUTO_UPDATE=1 HOMEBREW_NO_INSTALL_CLEANUP=1
command -v ffmpeg >/dev/null || brew install ffmpeg >/dev/null 2>&1
command -v xcodegen >/dev/null || brew install xcodegen >/dev/null 2>&1
python3 "$HERE/setup.py" media
chmod +x "$GIVEN/kroma-server"
KROMA_PORT=4140 KROMA_DATA_DIR=/tmp/slides/data KROMA_MEDIA_DIRS=/tmp/slides/media "$GIVEN/kroma-server" >"$OUT/server.log" 2>&1 &
SERVER=$!
bun "$HERE/front.ts" >"$OUT/front.log" 2>&1 &
FRONT=$!
trap 'kill $SERVER $FRONT 2>/dev/null' EXIT
for _ in $(seq 60); do curl -sf http://127.0.0.1:4140/api/health >/dev/null && break; sleep 2; done
python3 "$HERE/setup.py" account
FILM=$(python3 -c "import json; print(json.load(open('/tmp/slides/held.json'))['films'][6])")
ditto -x -k "$GIVEN/KROMA.app.zip" /tmp/app
(cd "$HERE/apple" && xcodegen generate)
xcodebuild build-for-testing -project "$HERE/apple/Try.xcodeproj" -scheme Look -destination 'generic/platform=iOS Simulator' -derivedDataPath /tmp/try-build >"$OUT/try-build.log" 2>&1 || tail -40 "$OUT/try-build.log"
SYSTEM=$(xcrun simctl list runtimes -j | python3 -c "import json, sys; print([r['identifier'] for r in json.load(sys.stdin)['runtimes'] if r['isAvailable'] and '.iOS-' in r['identifier']][-1])")
echo "system $SYSTEM"; xcrun simctl list devicetypes | grep -E 'iPad|iPhone 1[78]'
look() { # name, device type, PAD, WHOLE
  local id type
  type=$(xcrun simctl list devicetypes -j | python3 -c "import json, re, sys; found = [t for t in json.load(sys.stdin)['devicetypes'] if re.search(sys.argv[1], t['name'])]; print(found[-1]['identifier'])" "$2")
  id=$(xcrun simctl create "look-$1" "$type" "$SYSTEM") || return
  xcrun simctl boot "$id"; xcrun simctl bootstatus "$id" -b | tail -1
  xcrun simctl ui "$id" appearance dark
  xcrun simctl install "$id" /tmp/app/KROMA.app
  TEST_RUNNER_KIND="$1" TEST_RUNNER_PAD="$3" TEST_RUNNER_WHOLE="$4" TEST_RUNNER_FILM="$FILM" \
    xcodebuild test-without-building -project "$HERE/apple/Try.xcodeproj" -scheme Look -destination "id=$id" -derivedDataPath /tmp/try-build >"$OUT/$1.log" 2>&1
  grep -E 'NOTE |error:|\*\* ' "$OUT/$1.log" | sort -u | head -80
  xcrun simctl shutdown "$id"
}
before() { cp "$GIVEN/before.jsbundle" /tmp/app/KROMA.app/main.jsbundle && look "$1-before" "$2" 1 0; }
case "$2" in
  large) look ipad13-after 'iPad Pro 13-inch' 1 1; before ipad13 'iPad Pro 13-inch' ;;
  small) look ipadmini-after 'iPad mini .A17 Pro' 1 1; before ipadmini 'iPad mini .A17 Pro' ;;
  *) look iphone-after 'iPhone 1[78]$' 0 1; look ipadair-after 'iPad Air 11-inch' 1 1 ;;
esac
for each in /tmp/shots/*.jpg; do sips --resampleHeightWidthMax 1600 "$each" --out "$OUT/" >/dev/null; done
find "$OUT" -name '*.jpg' | wc -l
