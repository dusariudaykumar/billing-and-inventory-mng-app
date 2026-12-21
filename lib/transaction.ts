import {
  DatabaseUnavailableError,
  isDatabaseUnavailable,
  WriteOutcomeUnknownError,
} from '@/lib/api-error';
import logger from '@/lib/logger';
import mongoose, { ClientSession } from 'mongoose';

// withTransaction retries for 120 s; retries stop after 6 s so the request still answers within 10 s.
const TRANSACTION_BUDGET_MS = 6000;

const hasErrorLabel = (error: unknown, label: string) =>
  error instanceof mongoose.mongo.MongoError && error.hasErrorLabel(label);

/** A write conflict is retried; a lost connection before the commit is not, so it answers 503 at once. */
const isWriteConflict = (error: unknown) =>
  hasErrorLabel(error, 'TransientTransactionError') &&
  !isDatabaseUnavailable(error);

const throwIfOutOfTime = (deadline: number, error: unknown) => {
  if (Date.now() >= deadline) throw new DatabaseUnavailableError(error);
};

const runUntilCommitted = async <T>(
  session: ClientSession,
  work: (session: ClientSession) => Promise<T>,
  deadline: number
): Promise<T> => {
  for (;;) {
    session.startTransaction();
    let result: T;
    try {
      result = await work(session);
    } catch (error) {
      if (!isWriteConflict(error)) throw error;
      await session.abortTransaction();
      throwIfOutOfTime(deadline, error);
      continue;
    }

    for (;;) {
      try {
        await session.commitTransaction();
        return result;
      } catch (error) {
        // An unfinished commit keeps its writes locked until the server expires it, so it is retried even after a lost connection.
        if (hasErrorLabel(error, 'UnknownTransactionCommitResult')) {
          if (Date.now() >= deadline) throw new WriteOutcomeUnknownError(error);
          continue;
        }
        if (isWriteConflict(error)) {
          throwIfOutOfTime(deadline, error);
          break;
        }
        if (isDatabaseUnavailable(error)) {
          throw new WriteOutcomeUnknownError(error);
        }
        throw error;
      }
    }
  }
};

/** Runs the work in one MongoDB transaction, retrying write conflicts only within the time budget. */
export const runInTransaction = async <T>(
  work: (session: ClientSession) => Promise<T>
): Promise<T> => {
  const session = await mongoose.startSession();
  try {
    const result = await runUntilCommitted(
      session,
      work,
      Date.now() + TRANSACTION_BUDGET_MS
    );
    await session.endSession();
    return result;
  } catch (error) {
    const isConnectionLost =
      error instanceof WriteOutcomeUnknownError || isDatabaseUnavailable(error);
    if (!isConnectionLost) {
      await session.endSession();
      throw error;
    }
    // Ending the session aborts the transaction, which on a hung connection waits two socket timeouts; the 503 does not wait.
    session
      .endSession()
      .catch((endError) =>
        logger(endError, 'Ending a failed transaction session failed:')
      );
    throw error instanceof DatabaseUnavailableError ||
      error instanceof WriteOutcomeUnknownError
      ? error
      : new DatabaseUnavailableError(error);
  }
};
