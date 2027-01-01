#!/usr/bin/env bash
# Decide whether a "Build & Release" run may be promoted to a Release. Runs
# before the approval gate, so a reviewer is only asked about viable promotions.
#
# Inputs (env):  RUN_ID, GH_TOKEN, GH_REPO, PRERELEASE, PLAY_PRODUCTION_READY,
#                APP_STORE_READY
# Outputs (GITHUB_OUTPUT): version, sha, synology_run
set -euo pipefail

run="$(gh api "repos/$GH_REPO/actions/runs/$RUN_ID")"
name="$(jq -r '.name' <<<"$run")"
workflow="$(jq -r '.path' <<<"$run")"
event="$(jq -r '.event' <<<"$run")"
origin="$(jq -r '.head_repository.full_name' <<<"$run")"
status="$(jq -r '.status' <<<"$run")"
branch="$(jq -r '.head_branch' <<<"$run")"
SHA="$(jq -r '.head_sha' <<<"$run")"

[[ "$workflow" = ".github/workflows/release.yml" ]] \
  || { echo "::error::Run $RUN_ID is '$name' from $workflow, not a Build & Release run."; exit 1; }
[[ "$origin" = "$GH_REPO" ]] \
  || { echo "::error::Run $RUN_ID built $origin, a fork. Only $GH_REPO is promotable."; exit 1; }
[[ "$event" = "push" ]] \
  || { echo "::error::Run $RUN_ID answered a $event, not a push. Only a push to main or to a release branch is a candidate."; exit 1; }
[[ "$status" = "completed" ]] \
  || { echo "::error::Run $RUN_ID is still $status."; exit 1; }
[[ "$branch" = "main" || "$branch" =~ ^release/[0-9]+\.[0-9]+$ ]] \
  || { echo "::error::Run $RUN_ID built '$branch'. Only main and a release branch are promotable."; exit 1; }

# The gate job, not the run conclusion: a run can be red for an unrelated reason
# with a complete artifact set, or green with a covered job skipped.
gate="$(gh api "repos/$GH_REPO/actions/runs/$RUN_ID/jobs" --paginate \
  --jq '.jobs[] | select(.name == "Candidate gate") | .conclusion')"
[[ "$gate" = "success" ]] \
  || { echo "::error::Candidate gate on run $RUN_ID is '${gate:-missing}', not success. Not promotable."; exit 1; }

# The version that run stamped, as its version job recorded it.
dir="$(mktemp -d)"
gh run download "$RUN_ID" -n candidate-version -D "$dir" \
  || { echo "::error::Run $RUN_ID recorded no candidate-version; it predates the computed version."; exit 1; }
