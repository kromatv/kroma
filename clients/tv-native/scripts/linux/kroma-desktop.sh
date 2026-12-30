#!/bin/sh
# Starts KROMA, and first installs it for this user, who then gets its updates without a password.
set -eu

if ! command -v fusermount3 > /dev/null && ! command -v fusermount > /dev/null; then
  export APPIMAGE_EXTRACT_AND_RUN=1
fi

installed="$HOME/Applications/KROMA.AppImage"
if [ ! -x "$installed" ]; then
  env -u DISPLAY -u WAYLAND_DISPLAY /usr/lib/kroma/KROMA.AppImage --install
fi
exec "$installed" "$@"
