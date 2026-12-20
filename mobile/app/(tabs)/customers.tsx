import { useState } from 'react';
import { toast } from 'sonner-native';
import { api } from '@/data/api';
import { CustomerSheet } from '@/forms/customer-sheet';
import { RecentList } from '@/ui/recent-list';

export default function Customers() {
  const [open, setOpen] = useState(false);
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
        onSaved={(customer) => toast(customer.companyName + ' saved.')}
      />
    </>
  );
}
