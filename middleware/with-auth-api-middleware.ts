import {
  DatabaseUnavailableError,
  isDatabaseUnavailable,
  markIfRouteWrites,
  sendErrorResponse,
} from '@/lib/api-error';
import dbConnect from '@/lib/dbConnect';
import { RouteWrites, withRequestDeadline } from '@/lib/request-deadline';
import { getRequestToken } from '@/lib/request-token';
import { verifyToken } from '@/lib/verifyToken';
import { getUserFromToken } from '@/models/users/user.service';
import { NextApiRequest, NextApiResponse } from 'next';

interface WithAuthOptions extends RouteWrites {
  // A route that waits on another service, such as an upload, must not get the database's 503 at 9 s.
  hasDatabaseDeadline?: boolean;
  // A removed user's token stays signed until it expires; routes that change who or what exists check the user is still there.
  requiresExistingUser?: boolean;
}

export function withAuth(
  handler: (req: NextApiRequest, res: NextApiResponse) => Promise<void>,
  {
    hasDatabaseDeadline = true,
    requiresExistingUser = false,
    writingMethods,
  }: WithAuthOptions
) {
  const authenticated = async (req: NextApiRequest, res: NextApiResponse) => {
    markIfRouteWrites(req, res, writingMethods);
    const token = getRequestToken(req);
    if (!token) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    try {
      req.user = verifyToken(token);
    } catch (error) {
      return res
        .status(401)
        .json({ success: false, message: 'Invalid or expired token' });
    }

    let isUserMissing = false;
    try {
      await dbConnect();
      isUserMissing =
        requiresExistingUser && !(await getUserFromToken(req.user.sub));
    } catch (error) {
      const beforeAnyWrite = isDatabaseUnavailable(error)
        ? new DatabaseUnavailableError(error)
        : error;
      return sendErrorResponse(res, beforeAnyWrite, 'API route error');
    }
    if (isUserMissing) {
      return res
        .status(401)
        .json({ success: false, message: 'Invalid or expired token' });
    }

    try {
      return await handler(req, res);
    } catch (error) {
      return sendErrorResponse(res, error, 'API route error');
    }
  };
  return hasDatabaseDeadline
    ? withRequestDeadline(authenticated, { writingMethods })
    : authenticated;
}
