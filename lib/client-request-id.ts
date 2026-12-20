/** The key a client sends so that a retried save is applied once. */
export const isClientRequestId = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= 100;

export const CLIENT_REQUEST_ID_MESSAGE =
  'clientRequestId must be text of 1 to 100 characters.';
