// No imports: the unit tests run this file directly in Node.

const tickMs = 5000;
const ticksBeforeCheck = [1, 2, 4, 8];
const longestWaitTicks = 12;

/** 'loading' means that a query which failed for want of a server is already being sent again. */
export type Outage = 'none' | 'loading' | 'failed';

export function describeOutage(failedQueryStatuses: unknown[]): Outage {
  if (failedQueryStatuses.length === 0) return 'none';
  return failedQueryStatuses.includes('pending') ? 'loading' : 'failed';
}

/** During an outage, asks the server after 5, 10, 20, 40 and then every 60 s; the waits count only while nothing loads. */
export function startOfflineCheck({
  readOutage,
  askServer,
}: {
  readOutage: () => Outage;
  askServer: () => PromiseLike<unknown>;
}) {
  let checksSent = 0;
  let ticksWaited = 0;
  let isAsking = false;
  const timer = setInterval(async () => {
    const outage = readOutage();
    if (outage === 'none') {
      checksSent = 0;
      ticksWaited = 0;
      return;
    }
    if (outage === 'loading' || isAsking) return;
    ticksWaited += 1;
    const ticksNeeded = ticksBeforeCheck[checksSent] ?? longestWaitTicks;
    if (ticksWaited < ticksNeeded) return;
    checksSent += 1;
    ticksWaited = 0;
    isAsking = true;
    await askServer();
    isAsking = false;
  }, tickMs);
  return () => clearInterval(timer);
}
