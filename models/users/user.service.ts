import { generateJWTToken } from '@/lib/generateToken';
import User from '@/models/users/user.model';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';

export const WRONG_SIGN_IN_MESSAGE = 'Email or password is wrong.';

// A cost-10 hash of a random string: an unknown email still pays for one compare, so the answer time does not reveal it.
const UNKNOWN_USER_PASSWORD_HASH =
  '$2b$10$oUOLHB.nW/T3bvfXUqiuWetdIHrypPXIR/BLbpQL.iRaboOd6xxjm';

const isNonEmptyText = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0;

/**
 * Authenticate User & Generate Token
 */
export const authenticateUser = async (email: unknown, password: unknown) => {
  // Only text reaches the query and bcrypt: an object would run as a query, a number makes bcrypt throw its own text.
  if (!isNonEmptyText(email) || !isNonEmptyText(password)) {
    throw new Error(WRONG_SIGN_IN_MESSAGE);
  }
  const user = await User.findOne({ email }).select('+password').lean();
  const passwordHash = user?.password ?? UNKNOWN_USER_PASSWORD_HASH;
  const isPasswordRight = await bcrypt.compare(password, passwordHash);
  // One message for both cases, so the answer does not tell a stranger which emails have an account.
  if (!user || !isPasswordRight) {
    throw new Error(WRONG_SIGN_IN_MESSAGE);
  }

  const token = generateJWTToken(user._id as mongoose.Types.ObjectId);
  return { user: { _id: user._id, name: user.name, email: user.email }, token };
};

// Matches the user schema, which stores emails trimmed and in small letters.
const normalizeEmail = (email: string) => email.trim().toLowerCase();

/**
 * Register New User (Restricted to Approved Emails)
 */
export const registerUser = async (
  name: string,
  email: string,
  password: string
) => {
  const normalizedEmail = normalizeEmail(email);
  const approvedEmails = (process.env.APPROVED_EMAILS ?? '')
    .split(',')
    .map(normalizeEmail)
    .filter(Boolean);
  if (!approvedEmails.includes(normalizedEmail))
    throw new Error(
      'This email is not approved yet. Ask the owner to approve it, then try again.'
    );

  const existingUser = await User.findOne({ email: normalizedEmail }).lean();
  if (existingUser)
    throw new Error('This email already has a sign-in. Use another email.');

  const hashedPassword = await bcrypt.hash(password, 10);
  await User.create({ name, email: normalizedEmail, password: hashedPassword });
};

/**
 * Verify User from Token
 */
export const getUserFromToken = async (userId: string) => {
  return await User.findById(userId).lean();
};
