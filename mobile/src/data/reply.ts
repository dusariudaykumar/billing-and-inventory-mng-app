import type { ApiError } from './api-error.ts';

type Reply = { success?: boolean; data?: unknown; message?: string } | null;

// A DELETE reply carries no data, so it reads as null: RTK Query treats undefined data as a broken base query,
// in development builds only.
export function readReply(
  reply: unknown,
  { method, endpoint }: { method?: string; endpoint: string }
): { data: unknown; error?: undefined } | { error: ApiError } {
  const response = reply as Reply;
  const hasNoData = response?.data == null && method !== 'DELETE' && endpoint !== 'signup';
  if (!response?.success || hasNoData) {
    return {
      error: {
        status: 'CUSTOM_ERROR',
        message: response?.message || 'The server sent an incomplete reply. Try again.',
      },
    };
  }
  if (endpoint === 'signup') return { data: response.message };
  return { data: response.data ?? null };
}
