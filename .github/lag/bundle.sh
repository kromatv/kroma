set -euo pipefail
VARIANT=$1
OUT=$2
mkdir -p "$OUT/assets"
if [ -f ".github/lag/variants/$VARIANT.patch" ]; then
  git apply ".github/lag/variants/$VARIANT.patch"
fi
export EXPO_PUBLIC_KROMA_SERVER=http://localhost:4040
export EXPO_PUBLIC_KROMA_DEV_LOGIN=owner@kroma.test:kroma-owner-pass
export NODE_OPTIONS=--max-old-space-size=8192
cd clients/mobile
ENTRY=$(node -e "require('expo/scripts/resolveAppEntry')" "$PWD" ios absolute)
npx expo export:embed --platform ios --entry-file "$ENTRY" --dev false --minify false --reset-cache \
  --bundle-output "$OUT/main.js" --sourcemap-output "$OUT/main.js.map" --assets-dest "$OUT/assets"
HERMES=$(dirname "$(node -p "require.resolve('hermes-compiler/package.json', {paths: [require('node:path').dirname(require.resolve('react-native/package.json'))]})")")/hermesc
case "$(uname)" in Darwin) HERMESC="$HERMES/osx-bin/hermesc" ;; *) HERMESC="$HERMES/linux64-bin/hermesc" ;; esac
"$HERMESC" -emit-binary -max-diagnostic-width=80 -O -w -output-source-map -out "$OUT/main.jsbundle" "$OUT/main.js"
node "$(dirname "$(node -p "require.resolve('react-native/package.json')")")/scripts/compose-source-maps.js" \
  "$OUT/main.js.map" "$OUT/main.jsbundle.map" -o "$OUT/composed.map"
[ -n "${KEEP_JS:-}" ] || rm "$OUT/main.js" "$OUT/main.js.map" "$OUT/main.jsbundle.map"
ls -la "$OUT"
