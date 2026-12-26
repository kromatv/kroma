set -uo pipefail
HERE=.github/intro/probe
OUT=/tmp/intro-out
one() {
  local kind=$1 sdk=$2 triple=$3 platform=$4 family=$5 build=/tmp/probe-$1
  local app=$build/Probe.app path
  mkdir -p "$app" "$OUT/$kind"
  path=$(xcrun --sdk "$sdk" --show-sdk-path)
  for file in packages/gl-film/common/*.cpp $HERE/probe.cpp; do
    xcrun -sdk "$sdk" clang++ -std=c++20 -O1 -target "$triple" -isysroot "$path" -DGLES_SILENCE_DEPRECATION=1 -Ipackages/gl-film/common -c "$file" -o "$build/$(basename "$file").o" || return 1
  done
  xcrun -sdk "$sdk" swiftc -target "$triple" -sdk "$path" -parse-as-library -module-name ExpoModulesCore -emit-module -emit-module-path "$build/ExpoModulesCore.swiftmodule" -emit-library -static -o "$build/libExpoModulesCore.a" $HERE/ExpoModulesCore.swift || return 1
  xcrun -sdk "$sdk" swiftc -target "$triple" -sdk "$path" -parse-as-library -Xcc -DGLES_SILENCE_DEPRECATION=1 -Xcc -Ipackages/gl-film/common \
    -import-objc-header $HERE/probe.h $HERE/App.swift packages/gl-film/ios/{GlFilmView,Projector,Timeline}.swift -I "$build" -L "$build" -lExpoModulesCore \
    "$build"/*.o -lc++ -framework OpenGLES -o "$app/Probe" 2>&1 | grep -E "error" -A3; test -f "$app/Probe" || return 1
  cp $HERE/*.film "$app/"
  cat > "$app/Info.plist" <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleExecutable</key><string>Probe</string>
<key>CFBundleIdentifier</key><string>tv.kroma.probe</string>
<key>CFBundleName</key><string>Probe</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>1</string>
<key>CFBundleVersion</key><string>1</string>
<key>LSRequiresIPhoneOS</key><true/>
<key>MinimumOSVersion</key><string>16.4</string>
<key>CFBundleSupportedPlatforms</key><array><string>$platform</string></array>
<key>UIDeviceFamily</key><array><integer>$family</integer></array>
<key>UILaunchScreen</key><dict/>
<key>UIApplicationSceneManifest</key><dict><key>UIApplicationSupportsMultipleScenes</key><false/></dict>
</dict></plist>
P
  codesign -f -s - "$app"
  local runtime type device
  read -r runtime type < <(xcrun simctl list -j | KIND="$kind" python3 -c '
import json, os, re, sys
all = json.load(sys.stdin)
tv = os.environ["KIND"] == "tv"
runtimes = [r for r in all["runtimes"] if r["isAvailable"] and r["platform"] == ("tvOS" if tv else "iOS")]
fits = (lambda n: n.startswith("Apple TV 4K")) if tv else (lambda n: re.fullmatch(r"iPhone \d+ Pro", n))
kinds = lambda r: sorted((d for d in r["supportedDeviceTypes"] if fits(d["name"])), key=lambda d: d["name"])
newest = max(filter(kinds, runtimes), key=lambda r: [int(n) for n in r["version"].split(".")])
print(newest["identifier"], kinds(newest)[-1]["identifier"])')
  echo "== $kind on $runtime $type"
  device=$(xcrun simctl create "probe $kind" "$type" "$runtime")
  xcrun simctl boot "$device"
  xcrun simctl bootstatus "$device" -b > /dev/null
  xcrun simctl install "$device" "$app"
  xcrun simctl io "$device" recordVideo --codec h264 --force "$OUT/$kind/film.mp4" > "$OUT/$kind/record.log" 2>&1 &
  local film=$!
  for _ in $(seq 60); do grep -q "Recording started" "$OUT/$kind/record.log" && break; sleep 0.5; done
  xcrun simctl launch --console-pty "$device" tv.kroma.probe > "$OUT/$kind/said.log" 2>&1 &
  sleep 25
  kill -INT $film; wait $film
  xcrun simctl terminate "$device" tv.kroma.probe
  grep -aE "PROBE|IntroLab" "$OUT/$kind/said.log" | cut -c1-400
  tail -3 "$OUT/$kind/said.log"
  xcrun simctl shutdown "$device"; xcrun simctl delete "$device"
}
one phone iphonesimulator arm64-apple-ios16.4-simulator iPhoneSimulator 1
one tv appletvsimulator arm64-apple-tvos16.4-simulator AppleTVSimulator 3
find ~/Library/Logs/DiagnosticReports -name 'Probe*' -exec cp {} "$OUT/" \;
exit 0
