import { z } from 'zod';

export const release = z.object({
  versionCode: z.int().positive(),
  versionName: z.string().regex(/^\d+\.\d+\.\d+$/),
  changes: z.array(z.string().trim().min(1)).min(1),
  size: z.int().positive(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
});

export type UpdateInfo = z.infer<typeof release>;

const releases = 'https://github.com/dusariudaykumar/billing-and-inventory-mng-app/releases';
export const latestRelease = releases + '/latest/download/version.json';

export function apkUrl(version: string, source: string) {
  // Pin the download to the version the worker saw, even if another release goes live.
  if (source === latestRelease)
    return releases + '/download/app-v' + version + '/srd-billing.apk';
  return new URL('srd-test.apk', source).href;
}

export function readUpdate(value: unknown, installed: string | null) {
  const parsed = release.safeParse(value);
  if (!parsed.success || !installed || !Number.isSafeInteger(Number(installed)))
    return {
      error: {
        status: 'CUSTOM_ERROR' as const,
        message: 'Could not read the update details. Try again later.',
      },
    };
  return { data: parsed.data.versionCode > Number(installed) ? parsed.data : null };
}
