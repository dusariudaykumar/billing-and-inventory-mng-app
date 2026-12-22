'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { SaleStatusBadge } from '@/components/sales/sale-status-badge';
import { currencyFormat } from '@/helpers/currency-format';
import { InvoiceStatus } from '@/interfaces/response.interface';
import Link from 'next/link';

interface RecentSale {
  id: string;
  invoiceNumber: number;
  date: Date;
  amount: number;
  customerPaid: number;
  dueAmount: number;
  status: InvoiceStatus;
}

interface CustomerRecentSalesProps {
  recentSales: RecentSale[];
}

const formatSaleDate = (date: Date) =>
  new Date(date).toLocaleDateString('en-GB') || 'N/A';

const CustomerRecentSales: React.FC<CustomerRecentSalesProps> = ({
  recentSales = [],
}) => {
  if (!recentSales || recentSales.length === 0) {
    return (
      <Card className='bg-white'>
        <CardHeader className='border-b p-6'>
          <CardTitle className='text-xl font-semibold text-gray-900'>
            Recent Sales History
          </CardTitle>
        </CardHeader>
        <CardContent className='p-6'>
          <div className='flex items-center justify-center py-8 text-gray-500'>
            No recent sales found for this customer
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className='bg-white'>
      <CardHeader className=' p-6'>
        <CardTitle className='text-xl font-semibold text-gray-900'>
          Recent Sales History
        </CardTitle>
      </CardHeader>
      <CardContent className='p-0'>
        {/* Phone: two lines per bill, so every amount is whole without a sideways swipe. */}
        <div className='divide-y border-t md:hidden'>
          {recentSales.map((sale) => (
            <div key={sale.id} className='space-y-1 px-4 py-3 text-sm'>
              <div className='flex items-baseline justify-between gap-3'>
                <div className='min-w-0'>
                  <Link
                    href={`/view-invoice/${sale.id}`}
                    className='font-medium text-blue-600 underline underline-offset-2'
                  >
                    #{sale.invoiceNumber}
                  </Link>
                  <span className='ml-2 text-gray-500'>
                    {formatSaleDate(sale.date)}
                  </span>
                </div>
                <span className='shrink-0 whitespace-nowrap font-medium tabular-nums text-gray-900'>
                  {currencyFormat(sale.amount)}
                </span>
              </div>
              <div className='flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-gray-600'>
                <span className='tabular-nums'>
                  Paid {currencyFormat(sale.customerPaid)} · Due{' '}
                  {currencyFormat(sale.dueAmount)}
                </span>
                <SaleStatusBadge status={sale.status} />
              </div>
            </div>
          ))}
        </div>
        <div className='hidden overflow-x-auto md:block'>
          <div className='min-w-[760px]'>
            <div className='grid grid-cols-6 gap-3 border-b bg-gray-50 px-6 py-4 text-sm font-medium text-gray-500'>
              <div>Invoice ID</div>
              <div>Date</div>
              <div>Amount</div>
              <div>Customer Paid</div>
              <div>Due Amount</div>
              <div>Status</div>
            </div>
            {recentSales.map((sale) => (
              <div
                key={sale.id}
                className='grid grid-cols-6 gap-3 rounded-b-xl border-b px-6 py-4 text-sm'
              >
                <Link
                  href={`/view-invoice/${sale.id}`}
                  className='font-medium text-blue-600 underline underline-offset-2'
                >
                  #{sale.invoiceNumber}
                </Link>
                <div className='text-gray-900'>{formatSaleDate(sale.date)}</div>
                <div className='whitespace-nowrap font-medium tabular-nums text-gray-900'>
                  {currencyFormat(sale.amount)}
                </div>
                <div className='whitespace-nowrap tabular-nums text-gray-600'>
                  {currencyFormat(sale.customerPaid)}
                </div>
                <div className='whitespace-nowrap font-medium tabular-nums text-gray-900'>
                  {currencyFormat(sale.dueAmount)}
                </div>
                <div>
                  <SaleStatusBadge status={sale.status} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default CustomerRecentSales;
