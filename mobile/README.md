# SRD Billing for Android

Use Node 22.13 or later in the Node 22 series, JDK 17 and the Android SDK. Set `JAVA_HOME` and `ANDROID_HOME`. Accept the Android SDK licences. Gradle installs missing Android build tools and the NDK. The build script uses Bash, rsync and flock. The release key script also uses OpenSSL and keytool on Linux.

Run `npm ci` here, then `npx tsc --noEmit` to check the app. The web project has its own dependencies and build.

## Test the app like a user

Use the app yourself: look at the screen, decide what to do, tap, and check the result. [agent-device](https://github.com/callstack/agent-device) gives an agent the screen as a short text list, and each tap returns what changed. The Maestro flows in [`.maestro`](.maestro/README.md) replay fixed steps, so run them only as an extra check before a release.

The test tools are not in this repo. Give every session its own names and ports, so that sessions do not share a phone or a database.

1. Install agent-device once per machine: `npm i -g agent-device@0.22.12`.
2. Start a phone, a server with test data, and the app. Run `npm ci` in this directory first. `<worktree>` is the root of the repo, not `mobile`.

   ```sh
   T=<folder with the test tools>
   export AGENT_DEVICE_SESSION=<name>
   . $T/env.sh
   $T/redroid-up.sh <phone-name> <adb-port>
   $T/backend-up.sh <git-ref> <mongo-port> <server-port>
   node $T/seed.mjs http://127.0.0.1:<server-port> mongo-<server-port>
   $T/dev-loop.sh <adb-port> <metro-port> <worktree> <server-port>
   ```

   Repeat the first three lines in every new shell. `seed.mjs` prints the test sign-in. `dev-loop.sh` prints the Metro PID, which you need in step 4. It opens a debug app that loads its JavaScript from your worktree, so a saved change shows on the phone without an APK build.

3. Open the app and use it. Copy each `@e` reference exactly as the last output printed it, including a suffix such as `-s224246`.

   ```sh
   agent-device open in.srd.billing.test.dev --platform android --serial 127.0.0.1:<adb-port>
   agent-device press @e21-s224246 --settle                         # tap, then print what changed
   agent-device press @e21-s224246 --count 2 --interval-ms 80       # tap twice
   agent-device fill @e10-s224246 "20" --settle                     # replace the text in a field
   agent-device type "12.345" --delay-ms 150                        # type key by key in the focused field
   agent-device scroll down --settle
   agent-device back --system --settle                              # the Android back button
   agent-device snapshot -i                                         # list what is on the screen
   agent-device screenshot <file>.png
   ```

4. Stop everything you started.

   ```sh
   agent-device close
   $T/dev-loop-stop.sh <metro-pid>
   $T/backend-down.sh <server-port>
   $T/redroid-down.sh <phone-name>
   ```

While you test:

- Go beyond the expected path. Enter wrong amounts, go back halfway, tap twice, and use long names.
- Look at a screenshot of every screen you judge. The text list does not show layout, colours, or text that is cut off.
- If a tap prints `+0 -0`, or a button on the screenshot is not in the list, run `agent-device snapshot --raw`.
- Test odd amounts with `type`, because `fill` can skip the checks that run on each key.
- To press the back arrow of the app, use its `@e` reference. The label `Back` also matches the Android navigation bar.
- Before `agent-device keyboard dismiss`, check with `agent-device keyboard status` that the keyboard is open.
- The box "Open debugger to view warnings." belongs to the debug app. It is not a fault.
- Close the agent-device session before you run Maestro or `uiautomator dump`. Only one tool at a time can read the screen.
- Build a test APK only for the final check. An APK build slows every other session on the machine.

## Test APK

Start the local web server on port 3202. Connect the Android device with adb and run these commands in this directory.

```sh
adb reverse tcp:3202 tcp:3202
EXPO_PUBLIC_API_URL=http://127.0.0.1:3202 scripts/build-apk.sh test
adb install -r dist/srd-test.apk
```

The test app uses the debug key and the package name `in.srd.billing.test`. Only this variant permits HTTP. If you change the port, change it in both commands.

## Release APK

Use the origin of the HTTPS server, without the `/api` path. Replace the example host before you build.

```sh
EXPO_PUBLIC_API_URL=https://billing.example.com scripts/build-apk.sh release
```

The build writes `dist/srd-release.apk` (package `in.srd.billing`) and `dist/version.json`. See [Publish an update](#publish-an-update). The first build creates the signing key and password file in `~/.config/srd-app/`. Back up both files together in a secure location. Keep the same key for updates. Never commit either file.

Both builds use Gradle release mode and Hermes. The test APK contains only x86_64 for Redroid. The signed release contains arm64-v8a and x86_64. The script regenerates the Android project when Expo detects a native configuration or dependency change. Keep native changes in the Expo config or build scripts.

## Build folder

`scripts/build-apk.sh` copies this directory to `~/.cache/srd-app-build/test` or `~/.cache/srd-app-build/release` and builds there. All worktrees share these two folders, so a build in a new worktree reuses the compiled native code of the last build. The APK still lands in `dist/` of the worktree you started from.

- You do not need `npm ci` in the worktree to build an APK. The script installs packages in the build folder when `package-lock.json` changes.
- Two builds of the same variant wait for each other.
- To build from nothing, delete the folder of that variant. To use another location, set `SRD_BUILD_ROOT`. The script builds in `srd-app-build/` inside it.
- The script marks each folder it makes with `.srd-build-folder`. It stops before it copies anything if the folder has files but no marker.

## Shared code

- Import `api` from `@/data/api`. Hooks return the server's data field. The session supplies the store ID and Bearer token. A conflict refreshes the affected queries. Pass the error to `ErrorCard` to show the reload message.
- The app restores successful dashboard, daily totals, stores and unfiltered first-page queries from SQLite before mounting the screens. Synchronous reads avoid a second loading screen. The cache excludes credentials, edits, searches and later pages. Switching stores or signing out clears it. SecureStore holds the session.
- Mount `ItemSheet` and `CustomerSheet` with `open`, `onClose` and `onSaved`. Keep them mounted to retain unfinished input. Set `saveLabel` for the bill flow. The callback receives the saved record with its ID.
- Use `TabScreen` for the main action. The Home and Bills buttons target `/bill/new`. The bill flow supplies that route. The list tabs show the first page until the records screens land.

## Publish an update

1. In `release.json`, increase `versionCode` and `versionName` and write short, plain sentences in `changes`. Use three numbers for the version name, such as `1.4.0`.
2. Build the [release APK](#release-apk) from the approved commit with the same signing key. The build generates `dist/version.json` from the version, notes, APK size and SHA-256. Never edit it by hand.
3. Create a draft GitHub release for that commit with the tag `app-v<versionName>`. Upload `dist/srd-release.apk` as **srd-billing.apk** and upload **version.json** from the same build. Check the package, version and signing certificate before publishing.
4. Publish both files together as the latest release. Check that [the version file](https://github.com/dusariudaykumar/billing-and-inventory-mng-app/releases/latest/download/version.json) and [the APK](https://github.com/dusariudaykumar/billing-and-inventory-mng-app/releases/latest/download/srd-billing.apk) download without signing in. Compare the APK size and SHA-256 with the version file.

Home checks the latest release when it opens. Account → Check for updates makes a fresh check. The app compares Android build numbers, downloads from the specific tag shown to the user, checks the file and opens the Android installer. See [Update the app](INSTALL.md#update-the-app).

### Test an upgrade locally

Build two test APKs with the same API URL and `EXPO_PUBLIC_UPDATE_URL=http://127.0.0.1:8612/version.json`. Install the lower build first. Serve the higher build's `dist/test-version.json` as `/version.json` and its `dist/srd-test.apk` as `/srd-test.apk` on the same local port. Run `adb reverse tcp:8612 tcp:8612`. Open Home and follow the update steps. Check the version and selected store after reopening. Test builds without an update URL show the installed version only.
