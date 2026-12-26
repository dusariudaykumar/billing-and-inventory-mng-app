import type { FetchBaseQueryError } from '@reduxjs/toolkit/query';

export type ApiError = {
  status: FetchBaseQueryError['status'];
  message: string;
  /** A stable name for the refusal, when the server sends one. */
  code?: string;
};

export const conflict =
  'This was changed on another device. Check the newer details and save again.';
// Codes the server sends with a refusal, so the app acts on it without reading the sentence.
const changedElsewhereCode = 'CHANGED_ON_ANOTHER_DEVICE';

export function isChangedElsewhere(error: { code?: string }) {
  return error.code === changedElsewhereCode;
}

/** A resent edit whose details differ from the ones saved under its request key. */
export function isEditKeyReused(error: { code?: string }) {
  return error.code === 'EDIT_REQUEST_KEY_REUSED';
}

export function isUsedInvoiceNumber(error: { code?: string }) {
  return error.code === 'INVOICE_NUMBER_USED';
}

/** The reply's sentence starts with the item's name, which tells which bill line it is about. */
export function isItemRemovedFromStock(error: { code?: string }) {
  return error.code === 'ITEM_REMOVED_FROM_STOCK';
}

/** No reply came, or the server's deadline (504) answered first: the write may still have been saved. */
export function isResultUnknown(error: object) {
  if (!('status' in error)) return false;
  return (
    error.status === 'FETCH_ERROR' ||
    error.status === 'TIMEOUT_ERROR' ||
    error.status === 504
  );
}

/** A 2xx reply cut off before its end tells nothing: a write may be saved, and a read is worth another try. */
export function cutReplyAsNoReply(
  error: FetchBaseQueryError
): FetchBaseQueryError {
  return error.status === 'PARSING_ERROR' && error.originalStatus < 300
    ? { status: 'FETCH_ERROR', error: error.error }
    : error;
}

// These say nothing about the bill: the request was stopped before the bill was looked at.
const refusalsBeforeTheBill = [401, 403, 408, 429];

/** A save that may have been made stays unconfirmed until a reply settles it: a save, or the server refusing the bill. */
export function isSaveUnconfirmed(
  wasUnconfirmed: boolean,
  error: { status: unknown }
) {
  if (isResultUnknown(error)) return true;
  const refusesTheBill =
    typeof error.status === 'number' &&
    error.status >= 400 &&
    error.status < 500 &&
    !refusalsBeforeTheBill.includes(error.status);
  return wasUnconfirmed && !refusesTheBill;
}

export function describeError(error: FetchBaseQueryError): ApiError {
  const status =
    error.status === 'PARSING_ERROR' ? error.originalStatus : error.status;
  if (typeof status !== 'number')
    return {
      status,
      message:
        'Could not reach the server. Check your connection and try again.',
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
  const code =
    data &&
    typeof data === 'object' &&
    'code' in data &&
    typeof data.code === 'string'
      ? data.code
      : undefined;
  if (status === 409 && code === changedElsewhereCode)
    return { status, message: conflict, code };
  if (serverMessage)
    return { status, message: serverMessage, ...(code && { code }) };
  return { status, message: 'The server could not finish this. Try again.' };
}
