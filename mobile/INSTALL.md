# Install the SRD Billing app on an Android phone

Install the first copy from GitHub. From version 1.4.0, the app can download its own updates.

## Before you start

The app uses the live server at https://sri-ranga-rock-drills.vercel.app. The live server already runs the backend that the app needs, so the app can sign in as soon as it is installed.

## Install

1. On the phone, [download SRD Billing](https://github.com/dusariudaykumar/billing-and-inventory-mng-app/releases/latest/download/srd-billing.apk).
2. Open `srd-billing.apk` from Downloads.
3. If Android asks, tap **Settings**, turn on **Allow from this source** for the app that opened the file, then go back.
4. Tap **Install**, then **Open**.

## Sign in

1. Type the email and password that you use on the web app.
2. Tap **Sign in**.
3. Choose your store.

The app keeps you signed in for 7 days. After 7 days, it asks you to sign in again. The website does the same. To change the store or to sign out, open **More**.

## Add a user

Nobody can sign up alone. A person who is already signed in adds each new user.

First, the owner approves the new person's email:

1. Sign in to https://vercel.com and open the project of the live server.
2. Open **Settings**, then **Environment Variables**.
3. Find `APPROVED_EMAILS` and tap **Edit**.
4. Add the new email at the end. Put a comma between two emails, for example `ravi@gmail.com, sita@gmail.com`. Spaces and capital letters do not matter.
5. Tap **Save**.
6. Open **Deployments**. On the deployment marked **Current**, open the **...** menu and tap **Redeploy**. The new list starts to work when the redeploy is ready.

Then add the user:

- In the app, open **More**, then **Add a user**.
- On the website, open the menu with your name at the bottom of the side bar, then **Add a user**.

Type the name, the email and a password. The new user signs in with that email and password.

A new, empty database has no user. No screen can make the first user, so the first user is made directly in the database. The live database already has users.

## Update the app

If the phone has version 1.3.0 or earlier, follow the install steps once more after 1.4.0 is published. Keep the old app installed and tap **Update**. This keeps your sign-in and saved data.

1. Tap **Update available** on Home or the person icon on Home, then **Check for updates** under **App**.
2. Review the new version, download size and changes. Tap **Later** to hide this notice until tomorrow. You can still check manually.
3. Tap **Update now**. To stop the download, tap **Cancel download**.
4. If Android asks, open **Settings** and allow installs from **SRD Billing**. Return to the app. Tap **Install update** if needed.
5. Tap **Update** in Android. Reopen SRD Billing. Check the version in **Account**.

If a check or download fails, tap **Retry**. If Android refuses the update, keep the app installed and ask the owner to check the signing key.

## The signing key

The build machine keeps two files in `~/.config/srd-app/`:

- `release.jks` is the signing key.
- `signing.properties` holds its password.

`scripts/signing-key.sh` makes them at the first release build. Back up both files together, in a safe place that is not this repository. Never commit them and never send them in chat.

If you lose either file, you cannot sign an update. Then every phone must uninstall the app and install a new APK. Uninstall removes the sign-in and the saved data on the phone. The bills on the server stay.

## Build a new release APK

Follow "Release APK" in `README.md`. In short, in the `mobile` folder:

```sh
EXPO_PUBLIC_API_URL=https://sri-ranga-rock-drills.vercel.app scripts/build-apk.sh release
```

Set the new version, build number and changes in `release.json` before building. [Publish the APK and version file together](README.md#publish-an-update).
