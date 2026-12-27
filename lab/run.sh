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
far=https://proof.ovh.net/files/1Gb.dat
for from in plain responsive plain responsive; do
  $lab speed discretionary $from $from 20 "$far"
  $lab speed background $from $from 10 "$far"
done
$lab speed background background background 10 "$far"
