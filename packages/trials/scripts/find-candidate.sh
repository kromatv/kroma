#!/usr/bin/env bash
# Finds what the list is gone through on: the commit of a Build & Release run, the Synology run that
# has its server, and the apps wanted.
#
# Inputs (env):  BUILD_RUN, WANTED (names with commas, or nothing for all), GH_TOKEN, GH_REPO
# Outputs (GITHUB_OUTPUT): sha, server_run, apps, simulators, names
set -euo pipefail

sha=$(gh api "repos/$GH_REPO/actions/runs/$BUILD_RUN" \
  --jq 'select(.path == ".github/workflows/release.yml") | .head_sha')
[[ -n "$sha" ]] || { echo "::error::Run $BUILD_RUN is not a Build & Release run."; exit 1; }
server_run=$(gh api "repos/$GH_REPO/actions/workflows/synology.yml/runs?head_sha=$sha&status=success" \
  --jq '.workflow_runs[0].id // empty')
[[ -n "$server_run" ]] || { echo "::error::No Synology run of $sha passed, so there is no server to try."; exit 1; }

known=$(jq -c 'map(.app) + ["windows"]' packages/trials/apps.json)
names=$(jq -Rc --argjson known "$known" 'split(", *"; null) | map(select(. != "")) | if . == [] then $known else . end' <<<"${WANTED:-}")
unknown=$(jq -rn --argjson names "$names" --argjson known "$known" '$names - $known | join(", ")')
[[ -z "$unknown" ]] || { echo "::error::No app of the list is called $unknown."; exit 1; }
of() { jq -c --argjson names "$names" "$1" packages/trials/apps.json; }

{
  echo "sha=$sha"
  echo "server_run=$server_run"
  echo "names=$names"
  echo "apps=$(of '{include: map(select(.app as $app | $names | index($app)))}')"
  echo "simulators=$(of '[.[] | select(.app as $app | $names | index($app)) | .simulated // empty] | unique')"
  echo "server=$(of 'any(.[]; (.app as $app | $names | index($app)) and .server != null)')"
} >>"$GITHUB_OUTPUT"
