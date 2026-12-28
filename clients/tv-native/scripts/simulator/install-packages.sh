#!/usr/bin/env bash
# Installs, on Debian or Ubuntu, what the Samsung and LG simulators run with.
# `all` adds what their runtimes are compiled with.
set -euo pipefail

packages=(
  libatomic1 libcurl4t64 libegl1 libgl1-mesa-dri libgles2 libmpv2 zlib1g
  fontconfig-config fonts-dejavu-core fonts-noto-core
)
if [[ "${1:-run}" == all ]]; then
  packages+=(
    ccache clang cmake git lld llvm ninja-build patch pkg-config python3 xz-utils
    libcurl4-openssl-dev libegl-dev libgles-dev libicu-dev zlib1g-dev
    libx11-dev libxcursor-dev libxext-dev libxfixes-dev libxi-dev libxkbcommon-dev libxrandr-dev libxss-dev libxtst-dev
  )
fi

missing=()
for package in "${packages[@]}"; do
  if [[ "$(dpkg-query -W -f '${db:Status-Status}' "$package" 2>/dev/null)" != installed ]]; then missing+=("$package"); fi
done
if [[ ${#missing[@]} -eq 0 ]]; then exit 0; fi

root=()
if [[ "$(id -u)" -ne 0 ]]; then root=(sudo); fi
"${root[@]}" apt-get update -q || echo "Some package sources did not answer; installing from the others." >&2
"${root[@]}" env DEBIAN_FRONTEND=noninteractive \
  apt-get install -y -q --no-install-recommends "${missing[@]}"
