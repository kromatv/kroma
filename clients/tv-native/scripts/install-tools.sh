#!/usr/bin/env bash
# Installs what `rn-tv <computer> package` compiles with, on a runner.
#
#   install-tools.sh linux|windows|macos
set -euo pipefail

common=(clang lld llvm cmake ninja-build make patch meson nasm pkg-config ccache git python3 python3-jinja2 xz-utils bzip2)

apt_install() {
  sudo apt-get update -q || echo "::warning::apt-get update could not refresh every source; installing from what it fetched"
  sudo apt-get install -y -q --no-install-recommends "$@"
}

case "${1:-}" in
  linux)
    apt_install "${common[@]}" squashfs-tools xvfb \
      libegl-dev libgles-dev zlib1g-dev libicu-dev \
      libx11-dev libxext-dev libxrandr-dev libxcursor-dev libxi-dev libxfixes-dev libxss-dev libxtst-dev libxkbcommon-dev \
      libwayland-dev wayland-protocols libudev-dev libdbus-1-dev \
      hwdata libva-dev libdrm-dev libgbm-dev libpulse-dev libvulkan-dev
    ;;
  windows) apt_install "${common[@]}" nsis wixl ;;
  macos) brew install cmake ninja ccache meson pkgconf ;;
  *) echo "usage: install-tools.sh linux|windows|macos" >&2; exit 1 ;;
esac
