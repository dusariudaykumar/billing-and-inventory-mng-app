import logger from '@/lib/logger';
import mongoose from 'mongoose';
import { NextApiRequest, NextApiResponse } from 'next';

export const DATABASE_UNAVAILABLE_MESSAGE =
  'The database is not reachable. Try again in a minute.';
export const WRITE_MAY_BE_SAVED_MESSAGE =
  'The server did not finish in time. The change may already be saved. Try again to check it safely.';
export const CHANGED_ON_ANOTHER_DEVICE_MESSAGE =
  'Changed on another device. Reload.';

// Codes the app reads instead of matching the sentence.
export const INVOICE_NUMBER_USED_CODE = 'INVOICE_NUMBER_USED';
export const CHANGED_ON_ANOTHER_DEVICE_CODE = 'CHANGED_ON_ANOTHER_DEVICE';
export const ITEM_REMOVED_FROM_STOCK_CODE = 'ITEM_REMOVED_FROM_STOCK';

/** A refusal the caller can act on, sent with its own status instead of 500, and a code when the app acts on it. */
export class ApiRequestError extends Error {
  constructor(
    readonly status: 400 | 404 | 409 | 503,
    message: string,
    readonly code?: string
  ) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

export const changedOnAnotherDeviceError = () =>
  new ApiRequestError(
    409,
    CHANGED_ON_ANOTHER_DEVICE_MESSAGE,
    CHANGED_ON_ANOTHER_DEVICE_CODE
  );

/** The database failed where nothing was written: before the handler, or in a transaction before its commit. */
export class DatabaseUnavailableError extends Error {
  constructor(cause: unknown) {
    super(DATABASE_UNAVAILABLE_MESSAGE, { cause });
    this.name = 'DatabaseUnavailableError';
  }
}

/** A commit whose result the server could not learn: the change may be saved. */
export class WriteOutcomeUnknownError extends Error {
  constructor(cause: unknown) {
    super(WRITE_MAY_BE_SAVED_MESSAGE, { cause });
    this.name = 'WriteOutcomeUnknownError';
  }
}

export type WritingMethod = 'POST' | 'PUT' | 'PATCH' | 'DELETE';

const requestsThatMayWrite = new WeakSet<NextApiResponse>();

/** Records, from the route's own list of methods that write, whether this request may write to the database. */
export const markIfRouteWrites = (
  req: NextApiRequest,
  res: NextApiResponse,
  writingMethods: readonly WritingMethod[]
) => {
  if (writingMethods.includes(req.method as WritingMethod)) {
    requestsThatMayWrite.add(res);
  }
};

export const mayRequestWrite = (res: NextApiResponse) =>
  requestsThatMayWrite.has(res);

// Server selection is left out: a retried write that finds no server throws it and drops the first try's error.
const NOTHING_WRITTEN_ERRORS = [
  DatabaseUnavailableError,
  mongoose.mongo.MongoNotConnectedError,
  mongoose.mongo.MongoTopologyClosedError,
];

const DATABASE_UNAVAILABLE_ERRORS = [
  DatabaseUnavailableError,
  mongoose.Error.MongooseServerSelectionError,
  mongoose.mongo.MongoServerSelectionError,
  mongoose.mongo.MongoNetworkError,
  mongoose.mongo.MongoNotConnectedError,
  mongoose.mongo.MongoTopologyClosedError,
];

export const isDatabaseUnavailable = (error: unknown): boolean => {
  let current = error;
  while (current instanceof Error) {
    if (DATABASE_UNAVAILABLE_ERRORS.some((type) => current instanceof type)) {
      return true;
    }
    current = current.cause;
  }
  return false;
};

/** Refusals keep their status; a write that may be saved is 504; an unreachable database is 503 so clients keep their session; the rest is 500. */
export const sendErrorResponse = (
  res: NextApiResponse,
  error: unknown,
  logContext: string
) => {
  if (error instanceof ApiRequestError) {
    return res.status(error.status).json({
      success: false,
      message: error.message,
      ...(error.code && { code: error.code }),
    });
  }
  logger(error, logContext);
  const mayBeSaved =
    error instanceof WriteOutcomeUnknownError ||
    (mayRequestWrite(res) &&
      isDatabaseUnavailable(error) &&
      !NOTHING_WRITTEN_ERRORS.some((type) => error instanceof type));
  if (mayBeSaved) {
    return res
      .status(504)
      .json({ success: false, message: WRITE_MAY_BE_SAVED_MESSAGE });
  }
  if (isDatabaseUnavailable(error)) {
    return res
      .status(503)
      .json({ success: false, message: DATABASE_UNAVAILABLE_MESSAGE });
  }
  return res.status(500).json({
    success: false,
    message: 'Something went wrong. Please try again.',
  });
};
