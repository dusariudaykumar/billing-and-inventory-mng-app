import { api } from '@/data/api';
import { formatDate, money } from '@/format';
import { RecentList } from '@/ui/recent-list';
import { newBill } from '@/ui/tab-screen';

export default function Bills() {
  const query = api.useSalesQuery({});
  return (
    <RecentList
      title='Bills'
      query={query}
      label='New bill'
      onPress={newBill}
      rows={query.data?.sales.map((bill) => ({
        id: bill._id,
        title: bill.customerInfo?.companyName || '#' + bill.invoiceNumber,
        subtitle:
          '#' + bill.invoiceNumber + ' · ' + formatDate(bill.invoiceDate),
        amount: money(bill.totalAmount),
      }))}
    />
  );
}
