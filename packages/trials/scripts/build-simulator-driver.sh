#!/usr/bin/env bash
# Builds what presses and reads on Apple's simulators, for the iPhone and for the Apple TV.
#
# Usage: build-simulator-driver.sh VERSION OUT
set -euo pipefail

readonly VERSION="$1"
mkdir -p "$2"
OUT=$(cd "$2" && pwd)
readonly OUT
work=$(mktemp -d)
curl -fsSL "https://registry.npmjs.org/appium-webdriveragent/-/appium-webdriveragent-$VERSION.tgz" \
  | tar -xz -C "$work" --strip-components 1

build() {
  local scheme="$1" device="$2" name="$3" log="$work/$3.log"
  (
    cd "$work"
    xcodebuild build-for-testing -project WebDriverAgent.xcodeproj -scheme "$scheme" \
      -destination "generic/platform=$device Simulator" -derivedDataPath "$work/$name" \
      CODE_SIGNING_ALLOWED=NO COMPILER_INDEX_STORE_ENABLE=NO
  ) >"$log" 2>&1 || {
    grep -E 'error:' "$log" | sort -u | head -20
    tail -20 "$log"
    exit 1
  }
  tar -czf "$OUT/$name.tgz" -C "$work/$name/Build" Products
}

build WebDriverAgentRunner iOS driver-ios
build WebDriverAgentRunner_tvOS tvOS driver-tvos
