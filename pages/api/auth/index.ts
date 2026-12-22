import { sendErrorResponse } from '@/lib/api-error';
import dbConnect from '@/lib/dbConnect';
import { withRequestDeadline } from '@/lib/request-deadline';
import {
  handleLogin,
  handleLogout,
  handleSignup,
  handleVerifyToken,
} from '@/models/users/user.controller';
import { NextApiRequest, NextApiResponse } from 'next';

async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    await dbConnect();
  } catch (error) {
    return sendErrorResponse(res, error, 'Auth database connection error');
  }
  switch (req.method) {
    case 'POST': // Login
      return handleLogin(req, res);
    case 'PUT': // Signup
      return handleSignup(req, res);
    case 'GET': // Verify Token
      return handleVerifyToken(req, res);
    case 'DELETE': // Logout
      return handleLogout(req, res);
    default:
      res.setHeader('Allow', ['POST', 'PUT', 'GET', 'DELETE']);
      return res
        .status(405)
        .json({ success: false, message: `Method ${req.method} not allowed.` });
  }
}

// Sign-in (POST), verify (GET) and sign-out (DELETE) write nothing to the database; sign-up (PUT) adds a user.
export default withRequestDeadline(handler, { writingMethods: ['PUT'] });
