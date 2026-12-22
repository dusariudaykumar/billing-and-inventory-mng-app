import { fetch as download } from 'expo/fetch';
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

// A failure the download itself reported; its message is already a full sentence for the user.
export class UpdateDownloadError extends Error {}

const check = fetchBaseQuery({
  timeout: 10000,
  credentials: 'omit',
  cache: 'no-store',
});

export async function checkVersion(url: string, api: BaseQueryApi) {
  const result = await check(url, api, {});
  if (result.error) {
    const status =
      result.error.status === 'PARSING_ERROR'
        ? result.error.originalStatus
        : result.error.status;
    return {
      error: {
        status,
        message:
          typeof status === 'number'
            ? status === 200
              ? 'The update file is damaged. Try again later.'
              : 'Could not check for updates. Try again later.'
            : status === 'TIMEOUT_ERROR'
            ? 'The update check took too long. Check your connection and try again.'
            : 'Could not check for updates. Check your connection and try again.',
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
        message: 'The update file is damaged. Try again later.',
      },
    };
  }
  return { data: file.versionCode > Number(nativeBuildVersion) ? file : null };
}

const connectionLost =
  'Could not download the update. Check the internet connection and try again.';

export async function openInstaller(update: UpdateInfo, signal: AbortSignal) {
  const response = await download(update.apkUrl, {
    signal,
    credentials: 'omit',
  }).catch((cause: unknown) => {
    if (signal.aborted) throw cause;
    throw new UpdateDownloadError(connectionLost, { cause });
  });
  if (!response.ok)
    throw new UpdateDownloadError(
      'Could not download the update. Try again later.'
    );
  if (!response.body)
    throw new UpdateDownloadError('The update file is empty. Try again later.');
  const apk = new File(Paths.cache, 'srd-update.apk');
  apk.create({ overwrite: true });
  await response.body
    .pipeTo(apk.writableStream(), { signal })
    .catch((cause: unknown) => {
      if (signal.aborted) throw cause;
      throw new UpdateDownloadError(connectionLost, { cause });
    });
  if (!apk.size)
    throw new UpdateDownloadError('The update file is empty. Try again later.');
  if (signal.aborted) return;
  const grantReadPermission = 1;
  await startActivityAsync('android.intent.action.VIEW', {
    data: apk.contentUri,
    type: 'application/vnd.android.package-archive',
    flags: grantReadPermission,
  });
}
