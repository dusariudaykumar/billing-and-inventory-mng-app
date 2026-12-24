# Acceptance flows for the SRD Android app

These flows replay fixed steps. Run them as an extra check before a release. For everyday testing, [use the app like a user](../README.md#test-the-app-like-a-user).

One Maestro flow per requirement row (or small group) in `../REQUIREMENTS.md`. Builders make them pass; reviewers and end-to-end testers rerun them. `copy.md` holds every sentence the flows check; `testids.md` the few test IDs.

## What runs where

```
Redroid phone ──adb reverse──> netctl.mjs proxy (3421) ──> backend next start (3221) ──> Mongo replica set
                                netctl.mjs control (3521): network modes, Mongo pause, update file, reset
```

- `reset.sh --fresh` wipes the database, runs `$SRD_TOOLS/seed.mjs` with the Mongo container (sign-up needs a signed-in user, so the first user goes straight into Mongo), saves a snapshot (`mongodump`) and writes `.state/expected.env` (values that depend on today's date: today's bills, this month, day headers, bill dates, next invoice number).
- Every flow starts with `scripts/reset.js`, which asks netctl to run `reset.sh`: it restores the snapshot (about 2 s), turns the network back to normal, clears the app's data, sets the phone to India time and keeps the `adb reverse` ports.
- `scripts/act.js` is what flows call for things a user cannot do from the phone: cut the network (`net-down`), lose a reply after the server saved (`net-dropreply`), make the server answer 401 (`net-badtoken`) or 503 (`mongo-pause`), change data "on another device" (`rename-item`, `reprice-item`, `note-bill`, `delete-bill`, `delete-item`), and check the server after a step (`assert-stock`, `assert-bill-count`, …).
- `checks/D1-apk-abis.sh <apk>` and `checks/X5-hermes-bundle.sh <apk>` check the APK file itself.

## One-time setup (T1's ports; change them with the env settings below)

```bash
export SRD_TOOLS=<folder with the test tools>   # env.sh, seed.mjs, redroid-up.sh, backend-up.sh; not in this repo
T=$SRD_TOOLS
M=mobile/.maestro
. $T/env.sh
curl -fsSL https://get.maestro.mobile.dev | bash            # Maestro CLI into ~/.maestro (once per machine)
$T/redroid-up.sh t1-redroid 5621                            # phone
$T/backend-up.sh origin/feat/app-backend 27221 3221         # backend (use origin/feat/android-app once the backend PR is merged)
```

The A2 flow needs a second approved email. Restart the backend's `next start` once with `APPROVED_EMAILS` that also lists `new.staff@example.test` (in the backend checkout: load its env file, append the email, `MONGODB_URI=mongodb://127.0.0.1:27221/srd?replicaSet=rs0&directConnection=true NODE_ENV=production node node_modules/next/dist/bin/next start -p 3221`).

Then:

```bash
nohup node $M/netctl.mjs 3221 3421 3521 mongo-3221 >netctl.log 2>&1 &    # proxy and control
adb -s 127.0.0.1:5621 shell pm disable-user com.android.inputmethod.latin    # no on-screen keyboard (see below)
adb -s 127.0.0.1:5621 install -r <test.apk>
```

Why the keyboard is off: on Redroid the keyboard sometimes covers fields, and Maestro's `hideKeyboard` presses Back, which closes the app. Maestro types without a keyboard.

## Run

```bash
$M/run.sh <run-label>                                   # every flow
$M/run.sh <run-label> $M/flows/B15-delete-bill.yaml     # one row
$M/run.sh <run-label> --include-tags=u3b $M/flows       # one builder's rows (tags: u2 u3a u3b u4a u4b)
```

`run.sh` reseeds first (`reset.sh --fresh`), passes `.state/expected.env` and `APP_ID` to Maestro, and writes `report.xml` (JUnit), `run.log`, screenshots and Maestro's debug output to `$EVIDENCE_DIR/<run-label>/` (default `.runs/<run-label>/`). A full run takes about 1 minute per flow.

Settings (env, defaults are T1's): `SRD_TOOLS` (required), `EVIDENCE_DIR`, `SERIAL=127.0.0.1:5621`, `APP_ID=in.srd.billing.test`, `BACKEND_PORT=3221`, `MONGO_CONTAINER=mongo-3221`, `PROXY_PORT=3421`, `CONTROL_PORT=3521`, `APP_API_PORTS="3212 3205"` (the ports the APK under test calls; each is reversed to the proxy). netctl reads `reset.sh` with the same env, so start netctl with the same env as `run.sh`.

The APK must call one of `APP_API_PORTS` on 127.0.0.1. The PR #3 test APK calls 3212 and reads its update file from 8612 (reversed to netctl, which serves `/version.json`); the PR #4 test APK calls 3205 and has no update URL, so `M4-update-check` is skipped for it (`--exclude-tags=update-url`).

## On the dev loop (`$SRD_TOOLS/dev-loop.sh`)

The debug APK has the id `in.srd.billing.test.dev` and calls the `<api-port>` given to `dev-loop.sh`. Start the dev loop with `<api-port>` = a port in `APP_API_PORTS` (or add yours to it), then:

```bash
APP_ID=in.srd.billing.test.dev APP_API_PORTS=<api-port> $M/run.sh dev-<branch> $M/flows/<row>.yaml
```

Start netctl with the same `APP_API_PORTS`. Metro stays connected through its own `adb reverse tcp:8081`; `reset.sh` clears app data, and the debug APK reloads the bundle from Metro on launch.

Two differences from a test APK:

- A debug bundle shows an "Open debugger to view warnings." toast over the bottom buttons whenever the app logs a warning, so taps there miss. Serve the bundle in production mode, as a release build runs it: `node $M/metro-prod.mjs <proxy-port> <metro-port> &` and `adb -s $SERIAL reverse tcp:8081 tcp:<proxy-port>` after `dev-loop.sh`. The first launch builds the bundle again (about 1 minute).
- A debug app needs more than 5 s to load its bundle, so the 5 s cache check in `X2-cached-first` runs only on a test or release APK (tag `release-apk`). Add `--exclude-tags=release-apk` to dev-loop runs.

## Writing or changing a flow

- Act like a shop worker: tap visible text, type plain values, assert what the screen shows. Use `copy.md` wording and seed values; add new sentences to `copy.md` in the same change.
- Wait with `extendedWaitUntil` (never `sleep`); scroll with `scrollUntilVisible`.
- Test at both screen sizes: 640 dp tall (`wm size 720x1280; wm density 320`, the Redroid default) and 914 dp (`wm size 1080x2400; wm density 420`). Before each check or tap on something that can be below the fold, `scrollUntilVisible` that element itself, not one above it: Maestro counts a node that only peeks above a footer or tab bar as visible, so the things under it stay off screen. Sheet buttons (`Update line`, `Done`, `Save …`) too: at 640 dp they are below the fold.
- After typing into a search box, pick the result by a label only the result has, for example the `Add <item name>` button: the search box holds the typed text and is the first match.
- To empty a filled field use `subflows/clear-field.yaml`: `eraseText` deletes only before the cursor, and a tap puts the cursor where it lands.
- Text selectors match the whole text of a node. Where the app draws two pieces in one text (`₹1,900 × 2 · new usual price`), match with `.*` or allow both forms (`6( pcs)?`).
- Text selectors are regular expressions: escape `? . ( ) +` as `\\?` in YAML double quotes.
- A step that needs a test ID uses one from `testids.md`; add a new one there only when visible text cannot pick the element.
- Never use `hideKeyboard`.
- Long Home scrolls need `timeout: 45000`; the 20 s default ends before the last sections.

## Clean up

```bash
kill <netctl pid>; $T/backend-down.sh 3221; $T/redroid-down.sh t1-redroid
```
