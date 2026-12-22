import { withAuth } from '@/middleware/with-auth-api-middleware';
import { handleGetNextInvoiceNumber } from '@/models/sales/sales.controller';
import { NextApiRequest, NextApiResponse } from 'next';

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET']);
    return res.status(405).json({
      success: false,
      message: `Method ${req.method} is not allowed.`,
    });
  }
  return handleGetNextInvoiceNumber(req, res);
}

export default withAuth(handler, { writingMethods: [] });
