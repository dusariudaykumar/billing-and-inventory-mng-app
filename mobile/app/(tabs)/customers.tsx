import { useState } from 'react';
import { api } from '@/data/api';
import { CustomerSheet } from '@/forms/customer-sheet';
import { RecentList } from '@/ui/recent-list';
import { useToastAfterSheet } from '@/ui/toaster';

export default function Customers() {
  const [open, setOpen] = useState(false);
  const toastAfterSheet = useToastAfterSheet(open);
  const query = api.useCustomersQuery({});
  return (
    <>
      <RecentList
        title='Customers'
        query={query}
        label='New customer'
        onPress={() => setOpen(true)}
        rows={query.data?.customers.map((customer) => ({
          id: customer._id,
          title: customer.companyName,
          subtitle: customer.name,
        }))}
      />
      <CustomerSheet
        open={open}
        onClose={() => setOpen(false)}
        onSaved={() => toastAfterSheet('Customer saved.')}
      />
    </>
  );
}
