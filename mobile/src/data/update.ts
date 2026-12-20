import { nativeBuildVersion } from 'expo-application';
import { File, Paths } from 'expo-file-system';
import { startActivityAsync } from 'expo-intent-launcher';
import { fetchBaseQuery, type BaseQueryApi } from '@reduxjs/toolkit/query';

export const updateUrl = process.env.EXPO_PUBLIC_UPDATE_URL;
export type UpdateInfo = {
  versionCode: number;
  versionName: string;
  apkUrl: string;
};

const check = fetchBaseQuery({
  timeout: 10000,
  credentials: 'omit',
  cache: 'no-store',
});

export async function checkVersion(url: string, api: BaseQueryApi) {
  const result = await check(url, api, {});
  if (result.error) {
    return {
      error: {
        status: result.error.status,
        message: 'Could not check for updates. Please try again.',
      },
    };
  }
  const file = result.data as UpdateInfo;
  if (
    !Number.isSafeInteger(file?.versionCode) ||
    file.versionCode < 1 ||
    typeof file.versionName !== 'string' ||
    !file.versionName.trim() ||
    typeof file.apkUrl !== 'string' ||
    !(
      file.apkUrl.startsWith('https://') ||
      (url.startsWith('http://127.0.0.1:') &&
        /^http:\/\/127\.0\.0\.1:\d+\//.test(file.apkUrl))
    )
  ) {
    return {
      error: {
        status: 'CUSTOM_ERROR' as const,
        message: 'The update file is invalid.',
      },
    };
  }
  return { data: file.versionCode > Number(nativeBuildVersion) ? file : null };
}

export async function openInstaller(update: UpdateInfo, signal: AbortSignal) {
  const apk = await File.downloadFileAsync(
    update.apkUrl,
    new File(Paths.cache, 'srd-update.apk'),
    { idempotent: true, signal }
  );
  if (signal.aborted) return;
  const grantReadPermission = 1;
  await startActivityAsync('android.intent.action.VIEW', {
    data: apk.contentUri,
    type: 'application/vnd.android.package-archive',
    flags: grantReadPermission,
  });
}
