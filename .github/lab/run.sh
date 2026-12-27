#!/usr/bin/env bash
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd); W=/tmp/films; mkdir -p "$W"; cd "$W"
printf 'WEBVTT\n\n00:01.000 --> 00:03.000\nBonjour\n\n01:40:00.000 --> 01:40:04.000\nFin\n' > fr.vtt
make() { ffmpeg -v error -y -stream_loop "$1" -i "$HERE/piece.mp4" -i fr.vtt -map 0:v:0 -c:v copy -map 0:a:0 -c:a copy -map 1:s:0 -metadata:s:s:0 language=fra -c:s mov_text -disposition:s 0 -dn -map_chapters -1 -movflags frag_keyframe+default_base_moof -f mp4 "$2"; }
make 2 short.mp4; make 719 long.mp4
head -c 3000000 /dev/urandom > extra
for size in short long; do
  python3 "$HERE/pack.py" $size.mp4 $size-added.mp4 extra
  python3 "$HERE/pack.py" $size.mp4 $size-indexed.mp4 extra --index
  cp $size-indexed.mp4 $size.kmov
done
ls -la
xcrun swiftc -parse-as-library -O -o probe-mac "$HERE/probe.swift"
SDK=$(xcrun --sdk iphonesimulator --show-sdk-path)
xcrun swiftc -parse-as-library -O -sdk "$SDK" -target arm64-apple-ios18.0-simulator -o probe-phone "$HERE/probe.swift"
FILES=(short.mp4 short-added.mp4 short-indexed.mp4 short.kmov long.mp4 long-added.mp4 long-indexed.mp4 long.kmov)
echo "=== the Mac"; ./probe-mac "${FILES[@]/#/$W/}"
read -r RUNTIME KIND < <(xcrun simctl list -j | python3 -c '
import json, re, sys
all = json.load(sys.stdin)
runtimes = [r for r in all["runtimes"] if r["isAvailable"] and r["platform"] == "iOS"]
kinds = lambda r: [d for d in r["supportedDeviceTypes"] if re.fullmatch(r"iPhone \d+ Pro", d["name"])]
newest = max(filter(kinds, runtimes), key=lambda r: [int(n) for n in r["version"].split(".")])
print(newest["identifier"], kinds(newest)[-1]["identifier"])')
DEVICE=$(xcrun simctl create "KROMA film lab" "$KIND" "$RUNTIME")
trap 'xcrun simctl shutdown "$DEVICE"; xcrun simctl delete "$DEVICE"' EXIT
xcrun simctl boot "$DEVICE"; xcrun simctl bootstatus "$DEVICE" -b > /dev/null
echo "=== $RUNTIME"; xcrun simctl spawn "$DEVICE" "$W/probe-phone" "${FILES[@]/#/$W/}"
