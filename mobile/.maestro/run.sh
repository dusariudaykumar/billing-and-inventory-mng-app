#!/usr/bin/env bash
# usage: run.sh <run-label> [flow files or folders]   (default: every flow; output in $EVIDENCE_DIR/<run-label>/, default .runs/<run-label>/)
set -euo pipefail
here=$(dirname "$(readlink -f "$0")")
label=${1:?usage: run.sh <run-label> [flow files or folders]}
shift
SERIAL=${SERIAL:-127.0.0.1:5621}
APP_ID=${APP_ID:-in.srd.billing.test}
out=${EVIDENCE_DIR:-$here/.runs}/$label
mkdir -p "$out"
export PATH="$PATH:$HOME/.maestro/bin" MAESTRO_CLI_NO_ANALYTICS=1 MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED=true
# Without a UTF-8 locale Maestro garbles ₹, · and × in -e values.
export LC_ALL=C.UTF-8 JAVA_TOOL_OPTIONS="-Dfile.encoding=UTF-8 -Dsun.jnu.encoding=UTF-8"

# A fresh seed per run keeps date-based values (Today, this month) true for the day of the run.
"$here/reset.sh" --fresh
env_args=(-e "APP_ID=$APP_ID" -e "CONTROL_URL=http://127.0.0.1:${CONTROL_PORT:-3521}" -e "BACKEND_URL=http://127.0.0.1:${BACKEND_PORT:-3221}")
while IFS= read -r line; do env_args+=(-e "$line"); done <"$here/.state/expected.env"

[ $# -gt 0 ] || set -- "$here/flows"
maestro --device "$SERIAL" test "${env_args[@]}" \
  --format junit --output "$out/report.xml" \
  --test-output-dir "$out/artifacts" --debug-output "$out/debug" --flatten-debug-output \
  "$@" 2>&1 | tee "$out/run.log"
