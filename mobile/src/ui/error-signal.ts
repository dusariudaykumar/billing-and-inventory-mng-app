// One outage shows its error on each screen the worker opens, each in its own words; they share one vibration.
const sameOutageGapMs = 30_000;
const lastSeenAt = new Map<string, number>();

export type Failure = { status?: unknown; message: string };

/** No reply and a server error are outages whatever sentence a screen shows; a refusal is its own failure. */
export function outageKind({ status, message }: Failure) {
  if (status === 'FETCH_ERROR' || status === 'TIMEOUT_ERROR') return 'no reply';
  if (typeof status === 'number' && status >= 500) return 'server error';
  return message;
}

/** True for the first error card of an outage; it lasts while the same kind of failure keeps showing. */
export function claimErrorSignal(failure: Failure, now: number) {
  const kind = outageKind(failure);
  const last = lastSeenAt.get(kind) ?? -Infinity;
  lastSeenAt.set(kind, now);
  return now - last >= sameOutageGapMs;
}

/** A card signals when it first shows a message, when the message changes, or when a Retry tap failed again. */
export function isNewFailure({
  signalledMessage,
  message,
  retried,
}: {
  signalledMessage: string | null;
  message: string;
  retried: boolean;
}) {
  return retried || signalledMessage !== message;
}
