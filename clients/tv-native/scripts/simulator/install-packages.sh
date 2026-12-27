#!/usr/bin/env bash
# Installs, on Debian or Ubuntu, what the Samsung and LG simulators run with.
# `all` adds what their runtimes are compiled with.
set -euo pipefail

app="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
platforms="$(dirname "$(realpath "$app/node_modules/@kromatv/react-native-tv")")"

missing=()
for platform in tizen webos; do
  provision="$platforms/react-native-$platform/simulator/guest/provision.sh"
  read -ra packages <<<"$(bash "$provision" --missing "${1:-run}")"
  missing+=("${packages[@]}")
done
if [[ ${#missing[@]} -eq 0 ]]; then exit 0; fi

root=()
if [[ "$(id -u)" -ne 0 ]]; then root=(sudo); fi
"${root[@]}" apt-get update -q || echo "Some package sources did not answer; installing from the others." >&2
"${root[@]}" env DEBIAN_FRONTEND=noninteractive \
  apt-get install -y -q --no-install-recommends "${missing[@]}"
