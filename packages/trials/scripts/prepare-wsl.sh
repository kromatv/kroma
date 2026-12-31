#!/usr/bin/env bash
# Makes a new Linux beside Windows ready for the trials: what reads the screen, Bun, and this
# checkout on a disk of its own.
set -euo pipefail
apt-get update -q
apt-get install -y -q --no-install-recommends ca-certificates curl git imagemagick tesseract-ocr unzip
version=$(cat .bun-version)
curl -fsSL "https://github.com/oven-sh/bun/releases/download/bun-v$version/bun-linux-x64.zip" -o /tmp/bun.zip
unzip -qoj /tmp/bun.zip -d /usr/local/bin
chmod 755 /usr/local/bin/bun
mkdir -p ~/kroma
tar -c --exclude=./packages-under-trial --exclude=./released --exclude=./library --exclude=./.git . | tar -x -C ~/kroma
cp -r packages-under-trial released library ~/kroma/
cd ~/kroma
bun install --frozen-lockfile
