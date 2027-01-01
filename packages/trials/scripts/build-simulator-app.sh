#!/usr/bin/env bash
# Builds KROMA for one of Apple's simulators, from a checkout with its dependencies installed.
#
# Usage: build-simulator-app.sh iphone|appletv CHECKOUT OUT
set -euo pipefail

readonly KIND="$1" OUT="$3"
cd "$2"
case "$KIND" in
  iphone)
    readonly SDK=iphonesimulator DEVICE='iOS Simulator' PROJECT=clients/mobile/ios
    # An app with no signature has no Keychain, and forgets who signed in.
    readonly SIGNING=(CODE_SIGN_IDENTITY=- CODE_SIGN_STYLE=Manual CODE_SIGNING_REQUIRED=NO DEVELOPMENT_TEAM=)
    (cd clients/mobile && npx expo prebuild --platform ios --no-install)
    (cd "$PROJECT" && pod install)
    ;;
  appletv)
    readonly SDK=appletvsimulator DEVICE='tvOS Simulator' PROJECT=clients/tv-native/ios
    readonly SIGNING=(CODE_SIGNING_ALLOWED=NO)
    bun run --filter '@kromatv/tv-native' prebuild -- --platform ios --no-install
    (cd "$PROJECT" && REACT_NATIVE_NODE_MODULES_DIR="$PWD/../node_modules" pod install)
    ;;
  *)
    echo "no simulator app called $KIND"
    exit 1
    ;;
esac

built=$(mktemp -d)
log="$built.log"
(
  cd "$PROJECT"
  xcodebuild -workspace KROMA.xcworkspace -scheme KROMA -configuration Release -sdk "$SDK" \
    -destination "generic/platform=$DEVICE" -derivedDataPath "$built" \
    -skipPackagePluginValidation -skipMacroValidation \
    ARCHS=arm64 COMPILER_INDEX_STORE_ENABLE=NO "${SIGNING[@]}" build
) >"$log" 2>&1 || {
  grep -E 'error:' "$log" | sort -u | head -30
  tail -40 "$log"
  exit 1
}
app=$(find "$built/Build/Products" -maxdepth 2 -name KROMA.app | head -1)
mkdir -p "$OUT"
tar -czf "$OUT/KROMA.app.tgz" -C "$(dirname "$app")" KROMA.app
