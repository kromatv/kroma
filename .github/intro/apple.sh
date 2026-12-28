set -uo pipefail
KIND=$1
APP=$2
OUT=/tmp/intro-out
ID=tv.kroma.app
mkdir -p "$OUT"
read -r RUNTIME DEVICE_TYPE < <(xcrun simctl list -j | KIND="$KIND" python3 -c '
import json, os, re, sys
all = json.load(sys.stdin)
tv = os.environ["KIND"] == "tv"
runtimes = [r for r in all["runtimes"] if r["isAvailable"] and r["platform"] == ("tvOS" if tv else "iOS")]
fits = (lambda n: n.startswith("Apple TV 4K")) if tv else (lambda n: re.fullmatch(r"iPhone \d+ Pro", n))
kinds = lambda r: [d for d in r["supportedDeviceTypes"] if fits(d["name"])]
newest = max(filter(kinds, runtimes), key=lambda r: [int(n) for n in r["version"].split(".")])
print(newest["identifier"], kinds(newest)[-1]["identifier"])')
echo "on $RUNTIME $DEVICE_TYPE"
DEVICE=$(xcrun simctl create "KROMA intro lab" "$DEVICE_TYPE" "$RUNTIME")
trap 'xcrun simctl shutdown "$DEVICE"; xcrun simctl delete "$DEVICE"' EXIT
xcrun simctl boot "$DEVICE"
xcrun simctl bootstatus "$DEVICE" -b > /dev/null
sleep 15
xcrun simctl install "$DEVICE" "$APP"

counted() {
  local caches
  caches=$(xcrun simctl get_app_container "$DEVICE" "$ID" data)/Library/Caches
  find "$caches" -maxdepth 1 -name 'gl-film-*' -exec sh -c 'printf "%s=%s " "$(basename "$1")" "$(cat "$1")"' _ {} \;
}
follow() {
  local was='?' now
  while sleep 0.2; do
    now=$(counted)
    [ "$now" = "$was" ] || echo "$(date '+%H:%M:%S') counted: ${now:-nothing}"
    was=$now
  done
}
plant() {
  local caches
  caches=$(xcrun simctl get_app_container "$DEVICE" "$ID" data)/Library/Caches
  echo -n "$1" > "$caches/gl-film-$(/usr/libexec/PlistBuddy -c 'Print CFBundleVersion' "$APP/Info.plist")"
  echo "planted: $(counted)"
}
run() {
  local name=$1 server=$2 folder="$OUT/$1" stub=0 film since
  mkdir -p "$folder"
  since=$(date '+%Y-%m-%d %H:%M:%S')
  if [ "$server" = server ]; then
    bun .github/intro/stub.ts > "$folder/stub.log" 2>&1 &
    stub=$!
    sleep 1
  fi
  xcrun simctl io "$DEVICE" recordVideo --codec h264 --force "$folder/film.mp4" > "$folder/record.log" 2>&1 &
  film=$!
  for _ in $(seq 60); do grep -q "Recording started" "$folder/record.log" && break; sleep 0.5; done
  follow > "$folder/counted.log" 2>&1 &
  local eyes=$!
  xcrun simctl launch "$DEVICE" "$ID"
  sleep 40
  kill "$eyes"
  kill -INT "$film"
  wait "$film"
  xcrun simctl io "$DEVICE" screenshot "$folder/after.png" > /dev/null 2>&1
  xcrun simctl spawn "$DEVICE" log show --start "$since" --predicate 'process == "KROMA"' --info --style compact > "$folder/all.log" 2>/dev/null
  echo "== $KIND $name: $(pgrep -f 'KROMA.app/KROMA' || echo GONE)"
  grep -h "IntroLab" "$folder/all.log" | cut -c1-200
  cat "$folder/counted.log"
  xcrun simctl terminate "$DEVICE" "$ID"
  [ "$stub" != 0 ] && kill "$stub"
  sleep 2
}
run 1-first-start server
run 2-again server
run 3-no-server alone
plant 1
run 4-after-one-lost-start server
plant 2
run 5-after-two-lost-starts server
run 6-and-again server
find ~/Library/Logs/DiagnosticReports -name 'KROMA*' -newer .github/intro/apple.sh -exec cp {} "$OUT/" \;
ls "$OUT"
exit 0
