#!/usr/bin/env bash
set -euo pipefail
REV=$1 NATIVE=$2 TO=$3
echo "== $(git log -1 --format='%h %s' "$REV") in $(basename "$(dirname "$NATIVE")")"
git checkout -q --force "$REV"
rm -f clients/mobile/src/lab.tsx
bun install --frozen-lockfile > /tmp/install.log 2>&1 || { tail -20 /tmp/install.log; exit 1; }
bash /tmp/lab/wear.sh
mkdir -p "$TO" && ditto "$NATIVE" "$TO/KROMA.app"
cd clients/mobile
ENTRY=$(node -e "require('expo/scripts/resolveAppEntry')" "$PWD" ios absolute)
npx expo export:embed --platform ios --entry-file "$ENTRY" --dev false --minify false --reset-cache \
  --bundle-output "$TO/KROMA.app/main.jsbundle" --assets-dest "$TO/KROMA.app" > /tmp/bundle.log 2>&1 || { tail -30 /tmp/bundle.log; exit 1; }
