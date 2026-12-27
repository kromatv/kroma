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
for far in https://sin-speed.hetzner.com/1GB.bin https://hel1-speed.hetzner.com/1GB.bin; do
  echo "=== $far"
  curl -so /dev/null -r 0-1000 -w 'connect %{time_connect} s, %{http_code}\n' $far
  $lab speed default plain plain 18 $far
  $lab speed background plain plain 18 $far
  $lab speed background responsive responsive 18 $far
  $lab speed background responsive plain 12 $far
  $lab speed background plain responsive 12 $far
done
far=https://sin-speed.hetzner.com/1GB.bin
echo "=== resumed"
$lab resume background plain plain 12 $far
$lab resume background responsive responsive 12 $far
$lab resume background responsive plain 12 $far
echo "=== others"
$lab speed background av av 9 $far
$lab speed background background background 12 $far
echo "=== a delay that moves by up to 90 ms, as over mobile data"
printf 'dummynet-anchor "lab"\nanchor "lab"\n' | cat /etc/pf.conf - > pf.conf
sudo pfctl -E -f pf.conf 2>&1 | tail -1
echo "dummynet in quick proto tcp from any port 443 to any pipe 1" | sudo pfctl -a lab -f - 2>&1 | tail -1
sudo dnctl pipe 1 config delay 1
( while true; do sudo dnctl pipe 1 config delay $((RANDOM % 90)); sleep 0.2; done ) & MOVES=$!
for round in 1 2; do
  $lab speed default plain plain 18 $far
  $lab speed background plain plain 18 $far
  $lab speed background responsive responsive 18 $far
done
kill $MOVES
