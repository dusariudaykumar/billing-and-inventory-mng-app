import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';
import { sendWithRetries } from '../data/retry-read.ts';

type Reply = { data?: string; error?: { status: string | number } };

const noReply: Reply = { error: { status: 'FETCH_ERROR' } };
const stopped: Reply = { error: { status: 'TIMEOUT_ERROR' } };
const loaded: Reply = { data: 'ok' };

/** Answers each send with the next reply after its seconds; the last one repeats. */
function server(...answers: { after: number; reply: Reply }[]) {
  const sentAt: number[] = [];
  let now = 0;
  return {
    sentAt,
    send: () => {
      const { after, reply } =
        answers[Math.min(sentAt.length, answers.length - 1)];
      sentAt.push(now);
      return new Promise<Reply>((resolve) =>
        setTimeout(() => resolve(reply), after * 1000)
      );
    },
    async passSeconds(seconds: number) {
      for (let second = 0; second < seconds; second++) {
        mock.timers.tick(0);
        await new Promise(setImmediate);
        now += 1;
        mock.timers.tick(1000);
        await new Promise(setImmediate);
      }
    },
  };
}

function sendUntilDone(
  { send }: ReturnType<typeof server>,
  options: { method?: string; signal?: AbortSignal } = {}
) {
  const done = { at: -1, result: undefined as Reply | undefined };
  void sendWithRetries(send, {
    signal: new AbortController().signal,
    ...options,
  }).then((result) => {
    done.at = Date.now() / 1000;
    done.result = result;
  });
  return done;
}

beforeEach(() => {
  mock.timers.reset();
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
});

test('without a network a read is sent three times and fails after 4 s', async () => {
  const radioOff = server({ after: 0, reply: noReply });
  const done = sendUntilDone(radioOff);
  await radioOff.passSeconds(60);
  assert.deepEqual(radioOff.sentAt, [0, 1, 4]);
  assert.deepEqual(done, { at: 4, result: noReply });
});

test('a read lost in a dead connection loads on its second send', async () => {
  const deadConnection = server(
    { after: 12, reply: noReply },
    { after: 1, reply: loaded }
  );
  const done = sendUntilDone(deadConnection);
  await deadConnection.passSeconds(60);
  assert.deepEqual(deadConnection.sentAt, [0, 13]);
  assert.deepEqual(done, { at: 14, result: loaded });
});

test('a server that stays silent gets two sends, not three', async () => {
  const silent = server({ after: 12, reply: noReply });
  const done = sendUntilDone(silent);
  await silent.passSeconds(60);
  assert.deepEqual(silent.sentAt, [0, 13]);
  assert.deepEqual(done, { at: 25, result: noReply });
});

test('no send starts later than 15 s after the first, whatever the error is called', async () => {
  for (const reply of [noReply, stopped]) {
    const lastChance = server({ after: 14, reply });
    sendUntilDone(lastChance);
    await lastChance.passSeconds(60);
    assert.deepEqual(lastChance.sentAt, [0, 15]);

    const tooLate = server({ after: 15, reply });
    const done = sendUntilDone(tooLate);
    const startedAt = Date.now() / 1000;
    await tooLate.passSeconds(60);
    assert.deepEqual(tooLate.sentAt, [0]);
    assert.deepEqual(done, { at: startedAt + 15, result: reply });
  }
});

test('a write is sent once, however fast or slowly it fails', async () => {
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    for (const after of [0, 12]) {
      const failing = server({ after, reply: noReply });
      const done = sendUntilDone(failing, { method });
      await failing.passSeconds(60);
      assert.deepEqual(failing.sentAt, [0], method);
      assert.equal(done.result, noReply);
    }
  }
});

test('an answer from the server is final, even a refusal', async () => {
  for (const status of [401, 404, 500, 503, 504, 'CUSTOM_ERROR']) {
    const refusal = { error: { status } };
    const refusing = server({ after: 0, reply: refusal });
    const done = sendUntilDone(refusing);
    await refusing.passSeconds(60);
    assert.deepEqual(refusing.sentAt, [0], String(status));
    assert.equal(done.result, refusal);
  }
});

test('a dropped read stops at once and is not sent again', async () => {
  const radioOff = server({ after: 0, reply: noReply });
  const dropped = new AbortController();
  const done = sendUntilDone(radioOff, { signal: dropped.signal });
  await radioOff.passSeconds(2);
  dropped.abort();
  await radioOff.passSeconds(60);
  assert.deepEqual(radioOff.sentAt, [0, 1]);
  assert.deepEqual(done, { at: 2, result: noReply });
});

test('a read dropped during its first send is not sent again', async () => {
  const slow = server({ after: 3, reply: noReply });
  const dropped = new AbortController();
  const done = sendUntilDone(slow, { signal: dropped.signal });
  await slow.passSeconds(1);
  dropped.abort();
  await slow.passSeconds(60);
  assert.deepEqual(slow.sentAt, [0]);
  assert.equal(done.result, noReply);
});
