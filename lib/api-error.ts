import logger from '@/lib/logger';
import mongoose from 'mongoose';
import { NextApiResponse } from 'next';

export const DATABASE_UNAVAILABLE_MESSAGE =
  'The database is not reachable. Try again in a minute.';
export const WRITE_MAY_BE_SAVED_MESSAGE =
  'The server did not finish in time. The change may already be saved. Try again to check it safely.';
export const CHANGED_ON_ANOTHER_DEVICE_MESSAGE =
  'Changed on another device. Reload.';

/** A refusal the caller can act on, sent with its own status instead of 500. */
export class ApiRequestError extends Error {
  constructor(readonly status: 400 | 404 | 409 | 503, message: string) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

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

export const isWriteRequest = (method: string | undefined) =>
  !['GET', 'HEAD', 'OPTIONS'].includes(method ?? 'GET');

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
    return res
      .status(error.status)
      .json({ success: false, message: error.message });
  }
  logger(error, logContext);
  const mayBeSaved =
    error instanceof WriteOutcomeUnknownError ||
    (isWriteRequest(res.req?.method) &&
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
