set -euo pipefail
OUT=/tmp/tv-apk
mkdir -p "$OUT"
ROOT=$PWD
TOOLS=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)
[ -f "$OUT/base.apk" ] || gh release download canary -R kromatv/kroma -p 'KROMA-androidtv-0.1.41-canary.3671533.apk' -O "$OUT/base.apk" --clobber
[ -f "$OUT/lab.jks" ] || keytool -genkeypair -keystore "$OUT/lab.jks" -storepass kromalab -keypass kromalab -alias lab -keyalg RSA -validity 30 -dname CN=lab

apk() {
  local name=$1 tree=$2
  local work="$OUT/$name"
  mkdir -p "$work/assets"
  (
    cd "$tree/clients/tv-native"
    perl -0pi -e 's/if \(raw !== null\) \{\s*store\.load\(raw\);\s*\}/store.load(raw !== null && raw.length > 4 ? raw : (process.env.EXPO_PUBLIC_LAB_SESSION ?? "{}"));/' src/lib/storage.ts
    grep -q EXPO_PUBLIC_LAB_SESSION src/lib/storage.ts
    EXPO_TV=1 NODE_OPTIONS=--max-old-space-size=6144 node node_modules/.bin/expo export:embed --platform android \
      --dev false --minify true --entry-file index.ts --bundle-output "$work/index.js" --assets-dest "$work/res" > "$work/bundle.log" 2>&1 || { tail -40 "$work/bundle.log"; exit 1; }
    grep -c perfbot "$work/index.js"
    git checkout -q src/lib/storage.ts
    HERMES=$(dirname "$(node -p "require.resolve('hermes-compiler/package.json', {paths: [require('node:path').dirname(require.resolve('react-native/package.json'))]})")")/hermesc/linux64-bin/hermesc
    "$HERMES" -emit-binary -max-diagnostic-width=80 -O -w -out "$work/assets/index.android.bundle" "$work/index.js"
  )
  cp "$OUT/base.apk" "$work/raw.apk"
  zip -q -d "$work/raw.apk" 'META-INF/*.SF' 'META-INF/*.RSA' 'META-INF/MANIFEST.MF' assets/index.android.bundle 'lib/arm*' || true
  (cd "$work" && zip -q -0 raw.apk assets/index.android.bundle)
  "$TOOLS/zipalign" -P 16 -f 4 "$work/raw.apk" "$work/aligned.apk"
  "$TOOLS/apksigner" sign --ks "$OUT/lab.jks" --ks-pass pass:kromalab --out "$OUT/$name.apk" "$work/aligned.apk"
  rm -f "$work"/*.apk
  ls -la "$OUT/$name.apk"
}

EXPO_PUBLIC_LAB_SESSION=$(node -e "
const lib = JSON.parse(require('node:zlib').gunzipSync(require('node:fs').readFileSync('.github/tv-back/library.json.gz')));
const s = { ...lib.session, serverUrl: 'http://localhost:4040' };
console.log(JSON.stringify({ 'kroma.session': JSON.stringify(s), 'kroma.accounts': JSON.stringify([s]), 'kroma.servers': JSON.stringify([{ url: s.serverUrl, lastUsedAt: 1 }]) }));")
export EXPO_PUBLIC_LAB_SESSION
"$@"
