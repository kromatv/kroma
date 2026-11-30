#!/usr/bin/env bash
# Wait for npm to serve <version> as <package>'s `latest`, and fail if it never does.
#
# Usage: npm-latest-is.sh <package> <version>
set -euo pipefail

package=$1
want=$2
have=''

for attempt in $(seq 1 10); do
  have=$(npm view "$package@latest" version 2>/dev/null || true)
  if [[ $have == "$want" ]]; then
    echo "$package@latest is $want"
    exit 0
  fi
  echo "$package@latest is ${have:-nothing yet}, waiting for $want ($attempt/10)"
  sleep 15
done

echo "::error::$package@latest is ${have:-nothing}, not $want"
exit 1
