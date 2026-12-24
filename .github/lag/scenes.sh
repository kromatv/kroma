set -uo pipefail
OUT=/tmp/lag-out
APPS=/tmp/lag-apps
ROOT=$PWD
mkdir -p "$OUT" "$APPS"
PYTHON=${LAB_PYTHON:-python3}
[ -n "${LAB_PYTHON:-}" ] || pip3 install --break-system-packages --quiet pillow || pip3 install --quiet pillow
"$PYTHON" .github/lag/art.py
over() { [ -n "${LAB_LIMIT_AT:-}" ] && [ "$(date +%s)" -gt "$LAB_LIMIT_AT" ]; }
VARIANTS=$(ls /tmp/bundles | sort)
for variant in $VARIANTS; do
  mkdir -p "$APPS/$variant"
  cp -cR /tmp/lab-app/KROMA.app "$APPS/$variant/"
  cp "/tmp/bundles/$variant/main.jsbundle" "$APPS/$variant/KROMA.app/main.jsbundle"
  cp -R "/tmp/bundles/$variant/assets/." "$APPS/$variant/KROMA.app/"
done
DEVICE=$(xcrun simctl list devices available -j | python3 -c '
import json, re, sys
def version(name):
    found = re.search(r"iOS-(\d+)-(\d+)", name)
    return [int(n) for n in found.groups()] if found else None
rows = [(r, d) for r, ds in json.load(sys.stdin)["devices"].items() if version(r) for d in ds]
rows.sort(key=lambda row: version(row[0]))
newest = rows[-1][0]
rows = [d for r, d in rows if r == newest]
pick = [d for d in rows if d["name"].endswith("Pro")] or [d for d in rows if d["name"].startswith("iPhone")]
print("on", newest, pick[0]["name"], file=sys.stderr)
print(pick[0]["udid"])')
if [ -n "${LAB_OWN_DEVICE:-}" ]; then
  KIND=$(xcrun simctl list devices -j | python3 -c 'import json,sys; print([d["deviceTypeIdentifier"] for ds in json.load(sys.stdin)["devices"].values() for d in ds if d["udid"]==sys.argv[1]][0])' "$DEVICE")
  DEVICE=$(xcrun simctl create "KROMA lag lab" "$KIND")
  trap 'xcrun simctl shutdown "$DEVICE"; xcrun simctl delete "$DEVICE"' EXIT
fi
xcrun simctl boot "$DEVICE"
xcrun simctl bootstatus "$DEVICE" -b > /dev/null
xcrun simctl ui "$DEVICE" appearance dark
sleep 20
run() {
  local folder="$OUT/$1" profile=$2 limit=$3
  mkdir -p "$folder"
  LAG_DEVICE="$DEVICE" LAG_OUT="$folder" LAG_PROFILE="$profile" bun .github/lag/stub.ts > "$folder/stub.log" 2>&1 &
  local stub=$!
  sleep 1
  xcrun simctl launch "$DEVICE" tv.kroma.app
  local waited=0
  while [ ! -f "$folder/done.jsonl" ] && [ ! -f "$folder/failed.jsonl" ] && [ "$waited" -lt "$limit" ]; do
    sleep 2
    waited=$((waited + 2))
  done
  local symbols=0
  while pgrep -x sample > /dev/null && [ "$symbols" -lt 420 ]; do
    sleep 2
    symbols=$((symbols + 2))
  done
  xcrun simctl terminate "$DEVICE" tv.kroma.app
  kill "$stub"
  wait "$stub" 2>/dev/null
}
for round in $(seq 1 "${LAB_ROUNDS:-1}"); do
  for variant in $VARIANTS; do
    over && break 2
    xcrun simctl uninstall "$DEVICE" tv.kroma.app 2>/dev/null
    xcrun simctl install "$DEVICE" "$APPS/$variant/KROMA.app"
    run "$variant/fresh-$round" 0 150
    run "$variant/warm-$round" 0 150
    if [ "$round" = 1 ] && [ "${LAB_PROFILE:-$variant}" = "$variant" ]; then
      run "$variant/profile" 1 480
      CONTAINER=$(xcrun simctl get_app_container "$DEVICE" tv.kroma.app data)
      find "$CONTAINER/Documents" -type f -size +50k -exec ls -la {} \; > "$OUT/$variant/files.txt"
    fi
  done
done
xcrun simctl spawn "$DEVICE" log show --last 10m --predicate 'process == "KROMA"' --style compact 2>/dev/null | grep -iE "error|exception|fatal" | tail -80 > "$OUT/log.txt" || true
ls -R "$OUT" | head -60
