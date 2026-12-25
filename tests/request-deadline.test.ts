import http from 'http';
import { AddressInfo } from 'net';
import { apiResolver } from 'next/dist/server/api-utils/node';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  REQUEST_DEADLINE_MS,
  withRequestDeadline,
} from '@/lib/request-deadline';

let releaseHandler: () => void;
let lateAnswer: Promise<{ threw: boolean }>;
let server: http.Server;
let baseUrl: string;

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
    const response = await fetch(`${baseUrl}/slow`);

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      success: false,
      message: 'The database is not reachable. Try again in a minute.',
    });
    expect(REQUEST_DEADLINE_MS).toBeLessThan(10_000);

    releaseHandler();
    expect(await lateAnswer).toEqual({ threw: false });
  });
});
