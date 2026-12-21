'use client';

import {
  isFulfilled,
  isRejectedWithValue,
  Middleware,
  MiddlewareAPI,
} from '@reduxjs/toolkit';
import { toast } from 'sonner';

export const errorHandlingMiddleware: Middleware =
  (api: MiddlewareAPI) => (next) => (action: any) => {
    if (isRejectedWithValue(action)) {
      const data = action?.payload?.data;
      // A signed-out session check only leads to the sign-in page, so it shows no error.
      const isSignedOutCheck =
        action?.meta?.arg?.endpointName === 'verifyUser' &&
        action?.payload?.status === 401;
      if (data?.message && !isSignedOutCheck) {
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
