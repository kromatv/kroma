#!/usr/bin/env bash
# Packages the AppImage as `kroma`, the .deb that the desktop app of before 0.1.42 updates itself to.
#
#   package-deb.sh <AppImage> <version> <output .deb>
set -euo pipefail

app_image="$1"
version="$2"
output="$3"
here="$(dirname "$(readlink -f "$0")")"

root="$(mktemp -d)"
trap 'rm -rf "$root"' EXIT

install -D -m 755 "$app_image" "$root/usr/lib/kroma/KROMA.AppImage"
install -D -m 755 "$here/kroma-desktop.sh" "$root/usr/bin/kroma-desktop"
install -D -m 644 "$here/tv.kroma.app.desktop" "$root/usr/share/applications/tv.kroma.app.desktop"
install -D -m 644 "$here/../../assets/icon.png" "$root/usr/share/icons/hicolor/512x512/apps/tv.kroma.app.png"
chmod 755 "$root"

mkdir "$root/DEBIAN"
cat > "$root/DEBIAN/control" << CONTROL
Package: kroma
Version: $version
Architecture: amd64
Maintainer: kroma
Homepage: https://kroma.tv
Section: video
Priority: optional
Pre-Depends: libc6 (>= 2.35)
Recommends: fuse3
Installed-Size: $(du -sk "$root/usr" | cut -f1)
Description: Your films and series, from your own KROMA server
CONTROL
dpkg-deb --root-owner-group --build "$root" "$output"
