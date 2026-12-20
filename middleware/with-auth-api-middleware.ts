import { sendErrorResponse } from '@/lib/api-error';
import dbConnect from '@/lib/dbConnect';
import { withRequestDeadline } from '@/lib/request-deadline';
import { getRequestToken } from '@/lib/request-token';
import { verifyToken } from '@/lib/verifyToken';
import { NextApiRequest, NextApiResponse } from 'next';

interface WithAuthOptions {
  // A route that waits on another service, such as an upload, must not get the database's 503 at 9 s.
  hasDatabaseDeadline?: boolean;
}

export function withAuth(
  handler: (req: NextApiRequest, res: NextApiResponse) => Promise<void>,
  { hasDatabaseDeadline = true }: WithAuthOptions = {}
) {
  const authenticated = async (req: NextApiRequest, res: NextApiResponse) => {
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

    try {
      await dbConnect();
      return await handler(req, res);
    } catch (error) {
      return sendErrorResponse(res, error, 'API route error');
    }
  };
  return hasDatabaseDeadline
    ? withRequestDeadline(authenticated)
    : authenticated;
}
