import {
  DatabaseUnavailableError,
  isDatabaseUnavailable,
} from '@/lib/api-error';
import mongoose, { ClientSession } from 'mongoose';

/** Runs the work in one MongoDB transaction and retries write conflicts, as withTransaction does. */
export const runInTransaction = async <T>(
  work: (session: ClientSession) => Promise<T>
): Promise<T> => {
  const session = await mongoose.startSession();
  try {
    let result: T | undefined;
    await session.withTransaction(async () => {
      try {
        result = await work(session);
      } catch (error) {
        // withTransaction retries transient errors for 120 s; an unreachable database must fail fast with 503.
        if (isDatabaseUnavailable(error)) {
          throw new DatabaseUnavailableError(error);
        }
        throw error;
      }
    });
    return result as T;
  } finally {
    await session.endSession();
  }
};
