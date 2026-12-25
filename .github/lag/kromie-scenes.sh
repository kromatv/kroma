set -uo pipefail
OUT=/tmp/kromie-out
read -r RUNTIME KIND < <(xcrun simctl list -j | python3 -c '
import json, re, sys
all = json.load(sys.stdin)
runtimes = [r for r in all["runtimes"] if r["isAvailable"] and r["platform"] == "iOS"]
pros = lambda r: [d for d in r["supportedDeviceTypes"] if re.fullmatch(r"iPhone \d+ Pro", d["name"])]
newest = max(filter(pros, runtimes), key=lambda r: [int(n) for n in r["version"].split(".")])
kind = max(pros(newest), key=lambda d: int(re.search(r"\d+", d["name"]).group()))
print(newest["identifier"], kind["identifier"])')
echo "on $RUNTIME $KIND"
DEVICE=$(xcrun simctl create "KROMA kromie lab" "$KIND" "$RUNTIME")
trap 'xcrun simctl shutdown "$DEVICE"; xcrun simctl delete "$DEVICE"' EXIT
xcrun simctl boot "$DEVICE"
xcrun simctl bootstatus "$DEVICE" -b > /dev/null
xcrun simctl ui "$DEVICE" appearance dark
sleep 15
xcrun simctl install "$DEVICE" /tmp/kromie-app/KROMA.app
run() {
  local folder="$OUT/$1"
  mkdir -p "$folder"
  LAG_DEVICE="$DEVICE" LAG_OUT="$folder" bun .github/lag/stub.ts > "$folder/stub.log" 2>&1 &
  local stub=$!
  sleep 1
  xcrun simctl launch "$DEVICE" tv.kroma.app
  xcrun simctl io "$DEVICE" recordVideo --codec h264 --force "$folder/film.mp4" > /dev/null 2>&1 &
  local film=$!
  local waited=0
  while [ ! -f "$folder/done.jsonl" ] && [ "$waited" -lt 90 ]; do
    sleep 5
    waited=$((waited + 5))
    ps -A -o pid,rss,%cpu,comm | grep "KROMA.app/KROMA" | grep -v grep | sed "s/^/$waited s /" >> "$folder/process.txt"
  done
  kill -INT "$film"
  sleep 6
  kill -9 "$film" 2>/dev/null
  xcrun simctl terminate "$DEVICE" tv.kroma.app
  kill "$stub"
}
run first
run again
xcrun simctl spawn "$DEVICE" defaults write com.apple.Accessibility ReduceMotionEnabled -bool true
run less-motion
xcrun simctl spawn "$DEVICE" log show --last 6m --predicate 'process == "KROMA"' --style compact 2>/dev/null \
  | grep -iE "error|exception|fatal|EXGL|expo-gl" | tail -60 > "$OUT/log.txt"
