// No imports: the unit tests run this file directly in Node.

const retryWaitsMs = [1000, 3000];
const lastRetryStartMs = 15000;

export function isNoReply(error: { status: unknown }) {
  return error.status === 'FETCH_ERROR' || error.status === 'TIMEOUT_ERROR';
}

function pause(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', finish);
      resolve();
    };
    const timer = setTimeout(finish, ms);
    signal.addEventListener('abort', finish);
  });
}

/** Sends a read that got no reply again. A write goes once: its first send may be saved, and most have no request key. */
export async function sendWithRetries<
  Result extends { error?: { status: unknown } },
>(
  send: () => Result | PromiseLike<Result>,
  { method = 'GET', signal }: { method?: string; signal: AbortSignal }
): Promise<Result> {
  const startedAt = Date.now();
  let result = await send();
  if (method !== 'GET') return result;
  for (const waitMs of retryWaitsMs) {
    if (!result.error || !isNoReply(result.error) || signal.aborted) break;
    // Time decides, since expo/fetch gives a timeout and a refused connection the same error name.
    if (Date.now() - startedAt + waitMs > lastRetryStartMs) break;
    await pause(waitMs, signal);
    if (signal.aborted) break;
    result = await send();
  }
  return result;
}
