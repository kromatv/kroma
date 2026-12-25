#!/usr/bin/env bash
# The version and build number a "Build & Release" run stamped, provided that
# run is what the published stable Release of that version was made from.
#
# Inputs (env):  RUN_ID, GH_TOKEN, GH_REPO
# Outputs (GITHUB_OUTPUT): version, build
set -euo pipefail

dir="$(mktemp -d)"
gh run download "$RUN_ID" -n candidate-version -D "$dir"
[[ -f "$dir/candidate-build.txt" ]] \
  || { echo "::error::Run $RUN_ID recorded no build number; it predates the public stores."; exit 1; }
VERSION="$(tr -d '[:space:]' < "$dir/candidate-version.txt")"
BUILD="$(tr -d '[:space:]' < "$dir/candidate-build.txt")"
[[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ && "$BUILD" =~ ^[0-9]+$ ]] \
  || { echo "::error::Run $RUN_ID recorded '$VERSION' build '$BUILD'."; exit 1; }

sha="$(gh api "repos/$GH_REPO/actions/runs/$RUN_ID" --jq .head_sha)"
released="$(gh release view "v$VERSION" --json targetCommitish,isPrerelease,isDraft \
  --jq '"\(.targetCommitish) \(.isPrerelease) \(.isDraft)"')"
[[ "$released" = "$sha false false" ]] \
  || { echo "::error::v$VERSION is not a published stable Release of $sha."; exit 1; }

{
  echo "version=$VERSION"
  echo "build=$BUILD"
} >> "$GITHUB_OUTPUT"
echo "v$VERSION, build $BUILD, from $sha"
