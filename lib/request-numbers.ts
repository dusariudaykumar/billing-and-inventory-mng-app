import { ApiRequestError } from '@/lib/api-error';

/** A number field of a request body as a number; text such as "12.5" is read as its number, anything else is refused. */
export const parseRequestNumber = (value: unknown, fieldName: string) => {
  const parsed =
    typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (typeof parsed !== 'number' || !Number.isFinite(parsed)) {
    throw new ApiRequestError(400, `The ${fieldName} must be a number.`);
  }
  return parsed;
};

/** As parseRequestNumber, for a field the request may leave out. */
export const parseOptionalRequestNumber = (value: unknown, fieldName: string) =>
  value === undefined ? undefined : parseRequestNumber(value, fieldName);

export const refuseBelowZero = (value: number | undefined, message: string) => {
  if (value !== undefined && value < 0) throw new ApiRequestError(400, message);
};
