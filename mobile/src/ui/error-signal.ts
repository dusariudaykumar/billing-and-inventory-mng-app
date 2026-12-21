// One failure can show its error on several screens at once (each refetches); they share one vibration.
const sameFailureWindowMs = 1000;
let lastSignalAt = -Infinity;

/** True for the first error card of a failure; later cards within the window stay silent. */
export function claimErrorSignal(now: number) {
  if (now - lastSignalAt < sameFailureWindowMs) return false;
  lastSignalAt = now;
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
