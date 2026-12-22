'use client';

import CustomerRecentSales from '@/components/customer/customer-details/customer-recent-sales';
import CustomerUnpaidInvoices from '@/components/customer/customer-details/customer-unpaid-invoices';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { StatCard } from '@/components/dashboard/stat-card';
import { Card, CardContent } from '@/components/ui/card';
import { currencyFormat } from '@/helpers/currency-format';
import { formatCustomerTitle } from '@/helpers/customer-title';
import { useGetCustomerDetailsQuery } from '@/store/services/customer';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowLeft,
  ArrowUpRight,
  BadgeDollarSign,
  Building2,
  Mail,
  MapPin,
  Phone,
} from 'lucide-react';
import { useRouter } from 'next/router';

const CustomerDeatils = () => {
  const router = useRouter();

  const { id } = router.query;
  const { data: customerData, isLoading } = useGetCustomerDetailsQuery(
    id as string,
    {
      skip: !id,
    }
  );
  const { data } = customerData || {};

  if (!data && !isLoading) {
    return (
      <div className='flex h-full w-full flex-col items-center justify-center gap-4 p-8'>
        <div className='text-xl'>Customer not found</div>
        <Button onClick={() => router.push('/customers')}>
          <ArrowLeft className='mr-2 h-4 w-4' />
          Back to Customers
        </Button>
      </div>
    );
  }

  return (
    <div className='flex h-full w-full flex-1 flex-col space-y-8 overflow-auto p-4 md:p-8'>
      <div className='flex items-center justify-between gap-2'>
        <h2 className='text-2xl font-bold tracking-tight'>Customer</h2>
        <Button variant='outline' onClick={() => router.push('/customers')}>
          <ArrowLeft className='mr-2 h-4 w-4' />
          Back to Customers
        </Button>
      </div>

      <div className='container mx-auto px-0 py-4 md:px-4 md:py-8'>
        {/* Customer Profile Header */}
        <Card className='mb-8'>
          <CardContent className='p-6'>
            <div className='flex flex-col md:flex-row md:items-center md:justify-between'>
              <div className='flex min-w-0 items-start gap-4 md:gap-6'>
                <div className='relative'>
                  <Avatar>
                    <AvatarFallback className='rounded-md'>
                      {data?.name?.slice(0, 2)?.toLocaleUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <span className='absolute -right-2 -top-2 h-5 w-5 rounded-full border-2 border-white bg-green-500'></span>
                </div>
                <div className='min-w-0 flex-1'>
                  <div className='flex flex-wrap items-center gap-x-3 gap-y-1'>
                    <h1 className='min-w-0 break-words text-xl font-bold text-gray-900 md:text-2xl'>
                      {formatCustomerTitle(data?.companyName, data?.name)}
                    </h1>
                    <span className='shrink-0 rounded-full bg-green-100 px-3 py-1 text-sm font-medium text-green-700'>
                      {data?.status || '---'}
                    </span>
                  </div>
                  <div className='mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2'>
                    <div className='flex min-w-0 items-start text-gray-600'>
                      <Building2 className='mr-2 h-4 w-4 shrink-0' />
                      <span className='min-w-0 break-words text-sm'>
                        {data?.companyName || '---'}
                      </span>
                    </div>
                    <div className='flex min-w-0 items-start text-gray-600'>
                      <Mail className='mr-2 h-4 w-4 shrink-0' />
                      <span className='min-w-0 break-words text-sm'>
                        {data?.email || '---'}
                      </span>
                    </div>
                    <div className='flex min-w-0 items-start text-gray-600'>
                      <Phone className='mr-2 h-4 w-4 shrink-0' />
                      <span className='min-w-0 break-words text-sm'>
                        {data?.phone || '---'}
                      </span>
                    </div>
                    <div className='flex min-w-0 items-start text-gray-600'>
                      <MapPin className='mr-2 h-4 w-4 shrink-0' />
                      <span className='min-w-0 break-words text-sm'>
                        {data?.address || '---'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
              <div className='mt-6 shrink-0 md:mt-0 md:text-right'>
                <div className='text-sm text-gray-500'>Customer Since</div>
                <div className='text-lg font-semibold text-gray-900'>
                  {data?.customerSince || '---'}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Stats Grid */}
        <div className='mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4'>
          <StatCard
            label='Total Bills'
            value={currencyFormat(data?.stats.totalBusiness || 0)}
            icon={<BadgeDollarSign className='h-5 w-5 text-blue-600' />}
            iconBackground='bg-blue-50'
          />
          <StatCard
            label='Due Amount'
            value={currencyFormat(data?.stats?.dueAmount || 0)}
            icon={<AlertCircle className='h-5 w-5 text-red-600' />}
            iconBackground='bg-red-50'
          />
          <StatCard
            label='Total Paid'
            value={currencyFormat(data?.stats?.totalPaid || 0)}
            icon={<ArrowDownRight className='h-5 w-5 text-green-600' />}
            iconBackground='bg-green-50'
          />
          <StatCard
            label='Total Invoices'
            value={data?.stats?.totalInvoices || 0}
            icon={<ArrowUpRight className='h-5 w-5 text-purple-600' />}
            iconBackground='bg-purple-50'
          />
        </div>

        {/* Unpaid Invoices*/}
        {id && (
          <CustomerUnpaidInvoices
            customerId={id as string}
            customerName={data?.name}
            companyName={data?.companyName}
          />
        )}

        {/* Recent Sales */}
        {data?.recentSales && (
          <CustomerRecentSales recentSales={data.recentSales} />
        )}
      </div>
    </div>
  );
};

export default CustomerDeatils;
