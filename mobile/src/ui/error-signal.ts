// One failure (such as no connection) shows its error on each screen the worker opens; they share one vibration.
const sameFailureWindowMs = 30_000;
const lastSignalAt = new Map<string, number>();

/** True for the first error card of a failure; later cards with the same message within the window stay silent. */
export function claimErrorSignal(message: string, now: number) {
  const last = lastSignalAt.get(message) ?? -Infinity;
  if (now - last < sameFailureWindowMs) return false;
  lastSignalAt.set(message, now);
  return true;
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
