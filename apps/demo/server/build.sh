#!/usr/bin/env bash
# Makes the server every visitor of the demo gets a copy of, as the local image
# `kroma-demo-server`: starts the last stable release on the films, lets it read them and find
# their pictures, then fills it with people and what they watched. The films come from the
# image `$1`, by default the one kept in KROMA's registry at Cloudflare.
set -euo pipefail

registry=registry.cloudflare.com
films=${1:-$registry/600a346704ab860ecb3a08f2193f96da/kroma-demo-films:1}
here=$(cd "$(dirname "$0")/.." && pwd)
name=kroma-demo-furnishing

cd "$here"
if [[ $films == "$registry"/* ]]; then
  bun run --silent wrangler containers registries credentials "$registry" --pull |
    docker login "$registry" --username v1 --password-stdin
fi
docker build --pull --build-arg "FILMS=$films" --tag "$name" server/furnishing
trap 'docker rm --force "$name" > /dev/null' EXIT
docker run --detach --name "$name" --publish 127.0.0.1:4040:4040 "$name"
bun run furnish http://127.0.0.1:4040
docker stop --timeout 30 "$name"
docker commit "$name" kroma-demo-server
