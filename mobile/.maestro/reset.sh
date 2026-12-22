#!/usr/bin/env bash
# usage: reset.sh [--fresh]   (--fresh reseeds and snapshots; default restores the snapshot; README lists the env settings)
set -euo pipefail
here=$(dirname "$(readlink -f "$0")")
tools=${SRD_TOOLS:?Set SRD_TOOLS to the folder that holds the test tools, such as seed.mjs.}
SERIAL=${SERIAL:-127.0.0.1:5621}
BACKEND_PORT=${BACKEND_PORT:-3221}
MONGO_CONTAINER=${MONGO_CONTAINER:-mongo-3221}
PROXY_PORT=${PROXY_PORT:-3421}
CONTROL_PORT=${CONTROL_PORT:-3521}
APP_ID=${APP_ID:-in.srd.billing.test}
# Ports the APK under test calls (3212: PR #3 test APK, 3205: PR #4 test APK); each goes to the proxy.
APP_API_PORTS=${APP_API_PORTS:-3212 3205}
backend=http://127.0.0.1:$BACKEND_PORT
control=http://127.0.0.1:$CONTROL_PORT
# A path inside the Mongo container, not on the host.
snapshot=${SEED_SNAPSHOT:-/tmp/t1-seed.archive}
mkdir -p "$here/.state"

curl -fs "$control/status" >/dev/null || { echo "The test proxy is not running. Start it: node $here/netctl.mjs $BACKEND_PORT $PROXY_PORT $CONTROL_PORT $MONGO_CONTAINER" >&2; exit 1; }
curl -fs -X POST "$control/mongo/unpause" >/dev/null
curl -fs -X POST "$control/mode/pass" >/dev/null
curl -fs -X POST "$control/update/same" >/dev/null

if [ "${1:-}" = --fresh ]; then
  docker exec "$MONGO_CONTAINER" mongosh --quiet srd --eval 'db.getCollectionNames().forEach((name) => db[name].deleteMany({}))' >/dev/null
  node "$tools/seed.mjs" "$backend" "$MONGO_CONTAINER" >"$here/.state/seed.log"
  docker exec "$MONGO_CONTAINER" mongodump --quiet --db srd --archive="$snapshot"
  node "$here/expected.mjs" "$backend" >"$here/.state/expected.env"
  echo "Seeded and saved the snapshot; expected values in $here/.state/expected.env"
else
  [ -f "$here/.state/expected.env" ] || { echo "No snapshot yet. Run: $0 --fresh" >&2; exit 1; }
  docker exec "$MONGO_CONTAINER" mongorestore --quiet --drop --archive="$snapshot"
fi

adb -s "$SERIAL" shell setprop persist.sys.timezone Asia/Kolkata
adb -s "$SERIAL" shell pm clear "$APP_ID" >/dev/null 2>&1 || true
for port in $APP_API_PORTS; do adb -s "$SERIAL" reverse "tcp:$port" "tcp:$PROXY_PORT" >/dev/null; done
adb -s "$SERIAL" reverse tcp:8612 "tcp:$CONTROL_PORT" >/dev/null
