import type { FetchBaseQueryError } from '@reduxjs/toolkit/query';

export type ApiError = {
  status: FetchBaseQueryError['status'];
  message: string;
  /** A stable name for the refusal, when the server sends one. */
  code?: string;
};

export const conflict =
  'This was changed on another device. Check the newer details and save again.';
// The server's generic stale-save refusal (lib/api-error.ts); its other 409s name what changed and stay as sent.
const serverStaleSaveMessage = 'Changed on another device. Reload.';

export function describeError(error: FetchBaseQueryError): ApiError {
  const status =
    error.status === 'PARSING_ERROR' ? error.originalStatus : error.status;
  if (typeof status !== 'number')
    return {
      status,
      message: 'Could not reach the server. Check your connection and try again.',
    };
  // The 503 sentence is decided copy; the server's database message is not for the shop.
  if (status === 503)
    return { status, message: 'The server is unavailable. Please try again.' };
  const data = error.data;
  const serverMessage =
    data &&
    typeof data === 'object' &&
    'message' in data &&
    typeof data.message === 'string'
      ? data.message.trim()
      : '';
  if (status === 409 && (!serverMessage || serverMessage === serverStaleSaveMessage))
    return { status, message: conflict };
  if (serverMessage) {
    const code =
      data && typeof data === 'object' && 'code' in data && typeof data.code === 'string'
        ? data.code
        : undefined;
    return { status, message: serverMessage, ...(code && { code }) };
  }
  return { status, message: 'The server could not finish this. Try again.' };
}
