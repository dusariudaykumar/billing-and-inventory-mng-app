import logger from '@/lib/logger';
import mongoose from 'mongoose';
import { NextApiResponse } from 'next';

export const DATABASE_UNAVAILABLE_MESSAGE =
  'The database is not reachable. Try again in a minute.';
export const CHANGED_ON_ANOTHER_DEVICE_MESSAGE =
  'Changed on another device. Reload.';
/** Sent with a stale save's 409, so clients reload without reading the sentence. */
export const CHANGED_ON_ANOTHER_DEVICE_CODE = 'CHANGED_ON_ANOTHER_DEVICE';

/** A refusal the caller can act on, sent with its own status instead of 500. */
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

export class DatabaseUnavailableError extends Error {
  constructor(cause: unknown) {
    super(DATABASE_UNAVAILABLE_MESSAGE, { cause });
    this.name = 'DatabaseUnavailableError';
  }
}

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

/** Refusals keep their status; an unreachable database is 503 so clients keep their session; the rest is 500. */
export const sendErrorResponse = (
  res: NextApiResponse,
  error: unknown,
  logContext: string
) => {
  if (error instanceof ApiRequestError) {
    return res
      .status(error.status)
      .json({
        success: false,
        message: error.message,
        ...(error.code && { code: error.code }),
      });
  }
  logger(error, logContext);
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
