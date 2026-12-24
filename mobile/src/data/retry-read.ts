// No imports: the unit tests run this file directly in Node.

const retryWaitsMs = [1000, 3000];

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

/** Sends a failed read again. A write goes once: its first send may be saved, and most have no request key. */
export async function sendWithRetries<
  Result extends { error?: { status: unknown } },
>(
  send: () => Result | PromiseLike<Result>,
  { method = 'GET', signal }: { method?: string; signal: AbortSignal }
): Promise<Result> {
  let result = await send();
  if (method !== 'GET') return result;
  for (const waitMs of retryWaitsMs) {
    // After a timeout the worker has waited long enough: the error shows, and the offline check asks again.
    if (result.error?.status !== 'FETCH_ERROR' || signal.aborted) break;
    await pause(waitMs, signal);
    if (signal.aborted) break;
    result = await send();
  }
  return result;
}
