#!/bin/bash
set -euo pipefail
OUT=$1
mkdir -p "$OUT"
cd clients/mobile
ENTRY=$(node -e "require('expo/scripts/resolveAppEntry')" "$PWD" ios absolute)
npx expo export:embed --platform ios --entry-file "$ENTRY" --dev false --minify false \
  --bundle-output "$OUT/main.jsbundle" --assets-dest "$OUT"
