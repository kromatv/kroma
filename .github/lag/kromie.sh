set -euo pipefail
KEEP=${1:?folder to keep the results in}
cd "$(git rev-parse --show-toplevel)"
export LANG=en_US.UTF-8
OUT=/tmp/kromie-out
say() { echo "$(date -u +%H:%M:%S) $*"; }
rm -rf /tmp/kromie-bundle /tmp/kromie-app /tmp/kromie-dd "$OUT"
mkdir -p /tmp/kromie-bundle /tmp/kromie-app "$OUT" "$KEEP"
say "install"
bun install --frozen-lockfile > /tmp/kromie-install.log 2>&1
[ -x /tmp/lab-py/bin/python3 ] || { python3 -m venv /tmp/lab-py && /tmp/lab-py/bin/pip install --quiet pillow; }
say "pods"
cd clients/mobile
npx expo prebuild --platform ios --no-install > /tmp/kromie-prebuild.log 2>&1
(cd ios && pod install) > /tmp/kromie-pods.log 2>&1
grep -n "ExpoGL" /tmp/kromie-pods.log || true
say "build"
(cd ../.. && bash .github/lag/bundle.sh main /tmp/kromie-bundle > /tmp/kromie-bundle.log 2>&1) &
BUNDLE=$!
cd ios
xcodebuild -workspace KROMA.xcworkspace -scheme KROMA -configuration Release -sdk iphonesimulator \
  -destination 'generic/platform=iOS Simulator' -derivedDataPath /tmp/kromie-dd \
  -skipPackagePluginValidation -skipMacroValidation \
  ARCHS=arm64 COMPILER_INDEX_STORE_ENABLE=NO CODE_SIGNING_ALLOWED=NO SKIP_BUNDLING=1 build > /tmp/kromie-build.log 2>&1 \
  || { grep -E "error:" /tmp/kromie-build.log | sort -u | head -30; tail -30 /tmp/kromie-build.log; exit 1; }
cd ../../..
wait "$BUNDLE" || { tail -30 /tmp/kromie-bundle.log; exit 1; }
cp -R /tmp/kromie-dd/Build/Products/Release-iphonesimulator/KROMA.app /tmp/kromie-app/
cp /tmp/kromie-bundle/main.jsbundle /tmp/kromie-app/KROMA.app/main.jsbundle
cp -R /tmp/kromie-bundle/assets/. /tmp/kromie-app/KROMA.app/
{
  du -sk /tmp/kromie-app/KROMA.app
  ls -la /tmp/kromie-app/KROMA.app/KROMA /tmp/kromie-app/KROMA.app/main.jsbundle
  ls -la /tmp/kromie-app/KROMA.app/Frameworks
  find /tmp/kromie-dd/Build/Products -maxdepth 4 -iname "*ExpoGL*" -exec ls -lad {} \;
} > "$OUT/sizes.txt" 2>&1 || true
say "scenes"
/tmp/lab-py/bin/python3 .github/lag/art.py > /dev/null
bash .github/lag/kromie-scenes.sh > /tmp/kromie-scenes.log 2>&1 || tail -40 /tmp/kromie-scenes.log
cp -R "$OUT/." "$KEEP/"
say "done"
cat "$OUT/sizes.txt" "$OUT"/*/kromie.jsonl "$OUT"/*/process.txt "$OUT/log.txt" 2>/dev/null | cut -c1-1500
ls -R "$KEEP"
