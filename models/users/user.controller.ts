import {
  DATABASE_UNAVAILABLE_MESSAGE,
  isDatabaseUnavailable,
} from '@/lib/api-error';
import { getRequestToken } from '@/lib/request-token';
import { verifyToken } from '@/lib/verifyToken';
import { serialize } from 'cookie';
import { NextApiRequest, NextApiResponse } from 'next';
import {
  authenticateUser,
  getUserFromToken,
  registerUser,
} from './user.service';

/** An unreachable database is 503, so the web and the phone keep their session instead of signing out. */
const sendAuthError = (
  res: NextApiResponse,
  error: Error,
  refusalStatus: 401 | 403
) => {
  if (isDatabaseUnavailable(error)) {
    return res
      .status(503)
      .json({ success: false, message: DATABASE_UNAVAILABLE_MESSAGE });
  }
  return res
    .status(refusalStatus)
    .json({ success: false, message: error.message });
};

/**
 * Handle Login
 */
export const handleLogin = async (
  req: NextApiRequest,
  res: NextApiResponse
) => {
  try {
    const { email, password } = req.body ?? {};
    const { user, token } = await authenticateUser(email, password);

    res.setHeader(
      'Set-Cookie',
      serialize('token', token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        maxAge: 60 * 60 * 24 * 7, // 7 days
        path: '/',
      })
    );

    return res.status(200).json({ success: true, data: { ...user, token } });
  } catch (error: any) {
    return sendAuthError(res, error, 401);
  }
};

/**
 * Adds a user. Only a signed-in user can add one, and only for an approved email.
 */
export const handleSignup = async (
  req: NextApiRequest,
  res: NextApiResponse
) => {
  try {
    const token = getRequestToken(req);
    if (!token) throw new Error('No token');
    // A removed user's token is still signed, so the user must still exist.
    if (!(await getUserFromToken(verifyToken(token).sub))) {
      throw new Error('User not found');
    }
  } catch (error) {
    if (isDatabaseUnavailable(error))
      return sendAuthError(res, error as Error, 401);
    return res
      .status(401)
      .json({ success: false, message: 'Sign in to add a user.' });
  }
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please enter name, email, and password',
      });
    }

    await registerUser(name, email, password);
    return res.status(201).json({
      success: true,
      message: 'User added. They can now sign in.',
    });
  } catch (error: any) {
    return sendAuthError(res, error, 403);
  }
};

/**
 * Handle Token Verification
 */
export const handleVerifyToken = async (
  req: NextApiRequest,
  res: NextApiResponse
) => {
  try {
    const token = getRequestToken(req);
    if (!token) throw new Error('No token');

    const decoded = verifyToken(token);
    const user = await getUserFromToken(decoded.sub as string);
    if (!user) throw new Error('User not found');

    return res.status(200).json({ success: true, data: user });
  } catch (error: any) {
    return sendAuthError(res, error, 401);
  }
};

/**
 * Handle Logout
 */
export const handleLogout = async (
  req: NextApiRequest,
  res: NextApiResponse
) => {
  res.setHeader(
    'Set-Cookie',
    serialize('token', '', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      expires: new Date(0),
      sameSite: 'strict',
      path: '/',
    })
  );
  return res
    .status(200)
    .json({ success: true, message: 'Logged out successfully' });
};
