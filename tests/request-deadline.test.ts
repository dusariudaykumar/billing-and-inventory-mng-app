import http from 'http';
import { AddressInfo } from 'net';
import { apiResolver } from 'next/dist/server/api-utils/node';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { withRequestDeadline } from '@/lib/request-deadline';

let releaseHandler: () => void;
let lateAnswer: Promise<{ threw: boolean }>;
let server: http.Server;
let baseUrl: string;

// A route that writes on PUT only, so its POST is a read, as sign-in is.
const slowRoute = {
  default: withRequestDeadline(
    async (_req, res) => {
      let finishLateAnswer: (result: { threw: boolean }) => void = () => {};
      lateAnswer = new Promise((resolve) => {
        finishLateAnswer = resolve;
      });
      await new Promise<void>((resolve) => {
        releaseHandler = resolve;
      });
      try {
        res.setHeader('x-late', 'yes');
        res.status(200).json({ success: true, late: true });
        finishLateAnswer({ threw: false });
      } catch {
        finishLateAnswer({ threw: true });
      }
    },
    { writingMethods: ['PUT'] }
  ),
};

beforeAll(async () => {
  server = http.createServer((req, res) =>
    apiResolver(
      req,
      res,
      {},
      slowRoute,
      {
        previewModeId: '',
        previewModeEncryptionKey: '',
        previewModeSigningKey: '',
      },
      false
    )
  );
  await new Promise<void>((resolve) =>
    server.listen(0, '127.0.0.1', () => resolve())
  );
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});

describe('a request that does not finish in time', () => {
  it('answers 503 within 10 seconds and drops the late answer without an error', async () => {
    const startedAt = Date.now();
    const response = await fetch(`${baseUrl}/slow`);
    const seconds = (Date.now() - startedAt) / 1000;

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      success: false,
      message: 'The database is not reachable. Try again in a minute.',
    });
    expect(response.headers.get('x-late')).toBeNull();
    expect(seconds).toBeLessThan(10);

    releaseHandler();
    expect(await lateAnswer).toEqual({ threw: false });
  }, 30_000);

  it('answers 503 to a POST of a route that writes nothing on POST', async () => {
    const response = await fetch(`${baseUrl}/slow`, { method: 'POST' });

    expect(response.status).toBe(503);
    expect((await response.json()).message).toBe(
      'The database is not reachable. Try again in a minute.'
    );

    releaseHandler();
    expect(await lateAnswer).toEqual({ threw: false });
  }, 30_000);

  it('answers a write 504 "may already be saved", because the handler goes on and may save it', async () => {
    const response = await fetch(`${baseUrl}/slow`, { method: 'PUT' });

    expect(response.status).toBe(504);
    expect(await response.json()).toEqual({
      success: false,
      message:
        'The server did not finish in time. The change may already be saved. Try again to check it safely.',
    });

    releaseHandler();
    expect(await lateAnswer).toEqual({ threw: false });
  }, 30_000);
});
