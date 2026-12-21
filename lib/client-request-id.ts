import { createHash } from 'crypto';
import escapeRegExp from 'lodash/escapeRegExp';

/** The key a client sends so that a retried save is applied once. */
export const isClientRequestId = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= 100;

export const CLIENT_REQUEST_ID_MESSAGE =
  'clientRequestId must be text of 1 to 100 characters.';

/** A short hash of the details a key was first sent with, so the same key with other details is refused. */
export const fingerprintOf = (details: unknown) =>
  createHash('sha256')
    .update(JSON.stringify(details))
    .digest('hex')
    .slice(0, 16);

// A kept key is "<key>#<fingerprint>"; keys kept before fingerprints existed are bare and always replay.
const keptWithFingerprintPattern = (clientRequestId: string) =>
  new RegExp(`^${escapeRegExp(clientRequestId)}#[0-9a-f]{16}$`);

export const toKeptRequestId = (clientRequestId: string, fingerprint: string) =>
  `${clientRequestId}#${fingerprint}`;

/** Values for a $nin filter that match any kept entry of this key. */
export const keptEntriesOf = (clientRequestId: string) => [
  clientRequestId,
  keptWithFingerprintPattern(clientRequestId),
];

export const matchKeptRequest = (
  keptIds: string[] | undefined,
  clientRequestId: string,
  fingerprint: string
): 'new' | 'same' | 'different' => {
  const sameEntry = toKeptRequestId(clientRequestId, fingerprint);
  if (
    keptIds?.some((entry) => entry === clientRequestId || entry === sameEntry)
  ) {
    return 'same';
  }
  const otherEntryPattern = keptWithFingerprintPattern(clientRequestId);
  return keptIds?.some((entry) => otherEntryPattern.test(entry))
    ? 'different'
    : 'new';
};
