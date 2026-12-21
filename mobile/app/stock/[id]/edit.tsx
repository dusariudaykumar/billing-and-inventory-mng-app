import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { ItemSheet } from '@/forms/item-sheet';
import { ItemRoute } from '@/stock/item-route';
import { stackToaster, useToastAfterSheet } from '@/ui/toaster';

export default function EditItem() {
  const [open, setOpen] = useState(true);
  const toastAfterSheet = useToastAfterSheet(open, stackToaster);
  useEffect(() => {
    if (!open) router.back();
  }, [open]);
  return (
    <ItemRoute>
      {({ item, loadError }) => (
        <ItemSheet
          open={open}
          item={item}
          loadError={loadError}
          onClose={() => setOpen(false)}
          onSaved={() => toastAfterSheet('Item saved.')}
        />
      )}
    </ItemRoute>
  );
}
