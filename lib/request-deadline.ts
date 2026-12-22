import {
  DATABASE_UNAVAILABLE_MESSAGE,
  markIfRouteWrites,
  mayRequestWrite,
  WRITE_MAY_BE_SAVED_MESSAGE,
  WritingMethod,
} from '@/lib/api-error';
import logger from '@/lib/logger';
import { NextApiRequest, NextApiResponse } from 'next';

// The phone and the web must get an answer within 10 s, even when a MongoDB connection hangs without closing.
export const REQUEST_DEADLINE_MS = 9000;

type ApiHandler = (req: NextApiRequest, res: NextApiResponse) => unknown;

/** After the deadline's answer is sent, the handler may still finish; its answer is dropped instead of failing on headers already sent. */
const ignoreLaterWrites = (res: NextApiResponse) => {
  res.setHeader = () => res;
  res.writeHead = () => res;
  res.write = () => true;
  res.end = () => res;
};

export interface RouteWrites {
  // The methods of this route that may write to the database; only they get the 504 "may already be saved".
  writingMethods: readonly WritingMethod[];
}

export const withRequestDeadline =
  (handler: ApiHandler, { writingMethods }: RouteWrites) =>
  async (req: NextApiRequest, res: NextApiResponse) => {
    markIfRouteWrites(req, res, writingMethods);
    let timer: NodeJS.Timeout | undefined;
    const deadline = new Promise<'late'>((resolve) => {
      timer = setTimeout(() => resolve('late'), REQUEST_DEADLINE_MS);
    });
    const handled = Promise.resolve()
      .then(() => handler(req, res))
      .then(() => 'done' as const);

    try {
      if ((await Promise.race([handled, deadline])) === 'done') return;
    } finally {
      clearTimeout(timer);
    }

    handled.catch((error) =>
      logger(error, 'A request that passed its deadline failed later:')
    );
    if (res.headersSent) return;
    logger(
      new Error(
        `${req.method} ${req.url} did not finish within ${REQUEST_DEADLINE_MS} ms.`
      ),
      'Request deadline:'
    );
    // The handler goes on and may still save the change, so a late write must not be told that nothing was saved.
    if (mayRequestWrite(res)) {
      res
        .status(504)
        .json({ success: false, message: WRITE_MAY_BE_SAVED_MESSAGE });
    } else {
      res
        .status(503)
        .json({ success: false, message: DATABASE_UNAVAILABLE_MESSAGE });
    }
    ignoreLaterWrites(res);
  };
