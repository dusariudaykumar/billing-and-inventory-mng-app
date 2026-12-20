#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
case "${1:-}" in
  test|release) export APP_VARIANT="$1" ;;
  *) echo 'Choose test or release as the APK variant.' >&2; exit 1 ;;
esac
export NODE_ENV=production CI=1
npx expo config --type public >/dev/null
npx expo prebuild --clean --platform android --no-install
if [[ "$APP_VARIANT" == release ]]; then
  scripts/signing-key.sh
  cat scripts/signing.gradle >> android/app/build.gradle
fi
(cd android && ./gradlew :app:assembleRelease -PhermesEnabled=true -Pkotlin.compiler.execution.strategy=in-process --max-workers=3 -Dorg.gradle.jvmargs="-Xmx3g -XX:MaxMetaspaceSize=1g")
mkdir -p dist
cp android/app/build/outputs/apk/release/app-release.apk "dist/srd-$APP_VARIANT.apk"
echo "Built $PWD/dist/srd-$APP_VARIANT.apk"
