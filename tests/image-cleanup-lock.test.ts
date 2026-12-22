import handler from '@/pages/api/cron/cleanup-cloudinary';
import { deleteOldFiles } from '@/lib/cloudinary';
import http from 'http';
import { AddressInfo } from 'net';
import { apiResolver } from 'next/dist/server/api-utils/node';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';

vi.mock('@/lib/cloudinary', () => ({
  deleteOldFiles: vi.fn(async () => ({
    success: true,
    deletedCount: 0,
    deletedIds: [],
  })),
}));

const previewProps = {
  previewModeId: 'test',
  previewModeEncryptionKey: 'test',
  previewModeSigningKey: 'test',
};
const server = http.createServer((req, res) =>
  apiResolver(req, res, {}, { default: handler }, previewProps, false)
);
let url: string;

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server.close();
});
beforeEach(() => {
  vi.mocked(deleteOldFiles).mockClear();
  vi.stubEnv('CRON_SECRET', 'right-secret');
});

const callCleanup = (authorization?: string) =>
  fetch(url, { headers: authorization ? { authorization } : {} });

it('runs the cleanup for the scheduled job, which sends the secret', async () => {
  expect((await callCleanup('Bearer right-secret')).status).toBe(200);
  expect(deleteOldFiles).toHaveBeenCalledTimes(1);
});

it.each([undefined, 'Bearer wrong-secret', 'right-secret'])(
  'refuses a caller with the authorization header %s and deletes nothing',
  async (authorization) => {
    expect((await callCleanup(authorization)).status).toBe(401);
    expect(deleteOldFiles).not.toHaveBeenCalled();
  }
);

it('refuses everyone while no secret is set', async () => {
  vi.stubEnv('CRON_SECRET', '');
  expect((await callCleanup('Bearer ')).status).toBe(401);
  expect((await callCleanup('Bearer undefined')).status).toBe(401);
  expect(deleteOldFiles).not.toHaveBeenCalled();
});
