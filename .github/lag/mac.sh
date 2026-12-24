set -euo pipefail
export LAB_LIMIT_AT=${LAB_LIMIT_AT:?}
cd "$(git rev-parse --show-toplevel)"
left() { echo $(( LAB_LIMIT_AT - $(date +%s) )); }
say() { echo "$(date -u +%H:%M:%S) $*"; }
rm -rf /tmp/bundles /tmp/lag-out /tmp/lag-apps /tmp/lab-app /tmp/lab-dd
mkdir -p /tmp/bundles /tmp/lab-app
say "install"
bun install --frozen-lockfile > /tmp/lab-install.log 2>&1
python3 -m venv /tmp/lab-py && /tmp/lab-py/bin/pip install --quiet pillow
say "bundles"
for variant in main offline nomenu; do
  bash .github/lag/bundle.sh "$variant" "/tmp/bundles/$variant" > "/tmp/lab-bundle-$variant.log" 2>&1
  git checkout -q -- clients packages
  git clean -fdq clients/mobile/src
done
say "pods"
cd clients/mobile
npx expo prebuild --platform ios --no-install > /tmp/lab-prebuild.log 2>&1
(cd ios && pod install) > /tmp/lab-pods.log 2>&1
say "build"
cd ios
nice xcodebuild -workspace KROMA.xcworkspace -scheme KROMA -configuration Release -sdk iphonesimulator \
  -destination 'generic/platform=iOS Simulator' -derivedDataPath /tmp/lab-dd \
  -skipPackagePluginValidation -skipMacroValidation \
  ARCHS=arm64 COMPILER_INDEX_STORE_ENABLE=NO CODE_SIGNING_ALLOWED=NO SKIP_BUNDLING=1 build > /tmp/lab-build.log 2>&1 \
  || { grep -E "error:" /tmp/lab-build.log | sort -u | head -30; tail -30 /tmp/lab-build.log; exit 1; }
cp -R /tmp/lab-dd/Build/Products/Release-iphonesimulator/KROMA.app /tmp/lab-app/
cd ../../..
say "scenes, $(left) s left"
LAB_PYTHON=/tmp/lab-py/bin/python3 LAB_ROUNDS=1 LAB_PROFILE=main LAB_OWN_DEVICE=1 bash .github/lag/scenes.sh > /tmp/lab-scenes.log 2>&1 || true
say "done"
bun .github/lag/read.ts > /tmp/lag-out/report.txt
wc /tmp/lag-out/report.txt
