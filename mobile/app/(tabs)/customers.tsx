import { useState } from 'react';
import { api } from '@/data/api';
import { CustomerSheet } from '@/forms/customer-sheet';
import { useSnackbar } from '@/ui/feedback';
import { RecentList } from '@/ui/recent-list';

export default function Customers() {
  const [open, setOpen] = useState(false);
  const notify = useSnackbar();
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
        onSaved={(customer) =>
          notify({ message: customer.companyName + ' saved.' })
        }
      />
    </>
  );
}
