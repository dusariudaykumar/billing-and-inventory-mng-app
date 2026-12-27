import { applicationId, nativeBuildVersion } from 'expo-application';
import { File, Paths } from 'expo-file-system';
import { startActivityAsync } from 'expo-intent-launcher';
import { fetchBaseQuery, type BaseQueryApi } from '@reduxjs/toolkit/query';
import { apkUrl, latestRelease, readUpdate, type UpdateInfo } from './release';

export const updateUrl =
  applicationId === 'in.srd.billing' ? latestRelease : process.env.EXPO_PUBLIC_UPDATE_URL;

export class UpdateDownloadError extends Error {}

const check = fetchBaseQuery({
  timeout: 10000,
  credentials: 'omit',
  cache: 'no-store',
});

export async function checkVersion(url: string, api: BaseQueryApi) {
  const result = await check(url, api, {});
  if (!result.error) return readUpdate(result.data, nativeBuildVersion);
  const status =
    result.error.status === 'PARSING_ERROR'
      ? result.error.originalStatus
      : result.error.status;
  return {
    error: {
      status,
      message:
        typeof status === 'number'
          ? 'Could not check for updates. Try again later.'
          : 'Could not check for updates. Check your connection and try again.',
    },
  };
}

async function matchesRelease(apk: File, update: UpdateInfo) {
  return (
    apk.exists && apk.size === update.size && (await apk.digest('SHA-256')) === update.sha256
  );
}

export async function downloadUpdate(
  source: string,
  update: UpdateInfo,
  signal: AbortSignal,
  onProgress: (percent: number) => void
) {
  const apk = new File(Paths.cache, 'srd-update.apk');
  // Android can send the worker to Settings for permission. Reuse the verified file on return.
  if (await matchesRelease(apk, update)) return apk;
  if (Paths.availableDiskSpace + (apk.size ?? 0) < update.size)
    throw new UpdateDownloadError('Free up space on your phone and try again.');
  await File.downloadFileAsync(apkUrl(update.versionName, source), apk, {
    idempotent: true,
    signal,
    onProgress: ({ bytesWritten }) => {
      onProgress(Math.min(100, Math.floor((bytesWritten * 100) / update.size)));
    },
  }).catch((cause: unknown) => {
    throw new UpdateDownloadError(
      'Could not download the update. Check your connection and try again.',
      { cause }
    );
  });
  if (!(await matchesRelease(apk, update)))
    throw new UpdateDownloadError('The download is damaged. Try again.');
  return apk;
}

export async function openInstaller(apk: File) {
  const grantReadPermission = 1;
  await startActivityAsync('android.intent.action.VIEW', {
    data: apk.contentUri,
    type: 'application/vnd.android.package-archive',
    flags: grantReadPermission,
  });
}
