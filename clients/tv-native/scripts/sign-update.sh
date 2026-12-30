#!/usr/bin/env bash
# Signs each file for the update feed and writes the signature beside it, as `<file>.sig`.
#
#   VERSION=... SIGNING_KEY=... sign-update.sh <file>...
#
# SIGNING_KEY is what Tauri's signer made: the base64 of a minisign key with an empty password.
set -euo pipefail

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
(umask 077 && base64 -d <<<"$SIGNING_KEY" > "$work/key")

for file in "$@"; do
  comment=$(printf 'timestamp:%s\tfile:%s\tversion:%s' "$(date +%s)" "$(basename "$file")" "$VERSION")
  printf '\n' | minisign -S -s "$work/key" -m "$file" -x "$work/minisig" -t "$comment"
  base64 < "$work/minisig" | tr -d '\n' > "$file.sig"
done
