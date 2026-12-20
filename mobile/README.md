# SRD Billing for Android

Use Node 22.13 or later in the Node 22 series, JDK 17 and the Android SDK. Set `JAVA_HOME` and `ANDROID_HOME`. Accept the Android SDK licences. Gradle installs missing Android build tools and the NDK. The release key script uses Bash, OpenSSL, flock and keytool on Linux.

Run `npm ci` here, then `npx tsc --noEmit` to check the app. The web project has its own dependencies and build.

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

The result is `dist/srd-release.apk` with package name `in.srd.billing`. The first build creates the signing key and password file in `~/.config/srd-app/`. Back up both files together in a secure location. Keep the same key for updates. Never commit either file.

Both builds use Gradle release mode and Hermes. The test APK contains only x86_64 for Redroid. The signed release contains arm64-v8a and x86_64. The script regenerates the Android project when Expo detects a native configuration or dependency change. Keep native changes in the Expo config or build scripts.

## Shared code

- Import `api` from `@/data/api`. Hooks return the server's data field. The session supplies the store ID and Bearer token. A conflict refreshes the affected queries. Pass the error to `ErrorCard` to show the reload message.
- The app restores successful dashboard, daily totals, stores and unfiltered first-page queries from SQLite before mounting the screens. Synchronous reads avoid a second loading screen. The cache excludes credentials, edits, searches and later pages. Switching stores or signing out clears it. SecureStore holds the session.
- Mount `ItemSheet` and `CustomerSheet` with `open`, `onClose` and `onSaved`. Keep them mounted to retain unfinished input. Set `saveLabel` for the bill flow. The callback receives the saved record with its ID.
- Use `TabScreen` for the main action. The Home and Bills buttons target `/bill/new`. The bill flow supplies that route. The list tabs show the first page until the records screens land.

## Offer an update

Set `EXPO_PUBLIC_UPDATE_URL` at build time to an HTTPS JSON file. Leave it empty to show only the installed version. For a test APK, the file and APK can also use `http://127.0.0.1:<port>` through adb reverse.

```json
{
  "versionCode": 2,
  "versionName": "1.0.1",
  "apkUrl": "https://billing.example.com/srd-release.apk"
}
```

Increase `android.versionCode` and set `version` in the Expo config for each release. Publish the new signed APK first, then the matching JSON. Open More to check for updates. Tap Download update and approve installation in Android.
