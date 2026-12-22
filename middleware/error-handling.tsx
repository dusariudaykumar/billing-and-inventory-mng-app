'use client';

import {
  isFulfilled,
  isRejectedWithValue,
  Middleware,
  MiddlewareAPI,
} from '@reduxjs/toolkit';
import { toast } from 'sonner';

// A signed-out session check leads to sign-in; a stale item save shows its message in the edit box.
const HANDLED_IN_PAGE: [endpointName: string, status: number][] = [
  ['verifyUser', 401],
  ['updateInventoryItem', 409],
];

export const errorHandlingMiddleware: Middleware =
  (api: MiddlewareAPI) => (next) => (action: any) => {
    if (isRejectedWithValue(action)) {
      const data = action?.payload?.data;
      const isHandledInPage = HANDLED_IN_PAGE.some(
        ([endpointName, status]) =>
          action?.meta?.arg?.endpointName === endpointName &&
          action?.payload?.status === status
      );
      if (data?.message && !isHandledInPage) {
        // Forms toast the same message with it as the id, so it shows once.
        toast.error(data?.message, { id: data?.message });
      }
      if (data?.redirectToLogin) {
        window.location.href = `/login`;
      }
    }
    if (isFulfilled(action)) {
      if (action?.payload?.message) {
        toast.success(action?.payload?.message);
      }
    }
    return next(action);
  };
