#!/usr/bin/env bash
# Vercel's ignoreCommand: exit 0 skips the build, exit 1 builds. Any doubt builds.
set -uo pipefail

repo="https://github.com/${VERCEL_GIT_REPO_OWNER:-}/${VERCEL_GIT_REPO_SLUG:-}.git"
# The last built commit of this branch. A new preview branch has none, so it is compared with main.
base="${VERCEL_GIT_PREVIOUS_SHA:-}"
if [[ "$base" == "$(git rev-parse HEAD)" ]]; then
  echo "This commit is already built, so this is a redeploy, for example after a variable changed. Building."
  exit 1
fi
if [[ -z "$base" && "${VERCEL_ENV:-}" == preview ]]; then
  base=main
fi

if [[ -z "$base" ]] || ! git fetch --quiet --depth=1 "$repo" "$base"; then
  echo "No earlier commit to compare with. Building."
  exit 1
fi

# tests/ stays in: next build also type-checks it.
if git diff --quiet FETCH_HEAD HEAD -- . ':(exclude)mobile' ':(exclude,top)README.md'; then
  echo "The website files are the same as in $base. Skipping the build."
  exit 0
fi
echo "The website files changed since $base. Building."
exit 1
