# Install the SRD Billing app on an Android phone

The app is not in the Play Store. You install the APK file by hand.

## Before you start

The app uses the live server at https://sri-ranga-rock-drills.vercel.app. The live server must run the new backend first. Do these steps in order:

1. Merge the pull request `feat/android-app` into `main`.
2. Wait until Vercel shows the new deployment as Ready.

Until then, the app cannot sign in.

## Install

1. Copy the file `srd-release.apk` to the phone. Use a USB cable, Google Drive or WhatsApp to yourself.
2. On the phone, open the file. Use the Files app, or tap the file in Drive or WhatsApp.
3. Android says that this source cannot install apps. Tap **Settings**.
4. Turn on **Allow from this source**. Then tap Back.
5. Tap **Install**.
6. If Play Protect shows a warning, tap **More details**, then **Install anyway**. The app is yours, so this is safe.
7. Tap **Open**.

## Sign in

1. Type the email and password that you use on the web app.
2. Tap **Sign in**.
3. Choose your store.

The app keeps you signed in. To change the store or to sign out, open **More**.

## Update the app

1. Get the new `srd-release.apk`.
2. Open it on the phone and tap **Update**. Do not uninstall the old app first. Your sign-in stays.

The new APK must be signed with the same key as the old APK. If the key is different, Android refuses the update.

The **Update available** offer in **More** is off for now. It needs a web address that holds a `version.json` file and the APK (`EXPO_PUBLIC_UPDATE_URL`). No host is chosen yet. Until a host is chosen, send the new APK by hand. `README.md` shows the format of `version.json`.

## The signing key

The build machine keeps two files in `~/.config/srd-app/`:

- `release.jks` is the signing key.
- `signing.properties` holds its password.

`scripts/signing-key.sh` makes them at the first release build. Back up both files together, in a safe place that is not this repository. Never commit them and never send them in chat.

If you lose either file, you cannot sign an update. Then every phone must uninstall the app and install a new APK. Uninstall removes the sign-in and the saved data on the phone. The bills on the server stay.

## Build a new release APK

Follow "Release APK" in `README.md`. In short, in the `mobile` folder:

```sh
npm ci
EXPO_PUBLIC_API_URL=https://sri-ranga-rock-drills.vercel.app scripts/build-apk.sh release
```

The result is `dist/srd-release.apk`. Before each new release, increase `versionCode` and `version` in `app.config.ts`. Android refuses an update with a lower `versionCode`.