VERSION="$(tr -d '[:space:]' < "$dir/candidate-version.txt")"
[[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "::error::Run $RUN_ID recorded '$VERSION', not X.Y.Z."; exit 1; }

# Every channel moves to the release that is published last, so one below what is
# out would take people back, and Google Play refuses a build below the one it
# has: a candidate main built before a hotfix shipped is spent.
latest="$(gh api "repos/$GH_REPO/releases/latest" --jq '.tag_name, (.assets[].name | select(endswith("-x86_64.spk")))')"
out="$(head -1 <<<"$latest")"
out="${out#v}"
[[ "$(printf '%s\n' "$out" "$VERSION" | sort -V | tail -1)" = "$VERSION" ]] \
  || { echo "::error::v$out is out, above $VERSION. Only the latest release takes a hotfix."; exit 1; }
spk="$(sed -n 2p <<<"$latest")"
out_build="${spk#"kroma-$out."}"
out_build="${out_build%-x86_64.spk}"
build="$(cat "$dir/candidate-build.txt" 2>/dev/null || echo 0)"
if [[ "$out" != "$VERSION" && "$out_build" =~ ^[0-9]+$ && "$build" -le "$out_build" ]]; then
  echo "::error::Run $RUN_ID is build $build, older than build $out_build of v$out; promote a newer candidate."
  exit 1
fi

# Already released is a conflict only for a different commit: deploy-release.sh
# reuses the tag and re-uploads with --clobber, so re-promoting the same one is
# a no-op rather than a wasted version number.
if released=$(gh release view "v$VERSION" --json targetCommitish,isPrerelease --jq '"\(.targetCommitish) \(.isPrerelease)"' 2>/dev/null); then
  released_sha="${released% *}"
  if [[ "$released_sha" != "$SHA" && "${released#* }" == "true" ]]; then
    echo "::error::v$VERSION is a prerelease of $released_sha, not $SHA, and release tags cannot move."
    echo "Delete the v$VERSION prerelease and its tag first (lift the 'release tags are immutable' rule for it), then promote again."
    exit 1
  fi
  if [[ "$released_sha" != "$SHA" ]]; then
    echo "::error::v$VERSION is already released from $released_sha, not $SHA."
    echo "Promote the newer run, or land a feat or fix so main computes the next version."
    exit 1
  fi
  echo "note: v$VERSION is already released from this same commit; re-running."
fi

# A stable promotion also publishes the desktop-stable feed from this run's
# update signatures, which a candidate built before them does not carry.
if [[ "${PRERELEASE:-false}" != "true" ]]; then
  artifacts="$(gh api "repos/$GH_REPO/actions/runs/$RUN_ID/artifacts" --paginate --jq '.artifacts[].name')"
  for os in macos windows linux; do
    grep -qx "desktop-updater-$os" <<<"$artifacts" \
      || { echo "::error::Run $RUN_ID has no desktop-updater-$os artifact; promote a newer candidate."; exit 1; }
  done
fi

# A stable promotion reaches everyone, so each of its apps went through the list
# of packages/trials first. A run of a part of the list carries another title.
if [[ "${PRERELEASE:-false}" != "true" ]]; then
  listed="$(gh api "repos/$GH_REPO/actions/workflows/release-list.yml/runs?status=success&per_page=100" \
    --jq "[.workflow_runs[] | select(.display_title == \"Release list of build $RUN_ID\")] | length")"
  [[ "$listed" -gt 0 ]] \
    || { echo "::error::No Release list of build $RUN_ID passed. Start it with: gh workflow run release-list.yml -f build_run=$RUN_ID"; exit 1; }
fi

# A stable promotion goes on to the public stores that are open, and each one
# shows people what is new.
if [[ "${PRERELEASE:-false}" != "true" \
  && ( "${PLAY_PRODUCTION_READY:-}" = "true" || "${APP_STORE_READY:-}" = "true" ) ]]; then
  [[ -f "$dir/candidate-build.txt" ]] \
    || { echo "::error::Run $RUN_ID recorded no build number; promote a newer candidate."; exit 1; }
  for text in releases/"$VERSION"/store/{en-US,fr-FR}/{phone,tv}.txt; do
    [[ -s "$text" ]] || { echo "::error::$text is missing: the public stores show it as what is new."; exit 1; }
  done
fi

# The .spk comes from synology.yml, a separate workflow, so it is matched by
# commit rather than by run id.
SYN="$(gh api "repos/$GH_REPO/actions/runs?head_sha=$SHA&status=success" --paginate \
  --jq "[.workflow_runs[] | select(.path == \".github/workflows/synology.yml\" and .head_repository.full_name == \"$GH_REPO\" and .head_branch == \"$branch\" and (.event == \"push\" or .event == \"workflow_dispatch\"))] | max_by(.run_started_at) | .id // empty")"
[[ -n "$SYN" ]] \
  || { echo "::error::No successful Synology run for $SHA; the .spk would be missing."; exit 1; }

{
  echo "version=$VERSION"
  echo "sha=$SHA"
  echo "synology_run=$SYN"
} >> "$GITHUB_OUTPUT"

echo "Promotable: v$VERSION from $SHA (build $RUN_ID, synology $SYN)"
