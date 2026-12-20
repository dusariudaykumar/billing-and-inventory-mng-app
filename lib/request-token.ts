import { NextApiRequest } from 'next';

const BEARER_PREFIX = 'Bearer ';

/** The phone app sends the login token as a Bearer header; the web sends it as a cookie. */
export const getRequestToken = (req: NextApiRequest): string | undefined => {
  const authorization = req.headers.authorization;
  if (authorization?.startsWith(BEARER_PREFIX)) {
    return authorization.slice(BEARER_PREFIX.length).trim();
  }
  return req.cookies.token;
};
