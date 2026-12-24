import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';
import { sendWithRetries } from '../data/retry-read.ts';

type Reply = { data?: string; error?: { status: string | number } };

const noReply: Reply = { error: { status: 'FETCH_ERROR' } };
const timedOut: Reply = { error: { status: 'TIMEOUT_ERROR' } };
const saved: Reply = { data: 'ok' };

function server(...replies: Reply[]) {
  const sentAt: number[] = [];
  let now = 0;
  return {
    sentAt,
    send: async () => {
      sentAt.push(now);
      return replies[Math.min(sentAt.length, replies.length) - 1];
    },
    async passSeconds(seconds: number) {
      for (let second = 0; second < seconds; second++) {
        await new Promise(setImmediate);
        now += 1;
        mock.timers.tick(1000);
      }
      await new Promise(setImmediate);
    },
  };
}

beforeEach(() => {
  mock.timers.reset();
  mock.timers.enable({ apis: ['setTimeout'] });
});

test('a read without a reply is sent again after 1 s and then 3 s', async () => {
  const { send, sentAt, passSeconds } = server(noReply);
  const result = sendWithRetries(send, { signal: new AbortController().signal });
  await passSeconds(20);
  assert.deepEqual(sentAt, [0, 1, 4]);
  assert.equal(await result, noReply);
});

test('a read that waited until its timeout is not sent again', async () => {
  const { send, sentAt, passSeconds } = server(timedOut);
  const result = sendWithRetries(send, { signal: new AbortController().signal });
  await passSeconds(20);
  assert.deepEqual(sentAt, [0]);
  assert.equal(await result, timedOut);
});

test('a read stops at the first reply', async () => {
  const { send, sentAt, passSeconds } = server(noReply, saved);
  const result = sendWithRetries(send, {
    method: 'GET',
    signal: new AbortController().signal,
  });
  await passSeconds(20);
  assert.deepEqual(sentAt, [0, 1]);
  assert.equal(await result, saved);
});

test('a write is never sent again', async () => {
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    for (const reply of [noReply, timedOut]) {
      const { send, sentAt, passSeconds } = server(reply);
      const result = sendWithRetries(send, {
        method,
        signal: new AbortController().signal,
      });
      await passSeconds(20);
      assert.deepEqual(sentAt, [0], method);
      assert.equal(await result, reply);
    }
  }
});

test('an answer from the server is final, even a refusal', async () => {
  for (const status of [401, 404, 500, 503, 504, 'CUSTOM_ERROR']) {
    const { send, sentAt, passSeconds } = server({ error: { status } });
    const result = sendWithRetries(send, { signal: new AbortController().signal });
    await passSeconds(20);
    assert.deepEqual(sentAt, [0], String(status));
    assert.deepEqual(await result, { error: { status } });
  }
});

test('a dropped read stops at once and is not sent again', async () => {
  const { send, sentAt, passSeconds } = server(noReply);
  const dropped = new AbortController();
  const result = sendWithRetries(send, { signal: dropped.signal });
  await passSeconds(2);
  dropped.abort();
  assert.equal(await result, noReply);
  await passSeconds(20);
  assert.deepEqual(sentAt, [0, 1]);
});

test('a read dropped during its first send is not sent again', async () => {
  const dropped = new AbortController();
  dropped.abort();
  const { send, sentAt, passSeconds } = server(noReply);
  const result = sendWithRetries(send, { signal: dropped.signal });
  await passSeconds(20);
  assert.deepEqual(sentAt, [0]);
  assert.equal(await result, noReply);
});
