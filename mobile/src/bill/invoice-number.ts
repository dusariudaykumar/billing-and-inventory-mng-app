// No imports: the unit tests run this file directly in Node.

const mostBillNumberLength = 20;

export function billNumberError(text: string) {
  const trimmed = text.trim();
  return trimmed && trimmed.length <= mostBillNumberLength
    ? undefined
    : `Enter an invoice number of at most ${mostBillNumberLength} characters.`;
}

export type NextNumberQuery = {
  currentData?: string | null;
  isFetching: boolean;
  error?: { message: string };
};

/** The number a new bill shows: the one the shop typed, else the server's next free number. */
export function invoiceNumberStatus(
  typed: string | null,
  next: NextNumberQuery
): { number: string | null; loading: boolean; error?: { message: string } } {
  if (typed !== null) return { number: typed, loading: false };
  if (next.error) {
    return { number: null, loading: next.isFetching, error: next.error };
  }
  // A number from before a refetch may already be used, so none is shown until the reply.
  if (next.isFetching) return { number: null, loading: true };
  return { number: next.currentData ?? null, loading: false };
}
