#!/usr/bin/env bash
set -euo pipefail
source_dir=$(cd "$(dirname "$0")/.." && pwd)
case "${1:-}" in
  test|release) export APP_VARIANT="$1" ;;
  *) echo 'Choose test or release as the APK variant.' >&2; exit 1 ;;
esac
export NODE_ENV=production CI=1

# One folder per variant for every worktree: Gradle reuses compiled code only when the paths stay the same.
build_dir="${SRD_BUILD_ROOT:-$HOME/.cache}/srd-app-build/$APP_VARIANT"
mkdir -p "$build_dir"
exec {folder_lock}>"$build_dir.lock"
flock -n "$folder_lock" || {
  echo "Waiting for another $APP_VARIANT APK build to finish" >&2
  flock "$folder_lock"
}

# The sync deletes every file the app does not have, so it may only run in a folder this script made.
owner_marker="$build_dir/.srd-build-folder"
if [[ ! -f "$owner_marker" ]]; then
  existing_files=$(ls -A "$build_dir")
  if [[ -n "$existing_files" ]]; then
    echo "$build_dir already has files that this script did not put there. Move that folder away, or set SRD_BUILD_ROOT to another location." >&2
    exit 1
  fi
  touch "$owner_marker"
fi
rsync --recursive --links --perms --checksum --delete \
  --exclude=/node_modules/ --exclude=/android/ --exclude=/dist/ --exclude=/.expo/ \
  --exclude=/.srd-build-folder \
  "$source_dir/" "$build_dir/"
cd "$build_dir"

if ! cmp -s package-lock.json node_modules/.srd-package-lock.json; then
  npm ci --no-audit --no-fund
  cp package-lock.json node_modules/.srd-package-lock.json
fi

npx expo config --type public >/dev/null
if [[ "$APP_VARIANT" == release ]]; then
  scripts/signing-key.sh
fi

native_hash=$(node scripts/native-hash.cjs)
if [[ ! -x android/gradlew || ! -f android/.srd-hash || "$(< android/.srd-hash)" != "$native_hash" ]]; then
  npx expo prebuild --clean --platform android --no-install
  cat scripts/bundle.gradle >> android/app/build.gradle
  if [[ "$APP_VARIANT" == release ]]; then
    cat scripts/signing.gradle >> android/app/build.gradle
  fi
  printf '%s\n' "$native_hash" > android/.srd-hash
fi

lock="$HOME/.claude/orchestrate/srd-android-app/tools/with-build-lock.sh"
runner=()
if [[ -f "$lock" ]]; then
  runner=("$lock")
fi
(
  cd android
  # The Gradle daemon can outlive the build, and would keep the folder locked through this descriptor.
  exec {folder_lock}>&-
  "${runner[@]}" ./gradlew :app:assembleRelease -PhermesEnabled=true \
    -Pkotlin.compiler.execution.strategy=in-process --max-workers=3 \
    -Dorg.gradle.jvmargs="-Xmx3g -XX:MaxMetaspaceSize=1g"
)
mkdir -p "$source_dir/dist"
cp android/app/build/outputs/apk/release/app-release.apk "$source_dir/dist/srd-$APP_VARIANT.apk"
manifest="$source_dir/dist/version.json"
if [[ "$APP_VARIANT" == test ]]; then
  manifest="$source_dir/dist/test-version.json"
fi
node --experimental-strip-types scripts/write-version.mjs "$source_dir/dist/srd-$APP_VARIANT.apk" "$manifest"
echo "Built $source_dir/dist/srd-$APP_VARIANT.apk and $manifest"
