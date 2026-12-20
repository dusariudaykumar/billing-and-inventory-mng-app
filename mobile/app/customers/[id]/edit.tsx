import { useLocalSearchParams } from 'expo-router';
import { api } from '@/data/api';
import { CustomerSheet } from '@/forms/customer-sheet';
import { goBackToCustomers } from '@/customers/navigation';
import { useSnackbar } from '@/ui/feedback';

export default function EditCustomer() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const notify = useSnackbar();
  const { data } = api.useCustomerQuery(id);
  if (!data) return null;
  return (
    <CustomerSheet
      open
      customer={{
        _id: id,
        name: data.name,
        companyName: data.companyName,
        contactDetails: {
          phone: data.phone,
          email: data.email || null,
          address: data.address || null,
        },
      }}
      onClose={goBackToCustomers}
      onSaved={(customer) =>
        notify({ message: customer.companyName + ' saved.' })
      }
    />
  );
}
