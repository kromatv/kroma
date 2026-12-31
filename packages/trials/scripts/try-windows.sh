#!/usr/bin/env bash
# Goes through the list on the Windows app from the Linux beside it, and leaves the marks and the
# pictures in the folder it was started from.
set -uo pipefail
here=$PWD
cd ~/kroma || exit 1
bun packages/trials/src/cli.ts windows --packages packages-under-trial --released released \
  --library library --out trials --port 4040 ${ONLY:+--only "$ONLY"}
passed=$?
cp trials/windows/server/server.log trials/windows/
rm -rf trials/windows/server trials/windows/server-updated
mkdir -p "$here/trials"
cp -r trials/windows "$here/trials/"
exit "$passed"
