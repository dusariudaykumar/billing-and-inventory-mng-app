import { useState } from 'react';
import { api } from '@/data/api';
import { ItemSheet } from '@/forms/item-sheet';
import { money, quantity } from '@/format';
import { RecentList } from '@/ui/recent-list';
import { useToastAfterSheet } from '@/ui/toaster';

export default function Stock() {
  const [open, setOpen] = useState(false);
  const toastAfterSheet = useToastAfterSheet(open);
  const query = api.useInventoryQuery({});
  return (
    <>
      <RecentList
        title='Stock'
        query={query}
        label='Add item'
        onPress={() => setOpen(true)}
        rows={query.data?.items.map((item) => ({
          id: item._id,
          title: item.name,
          subtitle: money(item.sellingPrice) + ' / ' + item.units,
          amount: quantity(item.quantity) + ' left',
        }))}
      />
      <ItemSheet
        open={open}
        onClose={() => setOpen(false)}
        onSaved={() => toastAfterSheet('Item saved.')}
      />
    </>
  );
}
