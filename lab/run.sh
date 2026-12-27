#!/bin/bash
set -u
sw_vers
sysctl net.inet.tcp.rledbat net.inet.tcp.bg_ss_fltsz net.inet.tcp.recvbg net.inet.tcp.use_ledbat 2>&1
mkdir -p Lab.app/Contents/MacOS
cat > Lab.app/Contents/Info.plist <<X
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>CFBundleIdentifier</key><string>lab.transfers</string>
<key>CFBundleExecutable</key><string>lab</string><key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleName</key><string>lab</string><key>CFBundleVersion</key><string>1</string></dict></plist>
X
swiftc -swift-version 5 -O main.swift -o Lab.app/Contents/MacOS/lab || exit 1
codesign -s - --force Lab.app
lab=Lab.app/Contents/MacOS/lab
pick() {
  for u in "$@"; do
    code=$(curl -so /dev/null -m 20 -r 0-1000 -w '%{http_code} connect %{time_connect}' "$u")
    said=$($lab speed default plain plain 4 "$u")
    echo "TRY $u: $code; $(echo "$said" | grep SPEED)" >&2
    if echo "$said" | grep SPEED | grep -vq ' 0 KB/s'; then echo "$u"; return; fi
  done
}
near=$(pick "https://speed.cloudflare.com/__down?bytes=90000000" https://ash-speed.hetzner.com/1GB.bin)
far=$(pick https://syd-au-ping.vultr.com/vultr.com.1000MB.bin https://sgp-ping.vultr.com/vultr.com.1000MB.bin https://fra-de-ping.vultr.com/vultr.com.1000MB.bin https://proof.ovh.net/files/1Gb.dat https://mirror.aarnet.edu.au/pub/ubuntu/releases/24.04/ubuntu-24.04.3-live-server-amd64.iso)
echo "near $near, far $far"
for from in "$near" "$far"; do
  [ -n "$from" ] || continue
  echo "=== $from"
  $lab speed default plain plain 12 "$from"
  $lab speed background plain plain 12 "$from"
  $lab speed background responsive responsive 12 "$from"
  $lab speed background responsive plain 9 "$from"
  $lab speed background plain responsive 9 "$from"
done
far=${far:-$near}
echo "=== resumed"
$lab resume background plain plain 9 "$far"
$lab resume background responsive responsive 9 "$far"
$lab resume background responsive plain 9 "$far"
echo "=== a delay that moves by up to 90 ms, as over mobile data"
printf 'dummynet-anchor "lab"\nanchor "lab"\n' | cat /etc/pf.conf - > pf.conf
sudo pfctl -E -f pf.conf 2>&1 | tail -1
echo "dummynet in quick proto tcp from any port 443 to any pipe 1" | sudo pfctl -a lab -f - 2>&1 | tail -1
sudo dnctl pipe 1 config delay 1
( while true; do sudo dnctl pipe 1 config delay $((RANDOM % 90)); sleep 0.2; done ) & MOVES=$!
for round in 1 2; do
  $lab speed default plain plain 15 "$far"
  $lab speed background plain plain 15 "$far"
  $lab speed background responsive responsive 15 "$far"
done
kill $MOVES
